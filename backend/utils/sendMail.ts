require('dotenv').config();
import nodemailer, {Transporter} from 'nodemailer';
import ejs from 'ejs';
import path from 'path';

interface EmailOptions{
    email:string;
    subject:string;
    template:string;
    data: {[key:string]:any};
}

// Gmail app passwords are often pasted with spaces — they must be removed.
const normalizeSecret = (value?: string): string =>
    (value ?? '').replace(/\s+/g, '');

const sendMail = async (options: EmailOptions):Promise <void> => {
    const port = parseInt(process.env.SMTP_PORT || '587', 10);

    const transporter: Transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST || 'smtp.gmail.com',
        port,
        // port 465 requires implicit TLS; 587 uses STARTTLS (secure: false)
        secure: port === 465,
        auth:{
            user: normalizeSecret(process.env.SMTP_MAIL),
            pass: normalizeSecret(process.env.SMTP_PASSWORD),
        },
    });

    const {email,subject,template,data} = options;

    // get the path to the email template file
    const templatePath = path.join(__dirname,'../mails',template);

    // Render the email template with EJS
    const html:string = await ejs.renderFile(templatePath,data);

    const mailOptions = {
        from: process.env.SMTP_MAIL,
        to: email,
        subject,
        html
    };

    try {
        await transporter.sendMail(mailOptions);
    } catch (error: any) {
        if (error?.code === 'EAUTH' || /\b535\b/.test(error?.response ?? '')) {
            console.error('SMTP authentication failed. Check SMTP_MAIL and SMTP_PASSWORD (Gmail App Password) in .env');
            throw new Error(
                'Our email service could not authenticate. Please contact support.'
            );
        }
        throw error;
    }
};

export default sendMail;
