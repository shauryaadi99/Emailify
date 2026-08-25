const fs = require("fs");
const path = require("path");
const dotenv = require("dotenv");
const { GoogleGenerativeAI, SchemaType } = require("@google/generative-ai");
const Groq = require("groq-sdk");

dotenv.config();

// ==========================================================
// CONFIG
// ==========================================================

const GEMINI_MODEL = "gemini-3.6-flash";

// Keep the Groq model in a single constant so it can easily be changed later.
// llama-3.3-70b-versatile was deprecated by Groq; this is their current
// recommended general-purpose replacement.
const GROQ_MODEL = "openai/gpt-oss-120b";

const AI_PROVIDER = (process.env.AI_PROVIDER || "gemini").toLowerCase();

// Word count is the real constraint (matches the 70-110 word spec).
// The char limit below is just a generous sanity ceiling, not the primary
// gate — 110 words can legitimately run past 700 characters.
const MIN_PERSONALIZATION_WORDS = 60;
const MAX_PERSONALIZATION_WORDS = 115;
const MAX_PERSONALIZATION_CHARS = 850;

// ==========================================================
// CANDIDATE PROFILE (source of truth)
// ==========================================================

const candidateProfilePath = path.join(
  __dirname,
  "..",
  "data",
  "candidate_profile.json",
);

const candidateProfile = JSON.parse(
  fs.readFileSync(candidateProfilePath, "utf-8"),
);

// ==========================================================
// AI CLIENTS
// ==========================================================

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

const geminiModel = genAI.getGenerativeModel({
  model: GEMINI_MODEL,
  generationConfig: {
    responseMimeType: "application/json",
    responseSchema: {
      type: SchemaType.OBJECT,
      properties: {
        subject_index: {
          type: SchemaType.INTEGER,
          description: "Integer from 1 to 6 selecting the best subject line.",
        },
        personalization: {
          type: SchemaType.STRING,
          description: "Exactly 3 sentences, 70-110 words.",
        },
      },
      required: ["subject_index", "personalization"],
    },
  },
});

const groqClient = new Groq({
  apiKey: process.env.GROQ_API_KEY,
});

// ==========================================================
// SUBJECT OPTIONS
// ==========================================================

function getSubject(index, company) {
  const subjects = [
    "Software Engineering Opportunity — Shaurya Verma",
    `B.Tech CSE Student Interested in Opportunities at ${company}`,
    "Software Engineering Intern — Shaurya Verma",
    `Exploring Software Engineering Opportunities at ${company}`,
    "CSE Undergraduate — Software Engineering Opportunity",
    `Interested in Software Engineering Opportunities at ${company}`,
  ];

  if (!Number.isInteger(index) || index < 1 || index > subjects.length) {
    throw new Error(`Invalid subject index: ${index}`);
  }

  return subjects[index - 1];
}

// ==========================================================
// SHARED PROMPT (used by both Gemini and Groq)
// ==========================================================

