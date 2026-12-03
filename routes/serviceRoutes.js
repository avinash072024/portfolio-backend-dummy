const express = require('express');
const router = express.Router();
const authMiddleware = require('../utils/authMiddleware');
const {
  getAllServices,
  getServices,
  getServiceById,
  createService,
  createMultipleServices,
  updateService,
  deleteService,
  deleteMultipleServices,
} = require('../controllers/serviceController');

router.route('/all').get(getAllServices);
router.route('/').get(getServices).post(authMiddleware, createService);
router.route('/bulk').post(authMiddleware, createMultipleServices).delete(authMiddleware, deleteMultipleServices);
router.route('/:id').get(getServiceById).put(authMiddleware, updateService).delete(authMiddleware, deleteService);

module.exports = router;
