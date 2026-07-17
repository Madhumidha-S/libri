require('dotenv').config();
const bcrypt = require('bcryptjs');
const pool = require('../config/db');

async function seedAdmin() {
  const email = process.env.ADMIN_EMAIL.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const name = process.env.ADMIN_NAME || 'Librarian';

  if (!email || !password) {
    console.error('Set ADMIN_EMAIL and ADMIN_PASSWORD in .env');
    process.exit(1);
  }

  const hash = await bcrypt.hash(password, 12);

  const existing = await pool.query('SELECT id FROM users WHERE email = $1', [email]);

  if (existing.rows.length) {
    await pool.query(
      `UPDATE users SET password_hash = $1, name = $2, role = 'librarian', is_active = true WHERE email = $3`,
      [hash, name, email]
    );
    console.log(`Admin updated: ${email}`);
  } else {
    await pool.query(
      `INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, 'librarian')`,
      [name, email, hash]
    );
    console.log(`Admin created: ${email}`);
  }

  await pool.end();
}

seedAdmin().catch((err) => {
  console.error(err);
  process.exit(1);
});