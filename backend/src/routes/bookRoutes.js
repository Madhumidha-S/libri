const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth');
const {
  listBooks, getBook, createBook, updateBook, deleteBook, listCategories,
} = require('../controllers/bookController');

const router = express.Router();

// Any authenticated user can browse
router.get('/', requireAuth, listBooks);
router.get('/categories', requireAuth, listCategories);
router.get('/:id', requireAuth, getBook);

// Only librarian can modify catalog
router.post('/', requireAuth, requireRole('librarian'), createBook);
router.put('/:id', requireAuth, requireRole('librarian'), updateBook);
router.delete('/:id', requireAuth, requireRole('librarian'), deleteBook);

module.exports = router;