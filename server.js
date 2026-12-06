
import express from "express";
import dotenv from "dotenv";

dotenv.config();

import { serverError } from "./api/_lib/http.js";

import sessionHandler from "./api/session.js";
import banksHandler from "./api/banks.js";

import spinHandler from "./api/game/spin.js";

import quizCurrentHandler from "./api/quiz/current.js";
import quizAnswerHandler from "./api/quiz/answer.js";

import communityMediaHandler from "./api/community/media.js";
import communityPresenceHandler from "./api/community/presence.js";
import communityMessagesHandler from "./api/community/messages.js";

import depositSubmitHandler from "./api/deposit/submit.js";
import payoutSubmitHandler from "./api/payout/submit.js";
import accountStatusHandler from "./api/account/status.js";

import adminLoginHandler from "./api/admin/login.js";
import adminMeHandler from "./api/admin/me.js";
import adminLogoutHandler from "./api/admin/logout.js";

import adminDashboardHandler from "./api/admin/dashboard.js";
import adminDepositsHandler from "./api/admin/deposits.js";
import adminDepositReviewHandler from "./api/admin/deposit-review.js";
import adminPayoutsHandler from "./api/admin/payouts.js";
import adminPayoutUpdateHandler from "./api/admin/payout-update.js";
import adminReceiptViewHandler from "./api/admin/receipt-view.js";
import adminCommentsHandler from "./api/admin/comments.js";

const app = express();

app.set("trust proxy", 1);

const allowedOrigins = [
  process.env.FRONTEND_URL,
  ...(process.env.FRONTEND_URLS || "").split(",")
]
  .map(origin => origin?.trim().replace(/\/$/, ""))
  .filter(Boolean);

app.use((req, res, next) => {
  const origin = req.headers.origin;

  res.vary("Origin");

  if (origin && allowedOrigins.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader(
      "Access-Control-Allow-Methods",
      "GET, POST, OPTIONS"
    );
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization"
    );
  }

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  next();
});

app.use(express.json({ limit: "1mb" }));

app.get("/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Cash & Win backend is running"
  });
});

app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    service: "Cash & Win API"
  });
});

function registerRoute(path, methods, handler) {
  app.all(path, async (req, res) => {
    if (!methods.includes(req.method)) {
      res.setHeader("Allow", methods.join(", "));

      return res.status(405).json({
        success: false,
        error: "Method not allowed."
      });
    }

    try {
      await handler(req, res);
    } catch (error) {
      console.error(`Route error: ${path}`, error);
      return serverError(res, error);
    }
  });
}

// USER SESSION
registerRoute("/api/session", ["GET"], sessionHandler);

// BANKS
registerRoute("/api/banks", ["GET"], banksHandler);

// GAME
registerRoute("/api/game/spin", ["POST"], spinHandler);

// QUIZ
registerRoute("/api/quiz/current", ["GET"], quizCurrentHandler);
registerRoute("/api/quiz/answer", ["POST"], quizAnswerHandler);

// COMMUNITY
registerRoute(
  "/api/community/messages",
  ["GET", "POST"],
  communityMessagesHandler
);

registerRoute(
  "/api/community/presence",
  ["GET", "POST"],
  communityPresenceHandler
);

registerRoute(
  "/api/community/media",
  ["GET", "POST"],
  communityMediaHandler
);

// DEPOSITS AND PAYOUTS
registerRoute(
  "/api/deposit/submit",
  ["POST"],
  depositSubmitHandler
);

registerRoute(
  "/api/payout/submit",
  ["POST"],
  payoutSubmitHandler
);

// USER ACCOUNT
registerRoute(
  "/api/account/status",
  ["GET"],
  accountStatusHandler
);

// ADMIN AUTHENTICATION
registerRoute("/api/admin/login", ["POST"], adminLoginHandler);
registerRoute("/api/admin/me", ["GET"], adminMeHandler);
registerRoute("/api/admin/logout", ["POST"], adminLogoutHandler);

// ADMIN DASHBOARD
registerRoute(
  "/api/admin/dashboard",
  ["GET"],
  adminDashboardHandler
);

// ADMIN DEPOSITS
registerRoute(
  "/api/admin/deposits",
  ["GET"],
  adminDepositsHandler
);

registerRoute(
  "/api/admin/deposit-review",
  ["POST"],
  adminDepositReviewHandler
);

// ADMIN RECEIPTS
registerRoute(
  "/api/admin/receipt-view",
  ["GET"],
  adminReceiptViewHandler
);

// ADMIN PAYOUTS
registerRoute(
  "/api/admin/payouts",
  ["GET"],
  adminPayoutsHandler
);

registerRoute(
  "/api/admin/payout-update",
  ["POST"],
  adminPayoutUpdateHandler
);

// ADMIN COMMUNITY COMMENTS
registerRoute(
  "/api/admin/comments",
  ["GET", "POST"],
  adminCommentsHandler
);

// START SERVER
const PORT = process.env.PORT || 10000;

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Cash & Win API listening on port ${PORT}`);
});
