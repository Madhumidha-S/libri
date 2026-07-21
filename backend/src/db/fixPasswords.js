require('dotenv').config();
const bcrypt = require('bcryptjs');
const pool = require('../config/db');

async function fix() {
  const hash = await bcrypt.hash('password123', 12);
  console.log('Generated hash:', hash);

  const result = await pool.query(
    `UPDATE users SET password_hash = $1 WHERE role = 'student'`,
    [hash]
  );

  console.log(`Updated ${result.rowCount} student passwords to "password123"`);
  await pool.end();
}

fix().catch(console.error);