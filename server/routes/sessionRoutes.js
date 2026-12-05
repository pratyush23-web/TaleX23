const express = require('express');
const {
  scheduleSession,
  getSessions,
  getUpcomingSessions,
  getPastSessions,
  updateSession,
  confirmSession,
  completeSession,
  cancelSession,
} = require('../controllers/sessionController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);

router.post('/', scheduleSession);
router.get('/', getSessions);
router.get('/upcoming', getUpcomingSessions);
router.get('/past', getPastSessions);
router.patch('/:id', updateSession);
router.patch('/:id/confirm', confirmSession);
router.patch('/:id/complete', completeSession);
router.patch('/:id/cancel', cancelSession);

module.exports = router;
