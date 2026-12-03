const express = require('express');
const router = express.Router();
const authMiddleware = require('../utils/authMiddleware');
const {
  authAdmin,
  addAdmin,
  getAdmins,
  updateAdmin,
  deleteAdmin,
  resetPassword,
  verifyCurrentPassword,
  changePassword,
  sendPasswordResetOtp,
  verifyOtpAndChangePassword
} = require('../controllers/adminController');

router.route('/').post(authMiddleware, addAdmin).get(getAdmins);
router.post('/login', authAdmin);
router.post('/reset-password', resetPassword);
router.post('/password/verify-current', verifyCurrentPassword);
router.post('/password/change', changePassword);
router.post('/password/otp/send', sendPasswordResetOtp);
router.post('/password/otp/verify', verifyOtpAndChangePassword);
router.route('/:id').put(authMiddleware, updateAdmin).delete(authMiddleware, deleteAdmin);

module.exports = router;
