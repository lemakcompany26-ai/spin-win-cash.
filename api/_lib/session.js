
import crypto from "node:crypto";
import { sql } from "./db.js";

const COOKIE_NAME = "swc_session";
const SESSION_DAYS = 7;

function secret() {
  const value = process.env.SESSION_SECRET;

  if (!value || value.length < 32) {
    throw new Error(
      "SESSION_SECRET must be at least 32 characters."
    );
  }

  return value;
}

function sign(token) {
  return crypto
    .createHmac("sha256", secret())
    .update(token)
    .digest("hex");
}

function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));

  return (
    left.length === right.length &&
    crypto.timingSafeEqual(left, right)
  );
}

function parseCookies(req) {
  const header = req.headers.cookie || "";

  return Object.fromEntries(
    header.split(";").map(part => {
      const index = part.indexOf("=");

      if (index < 0) return ["", ""];

      try {
        return [
          part.slice(0, index).trim(),
          decodeURIComponent(part.slice(index + 1).trim())
        ];
      } catch {
        return ["", ""];
      }
    })
  );
}

function cookieOptions() {
  const production = process.env.NODE_ENV === "production";

  if (production) {
    return [
      "Path=/",
      "HttpOnly",
      "Secure",
      "SameSite=None",
      `Max-Age=${SESSION_DAYS * 86400}`
    ].join("; ");
  }

  return [
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${SESSION_DAYS * 86400}`
  ].join("; ");
}

async function findSession(token) {
  const tokenHash = crypto
    .createHash("sha256")
    .update(token)
    .digest("hex");

  const db = sql();

  const rows = await db`
    SELECT id, spin_count, created_at, expires_at
    FROM game_sessions
    WHERE token_hash = ${tokenHash}
      AND expires_at > NOW()
    LIMIT 1
  `;

  return rows[0] || null;
}

export async function getOrCreateSession(req, res) {
  const cookies = parseCookies(req);
  const value = cookies[COOKIE_NAME];

  if (value) {
    const parts = value.split(".");
    const token = parts[0];
    const signature = parts[1];

    if (
      token &&
      signature &&
      safeEqual(signature, sign(token))
    ) {
      const existing = await findSession(token);

      if (existing) {
        return existing;
      }
    }
  }

  const token = crypto.randomBytes(32).toString("hex");

  const tokenHash = crypto
    .createHash("sha256")
    .update(token)
    .digest("hex");

  const db = sql();

  const rows = await db`
    INSERT INTO game_sessions (token_hash, expires_at)
    VALUES (
      ${tokenHash},
      NOW() + INTERVAL '7 days'
    )
    RETURNING id, spin_count, created_at, expires_at
  `;

  res.setHeader(
    "Set-Cookie",
    `${COOKIE_NAME}=${encodeURIComponent(
      token + "." + sign(token)
    )}; ${cookieOptions()}`
  );

  return rows[0];
}

export async function requireSession(req) {
  const cookies = parseCookies(req);
  const value = cookies[COOKIE_NAME];

  if (!value) return null;

  const parts = value.split(".");
  const token = parts[0];
  const signature = parts[1];

  if (
    !token ||
    !signature ||
    !safeEqual(signature, sign(token))
  ) {
    return null;
  }

  return await findSession(token);
}
