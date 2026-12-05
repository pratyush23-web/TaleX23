const express = require('express');
const {
  sendConnectionRequest,
  getReceivedRequests,
  getSentRequests,
  getAcceptedConnections,
  acceptConnectionRequest,
  rejectConnectionRequest,
  cancelSentRequest,
  removeConnection,
} = require('../controllers/connectionController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);

router.get('/', getAcceptedConnections);
router.get('/received', getReceivedRequests);
router.get('/sent', getSentRequests);
router.post('/request', sendConnectionRequest);
router.patch('/:id/accept', acceptConnectionRequest);
router.patch('/:id/reject', rejectConnectionRequest);
router.delete('/:id/cancel', cancelSentRequest);
router.delete('/:id', removeConnection);

module.exports = router;
