/**
 * CareWise Authentication Routes
 * POST /auth/register  — create account
 * POST /auth/login     — get JWT
 * GET  /auth/me        — verify token + return user info
 */
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');
const { v4: uuidv4 } = require('uuid');
const userStore = require('../services/userStore');
const { verifyJWT } = require('../middleware/auth');

const router = express.Router();
const BCRYPT_ROUNDS = process.env.NODE_ENV === "test" ? 1 : 12;
const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret_change_me';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';

function signToken(userId) {
  return jwt.sign({ sub: userId }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

// ─── Register ────────────────────────────────────────────────────────────────
router.post('/register', [
  body('email').isEmail().normalizeEmail().withMessage('Valid email required'),
  body('password')
    .isLength({ min: 8 }).withMessage('Password must be at least 8 characters')
    .matches(/[A-Z]/).withMessage('Password must contain an uppercase letter')
    .matches(/[0-9]/).withMessage('Password must contain a number'),
  body('age').optional().isInt({ min: 0, max: 120 }),
  body('sex').optional().isIn(['M', 'F', 'male', 'female', 'other'])
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const { email, password, age, sex } = req.body;

  if (userStore.findByEmail(email)) {
    return res.status(409).json({ error: 'Email already registered' });
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const user = userStore.create({
    id: uuidv4(),
    email: email.toLowerCase(),
    passwordHash,
    createdAt: new Date().toISOString(),
    profile: { age: age || null, sex: sex || null }
  });

  const token = signToken(user.id);
  return res.status(201).json({
    token,
    user: { id: user.id, email: user.email, profile: user.profile }
  });
});

// ─── Login ───────────────────────────────────────────────────────────────────
router.post('/login', [
  body('email').isEmail().normalizeEmail(),
  body('password').notEmpty()
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const { email, password } = req.body;
  const user = userStore.findByEmail(email);

  if (!user) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  const token = signToken(user.id);
  return res.json({
    token,
    user: { id: user.id, email: user.email, profile: user.profile }
  });
});

// ─── Me ──────────────────────────────────────────────────────────────────────
router.get('/me', verifyJWT, (req, res) => {
  const user = userStore.findById(req.userId);
  if (!user) return res.status(404).json({ error: 'User not found' });
  return res.json({ id: user.id, email: user.email, profile: user.profile });
});

// ─── Update profile ──────────────────────────────────────────────────────────
router.patch('/profile', verifyJWT, [
  body('age').optional().isInt({ min: 0, max: 120 }),
  body('sex').optional().isIn(['M', 'F', 'male', 'female', 'other'])
], (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const updated = userStore.updateProfile(req.userId, req.body);
  if (!updated) return res.status(404).json({ error: 'User not found' });
  return res.json({ profile: updated.profile });
});

module.exports = router;