function buildPrompt(company) {
  return `
You are writing a short candidate-introduction paragraph for a
GENERAL cold software-engineering outreach email.

This is NOT an application to a specific job opening. The candidate is
reaching out to ask whether there may be relevant software-engineering
internships, full-time roles, or other suitable engineering
opportunities at the target company.

========================
CANDIDATE INFORMATION RULE
========================

You may use ONLY information contained in the CANDIDATE PROFILE below.

Every claim about the candidate MUST be directly supported by the
candidate profile.

NEVER invent or assume:
- skills
- technologies
- projects
- experience
- responsibilities
- achievements
- metrics
- job titles
- companies
- education
- interests

If a candidate fact is not present in the profile, DO NOT mention it.

========================
COMPANY CONTEXT
========================

You MAY use broad general knowledge about the target company to make
the email feel naturally personalized. You may reference:
- broad industry
- broad products or services
- broad technology or engineering areas
- generally known aspects of the company's work

However, NEVER invent or claim:
- a specific job opening
- a specific recruiter
- a specific team
- an internal project
- an unverified current initiative
- an unverified company statistic
- a specific office/team responsibility
- an interaction between the candidate and the company

Do not imply that the candidate has researched or interacted with the
company unless explicitly stated.

========================
TARGET COMPANY
========================

${company}

========================
CANDIDATE PROFILE
========================

${JSON.stringify(candidateProfile, null, 2)}

========================
SUBJECT OPTIONS
========================

1. Software Engineering Opportunity — Shaurya Verma
2. B.Tech CSE Student Interested in Opportunities at ${company}
3. Software Engineering Intern — Shaurya Verma
4. Exploring Software Engineering Opportunities at ${company}
5. CSE Undergraduate — Software Engineering Opportunity
6. Interested in Software Engineering Opportunities at ${company}

========================
PERSONALIZATION OBJECTIVE
========================

Present the candidate as a WELL-ROUNDED SOFTWARE-ENGINEERING CANDIDATE
by synthesizing multiple parts of the candidate profile, which may
include:

- education
- technical skills
- professional experience
- full-stack projects
- backend engineering
- AI/ML projects
- scalability/performance work
- competitive programming / DSA achievements
- hackathons
- leadership / positions of responsibility
- communication and extracurricular achievements

Combine approximately 3-5 strong facts from DIFFERENT areas of the
profile into a natural narrative. Professional experience is NOT
automatically the most important source — do not default to always
opening with the candidate's job title/company. Vary which facts are
emphasized so the story fits the strongest natural combination for
this company, never sacrificing factual accuracy for variety.

Do NOT simply enumerate resume items.

BAD:
"I know React, Node.js, MongoDB, AWS, LangChain and C++."

BAD:
"I worked at BitAcademia, built Connecting Campuses, built Medisage,
solved 1200+ DSA problems and won hackathons."

Instead, synthesize the information so it reads like a natural,
human-written introduction — not a compressed resume.

========================
STRUCTURE (EXACTLY 3 SENTENCES)
========================

SENTENCE 1: Briefly establish who the candidate is and summarize the
overall technical/engineering profile.

SENTENCE 2: Combine several strong facts from different parts of the
candidate profile and connect them naturally to the target company's
broad area of work.

SENTENCE 3: Express interest in exploring relevant software
engineering internship, full-time, or other suitable opportunities at
the company.

========================
STYLE
========================

Tone: confident, concise, professional, natural, human — not
desperate, not arrogant.

Avoid generic phrases such as:
- "I am passionate about..."
- "I am a perfect fit..."
- "dream company"
- "highly motivated"
- "I have always admired..."
- "exceptional candidate"
- "I believe my skills make me an ideal candidate..."

Avoid excessive flattery. Avoid sounding like a cover letter. Avoid
copying sentences directly from the resume.

========================
LENGTH
========================

Write EXACTLY 3 sentences.
Target approximately 70-100 words.
Maximum 110 words.

========================
OUTPUT
========================

Choose the single subject_index (1-6) that best fits the company and
candidate.

Return ONLY the structured JSON fields:
- subject_index: integer from 1 to 6
- personalization: the 3-sentence string described above

Do not include any other fields.
`.trim();
}

// ==========================================================
// PARSING
// ==========================================================

function parseAIResponse(rawText, providerName) {
  let text = rawText.trim();

  // Defensive fallback only, in case a provider unexpectedly wraps the
  // JSON in markdown fences even though structured output was requested.
  if (text.startsWith("```")) {
    text = text
      .replace(/^```(?:json)?/i, "")
      .replace(/```$/, "")
      .trim();
  }

  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(
      `${providerName} returned invalid JSON: ${error.message}\nRaw response:\n${text}`,
    );
  }
}

// ==========================================================
// VALIDATION
// ==========================================================

