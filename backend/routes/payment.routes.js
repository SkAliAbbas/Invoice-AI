const express = require('express');
const { body } = require('express-validator');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { recordPayment, getPayments, deletePayment } = require('../controllers/payment.controller');

router.use(authenticate);

router.get('/',     getPayments);
router.post('/', [
  body('invoice_id').isInt().withMessage('Valid invoice required'),
  body('amount').isFloat({ gt: 0 }).withMessage('Payment amount must be greater than zero'),
  body('payment_date').isDate().withMessage('Valid payment date required'),
  body('payment_method').optional().isIn(['cash','bank_transfer','upi','cheque','card','other']),
], validate, recordPayment);
router.delete('/:id', deletePayment);

module.exports = router;
