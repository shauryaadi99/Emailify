require("dotenv").config();
const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const jwt = require("jsonwebtoken");

const { generateEmailData } = require("../src/ai");
const { buildEmail } = require("../src/emailBuilder");
const { sendEmail } = require("../src/mailer");

const app = express();

app.use(express.json());
app.use(cookieParser());

// Secret key for JWT signing
const JWT_SECRET = process.env.JWT_SECRET || "default_jwt_secret_key_change_me_in_prod";

// Helper to determine if we are running in production
const isProduction =
  process.env.NODE_ENV === "production" ||
  (process.env.FRONTEND_URL && !process.env.FRONTEND_URL.includes("localhost"));

// CORS Configuration
const allowedOrigin = process.env.FRONTEND_URL;
app.use(
  cors({
    origin: function (origin, callback) {
      // Allow requests with no origin (like mobile apps, curl, or same-origin)
      if (!origin) {
        return callback(null, true);
      }
      
      // Allow the configured FRONTEND_URL
      if (origin === allowedOrigin) {
        return callback(null, true);
      }
      
      // Allow localhost origins during local development
      if (!isProduction && /^https?:\/\/localhost:\d+$/.test(origin)) {
        return callback(null, true);
      }
      
      return callback(new Error("Not allowed by CORS"));
    },
    credentials: true,
  })
);

// Middleware to authenticate requests
function authenticateToken(req, res, next) {
  const token = req.cookies.session_token;
  if (!token) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }

  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }
    req.user = decoded;
    next();
  });
}

// --------------------------------------------------
// AUTH ENDPOINTS
// --------------------------------------------------

// GET /auth/me - Check current authentication status
app.get("/auth/me", (req, res) => {
  const token = req.cookies.session_token;
  if (!token) {
    return res.json({ success: false, authenticated: false });
  }

  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err) {
      return res.json({ success: false, authenticated: false });
    }
    return res.json({ success: true, authenticated: true });
  });
});

// POST /auth/login - Validate credentials and set cookie session
app.post("/auth/login", (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ success: false, message: "Invalid credentials" });
  }

  const trimmedUsername = username.trim();
  const trimmedPassword = password.trim();

  const expectedUsername = process.env.APP_USERNAME;
  const expectedPassword = process.env.APP_PASSWORD;

  if (!expectedUsername || !expectedPassword) {
    console.error("[AUTH ERROR] APP_USERNAME or APP_PASSWORD is not set in backend environment variables.");
    return res.status(500).json({ success: false, message: "Server configuration error" });
  }

  if (trimmedUsername === expectedUsername && trimmedPassword === expectedPassword) {
    // Correct credentials, sign token
    const token = jwt.sign({ username: trimmedUsername }, JWT_SECRET, { expiresIn: "24h" });

    // Set cookie options
    const cookieOptions = {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? "none" : "lax",
      maxAge: 24 * 60 * 60 * 1000, // 24 hours
    };

    res.cookie("session_token", token, cookieOptions);
    return res.json({ success: true, message: "Login successful" });
  }

  return res.status(401).json({ success: false, message: "Invalid credentials" });
});

// POST /auth/logout - Invalidate and clear the session cookie
app.post("/auth/logout", (req, res) => {
  const cookieOptions = {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
  };

  res.clearCookie("session_token", cookieOptions);
  return res.json({ success: true, message: "Logged out successfully" });
});

// --------------------------------------------------
// API ENDPOINTS
// --------------------------------------------------

// POST /api/send - Generate AI email data, build, and send cold outreach email
app.post("/api/send", authenticateToken, async (req, res) => {
  let { email, company } = req.body;

  // Validation
  if (!email || !company) {
    return res.status(400).json({ success: false, message: "Email and company name are required." });
  }

  email = email.trim();
  company = company.trim();

  if (!email || !company) {
    return res.status(400).json({ success: false, message: "Email and company name cannot be empty." });
  }

  // Basic email pattern check
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    return res.status(400).json({ success: false, message: "Please enter a valid recruiter email." });
  }

  try {
    console.log(`[API/SEND] Processing email outreach for ${company} (${email})...`);

    // 1. Generate AI email data
    console.log(`[API/SEND] Generating personalization using AI...`);
    const aiData = await generateEmailData(company);

    // 2. Build email content (plain text + HTML versions)
    console.log(`[API/SEND] Building email...`);
    const emailData = buildEmail({
      company,
      recipientEmail: email,
      subject: aiData.subject,
      personalization: aiData.personalization,
    });

    // 3. Send email using nodemailer logic
    console.log(`[API/SEND] Sending email via Nodemailer...`);
    const info = await sendEmail(emailData);

    console.log(`[API/SEND] Success: Email sent. Message ID: ${info.messageId}`);
    return res.json({
      success: true,
      message: "Email sent successfully",
    });
  } catch (error) {
    console.error(`[API/SEND ERROR] Error processing email pipeline:`, error);
    return res.status(500).json({
      success: false,
      message: "Failed to send email",
    });
  }
});

// Start Express server if run locally directly (port 5000)
if (require.main === module) {
  const PORT = process.env.PORT || 5000;
  app.listen(PORT, () => {
    console.log(`[SERVER] Backend server listening on port ${PORT}`);
  });
}

module.exports = app;
