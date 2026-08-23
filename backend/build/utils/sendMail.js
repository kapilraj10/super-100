"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require('dotenv').config();
const nodemailer_1 = __importDefault(require("nodemailer"));
const ejs_1 = __importDefault(require("ejs"));
const path_1 = __importDefault(require("path"));
// Gmail app passwords are often pasted with spaces — they must be removed.
const normalizeSecret = (value) => (value ?? '').replace(/\s+/g, '');
const sendMail = async (options) => {
    const port = parseInt(process.env.SMTP_PORT || '587', 10);
    const transporter = nodemailer_1.default.createTransport({
        host: process.env.SMTP_HOST || 'smtp.gmail.com',
        port,
        // port 465 requires implicit TLS; 587 uses STARTTLS (secure: false)
        secure: port === 465,
        auth: {
            user: normalizeSecret(process.env.SMTP_MAIL),
            pass: normalizeSecret(process.env.SMTP_PASSWORD),
        },
    });
    const { email, subject, template, data } = options;
    // get the path to the email template file
    const templatePath = path_1.default.join(__dirname, '../mails', template);
    // Render the email template with EJS
    const html = await ejs_1.default.renderFile(templatePath, data);
    const mailOptions = {
        from: process.env.SMTP_MAIL,
        to: email,
        subject,
        html
    };
    try {
        await transporter.sendMail(mailOptions);
    }
    catch (error) {
        if (error?.code === 'EAUTH' || /\b535\b/.test(error?.response ?? '')) {
            console.error('SMTP authentication failed. Check SMTP_MAIL and SMTP_PASSWORD (Gmail App Password) in .env');
            throw new Error('Our email service could not authenticate. Please contact support.');
        }
        throw error;
    }
};
exports.default = sendMail;
