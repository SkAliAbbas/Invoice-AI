const pool = require('../config/db');
const { asyncHandler } = require('../middleware/errorHandler');

// GET /api/products
const getProducts = asyncHandler(async (req, res) => {
  const { search, category, is_active = 1, page = 1, limit = 50 } = req.query;
  const offset = (parseInt(page) - 1) * parseInt(limit);

  let where = 'WHERE user_id = ?';
  const params = [req.user.id];

  if (is_active !== 'all') {
    where += ' AND is_active = ?';
    params.push(parseInt(is_active));
  }
  if (search) {
    where += ' AND (name LIKE ? OR category LIKE ?)';
    const q = `%${search}%`;
    params.push(q, q);
  }
  if (category) {
    where += ' AND category = ?';
    params.push(category);
  }

  const [products] = await pool.query(
    `SELECT * FROM products ${where} ORDER BY name ASC LIMIT ? OFFSET ?`,
    [...params, parseInt(limit), offset]
  );

  res.json({ success: true, data: { products } });
});

// GET /api/products/:id
const getProduct = asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    'SELECT * FROM products WHERE id = ? AND user_id = ?',
    [req.params.id, req.user.id]
  );
  if (!rows.length) return res.status(404).json({ success: false, message: 'Product not found' });
  res.json({ success: true, data: { product: rows[0] } });
});

// POST /api/products
const createProduct = asyncHandler(async (req, res) => {
  const { name, description, category, unit, price, gst_rate, hsn_sac_code, is_service } = req.body;

  const [result] = await pool.query(
    `INSERT INTO products (user_id, name, description, category, unit, price, gst_rate, hsn_sac_code, is_service)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [req.user.id, name, description || null, category || null,
     unit || 'unit', parseFloat(price), parseFloat(gst_rate || 18),
     hsn_sac_code || null, is_service ? 1 : 0]
  );

  res.status(201).json({
    success: true,
    message: 'Product created successfully',
    data: { id: result.insertId },
  });
});

// PATCH /api/products/:id
const updateProduct = asyncHandler(async (req, res) => {
  const [existing] = await pool.query(
    'SELECT id FROM products WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]
  );
  if (!existing.length) return res.status(404).json({ success: false, message: 'Product not found' });

  const { name, description, category, unit, price, gst_rate, hsn_sac_code, is_service, is_active } = req.body;

  await pool.query(
    `UPDATE products SET name=?, description=?, category=?, unit=?, price=?,
     gst_rate=?, hsn_sac_code=?, is_service=?, is_active=? WHERE id=? AND user_id=?`,
    [name, description, category, unit, parseFloat(price), parseFloat(gst_rate),
     hsn_sac_code, is_service ? 1 : 0, is_active !== undefined ? is_active : 1,
     req.params.id, req.user.id]
  );

  res.json({ success: true, message: 'Product updated successfully' });
});

// DELETE /api/products/:id
const deleteProduct = asyncHandler(async (req, res) => {
  const [existing] = await pool.query(
    'SELECT id FROM products WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]
  );
  if (!existing.length) return res.status(404).json({ success: false, message: 'Product not found' });

  // Soft delete — deactivate instead of hard delete to preserve invoice history
  await pool.query(
    'UPDATE products SET is_active = 0 WHERE id = ? AND user_id = ?',
    [req.params.id, req.user.id]
  );

  res.json({ success: true, message: 'Product deactivated successfully' });
});

// GET /api/products/categories
const getCategories = asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    'SELECT DISTINCT category FROM products WHERE user_id = ? AND category IS NOT NULL ORDER BY category',
    [req.user.id]
  );
  res.json({ success: true, data: { categories: rows.map(r => r.category) } });
});

// POST /api/products/bulk
const createBulkProducts = asyncHandler(async (req, res) => {
  const { products } = req.body;
  if (!Array.isArray(products) || !products.length) {
    return res.status(400).json({ success: false, message: 'Products array is required' });
  }

  const conn = await pool.getConnection();
  await conn.beginTransaction();

  try {
    let insertedCount = 0;
    for (const p of products) {
      if (!p.name || p.price === undefined || isNaN(parseFloat(p.price))) continue;

      await conn.query(
        `INSERT INTO products (user_id, name, description, category, unit, price, gst_rate, hsn_sac_code, is_service)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          req.user.id,
          p.name.trim(),
          p.description || null,
          p.category || null,
          p.unit || 'unit',
          parseFloat(p.price),
          p.gst_rate !== undefined ? parseFloat(p.gst_rate) : 18,
          p.hsn_sac_code || null,
          p.is_service ? 1 : 0,
        ]
      );
      insertedCount++;
    }

    await conn.commit();
    res.status(201).json({
      success: true,
      message: `${insertedCount} products imported successfully`,
      data: { count: insertedCount },
    });
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
});

module.exports = {
  getProducts, getProduct, createProduct, updateProduct, deleteProduct,
  getCategories, createBulkProducts,
};
