const pool = require('../config/db');
const { sendPaymentReminder } = require('./email.service');

const CADENCE_DAYS = [1, 7, 14];
const RETRY_DELAY_MINUTES = 60;
const PENDING_STALE_MINUTES = 10;

const selectCadenceDay = (daysOverdue, sentDays = []) => {
  const sent = new Set(sentDays.map(Number));
  return CADENCE_DAYS.filter((day) => day <= Number(daysOverdue) && !sent.has(day)).at(-1) || null;
};

const remindersEnabled = () => process.env.REMINDER_ENABLED === 'true'
  && Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);

const claimReminder = async (invoiceId) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query(
      `SELECT i.id, i.user_id, i.invoice_number, i.due_date,
              CAST(i.total_amount - COALESCE(i.amount_paid, 0) AS DECIMAL(14,2)) AS amount_due,
              c.name AS customer_name, c.email AS customer_email,
              COALESCE(u.business_name, u.name) AS business_name,
              DATEDIFF(CURDATE(), i.due_date) AS days_overdue
         FROM invoices i
         JOIN customers c ON c.id = i.customer_id
         JOIN users u ON u.id = i.user_id
        WHERE i.id = ? AND i.due_date < CURDATE()
          AND i.status NOT IN ('draft', 'cancelled', 'paid')
          AND i.total_amount > COALESCE(i.amount_paid, 0)
        FOR UPDATE`,
      [invoiceId]
    );
    if (!rows.length) { await conn.rollback(); return null; }
    const invoice = rows[0];
    if (!invoice.customer_email) { await conn.rollback(); return null; }

    const [history] = await conn.query(
      `SELECT id, cadence_day, status, created_at
         FROM invoice_reminders
        WHERE invoice_id = ? AND user_id = ? AND channel = 'email' AND cadence_day IS NOT NULL
        ORDER BY cadence_day`,
      [invoice.id, invoice.user_id]
    );
    const sentDays = history.filter((item) => item.status === 'sent').map((item) => item.cadence_day);
    const cadenceDay = selectCadenceDay(invoice.days_overdue, sentDays);
    if (!cadenceDay) { await conn.rollback(); return null; }
    const existing = history.find((item) => Number(item.cadence_day) === cadenceDay);
    if (existing?.status === 'pending') {
      const [pendingRows] = await conn.query(
        `SELECT remind_at < DATE_SUB(NOW(), INTERVAL ${PENDING_STALE_MINUTES} MINUTE) AS is_stale
           FROM invoice_reminders
          WHERE invoice_id = ? AND user_id = ? AND channel = 'email' AND cadence_day = ?`,
        [invoice.id, invoice.user_id, cadenceDay]
      );
      if (!pendingRows[0]?.is_stale) { await conn.rollback(); return null; }
    }
    if (existing?.status === 'failed') {
      const [retryRows] = await conn.query(
        `SELECT remind_at < DATE_SUB(NOW(), INTERVAL ${RETRY_DELAY_MINUTES} MINUTE) AS can_retry
           FROM invoice_reminders
          WHERE invoice_id = ? AND user_id = ? AND channel = 'email' AND cadence_day = ?`,
        [invoice.id, invoice.user_id, cadenceDay]
      );
      if (!retryRows[0]?.can_retry) { await conn.rollback(); return null; }
    }

    let reminderId;
    if (existing) {
      await conn.query(
        `UPDATE invoice_reminders SET remind_at = NOW(), status = 'pending', sent_at = NULL, error_message = NULL
          WHERE invoice_id = ? AND user_id = ? AND channel = 'email' AND cadence_day = ?`,
        [invoice.id, invoice.user_id, cadenceDay]
      );
      reminderId = existing.id;
    } else {
      const [result] = await conn.query(
        `INSERT INTO invoice_reminders (invoice_id, user_id, remind_at, channel, status, cadence_day)
         VALUES (?, ?, NOW(), 'email', 'pending', ?)`,
        [invoice.id, invoice.user_id, cadenceDay]
      );
      reminderId = result.insertId;
    }
    await conn.commit();
    return { ...invoice, reminderId, cadenceDay };
  } catch (error) {
    try { await conn.rollback(); } catch {}
    throw error;
  } finally {
    conn.release();
  }
};

const processOverdueReminders = async () => {
  if (!remindersEnabled()) return 0;
  const [invoices] = await pool.query(
    `SELECT id FROM invoices
      WHERE due_date < CURDATE() AND status NOT IN ('draft', 'cancelled', 'paid')
        AND total_amount > COALESCE(amount_paid, 0)
      ORDER BY due_date, id LIMIT 100`
  );
  let sent = 0;
  for (const { id } of invoices) {
    try {
      const reminder = await claimReminder(id);
      if (!reminder) continue;
      try {
        await sendPaymentReminder(reminder);
        await pool.query(
          "UPDATE invoice_reminders SET status = 'sent', sent_at = NOW(), error_message = NULL WHERE id = ?",
          [reminder.reminderId]
        );
        sent += 1;
      } catch (error) {
        await pool.query(
          "UPDATE invoice_reminders SET status = 'failed', error_message = ? WHERE id = ?",
          [String(error.message || 'Email delivery failed').slice(0, 1000), reminder.reminderId]
        );
        console.error(`[Payment reminders] Email failed for invoice ${reminder.invoice_number}:`, error.message);
      }
    } catch (error) {
      console.error(`[Payment reminders] Invoice ${id} processing failed:`, error.message);
    }
  }
  return sent;
};

let schedulerTimer;
const startPaymentReminderScheduler = () => {
  if (!remindersEnabled() || schedulerTimer) return schedulerTimer || null;
  processOverdueReminders().catch((error) => console.error('[Payment reminders] Scheduler failed:', error.message));
  schedulerTimer = setInterval(() => {
    processOverdueReminders().catch((error) => console.error('[Payment reminders] Scheduler failed:', error.message));
  }, 60_000);
  schedulerTimer.unref();
  return schedulerTimer;
};

module.exports = { CADENCE_DAYS, selectCadenceDay, processOverdueReminders, startPaymentReminderScheduler };
