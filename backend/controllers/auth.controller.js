const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { OAuth2Client } = require('google-auth-library');
const pool = require('../config/db');
const { asyncHandler } = require('../middleware/errorHandler');

const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

// ─── Helpers ─────────────────────────────────────────────────
const generateTokens = (userId) => {
  const accessToken = jwt.sign(
    { id: userId },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
  const refreshToken = jwt.sign(
    { id: userId },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '30d' }
  );
  return { accessToken, refreshToken };
};

// ─── REGISTER ─────────────────────────────────────────────────
const register = asyncHandler(async (req, res) => {
  const { name, email, password, business_name } = req.body;

  const [existing] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
  if (existing.length) {
    return res.status(409).json({ success: false, message: 'Email already registered' });
  }

  const password_hash = await bcrypt.hash(password, 12);
  const [result] = await pool.query(
    'INSERT INTO users (name, email, password_hash, business_name) VALUES (?, ?, ?, ?)',
    [name, email, password_hash, business_name || null]
  );

  const { accessToken, refreshToken } = generateTokens(result.insertId);

  // Save refresh token
  await pool.query('UPDATE users SET refresh_token = ? WHERE id = ?', [refreshToken, result.insertId]);

  res.status(201).json({
    success: true,
    message: 'Account created successfully',
    data: {
      user: { id: result.insertId, name, email, business_name: business_name || null },
      accessToken,
      refreshToken,
    },
  });
});

// ─── LOGIN ────────────────────────────────────────────────────
const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const [rows] = await pool.query('SELECT * FROM users WHERE email = ?', [email]);
  if (!rows.length) {
    return res.status(401).json({ success: false, message: 'Invalid email or password' });
  }

  const user = rows[0];
  if (!user.password_hash) {
    return res.status(401).json({ success: false, message: 'Please login with Google' });
  }

  const isMatch = await bcrypt.compare(password, user.password_hash);
  if (!isMatch) {
    return res.status(401).json({ success: false, message: 'Invalid email or password' });
  }

  const { accessToken, refreshToken } = generateTokens(user.id);
  await pool.query('UPDATE users SET refresh_token = ? WHERE id = ?', [refreshToken, user.id]);

  res.json({
    success: true,
    message: 'Login successful',
    data: {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        business_name: user.business_name,
        avatar_url: user.avatar_url,
        gstin: user.gstin,
      },
      accessToken,
      refreshToken,
    },
  });
});

// ─── GOOGLE OAUTH ─────────────────────────────────────────────
const googleAuth = asyncHandler(async (req, res) => {
  const { id_token } = req.body;

  const ticket = await googleClient.verifyIdToken({
    idToken: id_token,
    audience: process.env.GOOGLE_CLIENT_ID,
  });

  const payload = ticket.getPayload();
  const { sub: google_id, email, name, picture } = payload;

  let [rows] = await pool.query('SELECT * FROM users WHERE google_id = ? OR email = ?', [google_id, email]);

  let userId;
  if (rows.length) {
    userId = rows[0].id;
    // Update google_id if linked via email
    await pool.query(
      'UPDATE users SET google_id = ?, avatar_url = ?, name = ? WHERE id = ?',
      [google_id, picture, name, userId]
    );
  } else {
    const [result] = await pool.query(
      'INSERT INTO users (name, email, google_id, avatar_url, is_verified) VALUES (?, ?, ?, ?, 1)',
      [name, email, google_id, picture]
    );
    userId = result.insertId;
  }

  const { accessToken, refreshToken } = generateTokens(userId);
  await pool.query('UPDATE users SET refresh_token = ? WHERE id = ?', [refreshToken, userId]);

  const [user] = await pool.query(
    'SELECT id, name, email, business_name, avatar_url, gstin FROM users WHERE id = ?',
    [userId]
  );

  res.json({
    success: true,
    message: 'Google login successful',
    data: { user: user[0], accessToken, refreshToken },
  });
});

// ─── REFRESH TOKEN ────────────────────────────────────────────
const refreshToken = asyncHandler(async (req, res) => {
  const { refreshToken: token } = req.body;
  if (!token) return res.status(401).json({ success: false, message: 'Refresh token required' });

  const decoded = jwt.verify(token, process.env.JWT_REFRESH_SECRET);
  const [rows] = await pool.query(
    'SELECT id FROM users WHERE id = ? AND refresh_token = ?',
    [decoded.id, token]
  );

  if (!rows.length) {
    return res.status(401).json({ success: false, message: 'Invalid refresh token' });
  }

  const { accessToken, refreshToken: newRefresh } = generateTokens(decoded.id);
  await pool.query('UPDATE users SET refresh_token = ? WHERE id = ?', [newRefresh, decoded.id]);

  res.json({ success: true, data: { accessToken, refreshToken: newRefresh } });
});

// ─── GET ME ───────────────────────────────────────────────────
const getMe = asyncHandler(async (req, res) => {
  res.json({ success: true, data: { user: req.user } });
});

// ─── UPDATE PROFILE ───────────────────────────────────────────
const updateProfile = asyncHandler(async (req, res) => {
  const { name, business_name, gstin, address, phone, bank_name, account_no, ifsc, upi_id } = req.body;
  await pool.query(
    `UPDATE users 
     SET name=?, business_name=?, gstin=?, address=?, phone=?, bank_name=?, account_no=?, ifsc=?, upi_id=? 
     WHERE id=?`,
    [name, business_name, gstin, address, phone, bank_name || null, account_no || null, ifsc || null, upi_id || null, req.user.id]
  );
  res.json({ success: true, message: 'Profile updated successfully' });
});

// ─── LOGOUT ───────────────────────────────────────────────────
const logout = asyncHandler(async (req, res) => {
  await pool.query('UPDATE users SET refresh_token = NULL WHERE id = ?', [req.user.id]);
  res.json({ success: true, message: 'Logged out successfully' });
});

module.exports = { register, login, googleAuth, refreshToken, getMe, updateProfile, logout };
