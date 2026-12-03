const express = require('express');
const router = express.Router();
const authMiddleware = require('../utils/authMiddleware');
const {
  getAllExperiences,
  getExperiences,
  getExperienceById,
  createExperience,
  createMultipleExperiences,
  updateExperience,
  deleteExperience,
  updateExperienceStatus,
  updateMultipleExperienceStatuses,
  deleteMultipleExperience
} = require('../controllers/experienceController');

router.route('/all').get(getAllExperiences);
router.patch('/bulk/status', authMiddleware, updateMultipleExperienceStatuses);
router.patch('/:id/status', authMiddleware, updateExperienceStatus);
router.route('/bulk').post(authMiddleware, createMultipleExperiences).delete(authMiddleware, deleteMultipleExperience);
router.route('/').get(getExperiences).post(authMiddleware, createExperience);
router.route('/:id').get(getExperienceById).put(authMiddleware, updateExperience).delete(authMiddleware, deleteExperience);

module.exports = router;
