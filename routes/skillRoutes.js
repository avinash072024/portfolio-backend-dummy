const express = require('express');
const router = express.Router();
const authMiddleware = require('../utils/authMiddleware');
const {
  getAllSkills,
  getSkills,
  getSkill,
  createSkill,
  createMultipleSkills,
  updateSkill,
  deleteSkill,
  deleteMultipleSkills,
} = require('../controllers/skillController');

router.route('/all').get(getAllSkills);
router.route('/').get(getSkills).post(authMiddleware, createSkill);
router.route('/bulk').post(authMiddleware, createMultipleSkills).delete(authMiddleware, deleteMultipleSkills);
router.route('/:id').get(getSkill).put(authMiddleware, updateSkill).delete(authMiddleware, deleteSkill);

module.exports = router;
