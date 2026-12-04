import {
  setJson,
  methodNotAllowed,
  readJson,
  fail,
  serverError
} from "../_lib/http.js";

import { sql } from "../_lib/db.js";
import { getOrCreateSession, requireSession } from "../_lib/session.js";

export default async function handler(req, res) {
  try {
    const db = sql();

    if (req.method === "GET") {
      const rows = await db`
        SELECT id, display_name, message, created_at
        FROM community_messages
        WHERE status = 'approved'
        ORDER BY created_at DESC
        LIMIT 50
      `;

      return setJson(res, 200, {
        success: true,
        messages: rows
      });
    }

    if (req.method === "POST") {
      const session = await getOrCreateSession(req, res);
      const body = readJson(req);

      const message = String(body.message || "").trim();
      const displayName = String(body.displayName || "Visitor").trim();

      if (!message || message.length > 500) {
        return fail(res, 400, "Message must contain 1 to 500 characters.");
      }

      if (displayName.length > 40) {
        return fail(res, 400, "Display name is too long.");
      }

      const rows = await db`
        INSERT INTO community_messages (
          session_id,
          display_name,
          message,
          status
        )
        VALUES (
          ${session.id},
          ${displayName || "Visitor"},
          ${message},
          'pending'
        )
        RETURNING id
      `;

      return setJson(res, 201, {
        success: true,
        message: "Your comment has been submitted for review.",
        id: rows[0].id
      });
    }

    return methodNotAllowed(res, ["GET", "POST"]);
  } catch (error) {
    return serverError(res, error);
  }
}
