require("dotenv").config();

const { generateEmailData } = require("./ai");
const { buildEmail } = require("./emailBuilder");
const nodemailer = require("nodemailer");
const path = require("path");

const TEST_EMAIL = "btech10039.23@bitmesra.ac.in";

const testCompanies = [
    // "Amgen"
    // "Eternal",
    // "Microsoft",
    // "Atlassian",
    // "Recrevio"
    "Google"
];

const resumePath = path.join(
    __dirname,
    "..",
    "assets",
    "resume.pdf"
);

const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASSWORD
    }
});

async function main() {

    console.log("\n==============================================");
    console.log("       COLD EMAIL END-TO-END TEST");
    console.log("==============================================");

    console.log(`Recipient: ${TEST_EMAIL}`);
    console.log(`Companies: ${testCompanies.join(", ")}`);

    // Verify SMTP connection first
    try {
        await transporter.verify();
        console.log("\n✅ SMTP connection successful.");
    } catch (error) {
        console.error("\n❌ SMTP connection failed:");
        console.error(error.message);
        return;
    }

    for (const company of testCompanies) {

        console.log("\n----------------------------------------------");
        console.log(`Processing: ${company}`);
        console.log("----------------------------------------------");

        try {

            // 1. Generate AI content
            console.log("[1/3] Generating AI personalization...");

            const aiData = await generateEmailData(company);

            console.log("Subject:", aiData.subject);
            console.log("Personalization:", aiData.personalization);

            // 2. Build email
            console.log("[2/3] Building email...");

            const email = buildEmail({
                company,
                recipientEmail: TEST_EMAIL,
                subject: aiData.subject,
                personalization: aiData.personalization
            });

            // 3. Send email
            console.log("[3/3] Sending email...");

            const info = await transporter.sendMail({
                ...email,

                attachments: [
                    {
                        filename: "resume_Shaurya.pdf",
                        path: resumePath,
                        contentType: "application/pdf"
                    }
                ]
            });

            console.log(`✅ Email sent to ${TEST_EMAIL}`);
            console.log(`Message ID: ${info.messageId}`);

        } catch (error) {

            console.error(`❌ Failed for ${company}:`);
            console.error(error.message);
        }
    }

    console.log("\n==============================================");
    console.log("              TEST COMPLETE");
    console.log("==============================================");
}

main();