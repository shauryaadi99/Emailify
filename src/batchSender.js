require("dotenv").config();

const fs = require("fs");
const path = require("path");

const { generateEmailData } = require("./ai");
const { buildEmail } = require("./emailBuilder");
const {
    verifyTransporter,
    sendEmail
} = require("./mailer");

const companiesPath = path.join(
    __dirname,
    "..",
    "data",
    "companies.json"
);

const statePath = path.join(
    __dirname,
    "..",
    "state",
    "send-state.json"
);

const companies = JSON.parse(
    fs.readFileSync(companiesPath, "utf-8")
);

const state = JSON.parse(
    fs.readFileSync(statePath, "utf-8")
);

const DAILY_LIMIT = 20;

const DRY_RUN =
    String(process.env.DRY_RUN).toLowerCase() === "true";

// Delay between emails.
// 20–40 seconds gives some spacing between sends.
const DELAY_MIN_MS = 20 * 1000;
const DELAY_MAX_MS = 40 * 1000;


/* =========================================================
   HELPERS
========================================================= */

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}


function randomDelay() {
    return Math.floor(
        Math.random() *
        (DELAY_MAX_MS - DELAY_MIN_MS + 1)
    ) + DELAY_MIN_MS;
}


/*
 * Get today's date in YYYY-MM-DD format.
 */
function getTodayKey() {
    const now = new Date();

    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}


/*
 * Ensure the state file has the structure we expect.
 *
 * Old state files containing only:
 *
 * {
 *   "sent": []
 * }
 *
 * are also supported.
 */
function normalizeState() {

    if (!state.sent || !Array.isArray(state.sent)) {
        state.sent = [];
    }

    if (!state.daily || typeof state.daily !== "object") {
        state.daily = {};
    }

    return state;
}


normalizeState();


/*
 * Save state immediately after successful sends.
 *
 * This is important because if the program crashes after
 * email #7, those first 7 emails remain recorded.
 */
function saveState() {

    fs.writeFileSync(
        statePath,
        JSON.stringify(state, null, 2),
        "utf-8"
    );
}


/*
 * Check whether this email address has already been sent.
 *
 * STATUS IS INTENTIONALLY IGNORED.
 */
function alreadySent(email) {

    return state.sent.some(
        item =>
            typeof item.email === "string" &&
            item.email.toLowerCase() ===
            email.toLowerCase()
    );
}


/*
 * Get the number of successfully sent emails today.
 */
function getTodaySentCount() {

    const today = getTodayKey();

    return state.sent.filter(item => {

        if (!item.sentAt) {
            return false;
        }

        return item.sentAt.startsWith(today);

    }).length;
}


/*
 * Return all unsent recipients.
 *
 * IMPORTANT:
 * We deliberately do NOT inspect recipient.status.
 *
 * "Valid" and "Verify" are both treated exactly the same.
 */
function getRemainingRecipients() {

    const seen = new Set();

    return companies.filter(recipient => {

        if (!recipient.email) {
            return false;
        }

        const email = recipient.email
            .trim()
            .toLowerCase();

        if (!email) {
            return false;
        }

        // Prevent duplicate email addresses inside companies.json
        if (seen.has(email)) {
            return false;
        }

        seen.add(email);

        return !alreadySent(email);

    });
}


/* =========================================================
   MAIN
========================================================= */

