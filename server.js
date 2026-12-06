
import express from "express";
import dotenv from "dotenv";

dotenv.config();

import { serverError } from "./api/_lib/http.js";

import sessionHandler from "./api/session.js";
import banksHandler from "./api/banks.js";

import spinHandler from "./api/game/spin.js";
import countrySelectHandler from "./api/country/select.js";

import quizCurrentHandler from "./api/quiz/current.js";
import quizAnswerHandler from "./api/quiz/answer.js";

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

// CORS
app.use((req, res, next) => {
  const allowedOrigin = process.env.FRONTEND_URL;
  const origin = req.headers.origin;

  res.vary("Origin");

  if (origin && allowedOrigin && origin === allowedOrigin) {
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

// Health checks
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

// API route registration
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
      return serverError(res, error);
    }
  });
}

// User session
registerRoute("/api/session", ["GET"], sessionHandler);

// Country selection
registerRoute(
  "/api/country/select",
  ["POST"],
  countrySelectHandler
);

// Banks
registerRoute("/api/banks", ["GET"], banksHandler);

// Game
registerRoute("/api/game/spin", ["POST"], spinHandler);

// Quiz
registerRoute("/api/quiz/current", ["GET"], quizCurrentHandler);
registerRoute("/api/quiz/answer", ["POST"], quizAnswerHandler);

// Community
registerRoute(
  "/api/community/messages",
  ["GET", "POST"],
  communityMessagesHandler
);

// Deposits and payouts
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

// User account history
registerRoute(
  "/api/account/status",
  ["GET"],
  accountStatusHandler
);

// Admin authentication
registerRoute(
  "/api/admin/login",
  ["POST"],
  adminLoginHandler
);

registerRoute(
  "/api/admin/me",
  ["GET"],
  adminMeHandler
);

registerRoute(
  "/api/admin/logout",
  ["POST"],
  adminLogoutHandler
);

// Admin dashboard
registerRoute(
  "/api/admin/dashboard",
  ["GET"],
  adminDashboardHandler
);

// Admin deposits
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

// Secure receipt viewing
registerRoute(
  "/api/admin/receipt-view",
  ["GET"],
  adminReceiptViewHandler
);

// Admin payouts
registerRoute(
  "/api/admin/payouts",
  ["GET"],
  adminPayoutsHandler
);

// Admin community comments management
registerRoute(
  "/api/admin/comments",
  ["GET", "POST"],
  adminCommentsHandler
);

registerRoute(
  "/api/admin/payout-update",
  ["POST"],
  adminPayoutUpdateHandler
);

// Start server
const PORT = process.env.PORT || 10000;

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Cash & Win API listening on port ${PORT}`);
});
// Admin community comments management
registerRoute(
  "/api/admin/comments",
  ["GET", "POST"],
  adminCommentsHandler
);
