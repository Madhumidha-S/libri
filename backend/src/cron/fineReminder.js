const cron = require('node-cron');
const pool = require('../config/db');
const { sendFineEmail } = require('../utils/mailer');

const FINE_PER_DAY = +process.env.FINE_PER_DAY || 5;

async function runFineReminder() {
  console.log(`[CRON] Fine reminder started — ${new Date().toISOString()}`);

  try {
    // Find all active borrows past due date
    const { rows } = await pool.query(
      `SELECT br.id AS borrow_id, br.due_date,
              GREATEST(0, CEIL(EXTRACT(EPOCH FROM (NOW() - br.due_date)) / 86400)) AS days_overdue,
              GREATEST(0, CEIL(EXTRACT(EPOCH FROM (NOW() - br.due_date)) / 86400)) * $1 AS fine,
              b.title,
              u.id AS user_id, u.name, u.email
       FROM borrows br
       JOIN users u ON u.id = br.user_id
       JOIN books b ON b.id = br.book_id
       WHERE br.status IN ('borrowed', 'overdue')
         AND br.due_date < NOW()`,
      [FINE_PER_DAY]
    );

    if (!rows.length) {
      console.log('[CRON] No overdue borrows found');
      return;
    }

    // Group by student — one email per student
    const grouped = new Map();
    for (const row of rows) {
      if (!grouped.has(row.user_id)) {
        grouped.set(row.user_id, {
          name: row.name,
          email: row.email,
          items: [],
          totalFine: 0,
          borrowIds: [],
        });
      }
      const entry = grouped.get(row.user_id);
      entry.items.push(row);
      entry.totalFine += Number(row.fine);
      entry.borrowIds.push(row.borrow_id);
    }

    let sent = 0;
    for (const [, entry] of grouped) {
      try {
        await sendFineEmail({
          to: entry.email,
          name: entry.name,
          items: entry.items,
          totalFine: entry.totalFine,
        });

        // Update fine_amount in DB and flip status to overdue
        for (const item of entry.items) {
          await pool.query(
            `UPDATE borrows SET fine_amount = $1, status = 'overdue' WHERE id = $2`,
            [item.fine, item.borrow_id]
          );
        }

        sent++;
        console.log(`[CRON] Emailed ${entry.email} — ₹${entry.totalFine}`);
      } catch (mailErr) {
        console.error(`[CRON] Failed to email ${entry.email}:`, mailErr.message);
      }
    }

    console.log(`[CRON] Done — emailed ${sent} student(s)`);
  } catch (err) {
    console.error('[CRON] Job failed:', err);
  }
}

function startFineCron() {
  const schedule = process.env.FINE_CRON || '0 8 * * *';
  cron.schedule(schedule, runFineReminder, {
    timezone: process.env.TZ || 'Asia/Kolkata',
  });
  console.log(`[CRON] Fine reminder scheduled: "${schedule}"`);
}

module.exports = { startFineCron, runFineReminder };