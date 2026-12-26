const express = require('express');
const { authenticate } = require('../middleware/auth');
const { getPaymentLink, createInvoicePaymentLink } = require('../controllers/paymentLink.controller');

const router = express.Router();
router.get('/invoices/:id/payment-link', authenticate, getPaymentLink);
router.post('/invoices/:id/payment-link', authenticate, createInvoicePaymentLink);

module.exports = router;
