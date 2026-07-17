const pool = require('../config/db');

// GET /api/books — anyone authenticated can browse
async function listBooks(req, res, next) {
  try {
    const { search, category } = req.query;
    const conditions = [];
    const params = [];

    if (search) {
      params.push(`%${search}%`);
      conditions.push(
        `(title ILIKE $${params.length} OR author ILIKE $${params.length})`
      );
    }
    if (category) {
      params.push(category);
      conditions.push(`category = $${params.length}`);
    }

    const where = conditions.length
      ? `WHERE ${conditions.join(' AND ')}`
      : '';

    const { rows } = await pool.query(
      `SELECT * FROM books ${where} ORDER BY title ASC`,
      params
    );
    res.json({ books: rows });
  } catch (err) {
    next(err);
  }
}

// GET /api/books/:id
async function getBook(req, res, next) {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM books WHERE id = $1',
      [req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Book not found' });
    res.json({ book: rows[0] });
  } catch (err) {
    next(err);
  }
}

// POST /api/books — librarian only
async function createBook(req, res, next) {
  try {
    const { title, author, published_year, category, total_quantity } = req.body;

    if (!title || !author) {
      return res.status(400).json({ error: 'title and author are required' });
    }

    const qty = Number(total_quantity) || 1;

    const { rows } = await pool.query(
      `INSERT INTO books (title, author, published_year, category, total_quantity, available_quantity)
       VALUES ($1, $2, $3, $4, $5, $5) RETURNING *`,
      [title, author, published_year || null, category || null, qty]
    );
    res.status(201).json({ book: rows[0] });
  } catch (err) {
    next(err);
  }
}

// PUT /api/books/:id — librarian only
async function updateBook(req, res, next) {
  try {
    const { title, author, published_year, category, total_quantity } = req.body;

    const existing = await pool.query('SELECT * FROM books WHERE id = $1', [req.params.id]);
    const book = existing.rows[0];
    if (!book) return res.status(404).json({ error: 'Book not found' });

    // If total_quantity changes, adjust available proportionally
    let newAvailable = book.available_quantity;
    if (total_quantity !== undefined) {
      const delta = Number(total_quantity) - book.total_quantity;
      newAvailable = book.available_quantity + delta;
      if (newAvailable < 0) {
        return res.status(400).json({
          error: 'Cannot reduce below currently loaned out copies',
        });
      }
    }

    const { rows } = await pool.query(
      `UPDATE books SET
         title = COALESCE($1, title),
         author = COALESCE($2, author),
         published_year = COALESCE($3, published_year),
         category = COALESCE($4, category),
         total_quantity = COALESCE($5, total_quantity),
         available_quantity = $6
       WHERE id = $7 RETURNING *`,
      [
        title || null,
        author || null,
        published_year || null,
        category || null,
        total_quantity || null,
        newAvailable,
        req.params.id,
      ]
    );
    res.json({ book: rows[0] });
  } catch (err) {
    next(err);
  }
}

// DELETE /api/books/:id — librarian only
async function deleteBook(req, res, next) {
  try {
    // Block deletion if any copy is currently on loan
    const activeLoans = await pool.query(
      `SELECT COUNT(*) FROM borrows
       WHERE book_id = $1 AND status IN ('borrowed','overdue')`,
      [req.params.id]
    );
    if (+activeLoans.rows[0].count > 0) {
      return res.status(400).json({ error: 'Cannot delete — copies still on loan' });
    }

    const { rowCount } = await pool.query('DELETE FROM books WHERE id = $1', [req.params.id]);
    if (!rowCount) return res.status(404).json({ error: 'Book not found' });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

// GET /api/books/categories — distinct category list for filter dropdown
async function listCategories(req, res, next) {
  try {
    const { rows } = await pool.query(
      `SELECT DISTINCT category FROM books
       WHERE category IS NOT NULL ORDER BY category`
    );
    res.json({ categories: rows.map((r) => r.category) });
  } catch (err) {
    next(err);
  }
}

module.exports = { listBooks, getBook, createBook, updateBook, deleteBook, listCategories };