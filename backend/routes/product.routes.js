const express = require('express');
const { body } = require('express-validator');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const {
  getProducts, getProduct, createProduct, createBulkProducts,
  updateProduct, deleteProduct, getCategories,
} = require('../controllers/product.controller');

router.use(authenticate);

router.get('/categories', getCategories);
router.get('/',           getProducts);
router.get('/:id',        getProduct);

router.post('/bulk', createBulkProducts);

router.post('/', [
  body('name').trim().notEmpty().withMessage('Product name required'),
  body('price').isNumeric().withMessage('Valid price required'),
  body('gst_rate').optional().isNumeric(),
  body('unit').optional().trim(),
], validate, createProduct);

router.patch('/:id', [
  body('name').optional().trim().notEmpty(),
  body('price').optional().isNumeric(),
  body('gst_rate').optional().isNumeric(),
], validate, updateProduct);

router.delete('/:id', deleteProduct);

module.exports = router;