function validateResponse(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("AI response is not an object.");
  }

  if (
    !Number.isInteger(data.subject_index) ||
    data.subject_index < 1 ||
    data.subject_index > 6
  ) {
    throw new Error(`Invalid subject_index: ${data.subject_index}`);
  }

  if (
    typeof data.personalization !== "string" ||
    data.personalization.trim().length === 0
  ) {
    throw new Error("Missing or empty personalization.");
  }

  // Only treat . ! ? as a sentence boundary when followed by whitespace or
  // end-of-string. This avoids miscounting periods inside abbreviations or
  // tech terms like "B.Tech", "Node.js", "U.S.", etc. as sentence breaks.
  const sentences = data.personalization
    .split(/[.!?]+(?=\s|$)/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (sentences.length !== 3) {
    throw new Error(
      `Personalization must contain exactly 3 sentences. Got ${sentences.length}.`,
    );
  }

  if (data.personalization.length > MAX_PERSONALIZATION_CHARS) {
    throw new Error(
      `Personalization is too long (${data.personalization.length} chars, max ${MAX_PERSONALIZATION_CHARS}).`,
    );
  }

  const wordCount = data.personalization
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;

  if (
    wordCount < MIN_PERSONALIZATION_WORDS ||
    wordCount > MAX_PERSONALIZATION_WORDS
  ) {
    throw new Error(
      `Personalization word count out of range: ${wordCount} words (expected ${MIN_PERSONALIZATION_WORDS}-${MAX_PERSONALIZATION_WORDS}).`,
    );
  }
}

// ==========================================================
// GEMINI PROVIDER
// ==========================================================

async function generateWithGemini(company) {
  const prompt = buildPrompt(company);

  const result = await geminiModel.generateContent(prompt);
  const rawText = result.response.text().trim();

  console.log("[AI] Gemini raw response:");
  console.log(rawText);

  const parsed = parseAIResponse(rawText, "Gemini");
  validateResponse(parsed);

  return parsed;
}

// ==========================================================
// GROQ PROVIDER
// ==========================================================

async function generateWithGroq(company) {
  const prompt = buildPrompt(company);

  const response = await groqClient.chat.completions.create({
    model: GROQ_MODEL,
    messages: [
      {
        role: "system",
        content:
          "You return only valid JSON matching the requested schema. No markdown, no commentary.",
      },
      { role: "user", content: prompt },
    ],
    response_format: { type: "json_object" },
  });

  const rawText = (response.choices?.[0]?.message?.content || "").trim();

  console.log("[AI] Groq raw response:");
  console.log(rawText);

  const parsed = parseAIResponse(rawText, "Groq");
  validateResponse(parsed);

  return parsed;
}

// ==========================================================
// ORCHESTRATION (Gemini <-> Groq fallback)
// ==========================================================

function resolveProviderOrder() {
  const providers = {
    gemini: { name: "Gemini", run: generateWithGemini },
    groq: { name: "Groq", run: generateWithGroq },
  };

  if (AI_PROVIDER === "groq") {
    return [providers.groq, providers.gemini];
  }

  // Default: gemini primary, groq fallback
  return [providers.gemini, providers.groq];
}

async function generateEmailData(company) {
  const [primary, fallback] = resolveProviderOrder();

  let primaryError;

  console.log(`[AI] Trying ${primary.name}...`);
  try {
    const parsed = await primary.run(company);
    console.log(`[AI] ${primary.name} succeeded.`);
    return {
      company,
      subject: getSubject(parsed.subject_index, company),
      personalization: parsed.personalization,
    };
  } catch (error) {
    primaryError = error;
    console.log(`[AI] ${primary.name} failed: ${error.message}`);
    console.log(`[AI] Trying ${fallback.name} fallback...`);
  }

  try {
    const parsed = await fallback.run(company);
    console.log(`[AI] ${fallback.name} succeeded.`);
    return {
      company,
      subject: getSubject(parsed.subject_index, company),
      personalization: parsed.personalization,
    };
  } catch (fallbackError) {
    console.log(`[AI] ${fallback.name} failed: ${fallbackError.message}`);

    throw new Error(
      `Both AI providers failed.\n\n${primary.name} error:\n${primaryError.message}\n\n${fallback.name} error:\n${fallbackError.message}`,
    );
  }
}

module.exports = {
  generateEmailData,
};