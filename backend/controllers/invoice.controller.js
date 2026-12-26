const path = require('path');
const pool = require('../config/db');
const { asyncHandler } = require('../middleware/errorHandler');
const { generateInvoicePDF } = require('../services/pdf.service');
const { sendInvoiceEmail, sendPaymentReminder } = require('../services/email.service');
const { generateInvoiceNumber, recalcTotals } = require('../services/invoice-calculation.service');

// GET /api/invoices
const getInvoices = asyncHandler(async (req, res) => {
  const { status, customer_id, search, page = 1, limit = 20, from, to } = req.query;
  const offset = (parseInt(page) - 1) * parseInt(limit);

  let where = 'WHERE i.user_id = ?';
  const params = [req.user.id];

  if (status) { where += ' AND i.status = ?'; params.push(status); }
  if (customer_id) { where += ' AND i.customer_id = ?'; params.push(customer_id); }
  if (search) {
    where += ' AND (i.invoice_number LIKE ? OR c.name LIKE ?)';
    params.push(`%${search}%`, `%${search}%`);
  }
  if (from) { where += ' AND i.invoice_date >= ?'; params.push(from); }
  if (to)   { where += ' AND i.invoice_date <= ?'; params.push(to); }

  const [invoices] = await pool.query(
    `SELECT i.*, c.name AS customer_name, c.email AS customer_email, c.company AS customer_company
     FROM invoices i
     JOIN customers c ON c.id = i.customer_id
     ${where}
     ORDER BY i.created_at DESC
     LIMIT ? OFFSET ?`,
    [...params, parseInt(limit), offset]
  );

  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total FROM invoices i
     JOIN customers c ON c.id = i.customer_id ${where}`,
    params
  );

  res.json({ success: true, data: { invoices, pagination: { total, page: +page, limit: +limit } } });
});

// GET /api/invoices/:id
const getInvoice = asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT i.*, c.name AS customer_name, c.email AS customer_email,
       c.company AS customer_company, c.address AS customer_address,
       c.gstin AS customer_gstin, c.city, c.state, c.pincode
     FROM invoices i
     JOIN customers c ON c.id = i.customer_id
     WHERE i.id = ? AND i.user_id = ?`,
    [req.params.id, req.user.id]
  );

  if (!rows.length) return res.status(404).json({ success: false, message: 'Invoice not found' });

  const [items] = await pool.query(
    'SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY sort_order',
    [req.params.id]
  );

  const [payments] = await pool.query(
    'SELECT * FROM payments WHERE invoice_id = ? ORDER BY payment_date DESC',
    [req.params.id]
  );

  res.json({ success: true, data: { invoice: { ...rows[0], items, payments } } });
});

