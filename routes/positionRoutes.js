const express = require('express');
const authMiddleware = require('../utils/authMiddleware');
const {
  getPositions,
  getActivePosition,
  createPosition,
  updatePosition,
  deletePosition,
} = require('../controllers/positionController');

const router = express.Router();

router.get('/active', getActivePosition);
router.route('/').get(getPositions).post(authMiddleware, createPosition);
router.route('/:id').put(authMiddleware, updatePosition).delete(authMiddleware, deletePosition);

module.exports = router;
