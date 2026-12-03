
import jwt from "jsonwebtoken";
import { query } from "../db.js";

export async function requireAuth(req, res, next) {
  try {
    const token = req.cookies?.token;

    if (!token) {
      return res.status(401).json({ error: "Please log in." });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const result = await query(
      "SELECT id, name, email, role FROM users WHERE id = $1",
      [decoded.userId]
    );

    if (!result.rows.length) {
      return res.status(401).json({ error: "Account not found." });
    }

    req.user = result.rows[0];
    next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired session." });
  }
}

export function requireAdmin(req, res, next) {
  if (req.user?.role !== "admin") {
    return res.status(403).json({ error: "Administrator access required." });
  }

  next();
}
