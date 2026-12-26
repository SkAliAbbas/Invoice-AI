const pool = require('../config/db');
const { asyncHandler } = require('../middleware/errorHandler');

// POST /api/payments
const recordPayment = asyncHandler(async (req, res) => {
  const { invoice_id, amount, payment_date, payment_method, reference_no, notes } = req.body;
  const amountCents = Math.round(Number(amount) * 100);
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0) {
    return res.status(400).json({ success: false, message: 'Payment amount must be greater than zero.' });
  }

  const conn = await pool.getConnection();
  let transactionStarted = false;
  try {
    await conn.beginTransaction();
    transactionStarted = true;
    const [invoiceRows] = await conn.query(
      'SELECT * FROM invoices WHERE id = ? AND user_id = ? FOR UPDATE', [invoice_id, req.user.id]
    );
    if (!invoiceRows.length) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Invoice not found' });
    }

    const invoice = invoiceRows[0];
    const totalCents = Math.round(Number(invoice.total_amount) * 100);
    const paidCents = Math.round(Number(invoice.amount_paid) * 100);
    const dueCents = totalCents - paidCents;
    if (amountCents > dueCents) {
      await conn.rollback();
      return res.status(400).json({
        success: false,
        message: `Payment amount ₹${(amountCents / 100).toFixed(2)} exceeds amount due ₹${(dueCents / 100).toFixed(2)}`,
      });
    }

    const [result] = await conn.query(
      `INSERT INTO payments (invoice_id, user_id, amount, payment_date, payment_method, reference_no, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [invoice_id, req.user.id, amountCents / 100, payment_date,
       payment_method || 'bank_transfer', reference_no || null, notes || null]
    );

    const newAmountPaidCents = paidCents + amountCents;
    const remainingDueCents = totalCents - newAmountPaidCents;
    const newAmountPaid = newAmountPaidCents / 100;
    const remainingDue = remainingDueCents / 100;

    let newStatus = invoice.status;
    if (remainingDueCents <= 1) {
      newStatus = 'paid';
    } else if (newAmountPaid > 0) {
      newStatus = 'partial';
    }

    await conn.query(
      'UPDATE invoices SET amount_paid = ?, status = ? WHERE id = ?',
      [newAmountPaid.toFixed(2), newStatus, invoice_id]
    );

    // Update customer's avg_days_to_pay if fully paid
    if (newStatus === 'paid') {
      await conn.query(
        `UPDATE customers SET
           avg_days_to_pay = (
             SELECT COALESCE(AVG(DATEDIFF(p.payment_date, inv.invoice_date)), 0)
             FROM payments p
             JOIN invoices inv ON inv.id = p.invoice_id
             WHERE inv.customer_id = ? AND inv.status = 'paid'
           )
         WHERE id = ?`,
        [invoice.customer_id, invoice.customer_id]
      );
    }

    await conn.commit();
    transactionStarted = false;

    res.status(201).json({
      success: true,
      message: 'Payment recorded successfully',
      data: { id: result.insertId, new_status: newStatus, amount_due: remainingDue.toFixed(2) },
    });
  } catch (err) {
    if (transactionStarted) await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
});

// GET /api/payments
const getPayments = asyncHandler(async (req, res) => {
  const { invoice_id, page = 1, limit = 20 } = req.query;
  const offset = (parseInt(page) - 1) * parseInt(limit);

  let where = 'WHERE p.user_id = ?';
  const params = [req.user.id];

  if (invoice_id) { where += ' AND p.invoice_id = ?'; params.push(invoice_id); }

  const [payments] = await pool.query(
    `SELECT p.*, i.invoice_number, c.name AS customer_name
     FROM payments p
     JOIN invoices i ON i.id = p.invoice_id
     JOIN customers c ON c.id = i.customer_id
     ${where}
     ORDER BY p.payment_date DESC
     LIMIT ? OFFSET ?`,
    [...params, parseInt(limit), offset]
  );

  res.json({ success: true, data: { payments } });
});

// DELETE /api/payments/:id  (reverse payment)
const deletePayment = asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    'SELECT * FROM payments WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]
  );
  if (!rows.length) return res.status(404).json({ success: false, message: 'Payment not found' });

  const payment = rows[0];

  const conn = await pool.getConnection();
  await conn.beginTransaction();
  try {
    await conn.query('DELETE FROM payments WHERE id = ?', [req.params.id]);

    // Recalculate invoice amount_paid
    const [[{ total_paid }]] = await conn.query(
      'SELECT COALESCE(SUM(amount), 0) AS total_paid FROM payments WHERE invoice_id = ?',
      [payment.invoice_id]
    );

    const [invRows] = await conn.query('SELECT total_amount FROM invoices WHERE id = ?', [payment.invoice_id]);
    const totalAmount = parseFloat(invRows[0].total_amount);
    // Keep the invoice applied balance at or below its total. Captured external
    // payments can exceed a balance if another payment was recorded concurrently;
    // the excess remains visible on the payment ledger for manual review.
    const amountPaid = Math.min(totalAmount, parseFloat(total_paid));
    const amountDue = totalAmount - amountPaid;

    let status = 'sent';
    if (amountDue <= 0.01) status = 'paid';
    else if (amountPaid > 0) status = 'partial';

    await conn.query(
      'UPDATE invoices SET amount_paid = ?, status = ? WHERE id = ?',
      [amountPaid.toFixed(2), status, payment.invoice_id]
    );

    await conn.commit();
    res.json({ success: true, message: 'Payment reversed successfully' });
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
});

module.exports = { recordPayment, getPayments, deletePayment };
