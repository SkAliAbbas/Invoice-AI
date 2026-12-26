const express = require('express');
const { recordWebhook } = require('../controllers/paymentLink.controller');

const router = express.Router();
router.post('/razorpay', recordWebhook);

module.exports = router;
