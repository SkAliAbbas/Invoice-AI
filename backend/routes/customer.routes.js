const express = require('express');
const { body } = require('express-validator');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const {
  getCustomers, getCustomer, createCustomer, updateCustomer, deleteCustomer,
} = require('../controllers/customer.controller');

router.use(authenticate);

router.get('/',     getCustomers);
router.get('/:id',  getCustomer);

router.post('/', [
  body('name').trim().notEmpty().withMessage('Customer name required'),
  body('email').optional().isEmail().withMessage('Valid email required'),
  body('phone').optional().isMobilePhone(),
], validate, createCustomer);

router.patch('/:id', [
  body('name').optional().trim().notEmpty(),
  body('email').optional().isEmail(),
], validate, updateCustomer);

router.delete('/:id', deleteCustomer);

module.exports = router;
