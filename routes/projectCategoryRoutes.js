const express = require('express');
const router = express.Router();
const authMiddleware = require('../utils/authMiddleware');
const {
  getCategories,
  getCategory,
  createCategory,
  createMultipleCategories,
  updateCategory,
  deleteCategory,
} = require('../controllers/projectCategoryController'); // Updated filename

router.route('/').get(getCategories).post(authMiddleware, createCategory);
router.route('/bulk').post(authMiddleware, createMultipleCategories);
router.route('/:id').get(getCategory).put(authMiddleware, updateCategory).delete(authMiddleware, deleteCategory);

module.exports = router;