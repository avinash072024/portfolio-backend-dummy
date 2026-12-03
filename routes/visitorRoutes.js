const express = require('express');
const router = express.Router();
const authMiddleware = require('../utils/authMiddleware');
const { saveVisitorData, getVisitors, getVisitorCount, deleteDuplicateVisitors, saveMultipleVisitors } = require('../controllers/visitorController');

router.post('/log', saveVisitorData);
router.get('/all', authMiddleware, getVisitors);
router.get('/count', getVisitorCount);
router.delete('/duplicates', authMiddleware, deleteDuplicateVisitors);
router.post('/bulk', authMiddleware, saveMultipleVisitors);

module.exports = router;
