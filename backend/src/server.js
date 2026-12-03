
import "dotenv/config";
import express from "express";
import http from "node:http";
import path from "node:path";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import { Server } from "socket.io";
import { fileURLToPath } from "node:url";

import { pool } from "./db.js";
import { configureChat } from "./sockets/chat.js";

import authRoutes from "./routes/auth.js";
import paymentRoutes from "./routes/payments.js";
import accountRoutes from "./routes/account.js";
import withdrawalRoutes from "./routes/withdrawals.js";
import chatRoutes from "./routes/chat.js";
import gameRoutes from "./routes/game.js";
import adminRoutes from "./routes/admin.js";

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_URL,
    credentials: true
  }
});

const PORT = Number(process.env.PORT) || 5000;
const here = path.dirname(fileURLToPath(import.meta.url));
const uploadDir = path.resolve(process.env.UPLOAD_DIR || "uploads");

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error("Set a JWT_SECRET of at least 32 characters.");
}

if (!process.env.CLIENT_URL) {
  throw new Error("CLIENT_URL is required.");
}

app.set("io", io);
app.disable("x-powered-by");

app.use(helmet());
app.use(cors({
  origin: process.env.CLIENT_URL,
  credentials: true
}));
app.use(express.json({ limit: "100kb" }));
app.use(express.urlencoded({ extended: false, limit: "100kb" }));
app.use(cookieParser());

app.use("/uploads", express.static(uploadDir, {
  dotfiles: "deny",
  index: false,
  maxAge: "1h"
}));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: "draft-7",
  legacyHeaders: false
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false
});

app.get("/api/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ok", database: "connected" });
  } catch {
    res.status(503).json({ status: "error", database: "unavailable" });
  }
});

app.use("/api", apiLimiter);
app.use("/api/auth", authLimiter, authRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/account", accountRoutes);
app.use("/api/withdrawals", withdrawalRoutes);
app.use("/api/community", chatRoutes);
app.use("/api/game", gameRoutes);
app.use("/api/admin", adminRoutes);

configureChat(io);

app.use((req, res) => {
  res.status(404).json({ error: "API route not found." });
});

app.use((error, _req, res, _next) => {
  console.error(error);

  res.status(500).json({
    error: "An unexpected server error occurred."
  });
});

server.listen(PORT, () => {
  console.log(`SPIN & WIN CASH backend running on port ${PORT}`);
});
