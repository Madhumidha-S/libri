const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth');
const {
  analytics, listRecords, listStudents, markFinePaid,
} = require('../controllers/adminController');

const router = express.Router();

// Every route here is librarian-only
router.use(requireAuth, requireRole('librarian'));

router.get('/analytics', analytics);
router.get('/records', listRecords);
router.get('/students', listStudents);
router.patch('/records/:id/mark-paid', markFinePaid);

module.exports = router;