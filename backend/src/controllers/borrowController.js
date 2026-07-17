const pool = require('../config/db');

const FINE_PER_DAY = +process.env.FINE_PER_DAY || 5;
const BORROW_DAYS = +process.env.BORROW_DAYS || 14;

// POST /api/borrow/:bookId — student borrows a book
async function borrowBook(req, res, next) {
  const client = await pool.connect();
  try {
    const bookId = req.params.bookId;
    await client.query('BEGIN');

    // Lock the book row so no race condition on available_quantity
    const bookRes = await client.query(
      'SELECT * FROM books WHERE id = $1 FOR UPDATE',
      [bookId]
    );
    const book = bookRes.rows[0];

    if (!book) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Book not found' });
    }
    if (book.available_quantity < 1) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'No copies available' });
    }

    // Prevent same student borrowing same book twice
    const dup = await client.query(
      `SELECT id FROM borrows
       WHERE user_id = $1 AND book_id = $2 AND status IN ('borrowed','overdue')`,
      [req.user.id, bookId]
    );
    if (dup.rows.length) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'You already have this book on loan' });
    }

    const dueDate = new Date(Date.now() + BORROW_DAYS * 86400000);

    const record = await client.query(
      `INSERT INTO borrows (user_id, book_id, due_date)
       VALUES ($1, $2, $3) RETURNING *`,
      [req.user.id, bookId, dueDate]
    );

    await client.query(
      'UPDATE books SET available_quantity = available_quantity - 1 WHERE id = $1',
      [bookId]
    );

    await client.query('COMMIT');
    res.status(201).json({ borrow: record.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
}

// POST /api/borrow/:id/return — student returns own book, librarian can return any
async function returnBook(req, res, next) {
  const client = await pool.connect();
  try {
    const borrowId = req.params.id;
    await client.query('BEGIN');

    const recRes = await client.query(
      'SELECT * FROM borrows WHERE id = $1 FOR UPDATE',
      [borrowId]
    );
    const record = recRes.rows[0];

    if (!record) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Borrow record not found' });
    }

    // Students can only return their own
    if (req.user.role === 'student' && record.user_id !== req.user.id) {
      await client.query('ROLLBACK');
      return res.status(403).json({ error: 'You can only return your own books' });
    }

    if (record.status === 'returned') {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Already returned' });
    }

    // Calculate fine at return time
    const now = new Date();
    const due = new Date(record.due_date);
    let fine = 0;
    if (now > due) {
      const daysLate = Math.ceil((now - due) / 86400000);
      fine = daysLate * FINE_PER_DAY;
    }

    const updated = await client.query(
      `UPDATE borrows
       SET status = 'returned', return_date = NOW(), fine_amount = $1
       WHERE id = $2 RETURNING *`,
      [fine, borrowId]
    );

    await client.query(
      'UPDATE books SET available_quantity = available_quantity + 1 WHERE id = $1',
      [record.book_id]
    );

    await client.query('COMMIT');
    res.json({ borrow: updated.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
}

// GET /api/borrow/my — student's own borrow dashboard
async function myBorrows(req, res, next) {
  try {
    const { rows } = await pool.query(
      `SELECT br.*, b.title, b.author, b.category,
              CASE WHEN br.status <> 'returned' AND br.due_date < NOW()
                   THEN GREATEST(0, CEIL(EXTRACT(EPOCH FROM (NOW() - br.due_date)) / 86400))
                   ELSE 0 END AS days_overdue,
              CASE WHEN br.status <> 'returned' AND br.due_date < NOW()
                   THEN GREATEST(0, CEIL(EXTRACT(EPOCH FROM (NOW() - br.due_date)) / 86400)) * $2
                   ELSE br.fine_amount END AS live_fine
       FROM borrows br
       JOIN books b ON b.id = br.book_id
       WHERE br.user_id = $1
       ORDER BY br.borrow_date DESC`,
      [req.user.id, FINE_PER_DAY]
    );

    const borrowed = rows.filter((r) => r.status !== 'returned');
    const returned = rows.filter((r) => r.status === 'returned');
    const totalFine = rows.reduce((sum, r) => sum + Number(r.live_fine), 0);

    res.json({ borrowed, returned, totalFine });
  } catch (err) {
    next(err);
  }
}

module.exports = { borrowBook, returnBook, myBorrows };