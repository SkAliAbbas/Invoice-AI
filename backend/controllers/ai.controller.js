const pool = require('../config/db');
const { asyncHandler } = require('../middleware/errorHandler');
const aiService = require('../services/ai.service');

// In-memory cache for user insights (1-hour TTL per user)
const insightsCache = new Map();

/**
 * POST /api/ai/parse-invoice
 * Body: { text: "Invoice to Rahul Enterprises, 3 days consulting at 25000/day, 18% GST" }
 */
const parseInvoice = asyncHandler(async (req, res) => {
  const { text } = req.body;
  if (!text || typeof text !== 'string' || !text.trim()) {
    return res.status(400).json({
      success: false,
      message: 'Please provide a text or voice prompt describing the invoice.',
    });
  }

  // Get user's existing customer names for better entity recognition
  const [customers] = await pool.query(
    'SELECT id, name, email, phone, company, gstin, address, city, state, pincode FROM customers WHERE user_id = ? ORDER BY name ASC',
    [req.user.id]
  );

  const parsed = await aiService.parseInvoiceTextWithGemini(text.trim(), customers);

  // If parsed customer matches an existing one, attach customer_id and data
  let matchedCustomer = parsed.matched_customer || null;
  if (!matchedCustomer && parsed.customer_name) {
    const target = parsed.customer_name.toLowerCase();
    matchedCustomer = customers.find(c => {
      const cName = c.name.toLowerCase();
      return cName === target || target.includes(cName) || cName.includes(target);
    });
  }

  res.json({
    success: true,
    data: {
      ...parsed,
      matched_customer_id: matchedCustomer ? matchedCustomer.id : (parsed.matched_customer_id || null),
      matched_customer: matchedCustomer || null,
      created_via_nlp: true,
    },
  });
});

/**
 * POST /api/ai/extract-image
 * Form-data: image file (JPG, PNG, WEBP, PDF)
 */
const extractImage = asyncHandler(async (req, res) => {
  if (!req.file) {
    return res.status(400).json({
      success: false,
      message: 'Please upload or drop an invoice or bill image.',
    });
  }

  const [customers] = await pool.query(
    'SELECT id, name, email, phone, company, gstin, address, city, state, pincode FROM customers WHERE user_id = ? ORDER BY name ASC',
    [req.user.id]
  );

  const extracted = await aiService.extractInvoiceFromImage(
    req.file.buffer,
    req.file.mimetype,
    customers
  );

  let matchedCustomer = extracted.matched_customer || null;
  if (!matchedCustomer && extracted.customer_name) {
    const target = extracted.customer_name.toLowerCase();
    matchedCustomer = customers.find(c => {
      const cName = c.name.toLowerCase();
      return cName === target || target.includes(cName) || cName.includes(target);
    });
  }

  res.json({
    success: true,
    data: {
      ...extracted,
      matched_customer_id: matchedCustomer ? matchedCustomer.id : (extracted.matched_customer_id || null),
      matched_customer: matchedCustomer || null,
      created_via_ocr: true,
    },
  });
});

/**
 * POST /api/ai/transcribe-voice
 * Form-data: audio file (webm, wav, mp3, m4a, ogg)
 */
const transcribeVoice = asyncHandler(async (req, res) => {
  if (!req.file) {
    return res.status(400).json({
      success: false,
      message: 'Please provide an audio recording or voice memo.',
    });
  }

  const [customers] = await pool.query(
    'SELECT id, name, email, phone, company, gstin, address, city, state, pincode FROM customers WHERE user_id = ? ORDER BY name ASC',
    [req.user.id]
  );

  const extracted = await aiService.transcribeAndExtractVoice(
    req.file.buffer,
    req.file.mimetype,
    customers
  );

  let matchedCustomer = extracted.matched_customer || null;
  if (!matchedCustomer && extracted.customer_name) {
    const target = extracted.customer_name.toLowerCase();
    matchedCustomer = customers.find(c => {
      const cName = c.name.toLowerCase();
      return cName === target || target.includes(cName) || cName.includes(target);
    });
  }

  res.json({
    success: true,
    data: {
      ...extracted,
      matched_customer_id: matchedCustomer ? matchedCustomer.id : (extracted.matched_customer_id || null),
      matched_customer: matchedCustomer || null,
      created_via_voice: true,
    },
  });
});

