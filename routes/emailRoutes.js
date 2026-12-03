const express = require('express');
const router = express.Router();
const { sendContactMessage, getContactMessages } = require('../controllers/emailController');

// Submit the "Contact Us" form
router.post('/contact', sendContactMessage);

// Fetch all submitted contact messages (e.g. for an admin panel)
// router.get('/contact', getContactMessages);

module.exports = router;