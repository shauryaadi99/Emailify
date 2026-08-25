// Splits the personalization into individual sentences so each can be its
// own paragraph instead of one dense block of text.
//
// Same "don't split on abbreviation periods" logic as ai.js's validator
// (B.Tech, Node.js, etc. shouldn't break a sentence).
function splitIntoSentences(personalization) {
    const rawSentences = personalization
        .split(/(?<=[.!?])\s+(?=[A-Z])/)
        .map((s) => s.trim())
        .filter(Boolean);

    return rawSentences;
}

function boldCompanyName(text, company) {
    if (!company) return text;

    // Escape regex special chars in the company name before using it in a
    // RegExp, then wrap matches in <strong>.
    const escaped = company.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(`\\b(${escaped})\\b`, "gi");

    return text.replace(pattern, "<strong>$1</strong>");
}

function buildEmail({
    company,
    recipientEmail,
    subject,
    personalization
}) {
    const sentences = splitIntoSentences(personalization);

    // Plain-text version: sentences as separate lines (no bolding, since
    // plain text can't render it).
    const personalizationText = sentences.join("\n\n");

    // HTML version: each sentence its own <p>, company name bolded.
    const personalizationHtml = sentences
        .map((sentence) => {
            const escaped = escapeHtml(sentence);
            const bolded = boldCompanyName(escaped, company);
            return `    <p>${bolded}</p>`;
        })
        .join("\n\n");

    const text = `
Hi,

I hope you're doing well.

${personalizationText}

I've attached my resume below and I'm dropping a Drive link here as well in case that's easier:

https://drive.google.com/file/d/1gYA0_-e6flDKcEqlHQBNHl4hzh7pR3SK/view?usp=sharing

If there's someone else I should reach out to, please let me know. Thank you for your time!

Regards,
Shaurya Aditya Verma
B.Tech CSE (2027), BIT Mesra
LinkedIn: https://www.linkedin.com/in/shauryaaditya99/
GitHub: https://github.com/shauryaadi99
Portfolio: https://linktr.ee/Shaurya_Aditya_Verma
`.trim();

    const html = `
<div style="font-family: Arial, sans-serif; font-size: 14px; line-height: 1.6; color: #222;">

    <p>Hi,</p>

    <p>I hope you're doing well.</p>

${personalizationHtml}

    <p>
        I've attached my <strong>resume</strong> below and I'm dropping a
        <a href="https://drive.google.com/file/d/1MCNT9sRI6bpyei1DYXdzBM3q8OUTT_Vj/view?usp=sharing">
            Drive link
        </a>
        here as well in case that's easier:
    </p>

    <p>
        <a href="https://drive.google.com/file/d/1MCNT9sRI6bpyei1DYXdzBM3q8OUTT_Vj/view?usp=sharing">
            View Resume
        </a>
    </p>

    <p>
        If there's someone else I should reach out to, please let me know.
        Thank you for your time!
    </p>

    <p>
        Regards,<br>
        <strong>Shaurya Aditya Verma</strong><br>
        B.Tech CSE (2027), BIT Mesra<br>
        LinkedIn:
        <a href="https://www.linkedin.com/in/shauryaaditya99/">
            linkedin.com/in/shauryaaditya99
        </a><br>
        GitHub:
        <a href="https://github.com/shauryaadi99">
            github.com/shauryaadi99
        </a><br>
        Portfolio:
        <a href="https://linktr.ee/Shaurya_Aditya_Verma">
            linktr.ee/Shaurya_Aditya_Verma
        </a>
    </p>

</div>
`.trim();

    return {
        from: process.env.EMAIL_USER,
        to: recipientEmail,
        subject,
        text,
        html
    };
}


function escapeHtml(text) {
    return text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}


module.exports = {
    buildEmail
};