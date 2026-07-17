const pool = require('../config/db');

const FINE_PER_DAY = +process.env.FINE_PER_DAY || 5;

// GET /api/admin/analytics — top-level numbers
async function analytics(req, res, next) {
  try {
    const [bookStats, loanStats, fineStats, overdueStats] = await Promise.all([
      pool.query(
        `SELECT COUNT(*) AS total_titles,
                COALESCE(SUM(total_quantity), 0) AS total_copies,
                COALESCE(SUM(available_quantity), 0) AS available_copies
         FROM books`
      ),
      pool.query(
        `SELECT
           COUNT(*) FILTER (WHERE status <> 'returned') AS active,
           COUNT(*) FILTER (WHERE status = 'returned') AS completed,
           COUNT(*) AS total
         FROM borrows`
      ),
      pool.query(
        `SELECT
           COALESCE(SUM(fine_amount) FILTER (WHERE status = 'returned'), 0) AS from_returned,
           COALESCE(SUM(
             GREATEST(0, CEIL(EXTRACT(EPOCH FROM (NOW() - due_date)) / 86400)) * $1
           ) FILTER (WHERE status <> 'returned' AND due_date < NOW()), 0) AS from_active
         FROM borrows`,
        [FINE_PER_DAY]
      ),
      pool.query(
        `SELECT COUNT(*) AS count FROM borrows
         WHERE status <> 'returned' AND due_date < NOW()`
      ),
    ]);

    res.json({
      books: bookStats.rows[0],
      loans: loanStats.rows[0],
      fines: {
        total: +fineStats.rows[0].from_returned + +fineStats.rows[0].from_active,
        fromReturned: +fineStats.rows[0].from_returned,
        fromActive: +fineStats.rows[0].from_active,
      },
      overdueCount: +overdueStats.rows[0].count,
    });
  } catch (err) {
    next(err);
  }
}

// GET /api/admin/records — all borrow records with filters
async function listRecords(req, res, next) {
  try {
    const { status, userId, overdueOnly } = req.query;
    const conditions = [];
    const params = [FINE_PER_DAY];

    if (status) {
      params.push(status);
      conditions.push(`br.status = $${params.length}`);
    }
    if (userId) {
      params.push(userId);
      conditions.push(`br.user_id = $${params.length}`);
    }
    if (overdueOnly === 'true') {
      conditions.push(`br.status <> 'returned' AND br.due_date < NOW()`);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const { rows } = await pool.query(
      `SELECT br.*,
              u.name AS student_name, u.email AS student_email,
              b.title, b.author,
              CASE WHEN br.status <> 'returned' AND br.due_date < NOW()
                   THEN GREATEST(0, CEIL(EXTRACT(EPOCH FROM (NOW() - br.due_date)) / 86400))
                   ELSE 0 END AS days_overdue,
              CASE WHEN br.status <> 'returned' AND br.due_date < NOW()
                   THEN GREATEST(0, CEIL(EXTRACT(EPOCH FROM (NOW() - br.due_date)) / 86400)) * $1
                   ELSE br.fine_amount END AS live_fine
       FROM borrows br
       JOIN users u ON u.id = br.user_id
       JOIN books b ON b.id = br.book_id
       ${where}
       ORDER BY br.borrow_date DESC`,
      params
    );
    res.json({ records: rows });
  } catch (err) {
    next(err);
  }
}

// GET /api/admin/students — per-student summary
async function listStudents(req, res, next) {
  try {
    const { rows } = await pool.query(
      `SELECT u.id, u.name, u.email, u.created_at,
              COUNT(br.id) FILTER (WHERE br.status <> 'returned') AS active_loans,
              COUNT(br.id) AS total_loans,
              COALESCE(SUM(
                CASE WHEN br.status <> 'returned' AND br.due_date < NOW()
                     THEN GREATEST(0, CEIL(EXTRACT(EPOCH FROM (NOW() - br.due_date)) / 86400)) * $1
                     WHEN br.status = 'returned' THEN br.fine_amount
                     ELSE 0 END
              ), 0) AS total_fine
       FROM users u
       LEFT JOIN borrows br ON br.user_id = u.id
       WHERE u.role = 'student'
       GROUP BY u.id
       ORDER BY total_fine DESC, u.name`,
      [FINE_PER_DAY]
    );
    res.json({ students: rows });
  } catch (err) {
    next(err);
  }
}

// PATCH /api/admin/records/:id/mark-paid — librarian marks fine as settled
async function markFinePaid(req, res, next) {
  try {
    const { rows } = await pool.query(
      `UPDATE borrows SET fine_amount = 0 WHERE id = $1 RETURNING *`,
      [req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Record not found' });
    res.json({ borrow: rows[0] });
  } catch (err) {
    next(err);
  }
}

module.exports = { analytics, listRecords, listStudents, markFinePaid };