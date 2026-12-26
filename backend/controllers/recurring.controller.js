const pool = require('../config/db');
const { asyncHandler } = require('../middleware/errorHandler');

const frequencies = new Set(['weekly', 'monthly', 'quarterly']);
const validDate = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

const normalizeItems = (items) => {
  if (!Array.isArray(items) || items.length === 0 || items.length > 100) {
    throw Object.assign(new Error('Add between 1 and 100 invoice items.'), { status: 400 });
  }
  return items.map((item) => {
    const quantity = Number(item.quantity);
    const unitPrice = Number(item.unit_price);
    const gstRate = Number(item.gst_rate || 0);
    if (!String(item.name || '').trim() || !Number.isFinite(quantity) || quantity <= 0
      || !Number.isFinite(unitPrice) || unitPrice < 0 || ![0, 5, 12, 18, 28].includes(gstRate)) {
      throw Object.assign(new Error('Each item needs a name, positive quantity, valid price, and supported GST rate.'), { status: 400 });
    }
    return {
      product_id: item.product_id || null,
      name: String(item.name).trim(),
      description: item.description ? String(item.description).slice(0, 2000) : null,
      quantity,
      unit: item.unit || 'unit',
      hsn_sac_code: item.hsn_sac_code || null,
      unit_price: unitPrice,
      gst_rate: gstRate,
    };
  });
};

const getRecurringInvoices = asyncHandler(async (req, res) => {
  const [schedules] = await pool.query(
    `SELECT r.id, r.name, r.customer_id, c.name AS customer_name, c.email AS customer_email,
            r.template_items, r.frequency, DATE_FORMAT(r.next_date, '%Y-%m-%d') AS next_date,
            r.due_days, r.is_interstate, r.notes, r.terms, r.is_active,
            r.last_generated_invoice_id, r.last_generated_at, r.last_error, r.created_at
       FROM recurring_invoices r JOIN customers c ON c.id = r.customer_id
      WHERE r.user_id = ? ORDER BY r.is_active DESC, r.next_date ASC, r.id DESC`,
    [req.user.id]
  );
  res.json({ success: true, data: { schedules } });
});

const createRecurringInvoice = asyncHandler(async (req, res) => {
  const { customer_id, name, items, frequency, next_date, due_days = 15,
    is_interstate = false, notes, terms } = req.body;
  if (!Number.isInteger(Number(customer_id)) || !frequencies.has(frequency) || !validDate(next_date)) {
    return res.status(400).json({ success: false, message: 'Choose a valid customer, frequency, and next invoice date.' });
  }
  const dueDays = Number(due_days);
  if (!Number.isInteger(dueDays) || dueDays < 0 || dueDays > 365) {
    return res.status(400).json({ success: false, message: 'Payment due days must be from 0 to 365.' });
  }
  const templateItems = normalizeItems(items);
  const [customers] = await pool.query('SELECT id FROM customers WHERE id = ? AND user_id = ?', [customer_id, req.user.id]);
  if (!customers.length) return res.status(404).json({ success: false, message: 'Customer not found.' });
  const productIds = [...new Set(templateItems.map((item) => item.product_id).filter(Boolean).map(Number))];
  if (productIds.length) {
    const [products] = await pool.query('SELECT id FROM products WHERE user_id = ? AND id IN (?)', [req.user.id, productIds]);
    if (products.length !== productIds.length) {
      return res.status(400).json({ success: false, message: 'One or more invoice items reference an unavailable product.' });
    }
  }

  const anchorDay = Number(next_date.slice(8, 10));
  const [result] = await pool.query(
    `INSERT INTO recurring_invoices
      (user_id, customer_id, name, template_items, frequency, next_date, anchor_day,
       due_days, is_interstate, notes, terms)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [req.user.id, customer_id, String(name || 'Recurring invoice').trim().slice(0, 120),
      JSON.stringify(templateItems), frequency, next_date, anchorDay, dueDays,
      is_interstate ? 1 : 0, notes || null, terms || null]
  );
  res.status(201).json({ success: true, message: 'Recurring invoice schedule created.', data: { id: result.insertId } });
});

const updateRecurringInvoice = asyncHandler(async (req, res) => {
  const { is_active, frequency, next_date, due_days, name } = req.body;
  if (is_active === undefined && frequency === undefined && next_date === undefined
    && due_days === undefined && name === undefined) {
    return res.status(400).json({ success: false, message: 'Provide at least one schedule field to update.' });
  }
  if (frequency !== undefined && !frequencies.has(frequency)) {
    return res.status(400).json({ success: false, message: 'Frequency must be weekly, monthly, or quarterly.' });
  }
  if (next_date !== undefined && !validDate(next_date)) {
    return res.status(400).json({ success: false, message: 'Enter a valid next invoice date.' });
  }
  if (due_days !== undefined && (!Number.isInteger(Number(due_days)) || Number(due_days) < 0 || Number(due_days) > 365)) {
    return res.status(400).json({ success: false, message: 'Payment due days must be from 0 to 365.' });
  }
  if (is_active !== undefined && ![true, false, 0, 1].includes(is_active)) {
    return res.status(400).json({ success: false, message: 'is_active must be true or false.' });
  }
  const assignments = [];
  const values = [];
  if (name !== undefined) { assignments.push('name = ?'); values.push(String(name).trim().slice(0, 120)); }
  if (frequency !== undefined) { assignments.push('frequency = ?'); values.push(frequency); }
  if (next_date !== undefined) {
    assignments.push('next_date = ?', 'anchor_day = ?');
    values.push(next_date, Number(next_date.slice(8, 10)));
  }
  if (due_days !== undefined) { assignments.push('due_days = ?'); values.push(Number(due_days)); }
  if (is_active !== undefined) { assignments.push('is_active = ?'); values.push(is_active ? 1 : 0); }
  values.push(req.params.id, req.user.id);
  const [result] = await pool.query(
    `UPDATE recurring_invoices SET ${assignments.join(', ')} WHERE id = ? AND user_id = ?`, values
  );
  if (!result.affectedRows) return res.status(404).json({ success: false, message: 'Recurring schedule not found.' });
  res.json({ success: true, message: 'Recurring schedule updated.' });
});

const deleteRecurringInvoice = asyncHandler(async (req, res) => {
  const [result] = await pool.query('DELETE FROM recurring_invoices WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
  if (!result.affectedRows) return res.status(404).json({ success: false, message: 'Recurring schedule not found.' });
  res.json({ success: true, message: 'Recurring schedule deleted.' });
});

module.exports = { getRecurringInvoices, createRecurringInvoice, updateRecurringInvoice, deleteRecurringInvoice };
