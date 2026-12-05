const express = require('express');
const { getMatches, getMatchWithUser } = require('../controllers/matchController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);

router.get('/', getMatches);
router.get('/:userId', getMatchWithUser);

module.exports = router;
