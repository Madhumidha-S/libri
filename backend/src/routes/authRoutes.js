const express = require('express');
const rateLimit = require('express-rate-limit');
// const { signup, login, me } = require('../controllers/authController');
const {
  signup,
  login,
  refresh,
  logout,
  me,
} = require("../controllers/authController");
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 min
  max: 20,                   // 20 attempts per window
  message: { error: 'Too many attempts, try again later' },
});

router.post('/signup', authLimiter, signup);
router.post('/login', authLimiter, login);
router.post('/refresh', refresh);
router.post('/logout', logout);
router.get('/me', requireAuth, me);

module.exports = router;