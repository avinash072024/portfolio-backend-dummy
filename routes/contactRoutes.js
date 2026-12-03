const express = require('express');
const router = express.Router();
const authMiddleware = require('../utils/authMiddleware');
const { getContact, updateContact } = require('../controllers/contactController');

router.get('/', getContact);
router.post('/', authMiddleware, updateContact);

module.exports = router;
