const Admin = require('../models/Admin');
const Contact = require('../models/Contact');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { sendEmail } = require('../utils/emailService');
const { emit } = require('../utils/socket');

const PASSWORD_CHALLENGE_TTL_MS = 10 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

const normalizeEmail = (email) => String(email || '').trim().toLowerCase();

const clearPasswordChallenges = (admin) => {
  admin.passwordChangeVerificationHash = undefined;
  admin.passwordChangeVerificationExpiresAt = undefined;
  admin.passwordResetOtpHash = undefined;
  admin.passwordResetOtpExpiresAt = undefined;
  admin.passwordResetOtpSentAt = undefined;
  admin.passwordResetOtpAttempts = 0;
};

// Generate JWT token
const generateToken = (id, name, email) => {
  return jwt.sign({ id, name, email }, process.env.JWT_SECRET || 'secret123', {
    expiresIn: '30d',
  });
};

// @desc    Auth admin & get token (Login)
// @route   POST /api/admin/login
// @access  Public
const authAdmin = async (req, res) => {
  try {
    const { email, password } = req.body;

    const admin = await Admin.findOne({ email });

    if (admin && (await admin.matchPassword(password))) {
      res.json({
        success: true,
        message: 'Signed in successfully',
        // token: generateToken(admin._id, admin.name, admin.email)
        data: {
          _id: admin._id,
          name: admin.name,
          email: admin.email,
          token: generateToken(admin._id, admin.name, admin.email),
        }
      });
    } else {
      res.status(401).json({ success: false, message: 'Invalid email or password' });
    }
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// @desc    Add new admin user
// @route   POST /api/admin
// @access  Public
const addAdmin = async (req, res) => {
  try {
    const { name, email, password } = req.body;

    const adminExists = await Admin.findOne({ email });

    if (adminExists) {
      return res.status(400).json({ success: false, message: 'User already exists' });
    }

    const admin = await Admin.create({
      name,
      email,
      password,
    });

    if (admin) {
      emit('refresh-data', { resource: 'admin', action: 'create', adminId: admin._id });
      res.status(201).json({
        success: true,
        message: "User created successfully",
        data: {
          _id: admin._id,
          name: admin.name,
          email: admin.email,
          token: generateToken(admin._id),
        }
      });
    } else {
      res.status(400).json({ message: 'Invalid user data' });
    }
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// @desc    Get all admins
// @route   GET /api/admin
// @access  Public
const getAdmins = async (req, res) => {
  try {
    const admins = await Admin.find({}).select('-password');
    res.json({
      success: true,
      message: "Admins fetched successfully",
      data: admins
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// @desc    Update admin user
// @route   PUT /api/admin/:id
// @access  Public
const updateAdmin = async (req, res) => {
  try {
    const admin = await Admin.findById(req.params.id);

    if (admin) {
      admin.name = req.body.name || admin.name;
      admin.email = req.body.email || admin.email;

      if (req.body.password) {
        admin.password = req.body.password;
      }

      const updatedAdmin = await admin.save();

      emit('refresh-data', { resource: 'admin', action: 'update' });
      res.json({
        success: true,
        message: 'User updated successfully',
        data: {
          _id: updatedAdmin._id,
          name: updatedAdmin.name,
          email: updatedAdmin.email,
          token: generateToken(updatedAdmin._id),
        }
      });
    } else {
      res.status(404).json({ success: false, message: 'User not found' });
    }
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// @desc    Delete admin user
// @route   DELETE /api/admin/:id
// @access  Public
const deleteAdmin = async (req, res) => {
  try {
    const admin = await Admin.findById(req.params.id);

    if (admin) {
      await Admin.deleteOne({ _id: admin._id });
      emit('refresh-data', { resource: 'admin', action: 'delete' });
      res.json({ message: 'User removed' });
    } else {
      res.status(404).json({ message: 'User not found' });
    }
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// @desc    Reset password
// @route   POST /api/admin/reset-password
// @access  Public
const resetPassword = async (req, res) => {
  try {
    const { email, oldPassword, newPassword } = req.body;

    const admin = await Admin.findOne({ email });

    if (!admin) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const isMatch = await admin.matchPassword(oldPassword);
    if (!isMatch) {
      return res.status(400).json({ success: false, message: 'Invalid current password' });
    }

    admin.password = newPassword;
    await admin.save();

    res.json({
      success: true,
      message: 'Password updated successfully'
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// @desc    Verify current password and issue a one-use change token
// @route   POST /api/admin/password/verify-current
const verifyCurrentPassword = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const { oldPassword } = req.body;

    if (!email || typeof oldPassword !== 'string' || !oldPassword) {
      return res.status(400).json({ success: false, message: 'Email and current password are required' });
    }

    const admin = await Admin.findOne({ email });
    if (!admin || !(await admin.matchPassword(oldPassword))) {
      return res.status(400).json({ success: false, message: 'Current password is incorrect' });
    }

    const verificationToken = crypto.randomBytes(32).toString('hex');
    clearPasswordChallenges(admin);
    admin.passwordChangeVerificationHash = crypto.createHash('sha256').update(verificationToken).digest('hex');
    admin.passwordChangeVerificationExpiresAt = new Date(Date.now() + PASSWORD_CHALLENGE_TTL_MS);
    await admin.save();

    res.json({
      success: true,
      message: 'Current password verified',
      data: { verificationToken }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// @desc    Change password using a verified current-password challenge
// @route   POST /api/admin/password/change
const changePassword = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const { verificationToken, newPassword } = req.body;

    if (!email || typeof verificationToken !== 'string' || !verificationToken
      || typeof newPassword !== 'string' || newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Email, verification token, and a new password of at least 6 characters are required'
      });
    }

    const admin = await Admin.findOne({ email }).select(
      '+passwordChangeVerificationHash +passwordChangeVerificationExpiresAt'
    );
    if (!admin || !admin.passwordChangeVerificationHash
      || !admin.passwordChangeVerificationExpiresAt
      || admin.passwordChangeVerificationExpiresAt <= new Date()) {
      return res.status(400).json({ success: false, message: 'Verification is invalid or expired; verify your current password again' });
    }

    const suppliedHash = crypto.createHash('sha256').update(verificationToken).digest();
    const storedHash = Buffer.from(admin.passwordChangeVerificationHash, 'hex');
    if (suppliedHash.length !== storedHash.length || !crypto.timingSafeEqual(suppliedHash, storedHash)) {
      return res.status(400).json({ success: false, message: 'Verification is invalid or expired; verify your current password again' });
    }

    admin.password = newPassword;
    clearPasswordChallenges(admin);
    await admin.save();

    res.json({ success: true, message: 'Password updated successfully' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// @desc    Send a password-reset OTP to the saved Contact email
// @route   POST /api/admin/password/otp/send
const sendPasswordResetOtp = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    if (!email) {
      return res.status(400).json({ success: false, message: 'Admin email is required' });
    }

    const contact = await Contact.findOne();
    if (!contact?.email) {
      return res.status(503).json({ success: false, message: 'Registered contact email is not configured' });
    }

    const admin = await Admin.findOne({ email }).select(
      '+passwordResetOtpHash +passwordResetOtpExpiresAt +passwordResetOtpSentAt +passwordResetOtpAttempts'
    );
    if (!admin) {
      return res.status(404).json({ success: false, message: 'Email address not found' });
    }

    const now = new Date();
    if (admin.passwordResetOtpSentAt
      && now - admin.passwordResetOtpSentAt < 60 * 1000) {
      return res.status(429).json({ success: false, message: 'Please wait before requesting another OTP' });
    }

    const otp = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    const otpHash = await bcrypt.hash(otp, 10);
    clearPasswordChallenges(admin);
    admin.passwordResetOtpHash = otpHash;
    admin.passwordResetOtpExpiresAt = new Date(Date.now() + PASSWORD_CHALLENGE_TTL_MS);
    admin.passwordResetOtpSentAt = now;
    admin.passwordResetOtpAttempts = 0;
    await admin.save();

    const emailSent = await sendEmail(
      contact.email,
      'Admin password reset code',
      `<p>Your password reset code is <strong>${otp}</strong>.</p><p>This code expires in 10 minutes. If you did not request this, ignore this email.</p>`,
      { requireSmtp: true }
    );

    if (!emailSent) {
      if (admin.passwordResetOtpHash === otpHash) {
        admin.passwordResetOtpHash = undefined;
        admin.passwordResetOtpExpiresAt = undefined;
        admin.passwordResetOtpAttempts = 0;
        await admin.save();
      }
      return res.status(503).json({ success: false, message: 'OTP email could not be sent; check SMTP configuration' });
    }

    res.json({ success: true, message: 'An OTP has been sent to the registered email' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// @desc    Verify an OTP and change the password
// @route   POST /api/admin/password/otp/verify
const verifyOtpAndChangePassword = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const { otp, newPassword } = req.body;

    if (!email || typeof otp !== 'string' || !/^\d{6}$/.test(otp)
      || typeof newPassword !== 'string' || newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Email, a valid 6-digit OTP, and a new password of at least 6 characters are required'
      });
    }

    const admin = await Admin.findOne({ email }).select(
      '+passwordResetOtpHash +passwordResetOtpExpiresAt +passwordResetOtpSentAt +passwordResetOtpAttempts'
    );
    if (!admin || !admin.passwordResetOtpHash || !admin.passwordResetOtpExpiresAt) {
      return res.status(400).json({ success: false, message: 'OTP is invalid or expired' });
    }

    if (admin.passwordResetOtpExpiresAt <= new Date()) {
      admin.passwordResetOtpHash = undefined;
      admin.passwordResetOtpExpiresAt = undefined;
      admin.passwordResetOtpSentAt = undefined;
      admin.passwordResetOtpAttempts = 0;
      await admin.save();
      return res.status(400).json({ success: false, message: 'OTP is invalid or expired' });
    }

    if (admin.passwordResetOtpAttempts >= MAX_OTP_ATTEMPTS) {
      admin.passwordResetOtpHash = undefined;
      admin.passwordResetOtpExpiresAt = undefined;
      admin.passwordResetOtpSentAt = undefined;
      admin.passwordResetOtpAttempts = 0;
      await admin.save();
      return res.status(429).json({ success: false, message: 'Too many invalid OTP attempts; request a new OTP' });
    }

    if (!(await bcrypt.compare(otp, admin.passwordResetOtpHash))) {
      admin.passwordResetOtpAttempts += 1;
      const locked = admin.passwordResetOtpAttempts >= MAX_OTP_ATTEMPTS;
      if (locked) {
        admin.passwordResetOtpHash = undefined;
        admin.passwordResetOtpExpiresAt = undefined;
        admin.passwordResetOtpSentAt = undefined;
        admin.passwordResetOtpAttempts = 0;
      }
      await admin.save();
      return res.status(locked ? 429 : 400).json({
        success: false,
        message: locked ? 'Too many invalid OTP attempts; request a new OTP' : 'OTP is invalid'
      });
    }

    admin.password = newPassword;
    clearPasswordChallenges(admin);
    await admin.save();

    res.json({ success: true, message: 'Password updated successfully' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

module.exports = {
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
};
