import nodemailer from 'nodemailer';
import Mailgen from 'mailgen';
import dotenv from 'dotenv';

dotenv.config();

// Render's free plan blocks the Gmail SMTP ports, so the live site sends through
// the SMTP_* provider (Brevo, port 2525). Without SMTP_HOST, Gmail is used.
function createTransporter() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, EMAIL, EMAIL_PASSWORD } =
    process.env;
  const timeouts = {
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 20000,
  };

  if (!SMTP_HOST) {
    return nodemailer.createTransport({
      service: 'gmail',
      auth: { user: EMAIL, pass: EMAIL_PASSWORD },
      ...timeouts,
    });
  }

  const port = Number(SMTP_PORT) || 2525;
  const secure = port === 465;

  return nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure,
    requireTLS: !secure,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
    ...timeouts,
  });
}

// Returns false when the email could not be sent
export async function sendOtpEmail(toEmail, otp) {
    try {
      const transporter = createTransporter();
  
      const mailGenerator = new Mailgen({
        theme: 'default',
        product: {
          name: 'mediMate',
          link: 'https://medimate.com',
        },
      });
  
const email = {
    body: {
        intro: `Your OTP code is: ${otp}`,
        code: otp,
    },
};
  
      const emailBody = mailGenerator.generate(email);
  
      const mailOptions = {
        from: process.env.EMAIL,
        to: toEmail,
        subject: 'Your OTP Code',
        html: emailBody,
      };
  
      await transporter.sendMail(mailOptions);
  
      console.log('OTP email sent successfully');
      return true;
    } catch (error) {
      console.error('Error sending OTP email:', error);
      return false;
    }
  }
  

export const registerMail = async (req, res) => {
    const { username, userEmail, text, subject } = req.body;
    
    var email = {
        body: {
            name: username,
            intro: text || 'Welcome to Medcare. We are very excited to have you on board.',
            outro: "Need help or have questions? Just reply to this email, we'd love to help."
        }
    };
    
    var emailBody = MailGenerator.generate(email);
    
    let message = {
        from: process.env.EMAIL,
        to: userEmail,
        subject: subject || "Signup Successful",
        html: emailBody
    };
    
    try {
        await transporter.sendMail(message);
        return res.status(200).send({ msg: "You should receive an email from us." });
    } catch (error) {
        return res.status(500).send({ error });
    }
};

