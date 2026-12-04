const express = require('express');
const router = express.Router();
const authMiddleware = require('../utils/authMiddleware');
const {
  getAllProjects,
  getProjects,
  getProject,
  createProject,
  createMultipleProjects,
  updateProject,
  deleteProject,
  deleteMultipleProjects,
  updateProjectStatus,
  updateProjectVisibility
} = require('../controllers/projectController'); // Updated filename

router.route('/').get(getProjects).post(authMiddleware, createProject);
router.route('/all').get(getAllProjects);
router.patch('/:id/status', authMiddleware, updateProjectStatus);
router.patch('/:id/visibility', authMiddleware, updateProjectVisibility);
router.route('/bulk').post(authMiddleware, createMultipleProjects).delete(authMiddleware, deleteMultipleProjects);
router.route('/:id').get(getProject).put(authMiddleware, updateProject).delete(authMiddleware, deleteProject);

module.exports = router;