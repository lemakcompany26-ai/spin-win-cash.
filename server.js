
import express from "express";
import cors from "cors";
import dotenv from "dotenv";

import sessionHandler from "./api/session.js";
import spinHandler from "./api/game/spin.js";
import quizCurrentHandler from "./api/quiz/current.js";
import quizAnswerHandler from "./api/quiz/answer.js";
import communityMessagesHandler from "./api/community/messages.js";
import countrySelectHandler from "./api/country/select.js";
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

app.all("/api/session", async (req, res) => {
  await sessionHandler(req, res);
});

app.all("/api/game/spin", async (req, res) => {
  await spinHandler(req, res);
});

app.all("/api/quiz/current", async (req, res) => {
  await quizCurrentHandler(req, res);
});

app.all("/api/quiz/answer", async (req, res) => {
  await quizAnswerHandler(req, res);
});

app.all("/api/community/messages", async (req, res) => {
  await communityMessagesHandler(req, res);
});

app.post("/api/country/select", async (req, res) => {
  await countrySelectHandler(req, res);
});

const PORT = process.env.PORT || 10000;

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Cash & Win API listening on port ${PORT}`);
});
