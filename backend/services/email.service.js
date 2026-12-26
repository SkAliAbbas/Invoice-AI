const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port: parseInt(process.env.SMTP_PORT || '587'),
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

const toINR = (amount) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(amount);

// Send invoice email to customer
const sendInvoiceEmail = async (invoice) => {
  const {
    customer_email, customer_name, invoice_number,
    total_amount, due_date, business_name,
  } = invoice;

  const dueDateFormatted = new Date(due_date).toLocaleDateString('en-IN', {
    day: 'numeric', month: 'long', year: 'numeric',
  });

  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8" />
  <style>
    body { font-family: 'Segoe UI', Arial, sans-serif; background: #f9fafb; margin: 0; padding: 20px; }
    .card { max-width: 560px; margin: 0 auto; background: white; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.08); }
    .header { background: linear-gradient(135deg, #7c3aed, #4f46e5); padding: 32px; text-align: center; color: white; }
    .header h1 { font-size: 24px; font-weight: 800; margin: 0; }
    .header p { opacity: 0.85; margin-top: 4px; font-size: 14px; }
    .body { padding: 32px; }
    .amount-box { background: linear-gradient(135deg, #ede9fe, #e0e7ff); border-radius: 12px; padding: 20px; text-align: center; margin: 24px 0; }
    .amount-box p { color: #6b7280; font-size: 13px; margin-bottom: 4px; }
    .amount-box h2 { font-size: 32px; font-weight: 800; color: #7c3aed; margin: 0; }
    .detail-row { display: flex; justify-content: space-between; padding: 10px 0; border-bottom: 1px solid #f3f4f6; font-size: 14px; }
    .detail-row:last-child { border: none; }
    .detail-row span:first-child { color: #6b7280; }
    .detail-row span:last-child { font-weight: 600; color: #111; }
    .btn { display: block; background: linear-gradient(135deg, #7c3aed, #4f46e5); color: white; padding: 14px 28px;
      border-radius: 10px; text-decoration: none; font-weight: 700; text-align: center; margin: 24px 0; font-size: 15px; }
    .footer { background: #f9fafb; padding: 16px 32px; text-align: center; font-size: 12px; color: #9ca3af; }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <h1>InvoiceAI</h1>
      <p>You have received a new invoice from ${business_name || 'our business'}</p>
    </div>
    <div class="body">
      <p style="color:#374151; font-size:15px;">Dear <strong>${customer_name}</strong>,</p>
      <p style="color:#6b7280; font-size:14px; margin-top:8px;">Please find your invoice details below. Kindly make the payment before the due date.</p>

      <div class="amount-box">
        <p>Total Amount Due</p>
        <h2>${toINR(total_amount)}</h2>
      </div>

      <div class="detail-row">
        <span>Invoice Number</span>
        <span>${invoice_number}</span>
      </div>
      <div class="detail-row">
        <span>Due Date</span>
        <span>${dueDateFormatted}</span>
      </div>
      <div class="detail-row">
        <span>From</span>
        <span>${business_name || 'InvoiceAI Business'}</span>
      </div>

      <p style="color:#6b7280; font-size:13px; margin-top:24px;">If you have any questions about this invoice, please don't hesitate to reach out.</p>
    </div>
    <div class="footer">
      <p>Powered by InvoiceAI &bull; Smart Finance for Modern Businesses</p>
    </div>
  </div>
</body>
</html>`;

  await transporter.sendMail({
    from: process.env.EMAIL_FROM || `InvoiceAI <${process.env.SMTP_USER}>`,
    to: customer_email,
    subject: `Invoice ${invoice_number} from ${business_name || 'InvoiceAI'} — Due ${dueDateFormatted}`,
    html,
  });
};

// Send payment reminder
const sendPaymentReminder = async ({ customer_email, customer_name, invoice_number, amount_due, due_date, business_name }) => {
  const daysOverdue = Math.floor((new Date() - new Date(due_date)) / (1000 * 60 * 60 * 24));
  const subject = daysOverdue > 0
    ? `⚠️ Payment Overdue: Invoice ${invoice_number}`
    : `Friendly Reminder: Invoice ${invoice_number} Due Soon`;

  await transporter.sendMail({
    from: process.env.EMAIL_FROM || `InvoiceAI <${process.env.SMTP_USER}>`,
    to: customer_email,
    subject,
    html: `<p>Dear ${customer_name},</p>
           <p>This is a reminder that invoice <strong>${invoice_number}</strong> for 
           <strong>${toINR(amount_due)}</strong> is ${daysOverdue > 0 ? `${daysOverdue} day(s) overdue` : 'due soon'}.</p>
           <p>Please arrange payment at your earliest convenience.</p>
           <p>Thank you,<br/>${business_name || 'InvoiceAI'}</p>`,
  });
};

module.exports = { sendInvoiceEmail, sendPaymentReminder };
