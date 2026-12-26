const express = require('express');
const { body } = require('express-validator');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const {
  getRecurringInvoices, createRecurringInvoice, updateRecurringInvoice, deleteRecurringInvoice,
} = require('../controllers/recurring.controller');

router.use(authenticate);
router.get('/', getRecurringInvoices);
router.post('/', [
  body('customer_id').isInt({ min: 1 }).withMessage('Valid customer required'),
  body('items').isArray({ min: 1 }).withMessage('At least one invoice item required'),
  body('frequency').isIn(['weekly', 'monthly', 'quarterly']).withMessage('Choose a valid frequency'),
  body('next_date').isISO8601({ strict: true }).withMessage('Valid next invoice date required'),
], validate, createRecurringInvoice);
router.patch('/:id', updateRecurringInvoice);
router.delete('/:id', deleteRecurringInvoice);

module.exports = router;
