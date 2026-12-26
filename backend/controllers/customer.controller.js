const pool = require('../config/db');
const { asyncHandler } = require('../middleware/errorHandler');

// GET /api/customers
const getCustomers = asyncHandler(async (req, res) => {
  const { search, status, page = 1, limit = 20 } = req.query;
  const offset = (parseInt(page) - 1) * parseInt(limit);

  let where = 'WHERE c.user_id = ?';
  const params = [req.user.id];

  if (search) {
    where += ' AND (c.name LIKE ? OR c.email LIKE ? OR c.company LIKE ?)';
    const q = `%${search}%`;
    params.push(q, q, q);
  }
  if (status) {
    where += ' AND c.status = ?';
    params.push(status);
  }

  const [customers] = await pool.query(
    `SELECT c.*,
       COUNT(DISTINCT i.id)  AS total_invoices,
       COALESCE(SUM(CASE WHEN i.status != 'paid' THEN i.total_amount - i.amount_paid ELSE 0 END), 0) AS outstanding
     FROM customers c
     LEFT JOIN invoices i ON i.customer_id = c.id
     ${where}
     GROUP BY c.id
     ORDER BY c.created_at DESC
     LIMIT ? OFFSET ?`,
    [...params, parseInt(limit), offset]
  );

  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total FROM customers c ${where}`, params
  );

  res.json({ success: true, data: { customers, pagination: { total, page: +page, limit: +limit } } });
});

// GET /api/customers/:id
const getCustomer = asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT c.*,
       COUNT(DISTINCT i.id) AS total_invoices,
       COALESCE(SUM(i.total_amount), 0) AS lifetime_value,
       COALESCE(SUM(CASE WHEN i.status != 'paid' THEN i.total_amount - i.amount_paid ELSE 0 END), 0) AS outstanding
     FROM customers c
     LEFT JOIN invoices i ON i.customer_id = c.id
     WHERE c.id = ? AND c.user_id = ?
     GROUP BY c.id`,
    [req.params.id, req.user.id]
  );

  if (!rows.length) return res.status(404).json({ success: false, message: 'Customer not found' });
  res.json({ success: true, data: { customer: rows[0] } });
});

// POST /api/customers
const createCustomer = asyncHandler(async (req, res) => {
  const { name, email, phone, company, gstin, address, city, state, pincode, notes } = req.body;

  const [result] = await pool.query(
    `INSERT INTO customers (user_id, name, email, phone, company, gstin, address, city, state, pincode, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [req.user.id, name, email || null, phone || null, company || null, gstin || null,
     address || null, city || null, state || null, pincode || null, notes || null]
  );

  res.status(201).json({
    success: true,
    message: 'Customer created successfully',
    data: { id: result.insertId },
  });
});

// PATCH /api/customers/:id
const updateCustomer = asyncHandler(async (req, res) => {
  const { name, email, phone, company, gstin, address, city, state, pincode, notes, status } = req.body;

  const [existing] = await pool.query(
    'SELECT id FROM customers WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]
  );
  if (!existing.length) return res.status(404).json({ success: false, message: 'Customer not found' });

  await pool.query(
    `UPDATE customers SET name=?, email=?, phone=?, company=?, gstin=?, address=?,
     city=?, state=?, pincode=?, notes=?, status=? WHERE id=? AND user_id=?`,
    [name, email, phone, company, gstin, address, city, state, pincode, notes, status, req.params.id, req.user.id]
  );

  res.json({ success: true, message: 'Customer updated successfully' });
});

// DELETE /api/customers/:id
const deleteCustomer = asyncHandler(async (req, res) => {
  const [existing] = await pool.query(
    'SELECT id FROM customers WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]
  );
  if (!existing.length) return res.status(404).json({ success: false, message: 'Customer not found' });

  // Check for invoices
  const [[{ count }]] = await pool.query(
    'SELECT COUNT(*) AS count FROM invoices WHERE customer_id = ?', [req.params.id]
  );
  if (count > 0) {
    return res.status(409).json({
      success: false,
      message: `Cannot delete — customer has ${count} invoice(s). Deactivate instead.`,
    });
  }

  await pool.query('DELETE FROM customers WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
  res.json({ success: true, message: 'Customer deleted successfully' });
});

module.exports = { getCustomers, getCustomer, createCustomer, updateCustomer, deleteCustomer };