/**
 * GET /api/ai/insights
 * Returns real proactive AI financial insights for the logged in user
 */
const getInsights = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const now = Date.now();

  // Check 1-hour cache
  const cached = insightsCache.get(userId);
  if (cached && now - cached.timestamp < 60 * 60 * 1000) {
    return res.json({ success: true, data: cached.insights });
  }

  // Fetch real financial metrics
  const [[revenueRow]] = await pool.query(
    'SELECT COALESCE(SUM(total_amount), 0) AS total_revenue, COUNT(*) AS total_invoices FROM invoices WHERE user_id = ?',
    [userId]
  );

  const [[pendingRow]] = await pool.query(
    "SELECT COUNT(*) AS pending_count FROM invoices WHERE user_id = ? AND status IN ('sent', 'viewed')",
    [userId]
  );

  const [[overdueRow]] = await pool.query(
    "SELECT COALESCE(SUM(total_amount), 0) AS overdue_amount, COUNT(*) AS overdue_count FROM invoices WHERE user_id = ? AND status = 'overdue'",
    [userId]
  );

  const [recentInvoices] = await pool.query(
    'SELECT invoice_number, total_amount, status, due_date FROM invoices WHERE user_id = ? ORDER BY created_at DESC LIMIT 5',
    [userId]
  );

  const stats = {
    total_revenue: parseFloat(revenueRow.total_revenue) || 0,
    total_invoices: parseInt(revenueRow.total_invoices, 10) || 0,
    pending_count: parseInt(pendingRow.pending_count, 10) || 0,
    overdue_amount: parseFloat(overdueRow.overdue_amount) || 0,
    overdue_count: parseInt(overdueRow.overdue_count, 10) || 0,
    recent_invoices: recentInvoices,
  };

  const insights = await aiService.generateDashboardInsights(stats, req.user);

  insightsCache.set(userId, { timestamp: now, insights });

  res.json({
    success: true,
    data: insights,
  });
});

/**
 * POST /api/ai/chat
 * Body: { message: string, history: array }
 */
const chat = asyncHandler(async (req, res) => {
  const { message, history } = req.body;
  if (!message || !message.trim()) {
    return res.status(400).json({ success: false, message: 'Message is required' });
  }

  const userId = req.user.id;

  const [[revenueRow]] = await pool.query(
    'SELECT COALESCE(SUM(total_amount), 0) AS total_revenue, COUNT(*) AS total_invoices FROM invoices WHERE user_id = ?',
    [userId]
  );
  const [[overdueRow]] = await pool.query(
    "SELECT COALESCE(SUM(total_amount), 0) AS overdue_amount FROM invoices WHERE user_id = ? AND status = 'overdue'",
    [userId]
  );
  const [[customerRow]] = await pool.query(
    'SELECT COUNT(*) AS customer_count FROM customers WHERE user_id = ?',
    [userId]
  );

  const businessContext = {
    user: req.user,
    total_revenue: parseFloat(revenueRow.total_revenue) || 0,
    total_invoices: parseInt(revenueRow.total_invoices, 10) || 0,
    overdue_amount: parseFloat(overdueRow.overdue_amount) || 0,
    customer_count: parseInt(customerRow.customer_count, 10) || 0,
  };

  const reply = await aiService.chatWithBusinessContext(message.trim(), history || [], businessContext);

  res.json({
    success: true,
    data: {
      reply,
      timestamp: new Date().toISOString(),
    },
  });
});

module.exports = {
  parseInvoice,
  extractImage,
  transcribeVoice,
  getInsights,
  chat,
};
