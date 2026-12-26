const pool = require('../config/db');
const { asyncHandler } = require('../middleware/errorHandler');

const getSummary = asyncHandler(async (req, res) => {
  const requestedYear = Number(req.query.year || new Date().getFullYear());
  if (!Number.isInteger(requestedYear) || requestedYear < 2000 || requestedYear > 2200) {
    return res.status(400).json({ success: false, message: 'Enter a valid report year.' });
  }
  const userId = req.user.id;
  const [monthly] = await pool.query(
    `SELECT MONTH(i.invoice_date) AS month,
            COUNT(*) AS invoice_count,
            COALESCE(SUM(i.subtotal), 0) AS taxable_amount,
            COALESCE(SUM(i.cgst_amount), 0) AS cgst_amount,
            COALESCE(SUM(i.sgst_amount), 0) AS sgst_amount,
            COALESCE(SUM(i.igst_amount), 0) AS igst_amount,
            COALESCE(SUM(i.total_amount), 0) AS invoiced_amount
       FROM invoices i
      WHERE i.user_id = ? AND YEAR(i.invoice_date) = ? AND i.status NOT IN ('draft', 'cancelled')
      GROUP BY MONTH(i.invoice_date) ORDER BY month`,
    [userId, requestedYear]
  );
  const [agingRows] = await pool.query(
    `SELECT CASE
       WHEN DATEDIFF(CURDATE(), i.due_date) <= 0 THEN 'current'
       WHEN DATEDIFF(CURDATE(), i.due_date) <= 30 THEN '1-30'
       WHEN DATEDIFF(CURDATE(), i.due_date) <= 60 THEN '31-60'
       WHEN DATEDIFF(CURDATE(), i.due_date) <= 90 THEN '61-90'
       ELSE '90+'
     END AS bucket,
     COUNT(*) AS invoice_count,
     COALESCE(SUM(i.total_amount - i.amount_paid), 0) AS amount_due
     FROM invoices i
     WHERE i.user_id = ? AND i.status NOT IN ('draft','cancelled','paid')
       AND i.total_amount > i.amount_paid
     GROUP BY bucket`,
    [userId]
  );
  const [[totals]] = await pool.query(
    `SELECT COUNT(*) AS invoice_count,
            COALESCE(SUM(i.cgst_amount + i.sgst_amount + i.igst_amount), 0) AS tax_total,
            COALESCE(SUM(CASE WHEN c.gstin IS NOT NULL AND c.gstin <> '' THEN 1 ELSE 0 END), 0) AS b2b_count,
            COALESCE(SUM(CASE WHEN i.status NOT IN ('draft','cancelled','paid') AND i.total_amount > i.amount_paid
              THEN i.total_amount - i.amount_paid ELSE 0 END), 0) AS outstanding_total
       FROM invoices i JOIN customers c ON c.id = i.customer_id
      WHERE i.user_id = ? AND YEAR(i.invoice_date) = ? AND i.status NOT IN ('draft', 'cancelled')`,
    [userId, requestedYear]
  );

  const monthlyByNumber = new Map(monthly.map((row) => [Number(row.month), row]));
  const months = Array.from({ length: 12 }, (_, index) => {
    const month = index + 1;
    const row = monthlyByNumber.get(month) || {};
    return {
      month,
      invoice_count: Number(row.invoice_count || 0),
      taxable_amount: Number(row.taxable_amount || 0),
      cgst_amount: Number(row.cgst_amount || 0),
      sgst_amount: Number(row.sgst_amount || 0),
      igst_amount: Number(row.igst_amount || 0),
      invoiced_amount: Number(row.invoiced_amount || 0),
    };
  });
  const agingOrder = ['current', '1-30', '31-60', '61-90', '90+'];
  const agingByBucket = new Map(agingRows.map((row) => [row.bucket, row]));
  const aging = agingOrder.map((bucket) => ({
    bucket,
    invoice_count: Number(agingByBucket.get(bucket)?.invoice_count || 0),
    amount_due: Number(agingByBucket.get(bucket)?.amount_due || 0),
  }));

  res.json({ success: true, data: { year: requestedYear, totals: {
    invoice_count: Number(totals.invoice_count || 0),
    tax_total: Number(totals.tax_total || 0),
    b2b_count: Number(totals.b2b_count || 0),
    outstanding_total: Number(totals.outstanding_total || 0),
  }, months, aging } });
});

module.exports = { getSummary };
