const express = require("express");
const mysql = require("mysql2");
const cors = require("cors");
const axios = require("axios");
const rateLimit = require("express-rate-limit");
const crypto = require("crypto");

const app = express();
app.use(cors());
app.use(express.json());

/* ================= DATABASE ================= */
const db = mysql.createConnection({
  host: "localhost",
  user: "root",
  password: "cheena",
  database: "student_db"
});

db.connect(err => {
  if (err) console.log(err);
  else console.log("Database Connected");
});

/* ================= RATE LIMIT ================= */
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100
});
app.use(limiter);

/* ================= AUTH MIDDLEWARE ================= */
const authenticate = (req, res, next) => {
  const apiKey = req.headers["x-api-key"];

  if (!apiKey) return res.status(401).json({ error: "API key required" });

  db.query(
    "SELECT * FROM users WHERE api_key = ?",
    [apiKey],
    (err, result) => {
      if (err || result.length === 0) {
        return res.status(403).json({ error: "Invalid API key" });
      }
      next();
    }
  );
};

/* ================= ROUTES ================= */

// Home
app.get("/", (req, res) => {
  res.send("AI Translation API Running");
});

/* -------- GET SUPPORTED LANGUAGES -------- */
app.get("/languages", (req, res) => {
  db.query("SELECT * FROM languages", (err, result) => {
    if (err) return res.status(500).send(err);
    res.json(result);
  });
});

/* -------- TRANSLATE -------- */
app.post("/translate", authenticate, async (req, res) => {
  try {
    const { text, from = "auto", to } = req.body;

    if (!text || !to) {
      return res.status(400).json({ error: "Text and target language required" });
    }

    // Call external AI translation API
    const response = await axios.post("https://libretranslate.de/translate", {
      q: text,
      source: from,
      target: to,
      format: "text"
    });

    const translatedText = response.data.translatedText;

    // Save log
    db.query(
      "INSERT INTO translations (source_text, translated_text, source_lang, target_lang) VALUES (?, ?, ?, ?)",
      [text, translatedText, from, to]
    );

    res.json({
      success: true,
      translatedText
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Translation failed" });
  }
});

/* -------- TRANSLATION LOGS -------- */
app.get("/logs", authenticate, (req, res) => {
  db.query("SELECT * FROM translations ORDER BY created_at DESC", (err, result) => {
    if (err) return res.status(500).send(err);
    res.json(result);
  });
});

/* -------- CREATE API KEY -------- */
app.post("/generate-key", (req, res) => {
  const apiKey = crypto.randomBytes(32).toString("hex");

  db.query(
    "INSERT INTO users (api_key, name) VALUES (?, ?)",
    [apiKey, "developer"],
    (err) => {
      if (err) return res.send(err);
      res.json({ apiKey });
    }
  );
});

/* ================= ERROR HANDLER ================= */
app.use((err, req, res, next) => {
  res.status(500).json({ error: "Internal Server Error" });
});

/* ================= SERVER ================= */
app.listen(8000, () => {
  console.log("Server running on port 8000");
});