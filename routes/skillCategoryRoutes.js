const express = require('express');
const router = express.Router();
const authMiddleware = require('../utils/authMiddleware');
const {
  getSkillCategories,
  getSkillCategory,
  createSkillCategory,
  updateSkillCategory,
  deleteSkillCategory,
} = require('../controllers/skillCategoryController');

router.route('/').get(getSkillCategories).post(authMiddleware, createSkillCategory);
router.route('/:id').get(getSkillCategory).put(authMiddleware, updateSkillCategory).delete(authMiddleware, deleteSkillCategory);

module.exports = router;
