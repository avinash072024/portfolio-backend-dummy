const express = require('express');
const router = express.Router();
const authMiddleware = require('../utils/authMiddleware');
const {
  getFeedbacks,
  getFeedback,
  createFeedback,
  createMultipleFeedbacks,
  updateFeedback,
  updateFeedbackVerified,
  deleteFeedback,
  deleteMultipleFeedbacks,
  updateMultipleFeedbackVerified,
} = require('../controllers/feedbackController');

router.route('/').get(getFeedbacks).post(createFeedback);
router.route('/bulk').post(authMiddleware, createMultipleFeedbacks).delete(authMiddleware, deleteMultipleFeedbacks);
router.route('/bulk/verified').patch(authMiddleware, updateMultipleFeedbackVerified);
router.route('/:id/verified').patch(authMiddleware, updateFeedbackVerified);
router.route('/:id').get(getFeedback).put(authMiddleware, updateFeedback).delete(authMiddleware, deleteFeedback);

module.exports = router;
