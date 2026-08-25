const nodemailer = require("nodemailer");
const path = require("path");

const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASSWORD
    }
});

const resumePath = path.join(
    __dirname,
    "..",
    "assets",
    "resume.pdf"
);

async function verifyTransporter() {
    await transporter.verify();
    console.log("[MAILER] SMTP connection successful.");
}

async function sendEmail(email) {
    const info = await transporter.sendMail({
        ...email,

        attachments: [
            {
                filename: "Shaurya_Aditya_Verma_Resume.pdf",
                path: resumePath,
                contentType: "application/pdf"
            }
        ]
    });

    return info;
}

module.exports = {
    verifyTransporter,
    sendEmail
};