// POST /api/invoices
const createInvoice = asyncHandler(async (req, res) => {
  const {
    customer_id, invoice_date, due_date, items,
    is_interstate = 0, notes, terms, created_via_nlp = 0,
  } = req.body;

  if (!items || !items.length) {
    return res.status(400).json({ success: false, message: 'At least one item is required' });
  }

  const conn = await pool.getConnection();
  await conn.beginTransaction();

  try {
    const invoice_number = await generateInvoiceNumber(req.user.id, conn);
    const totals = recalcTotals(items, is_interstate);

    const [result] = await conn.query(
      `INSERT INTO invoices
       (user_id, customer_id, invoice_number, invoice_date, due_date, status,
        subtotal, cgst_amount, sgst_amount, igst_amount, total_amount,
        is_interstate, notes, terms, created_via_nlp)
       VALUES (?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.user.id, customer_id, invoice_number, invoice_date, due_date,
       totals.subtotal, totals.cgst_amount, totals.sgst_amount, totals.igst_amount,
       totals.total_amount, is_interstate ? 1 : 0, notes || null, terms || null, created_via_nlp ? 1 : 0]
    );

    const invoiceId = result.insertId;

    for (let i = 0; i < totals.items.length; i++) {
      const item = totals.items[i];
      await conn.query(
        `INSERT INTO invoice_items
         (invoice_id, product_id, name, description, quantity, unit, hsn_sac_code, unit_price, gst_rate, gst_amount, total_price, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [invoiceId, item.product_id || null, item.name, item.description || null,
         item.quantity, item.unit || 'unit', item.hsn_sac_code || null, item.unit_price, item.gst_rate || 0,
         item.gst_amount, item.total_price, i]
      );
    }

    await conn.commit();

    res.status(201).json({
      success: true,
      message: 'Invoice created successfully',
      data: { id: invoiceId, invoice_number },
    });
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
});

// PATCH /api/invoices/:id
const updateInvoice = asyncHandler(async (req, res) => {
  const [existing] = await pool.query(
    'SELECT * FROM invoices WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]
  );
  if (!existing.length) return res.status(404).json({ success: false, message: 'Invoice not found' });
  if (existing[0].status === 'paid') {
    return res.status(400).json({ success: false, message: 'Cannot edit a paid invoice' });
  }

  const { customer_id, invoice_date, due_date, items, is_interstate, notes, terms } = req.body;

  const conn = await pool.getConnection();
  await conn.beginTransaction();

  try {
    const totals = recalcTotals(items, is_interstate);

    await conn.query(
      `UPDATE invoices SET customer_id=?, invoice_date=?, due_date=?,
       subtotal=?, cgst_amount=?, sgst_amount=?, igst_amount=?, total_amount=?,
       is_interstate=?, notes=?, terms=? WHERE id=?`,
      [customer_id, invoice_date, due_date,
       totals.subtotal, totals.cgst_amount, totals.sgst_amount, totals.igst_amount, totals.total_amount,
       is_interstate ? 1 : 0, notes, terms, req.params.id]
    );

    await conn.query('DELETE FROM invoice_items WHERE invoice_id = ?', [req.params.id]);

    for (let i = 0; i < totals.items.length; i++) {
      const item = totals.items[i];
      await conn.query(
        `INSERT INTO invoice_items
         (invoice_id, product_id, name, description, quantity, unit, unit_price, gst_rate, gst_amount, total_price, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [req.params.id, item.product_id || null, item.name, item.description || null,
         item.quantity, item.unit || 'unit', item.unit_price, item.gst_rate || 0,
         item.gst_amount, item.total_price, i]
      );
    }

    await conn.commit();
    res.json({ success: true, message: 'Invoice updated successfully' });
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
});

// PATCH /api/invoices/:id/status
const updateStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;
  const allowed = ['draft', 'sent', 'cancelled'];
  if (!allowed.includes(status)) {
    return res.status(400).json({ success: false, message: 'Invalid status. Use: ' + allowed.join(', ') });
  }

  const [existing] = await pool.query(
    'SELECT id FROM invoices WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]
  );
  if (!existing.length) return res.status(404).json({ success: false, message: 'Invoice not found' });

  await pool.query('UPDATE invoices SET status=? WHERE id=?', [status, req.params.id]);
  res.json({ success: true, message: 'Invoice status updated' });
});

// POST /api/invoices/:id/send-email
const sendEmail = asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT i.*, c.name AS customer_name, c.email AS customer_email,
       u.name AS business_name, u.email AS business_email, u.gstin AS business_gstin
     FROM invoices i
     JOIN customers c ON c.id = i.customer_id
     JOIN users u ON u.id = i.user_id
     WHERE i.id = ? AND i.user_id = ?`,
    [req.params.id, req.user.id]
  );

  if (!rows.length) return res.status(404).json({ success: false, message: 'Invoice not found' });
  const invoice = rows[0];

  if (!invoice.customer_email) {
    return res.status(400).json({ success: false, message: 'Customer has no email address' });
  }

  await sendInvoiceEmail(invoice);
  await pool.query(
    "UPDATE invoices SET status = 'sent' WHERE id = ? AND status = 'draft'",
    [req.params.id]
  );

  res.json({ success: true, message: `Invoice emailed to ${invoice.customer_email}` });
});

// POST /api/invoices/:id/send-reminder
const sendReminder = asyncHandler(async (req, res) => {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
    return res.status(503).json({ success: false, message: 'Email reminders are not configured. Set SMTP_USER and SMTP_PASS in backend/.env.' });
  }

  const conn = await pool.getConnection();
  let reminderId;
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query(
      `SELECT i.id, i.invoice_number, i.total_amount, i.amount_paid, i.due_date, i.status,
              c.name AS customer_name, c.email AS customer_email,
              COALESCE(u.business_name, u.name) AS business_name
         FROM invoices i JOIN customers c ON c.id = i.customer_id JOIN users u ON u.id = i.user_id
        WHERE i.id = ? AND i.user_id = ? FOR UPDATE`,
      [req.params.id, req.user.id]
    );
    if (!rows.length) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Invoice not found.' });
    }
    const invoice = rows[0];
    const amountDue = Number(invoice.total_amount) - Number(invoice.amount_paid || 0);
    if (invoice.status === 'cancelled' || invoice.status === 'draft' || amountDue <= 0) {
      await conn.rollback();
      return res.status(400).json({ success: false, message: 'A reminder can only be sent for an issued invoice with an outstanding balance.' });
    }
    if (!invoice.customer_email) {
      await conn.rollback();
      return res.status(400).json({ success: false, message: 'Add an email address to this customer before sending a reminder.' });
    }
    const [recent] = await conn.query(
      `SELECT id, status FROM invoice_reminders WHERE invoice_id = ? AND user_id = ? AND channel = 'email'
        AND ((status = 'pending' AND created_at >= DATE_SUB(NOW(), INTERVAL 10 MINUTE))
          OR (status = 'sent' AND sent_at >= DATE_SUB(NOW(), INTERVAL 24 HOUR))) LIMIT 1`,
      [invoice.id, req.user.id]
    );
    if (recent.length) {
      await conn.rollback();
      return res.status(429).json({ success: false, message: recent[0].status === 'pending'
        ? 'A reminder is already being sent. Check the reminder history shortly.'
        : 'A reminder was already sent for this invoice in the last 24 hours.' });
    }
    const [insert] = await conn.query(
      `INSERT INTO invoice_reminders (invoice_id, user_id, remind_at, channel, status)
       VALUES (?, ?, NOW(), 'email', 'pending')`, [invoice.id, req.user.id]
    );
    reminderId = insert.insertId;
    await conn.commit();
    try {
      await sendPaymentReminder({ customer_email: invoice.customer_email, customer_name: invoice.customer_name,
        invoice_number: invoice.invoice_number, amount_due: amountDue, due_date: invoice.due_date,
        business_name: invoice.business_name });
      await pool.query("UPDATE invoice_reminders SET status = 'sent', sent_at = NOW(), error_message = NULL WHERE id = ? AND user_id = ?", [reminderId, req.user.id]);
      return res.json({ success: true, message: `Payment reminder sent to ${invoice.customer_email}.` });
    } catch (err) {
      await pool.query("UPDATE invoice_reminders SET status = 'failed', error_message = ? WHERE id = ? AND user_id = ?", [String(err.message || 'Email delivery failed').slice(0, 1000), reminderId, req.user.id]);
      throw err;
    }
  } catch (err) {
    try { await conn.rollback(); } catch {}
    throw err;
  } finally {
    conn.release();
  }
});

