const ContactMessage = require('../models/Contactmessage');
const { sendContactFormEmail } = require('../utils/emailService');

// POST /api/email/contact
const sendContactMessage = async (req, res) => {
    try {
        const { firstName, lastName, email, contact, message } = req.body;

        if (!firstName) {
            return res.status(400).json({
                success: false,
                error: 'First name is required.'
            });
        }

        if (!lastName) {
            return res.status(400).json({
                success: false,
                error: 'Last name is required.'
            });
        }

        if (!email) {
            return res.status(400).json({
                success: false,
                error: 'Email is required.'
            });
        }

        if (!message) {
            return res.status(400).json({
                success: false,
                error: 'Message is required.'
            });
        }

        const emailRegex = /^\S+@\S+\.\S+$/;
        if (!emailRegex.test(email)) {
            return res.status(400).json({
                success: false,
                error: 'Please provide a valid email address.'
            });
        }

        // Save the submission to the database first, so no message is ever lost
        // even if the SMTP send fails.
        // const savedMessage = await ContactMessage.create({
        //     firstName,
        //     lastName,
        //     email,
        //     contact,
        //     message
        // });

        const { adminNotified, userConfirmed } = await sendContactFormEmail({
            firstName,
            lastName,
            email,
            contact,
            message
        });

        return res.status(201).json({
            success: true,
            message: 'Your message has been sent successfully.',
            // data: {
            //     // id: savedMessage._id,
            //     adminNotified,
            //     userConfirmed
            // }
        });
    } catch (error) {
        console.error('[Email Controller Error] Failed to process contact message:', error.message || error);
        return res.status(500).json({
            success: false,
            error: 'Something went wrong while sending your message. Please try again later.'
        });
    }
};

// GET /api/email/contact  (optional - list submissions, e.g. for an admin dashboard)
// const getContactMessages = async (req, res) => {
//     try {
//         const messages = await ContactMessage.find().sort({ createdAt: -1 });
//         return res.status(200).json({ success: true, data: messages });
//     } catch (error) {
//         console.error('[Email Controller Error] Failed to fetch contact messages:', error.message || error);
//         return res.status(500).json({ success: false, error: 'Failed to fetch contact messages.' });
//     }
// };

module.exports = {
    sendContactMessage,
    // getContactMessages
};