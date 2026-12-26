const express = require('express');
const multer = require('multer');
const { authenticate } = require('../middleware/auth');
const {
  parseInvoice,
  extractImage,
  transcribeVoice,
  getInsights,
  chat,
} = require('../controllers/ai.controller');

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
});

// All AI endpoints require authentication
router.use(authenticate);

router.post('/parse-invoice', parseInvoice);
router.post('/extract-image', upload.single('image'), extractImage);
router.post('/transcribe-voice', upload.single('audio'), transcribeVoice);
router.get('/insights', getInsights);
router.post('/chat', chat);

module.exports = router;
