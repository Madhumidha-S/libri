const bcrypt = require("bcryptjs");
const pool = require("../config/db");
// const { signToken } = require('../utils/jwt');
const crypto = require("crypto");

const {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} = require("../utils/jwt");

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function refreshCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  };
}

async function saveRefreshToken(userId, refreshToken) {
  const tokenHash = hashToken(refreshToken);

  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  await pool.query(
    `INSERT INTO refresh_tokens
    (user_id, token_hash, expires_at)
    VALUES ($1,$2,$3)`,
    [userId, tokenHash, expiresAt],
  );
}

async function deleteRefreshToken(refreshToken) {
  const tokenHash = hashToken(refreshToken);

  await pool.query(
    `DELETE FROM refresh_tokens
     WHERE token_hash = $1`,
    [tokenHash],
  );
}

async function signup(req, res, next) {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res
        .status(400)
        .json({ error: "name, email and password are required" });
    }
    if (password.length < 8) {
      return res
        .status(400)
        .json({ error: "Password must be at least 8 characters" });
    }

    const cleanEmail = email.trim().toLowerCase();

    // Block the reserved admin email from self-registering
    if (cleanEmail === process.env.ADMIN_EMAIL.trim().toLowerCase()) {
      return res.status(403).json({ error: "This email is reserved" });
    }

    const exists = await pool.query("SELECT id FROM users WHERE email = $1", [
      cleanEmail,
    ]);
    if (exists.rows.length) {
      return res.status(409).json({ error: "Email already registered" });
    }

    const hash = await bcrypt.hash(password, 12);

    // Role is HARDCODED to 'student' — never from req.body
    const { rows } = await pool.query(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, $2, $3, 'student') RETURNING id, name, email, role`,
      [name.trim(), cleanEmail, hash],
    );

    const user = rows[0];
    // const token = signToken({ id: user.id, role: user.role });
    // res.status(201).json({ token, user });

    const accessToken = signAccessToken({
      id: user.id,
      role: user.role,
    });

    const refreshToken = signRefreshToken({
      id: user.id,
    });

    await saveRefreshToken(user.id, refreshToken);

    res.cookie("refreshToken", refreshToken, refreshCookieOptions());

    res.status(201).json({
      accessToken,
      user,
    });
  } catch (err) {
    next(err);
  }
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: "email and password are required" });
    }

    const cleanEmail = email.trim().toLowerCase();

    const { rows } = await pool.query(
      "SELECT id, name, email, password_hash, role, is_active FROM users WHERE email = $1",
      [cleanEmail],
    );
    const user = rows[0];

    // Same error whether email missing or password wrong — no info leak
    if (!user) return res.status(401).json({ error: "Invalid credentials" });
    if (!user.is_active)
      return res.status(403).json({ error: "Account deactivated" });

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) return res.status(401).json({ error: "Invalid credentials" });

    // const token = signToken({ id: user.id, role: user.role });
    // res.json({
    //   token,
    //   user: {
    //     id: user.id,
    //     name: user.name,
    //     email: user.email,
    //     role: user.role,
    //   },
    // });

    const accessToken = signAccessToken({
      id: user.id,
      role: user.role,
    });

    const refreshToken = signRefreshToken({
      id: user.id,
    });

    await saveRefreshToken(user.id, refreshToken);

    res.cookie("refreshToken", refreshToken, refreshCookieOptions());

    res.json({
      accessToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function refresh(req, res, next) { 
  try {
    const refreshToken = req.cookies.refreshToken;

    if (!refreshToken) {
      return res.status(401).json({ error: "Refresh token missing" });
    }

    let decoded;

    try {
      decoded = verifyRefreshToken(refreshToken);
    } catch {
      return res.status(401).json({ error: "Invalid refresh token" });
    }

    const tokenHash = hashToken(refreshToken);

    const { rows } = await pool.query(
      `SELECT * FROM refresh_tokens
       WHERE token_hash = $1
       AND revoked = FALSE
       AND expires_at > NOW()`,
      [tokenHash]
    );

    if (!rows.length) {
      return res.status(401).json({ error: "Refresh token expired" });
    }

    const { rows: users } = await pool.query(
      `SELECT id, role, is_active
       FROM users
       WHERE id = $1`,
      [decoded.id]
    );

    const user = users[0];

    if (!user || !user.is_active) {
      return res.status(401).json({ error: "User not found" });
    }

    // 🔥 Rotate refresh token
    await deleteRefreshToken(refreshToken);

    const newAccessToken = signAccessToken({
      id: user.id,
      role: user.role,
    });

    const newRefreshToken = signRefreshToken({
      id: user.id,
    });

    await saveRefreshToken(
      user.id,
      newRefreshToken
    );

    res.cookie(
      "refreshToken",
      newRefreshToken,
      refreshCookieOptions()
    );

    res.json({
      accessToken: newAccessToken,
    });

  } catch (err) {
    next(err);
  }
}

async function logout(req, res, next) {
  try {

    const refreshToken = req.cookies.refreshToken;

    if (refreshToken) {
      await deleteRefreshToken(refreshToken);
    }

    res.clearCookie("refreshToken");

    res.json({
      message: "Logged out successfully",
    });

  } catch (err) {
    next(err);
  }
}

async function me(req, res) {
  res.json({ user: req.user });
}

// module.exports = { signup, login, me };
module.exports = {
  signup,
  login,
  refresh,
  logout,
  me,
};
