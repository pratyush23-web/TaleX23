const express = require('express');
const {
  getConversations,
  createOrGetConversation,
  getConversationMessages,
  postMessage,
  markAsRead,
} = require('../controllers/messageController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);

router.get('/conversations', getConversations);
router.post('/conversations', createOrGetConversation);
router.get('/:conversationId', getConversationMessages);
router.post('/:conversationId', postMessage);
router.patch('/:conversationId/read', markAsRead);

module.exports = router;
