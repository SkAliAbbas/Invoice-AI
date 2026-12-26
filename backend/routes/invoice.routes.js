const express = require('express');
const { body } = require('express-validator');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const {
  getInvoices, getInvoice, createInvoice, updateInvoice,
  updateStatus, sendEmail, sendReminder, generatePDF, deleteInvoice,
} = require('../controllers/invoice.controller');

router.use(authenticate);

router.get('/',          getInvoices);
router.get('/:id',       getInvoice);

router.post('/', [
  body('customer_id').isInt().withMessage('Valid customer required'),
  body('invoice_date').isDate().withMessage('Valid invoice date required'),
  body('due_date').isDate().withMessage('Valid due date required'),
  body('items').isArray({ min: 1 }).withMessage('At least one item required'),
  body('items.*.name').notEmpty().withMessage('Item name required'),
  body('items.*.unit_price').isNumeric().withMessage('Valid unit price required'),
  body('items.*.quantity').isNumeric().withMessage('Valid quantity required'),
], validate, createInvoice);

router.patch('/:id',         updateInvoice);
router.patch('/:id/status',  [body('status').notEmpty()], validate, updateStatus);
router.post('/:id/send-email', sendEmail);
router.post('/:id/send-reminder', sendReminder);
router.post('/:id/generate-pdf', generatePDF);
router.delete('/:id',        deleteInvoice);

module.exports = router;
