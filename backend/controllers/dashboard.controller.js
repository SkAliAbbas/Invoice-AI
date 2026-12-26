const pool = require('../config/db');
const { asyncHandler } = require('../middleware/errorHandler');

// GET /api/dashboard
const getDashboard = asyncHandler(async (req, res) => {
  const userId = req.user.id;

  // KPI stats
  const [[stats]] = await pool.query(
    `SELECT
       COUNT(*) AS total_invoices,
       COALESCE(SUM(total_amount), 0) AS total_revenue,
       COALESCE(SUM(CASE WHEN status IN ('sent','partial','overdue') THEN total_amount - amount_paid ELSE 0 END), 0) AS total_outstanding,
       COUNT(CASE WHEN status = 'overdue' THEN 1 END) AS overdue_count,
       COUNT(CASE WHEN status = 'paid' THEN 1 END) AS paid_count,
       COUNT(CASE WHEN DATE(created_at) = CURDATE() THEN 1 END) AS today_invoices,
       COALESCE(SUM(CASE WHEN DATE(invoice_date) = CURDATE() THEN total_amount ELSE 0 END), 0) AS today_revenue
     FROM invoices WHERE user_id = ?`,
    [userId]
  );

  // Monthly revenue (last 6 months)
  const [monthlyRevenue] = await pool.query(
    `SELECT
       DATE_FORMAT(invoice_date, '%b %Y') AS month,
       DATE_FORMAT(invoice_date, '%Y-%m') AS month_key,
       COALESCE(SUM(total_amount), 0) AS revenue,
       COALESCE(SUM(amount_paid), 0) AS collected
     FROM invoices
     WHERE user_id = ? AND invoice_date >= DATE_SUB(CURDATE(), INTERVAL 6 MONTH)
     GROUP BY month_key, month
     ORDER BY month_key ASC`,
    [userId]
  );

  // Recent invoices (5)
  const [recentInvoices] = await pool.query(
    `SELECT i.id, i.invoice_number, i.total_amount, i.amount_paid, i.status, i.due_date,
       c.name AS customer_name
     FROM invoices i
     JOIN customers c ON c.id = i.customer_id
     WHERE i.user_id = ?
     ORDER BY i.created_at DESC LIMIT 5`,
    [userId]
  );

  // Top customers by revenue
  const [topCustomers] = await pool.query(
    `SELECT c.id, c.name, c.company,
       COUNT(i.id) AS total_invoices,
       COALESCE(SUM(i.total_amount), 0) AS total_billed,
       COALESCE(SUM(i.amount_paid), 0) AS total_paid
     FROM customers c
     LEFT JOIN invoices i ON i.customer_id = c.id AND i.user_id = ?
     WHERE c.user_id = ?
     GROUP BY c.id
     ORDER BY total_billed DESC LIMIT 5`,
    [userId, userId]
  );

  // Invoices by status (for pie chart)
  const [statusBreakdown] = await pool.query(
    `SELECT status, COUNT(*) AS count, COALESCE(SUM(total_amount), 0) AS amount
     FROM invoices WHERE user_id = ?
     GROUP BY status`,
    [userId]
  );

  res.json({
    success: true,
    data: {
      stats,
      monthly_revenue: monthlyRevenue,
      recent_invoices: recentInvoices,
      top_customers: topCustomers,
      status_breakdown: statusBreakdown,
    },
  });
});

module.exports = { getDashboard };
