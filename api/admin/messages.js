
import { sql } from "../_lib/db.js";
import {
  setJson,
  methodNotAllowed,
  readJson,
  fail,
  serverError
} from "../_lib/http.js";
import { requireAdmin } from "../_lib/admin-auth.js";

export default async function handler(req, res) {
  if (!requireAdmin(req)) {
    return fail(res, 401, "Administrator login required.");
  }

  try {
    const db = sql();

    if (req.method === "GET") {
      const rows = await db`
        SELECT id, session_id, subject, message, status, created_at
        FROM user_messages
        ORDER BY created_at DESC
        LIMIT 200
      `;

      return setJson(res, 200, {
        success: true,
        messages: rows
      });
    }

    if (req.method === "POST") {
      const body = readJson(req);
      const sessionId = String(body.sessionId || "");
      const subject = String(body.subject || "").trim();
      const message = String(body.message || "").trim();

      if (!/^[0-9a-f-]{36}$/i.test(sessionId)) {
        return fail(res, 400, "Invalid visitor session.");
      }

      if (!subject || subject.length > 150 || !message || message.length > 3000) {
        return fail(res, 400, "Enter a subject and message.");
      }

      const rows = await db`
        INSERT INTO user_messages (session_id, subject, message)
        VALUES (${sessionId}, ${subject}, ${message})
        RETURNING id
      `;

      return setJson(res, 201, {
        success: true,
        message: "Private message sent.",
        id: rows[0].id
      });
    }

    return methodNotAllowed(res, ["GET", "POST"]);
  } catch (error) {
    return serverError(res, error);
  }
}
