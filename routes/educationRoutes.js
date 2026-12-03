const express = require('express');
const router = express.Router();
const authMiddleware = require('../utils/authMiddleware');
const {
  getAllEducations,
  getEducations,
  getEducationById,
  createEducation,
  createMultipleEducations,
  updateEducation,
  deleteEducation,
  updateEducationStatus,
  updateMultipleEducationStatuses,
  deleteMultipleEducations
} = require('../controllers/educationController');

router.route('/all').get(getAllEducations);
router.patch('/bulk/status', authMiddleware, updateMultipleEducationStatuses);
router.patch('/:id/status', authMiddleware, updateEducationStatus);
router.route('/bulk').post(authMiddleware, createMultipleEducations).delete(authMiddleware, deleteMultipleEducations);
router.route('/').get(getEducations).post(authMiddleware, createEducation);
router.route('/:id').get(getEducationById).put(authMiddleware, updateEducation).delete(authMiddleware, deleteEducation);

module.exports = router;