// POST /api/invoices/:id/generate-pdf
const generatePDF = asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT i.*, c.*, COALESCE(u.business_name, u.name) AS business_name, u.gstin AS business_gstin,
       u.address AS business_address, u.phone AS business_phone, u.email AS business_email,
       u.bank_name, u.account_no, u.ifsc, u.upi_id
     FROM invoices i
     JOIN customers c ON c.id = i.customer_id
     JOIN users u ON u.id = i.user_id
     WHERE i.id = ? AND i.user_id = ?`,
    [req.params.id, req.user.id]
  );

  if (!rows.length) return res.status(404).json({ success: false, message: 'Invoice not found' });

  const [items] = await pool.query(
    'SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY sort_order',
    [req.params.id]
  );

  const pdfPath = await generateInvoicePDF({ ...rows[0], items });

  await pool.query('UPDATE invoices SET pdf_path = ? WHERE id = ?', [pdfPath, req.params.id]);

  const filename = path.basename(pdfPath);
  res.json({ success: true, message: 'PDF generated', data: { pdf_url: `/generated-pdf/${filename}` } });
});

// DELETE /api/invoices/:id
const deleteInvoice = asyncHandler(async (req, res) => {
  const [existing] = await pool.query(
    'SELECT status FROM invoices WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]
  );
  if (!existing.length) return res.status(404).json({ success: false, message: 'Invoice not found' });
  if (existing[0].status === 'paid') {
    return res.status(400).json({ success: false, message: 'Cannot delete a paid invoice' });
  }

  await pool.query('DELETE FROM invoices WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
  res.json({ success: true, message: 'Invoice deleted successfully' });
});

module.exports = {
  getInvoices, getInvoice, createInvoice, updateInvoice,
  updateStatus, sendEmail, sendReminder, generatePDF, deleteInvoice,
};
