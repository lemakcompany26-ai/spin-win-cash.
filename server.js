
import express from "express";
import cors from "cors";
import dotenv from "dotenv";

import sessionHandler from "./api/session.js";

dotenv.config();

const app = express();

app.set("trust proxy", 1);

app.use(cors({
  origin: process.env.FRONTEND_URL,
  credentials: true
}));

app.use(express.json({ limit: "1mb" }));

app.get("/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Cash & Win backend is running"
  });
});

app.get("/", (req, res) => {
  res.json({
    success: true,
    service: "Cash & Win API"
  });
});

// Existing session API
app.all("/api/session", async (req, res) => {
  try {
    await sessionHandler(req, res);
  } catch (error) {
    console.error("Session route error:", error);

    if (!res.headersSent) {
      res.status(500).json({
        success: false,
        error: "Session service temporarily unavailable."
      });
    }
  }
});

const PORT = process.env.PORT || 10000;

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Cash & Win API listening on port ${PORT}`);
});
