require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const path = require('path');

const authRoutes     = require('./routes/auth.routes');
const customerRoutes = require('./routes/customer.routes');
const productRoutes  = require('./routes/product.routes');
const invoiceRoutes  = require('./routes/invoice.routes');
const paymentRoutes  = require('./routes/payment.routes');
const dashboardRoutes = require('./routes/dashboard.routes');
const aiRoutes        = require('./routes/ai.routes');
const paymentLinkRoutes = require('./routes/paymentLink.routes');
const webhookRoutes = require('./routes/webhook.routes');
const reportsRoutes = require('./routes/reports.routes');
const recurringRoutes = require('./routes/recurring.routes');
const { errorHandler } = require('./middleware/errorHandler');

const app = express();
const PORT = process.env.PORT || 5000;

// ─── Security Middleware ──────────────────────────────────────
app.use(helmet());
const allowedOrigins = [
  process.env.CLIENT_URL,
  'http://localhost:3000',
  'http://localhost:5173',
].filter(Boolean);

app.use(cors({
  origin: (origin, callback) => {
    // allow requests with no origin (like mobile apps, curl) or allowed origins
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(null, true); // permissive for local dev
  },
  credentials: true,
}));

// ─── Rate Limiting ─────────────────────────────────────────────
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100,
  message: { success: false, message: 'Too many requests, please try again later.' },
});
app.use('/api/', limiter);

// ─── Body Parsing ─────────────────────────────────────────────
app.use(express.json({
  limit: '10mb',
  // Razorpay signatures are computed over the exact raw webhook bytes.
  verify: (req, res, buffer) => {
    if (req.originalUrl.split('?')[0] === '/api/webhooks/razorpay') {
      req.rawBody = Buffer.from(buffer);
    }
  },
}));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ─── Logging ──────────────────────────────────────────────────
if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

// ─── Static files (generated PDFs) ────────────────────────────
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use('/generated-pdf', express.static(path.join(__dirname, 'generated-pdf')));

// ─── API Routes ────────────────────────────────────────────────
app.use('/api/auth',      authRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/products',  productRoutes);
app.use('/api/invoices',  invoiceRoutes);
app.use('/api/payments',  paymentRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/ai',         aiRoutes);
app.use('/api', paymentLinkRoutes);
app.use('/api/webhooks', webhookRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/recurring', recurringRoutes);

// ─── Root & Health Check ───────────────────────────────────────
app.get('/favicon.ico', (req, res) => res.status(204).end());

app.get('/', (req, res) => {
  res.json({
    success: true,
    name: 'InvoiceAI API Server',
    version: '1.0.0',
    status: 'online',
    health: '/api/health',
    clientUrl: process.env.CLIENT_URL || 'http://localhost:3000',
  });
});

app.get('/api/health', (req, res) => {
  res.json({ success: true, message: 'InvoiceAI API is running', timestamp: new Date() });
});

// ─── 404 ───────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ success: false, message: 'Route not found' });
});

// ─── Global Error Handler ──────────────────────────────────────
app.use(errorHandler);

// ─── Start Server ──────────────────────────────────────────────
if (require.main === module) {
  const { startRecurringScheduler } = require('./services/recurring-invoice.service');
  const { startPaymentReminderScheduler } = require('./services/payment-reminder-scheduler.service');
  startRecurringScheduler();
  startPaymentReminderScheduler();
  app.listen(PORT, () => {
    console.log(`\n🚀 InvoiceAI Backend running on http://localhost:${PORT}`);
    console.log(`📦 Environment: ${process.env.NODE_ENV || 'development'}\n`);
  });
}

module.exports = app;
