const express = require('express');
const { body } = require('express-validator');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const {
  register, login, googleAuth, refreshToken, getMe, updateProfile, logout,
} = require('../controllers/auth.controller');

// POST /api/auth/register
router.post('/register', [
  body('name').trim().notEmpty().withMessage('Name is required'),
  body('email').isEmail().normalizeEmail().withMessage('Valid email required'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
], validate, register);

// POST /api/auth/login
router.post('/login', [
  body('email').isEmail().normalizeEmail(),
  body('password').notEmpty(),
], validate, login);

// POST /api/auth/google
router.post('/google', [
  body('id_token').notEmpty().withMessage('Google ID token required'),
], validate, googleAuth);

// POST /api/auth/refresh
router.post('/refresh', [
  body('refreshToken').notEmpty(),
], validate, refreshToken);

// GET /api/auth/me  (protected)
router.get('/me', authenticate, getMe);

// PATCH /api/auth/profile  (protected)
router.patch('/profile', authenticate, [
  body('name').optional().trim().notEmpty(),
  body('gstin').optional().isLength({ max: 20 }),
], validate, updateProfile);

// POST /api/auth/logout  (protected)
router.post('/logout', authenticate, logout);

module.exports = router;
