
import crypto from "node:crypto";

const COOKIE_NAME = "cashwin_admin";
const SESSION_DURATION = 8 * 60 * 60 * 1000;

function getSecret() {
  const secret = process.env.ADMIN_SESSION_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error("ADMIN_SESSION_SECRET must be at least 32 characters.");
  }

  return secret;
}

function sign(value) {
  return crypto
    .createHmac("sha256", getSecret())
    .update(value)
    .digest("hex");
}

function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));

  return left.length === right.length &&
    crypto.timingSafeEqual(left, right);
}

function getCookie(req) {
  const cookies = (req.headers.cookie || "").split(";");

  for (const item of cookies) {
    const [name, ...parts] = item.trim().split("=");

    if (name === COOKIE_NAME) {
      return decodeURIComponent(parts.join("="));
    }
  }

  return null;
}

function cookieSettings() {
  const secure = process.env.NODE_ENV === "production"
    ? "; Secure"
    : "";

  return `Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_DURATION / 1000}${secure}`;
}

export function createAdminSession(res) {
  const expires = Date.now() + SESSION_DURATION;
  const nonce = crypto.randomBytes(32).toString("hex");
  const payload = `${expires}.${nonce}`;
  const value = `${payload}.${sign(payload)}`;

  res.setHeader(
    "Set-Cookie",
    `${COOKIE_NAME}=${encodeURIComponent(value)}; ${cookieSettings()}`
  );
}

export function clearAdminSession(res) {
  const secure = process.env.NODE_ENV === "production"
    ? "; Secure"
    : "";

  res.setHeader(
    "Set-Cookie",
    `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure}`
  );
}

export function requireAdmin(req) {
  const value = getCookie(req);

  if (!value) return false;

  const parts = value.split(".");

  if (parts.length !== 3) return false;

  const [expires, nonce, signature] = parts;
  const payload = `${expires}.${nonce}`;

  if (!/^\d+$/.test(expires)) return false;
  if (!/^[a-f0-9]{64}$/i.test(nonce)) return false;
  if (!/^[a-f0-9]{64}$/i.test(signature)) return false;

  if (Number(expires) < Date.now()) return false;

  return safeEqual(signature, sign(payload));
}

export function verifyAdminCredentials(email, password) {
  const adminEmail = process.env.ADMIN_EMAIL;
  const adminPassword = process.env.ADMIN_PASSWORD;

  if (!adminEmail || !adminPassword) {
    throw new Error("Admin credentials are not configured.");
  }

  return (
    safeEqual(
      String(email || "").trim().toLowerCase(),
      adminEmail.trim().toLowerCase()
    ) &&
    safeEqual(String(password || ""), adminPassword)
  );
}
