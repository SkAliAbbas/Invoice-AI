const pool = require('../config/db');
const { generateInvoiceNumber, recalcTotals } = require('./invoice-calculation.service');
const { sendInvoiceEmail } = require('./email.service');
const { addDays, nextOccurrence } = require('./recurring-date.service');

const insertItems = async (conn, invoiceId, items, totals) => {
  for (let index = 0; index < totals.items.length; index += 1) {
    const item = totals.items[index];
    await conn.query(
      `INSERT INTO invoice_items
       (invoice_id, product_id, name, description, quantity, unit, hsn_sac_code, unit_price, gst_rate, gst_amount, total_price, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [invoiceId, item.product_id || null, item.name, item.description || null,
        item.quantity, item.unit || 'unit', item.hsn_sac_code || null, item.unit_price,
        item.gst_rate || 0, item.gst_amount, item.total_price, index]
    );
  }
};

const processOneSchedule = async (scheduleId) => {
  const conn = await pool.getConnection();
  let invoiceToEmail = null;
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query(
      `SELECT r.*, DATE_FORMAT(r.next_date, '%Y-%m-%d') AS scheduled_date,
              DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS today,
              c.name AS customer_name, c.email AS customer_email,
              COALESCE(u.business_name, u.name) AS business_name
         FROM recurring_invoices r
         JOIN customers c ON c.id = r.customer_id
         JOIN users u ON u.id = r.user_id
        WHERE r.id = ? AND r.is_active = 1 AND r.next_date <= CURDATE()
        FOR UPDATE`,
      [scheduleId]
    );
    if (!rows.length) {
      await conn.rollback();
      return false;
    }
    const schedule = rows[0];
    const templateItems = Array.isArray(schedule.template_items)
      ? schedule.template_items : JSON.parse(schedule.template_items);
    if (!templateItems.length) throw new Error('Recurring invoice has no line items');

    const totals = recalcTotals(templateItems, Boolean(schedule.is_interstate));
    const invoiceNumber = await generateInvoiceNumber(schedule.user_id, conn);
    const invoiceDate = schedule.scheduled_date;
    const dueDate = addDays(invoiceDate, schedule.due_days);
    const [invoiceResult] = await conn.query(
      `INSERT INTO invoices
       (user_id, customer_id, invoice_number, invoice_date, due_date, status, subtotal,
        cgst_amount, sgst_amount, igst_amount, total_amount, is_interstate, notes, terms)
       VALUES (?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?)`,
      [schedule.user_id, schedule.customer_id, invoiceNumber, invoiceDate, dueDate,
        totals.subtotal, totals.cgst_amount, totals.sgst_amount, totals.igst_amount,
        totals.total_amount, schedule.is_interstate, schedule.notes, schedule.terms]
    );
    await insertItems(conn, invoiceResult.insertId, templateItems, totals);

    let followingDate = nextOccurrence(invoiceDate, schedule.frequency, schedule.anchor_day);
    while (followingDate <= schedule.today) {
      followingDate = nextOccurrence(followingDate, schedule.frequency, schedule.anchor_day);
    }
    await conn.query(
      `UPDATE recurring_invoices
          SET next_date = ?, last_generated_invoice_id = ?, last_generated_at = NOW(), last_error = NULL
        WHERE id = ?`,
      [followingDate, invoiceResult.insertId, schedule.id]
    );
    await conn.commit();
    invoiceToEmail = {
      id: invoiceResult.insertId,
      user_id: schedule.user_id,
      customer_email: schedule.customer_email,
      customer_name: schedule.customer_name,
      invoice_number: invoiceNumber,
      total_amount: totals.total_amount,
      due_date: dueDate,
      business_name: schedule.business_name,
    };
  } catch (error) {
    try { await conn.rollback(); } catch {}
    try {
      await pool.query('UPDATE recurring_invoices SET last_error = ? WHERE id = ?',
        [String(error.message || 'Invoice generation failed').slice(0, 500), scheduleId]);
    } catch (logError) {
      console.error('[Recurring invoices] Could not save schedule error:', logError.message);
    }
    throw error;
  } finally {
    conn.release();
  }

  if (invoiceToEmail && process.env.SMTP_USER && process.env.SMTP_PASS) {
    try {
      await sendInvoiceEmail(invoiceToEmail);
      await pool.query("UPDATE invoices SET status = 'sent' WHERE id = ? AND status = 'draft'", [invoiceToEmail.id]);
    } catch (error) {
      await pool.query('UPDATE recurring_invoices SET last_error = ? WHERE id = ?',
        [`Invoice ${invoiceToEmail.invoice_number} was created as a draft; email failed: ${String(error.message).slice(0, 400)}`, scheduleId]);
      console.error(`[Recurring invoices] Email failed for ${invoiceToEmail.invoice_number}:`, error.message);
    }
  } else if (invoiceToEmail) {
    await pool.query('UPDATE recurring_invoices SET last_error = ? WHERE id = ?',
      [`Invoice ${invoiceToEmail.invoice_number} was created as a draft; SMTP is not configured.`, scheduleId]);
  }
  return true;
};

const processDueSchedules = async () => {
  const [rows] = await pool.query(
    'SELECT id FROM recurring_invoices WHERE is_active = 1 AND next_date <= CURDATE() ORDER BY next_date, id LIMIT 50'
  );
  for (const row of rows) {
    try {
      await processOneSchedule(row.id);
    } catch (error) {
      console.error(`[Recurring invoices] Schedule ${row.id} failed:`, error.message);
    }
  }
};

let schedulerTimer;
const startRecurringScheduler = () => {
  if (schedulerTimer) return schedulerTimer;
  processDueSchedules().catch((error) => console.error('[Recurring invoices] Scheduler failed:', error.message));
  schedulerTimer = setInterval(() => {
    processDueSchedules().catch((error) => console.error('[Recurring invoices] Scheduler failed:', error.message));
  }, 60_000);
  schedulerTimer.unref();
  return schedulerTimer;
};

module.exports = { processDueSchedules, startRecurringScheduler };
