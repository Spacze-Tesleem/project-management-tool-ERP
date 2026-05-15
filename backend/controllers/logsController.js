// backend/controllers/logsController.js
const ActivityLog = require('../model/ActivityLog');

// GET /api/logs — admin only
exports.getLogs = async (req, res) => {
  try {
    const {
      page = '1',
      limit = '20',
      action,
      status,
      userId,
      search,
    } = req.query;

    const result = await ActivityLog.list({
      page: Math.max(1, parseInt(page, 10)),
      limit: Math.min(100, Math.max(1, parseInt(limit, 10))),
      action,
      status,
      userId,
      search,
    });

    res.status(200).json({ success: true, ...result });
  } catch (error) {
    console.error('getLogs error:', error);
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
};
