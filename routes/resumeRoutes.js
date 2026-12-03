const express = require('express');
const router = express.Router();
const { generateATSResume, generateCoverLetter } = require('../controllers/resumeController');

// GET: Generate ATS-Friendly PDF Resume
// URL: http://localhost:5000/api/resumes/generate-ats
router.get('/generate-ats', generateATSResume);

// GET: Generate Cover Letter PDF
// URL: http://localhost:5000/api/resumes/generate-cover-letter?companyName=Company&subject=Application%20for%20Developer
router.get('/generate-cover-letter', generateCoverLetter);

module.exports = router;
