const nodemailer = require('nodemailer');

const getSmtpConfig = () => {
    const smtpHost = process.env.SMTP_HOST || process.env.EMAIL_HOST;
    const smtpPort = process.env.SMTP_PORT || process.env.EMAIL_PORT || 465;
    const smtpUser = process.env.SMTP_USER || process.env.EMAIL_USER;
    const smtpPass = process.env.SMTP_PASS || process.env.EMAIL_PASS;
    const fromEmail = process.env.EMAIL_FROM || smtpUser;

    return { smtpHost, smtpPort, smtpUser, smtpPass, fromEmail };
};

const sendEmail = async (to, subject, html, options = {}) => {
    const { smtpHost, smtpPort, smtpUser, smtpPass, fromEmail } = getSmtpConfig();

    if (smtpHost && smtpUser && smtpPass) {
        // Strip any surrounding quotes that dotenv may include on Windows
        const sanitizedFrom = fromEmail.replace(/^"|"$/g, '').trim();

        try {
            const transporter = nodemailer.createTransport({
                host: smtpHost,
                port: Number(smtpPort),
                secure: Number(smtpPort) === 465,
                auth: {
                    user: smtpUser,
                    pass: smtpPass
                },
                tls: {
                    rejectUnauthorized: false
                }
            });

            // Verify SMTP connection/auth before sending
            await transporter.verify();

            await transporter.sendMail({
                from: sanitizedFrom,
                to,
                subject,
                html
            });

            console.log(`[Email Service] Email sent successfully to ${to}`);
            return true;
        } catch (error) {
            console.error(`[Email Service Error] Failed to send email to ${to}:`, error.message || error);
            console.error(`[Email Service Error] SMTP Config — Host: ${smtpHost}, Port: ${smtpPort}, User: ${smtpUser}`);
            return false;
        }
    }

    console.log(`[Email Service Dev Log] SMTP not configured. Email to ${to} with subject "${subject}" was skipped.`);
    return !options.requireSmtp;
};

const escapeHtml = (value) => String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

// Sends the "Contact Us" form submission to the admin/support inbox,
// and an optional confirmation/auto-reply back to the person who submitted it.
const sendContactFormEmail = async (contact) => {
    const {
        firstName = '',
        lastName = '',
        email,
        contact: contactNumber = '',
        message = ''
    } = contact;

    const fullName = `${firstName} ${lastName}`.trim() || 'Website Visitor';
    const adminEmail = process.env.CONTACT_ADMIN_EMAIL || process.env.EMAIL_USER;

    if (!adminEmail) {
        console.warn('[Email Service] Cannot send contact form email: CONTACT_ADMIN_EMAIL (or EMAIL_USER) is not configured.');
        return { adminNotified: false, userConfirmed: false };
    }

    const subject = `New Contact Form Submission from ${fullName}`;

    const adminHtml = `
        <div style="font-family: Calibri, sans-serif; padding: 20px; color: #333; max-width: 600px; margin: 0 auto; border: 1px solid #e0e0e0; border-radius: 8px;">
            <h3 style="color: #4F46E5; text-align: center;">${process.env.EMAIL_SUBJECT}</h3>
            <h4 style="color: #4F46E5; text-align: center;">New Contact Form Submission</h4>
            <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
                <tr>
                    <td style="padding: 6px 0; color: #6B7280; width: 140px; font-size: 14px;">Name:</td>
                    <td style="padding: 6px 0; color: #111827; font-weight: bold; font-size: 14px;">${escapeHtml(fullName)}</td>
                </tr>
                <tr>
                    <td style="padding: 6px 0; color: #6B7280; font-size: 14px;">Email:</td>
                    <td style="padding: 6px 0; color: #111827; font-weight: bold; font-size: 14px;">${escapeHtml(email)}</td>
                </tr>
                <tr>
                    <td style="padding: 6px 0; color: #6B7280; font-size: 14px;">Contact:</td>
                    <td style="padding: 6px 0; color: #111827; font-weight: bold; font-size: 14px;">${escapeHtml(contactNumber || 'Not provided')}</td>
                </tr>
            </table>
            <h4 style="margin: 0 0 8px 0; color: #374151; font-size: 15px;">Message</h4>
            <div style="background-color: #F3F4F6; padding: 15px; border-radius: 6px; color: #1F2937; font-size: 14px; white-space: pre-wrap;">${escapeHtml(message)}</div>
        </div>
    `;

    const adminNotified = await sendEmail(adminEmail, subject, adminHtml);

    let userConfirmed = false;
    if (email) {
        const userSubject = `I received your message - Avinash Marbhal ${process.env.EMAIL_SUBJECT}`;
        const userHtml = `
            <div style="font-family: Calibri, sans-serif; padding: 20px; color: #333; max-width: 500px; margin: 0 auto; border: 1px solid #e0e0e0; border-radius: 8px;">
                <h3 style="color: #4F46E5; text-align: center;">${process.env.EMAIL_SUBJECT}</h3>
                <p>Hi ${fullName || 'there'},</p>
                <p>Thanks for reaching out!</p>
                <p>I have received your message and I will get back to you shortly.</p>
                <p style="color: #6B7280; font-size: 14px;">If this wasn't you, please ignore this email.</p>
            </div>
        `;
        userConfirmed = await sendEmail(email, userSubject, userHtml);
    }

    return { adminNotified, userConfirmed };
};

module.exports = {
    sendEmail,
    sendContactFormEmail
};