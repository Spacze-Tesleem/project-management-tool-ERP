// backend/routes/logsRoutes.js
const express = require('express');
const { getLogs } = require('../controllers/logsController');
const { protect, adminOnly } = require('../middleware/authMiddleware');

const router = express.Router();

// Admin-only: retrieve paginated activity logs
router.get('/', protect, adminOnly, getLogs);

module.exports = router;
