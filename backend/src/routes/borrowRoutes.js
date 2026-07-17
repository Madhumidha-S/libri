const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth');
const { borrowBook, returnBook, myBorrows } = require('../controllers/borrowController');

const router = express.Router();

// Student's own dashboard
router.get('/my', requireAuth, requireRole('student'), myBorrows);

// Student borrows a book
router.post('/:bookId', requireAuth, requireRole('student'), borrowBook);

// Return — student returns own, librarian can return any
router.post('/:id/return', requireAuth, requireRole('student', 'librarian'), returnBook);

module.exports = router;