async function main() {

    console.log("\n==============================================");
    console.log("          EMAIL BATCH SENDER");
    console.log("==============================================");

    console.log(
        `Mode: ${DRY_RUN ? "DRY RUN" : "LIVE"}`
    );

    console.log(
        `Daily limit: ${DAILY_LIMIT}`
    );

    console.log(
        `Status field: IGNORED`
    );

    /* -----------------------------------------------------
       VERIFY SMTP
    ----------------------------------------------------- */

    if (!DRY_RUN) {

        try {

            await verifyTransporter();

        } catch (error) {

            console.error(
                "\n[MAILER ERROR] SMTP connection failed:"
            );

            console.error(error.message);

            process.exit(1);
        }

    } else {

        console.log(
            "[DRY RUN] SMTP verification skipped."
        );
    }


    /* -----------------------------------------------------
       DAILY LIMIT
    ----------------------------------------------------- */

    const today = getTodayKey();

    const sentToday = getTodaySentCount();

    console.log(
        `\nDate: ${today}`
    );

    console.log(
        `Successfully sent today: ${sentToday}/${DAILY_LIMIT}`
    );


    if (sentToday >= DAILY_LIMIT) {

        console.log(
            "\nDaily limit already reached."
        );

        console.log(
            "No emails will be processed."
        );

        return;
    }


    const remainingDailySlots =
        DAILY_LIMIT - sentToday;


    /* -----------------------------------------------------
       GET UNSENT RECIPIENTS
    ----------------------------------------------------- */

    const remainingRecipients =
        getRemainingRecipients();


    console.log(
        `Unsent recipients available: ${remainingRecipients.length}`
    );


    if (remainingRecipients.length === 0) {

        console.log(
            "\nNo unsent recipients remaining."
        );

        return;
    }


    /*
     * IMPORTANT:
     *
     * In DRY_RUN mode we preview up to 20 but do not modify
     * sent state or consume today's quota.
     *
     * In LIVE mode we can send only the remaining daily slots.
     */

    const batch = remainingRecipients.slice(
        0,
        remainingDailySlots
    );


    console.log(
        `\nThis run will process ${batch.length} recipient(s).`
    );


    if (DRY_RUN) {

        console.log(
            "[DRY RUN] These emails will NOT be sent."
        );

        console.log(
            "[DRY RUN] These emails will NOT be added to state."
        );
    }


    let successful = 0;
    let failed = 0;


    /* -----------------------------------------------------
       PROCESS BATCH
    ----------------------------------------------------- */

    for (let i = 0; i < batch.length; i++) {

        const recipient = batch[i];

        console.log("\n----------------------------------------------");

        console.log(
            `[${i + 1}/${batch.length}] ${recipient.company}`
        );

        console.log(
            `Recipient: ${recipient.email}`
        );

        console.log("----------------------------------------------");


        try {

            /* ---------------------------------------------
               GENERATE AI CONTENT
            --------------------------------------------- */

            console.log(
                "[AI] Generating personalization..."
            );

            const aiData = await generateEmailData(
                recipient.company
            );


            console.log(
                `[AI] Subject: ${aiData.subject}`
            );


            /* ---------------------------------------------
               BUILD EMAIL
            --------------------------------------------- */

            console.log(
                "[EMAIL] Building formatted email..."
            );

            const email = buildEmail({

                company: recipient.company,

                recipientEmail:
                    recipient.email,

                subject:
                    aiData.subject,

                personalization:
                    aiData.personalization

            });


            /* ---------------------------------------------
               DRY RUN
            --------------------------------------------- */

            if (DRY_RUN) {

                console.log(
                    "\n[DRY RUN] Would send:"
                );

                console.log(
                    `To: ${email.to}`
                );

                console.log(
                    `Subject: ${email.subject}`
                );

                console.log(
                    `Personalization:`
                );

                console.log(
                    aiData.personalization
                );

                /*
                 * VERY IMPORTANT:
                 *
                 * Do NOT:
                 * - add to state.sent
                 * - increment daily count
                 * - save state
                 */

                successful++;

            }


            /* ---------------------------------------------
               LIVE SEND
            --------------------------------------------- */

            else {

                console.log(
                    "[MAIL] Sending..."
                );


                const info =
                    await sendEmail(email);


                console.log(
                    "[MAIL] Email sent successfully."
                );


                console.log(
                    `[MAIL] Message ID: ${info.messageId}`
                );


                /*
                 * ONLY AFTER SUCCESSFUL SEND:
                 *
                 * Record the recipient.
                 */

                state.sent.push({

                    company:
                        recipient.company,

                    email:
                        recipient.email,

                    subject:
                        email.subject,

                    sentAt:
                        new Date().toISOString(),

                    messageId:
                        info.messageId

                });


                /*
                 * Save immediately.
                 *
                 * This protects against crashes.
                 */

                saveState();


                successful++;


                console.log(
                    `[STATE] Saved successful send.`
                );

            }


        } catch (error) {

            failed++;

            console.error(
                `\n[ERROR] Failed for ${recipient.company}`
            );

            console.error(
                error.message
            );

            /*
             * IMPORTANT:
             *
             * We do NOT add failed emails to state.sent.
             *
             * Therefore they can be retried on the next run.
             */

        }


        /* -------------------------------------------------
           DELAY
        ------------------------------------------------- */

        /*
         * Don't wait after the final recipient.
         */

        if (i < batch.length - 1) {

            const delay =
                randomDelay();


            console.log(
                `\n[WAIT] Waiting ${Math.round(delay / 1000)} seconds...`
            );


            await sleep(delay);

        }

    }


    /* -----------------------------------------------------
       FINAL SUMMARY
    ----------------------------------------------------- */

    console.log("\n==============================================");
    console.log("              BATCH COMPLETE");
    console.log("==============================================");

    console.log(
        `Mode: ${DRY_RUN ? "DRY RUN" : "LIVE"}`
    );

    console.log(
        `Successful: ${successful}`
    );

    console.log(
        `Failed: ${failed}`
    );


    if (!DRY_RUN) {

        const finalTodayCount =
            getTodaySentCount();

        console.log(
            `Sent today: ${finalTodayCount}/${DAILY_LIMIT}`
        );

    } else {

        console.log(
            `Daily quota consumed: 0/${DAILY_LIMIT}`
        );

    }

}


/* =========================================================
   START
========================================================= */

main().catch(error => {

    console.error(
        "\n[FATAL ERROR]"
    );

    console.error(
        error
    );

    process.exit(1);

});