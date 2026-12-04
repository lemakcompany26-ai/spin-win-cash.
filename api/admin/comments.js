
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
        SELECT id, session_id, display_name, message, status, created_at
        FROM community_messages
        ORDER BY created_at DESC
        LIMIT 200
      `;

      return setJson(res, 200, {
        success: true,
        comments: rows
      });
    }

    if (req.method === "POST") {
      const body = readJson(req);
      const id = String(body.id || "");
      const status = String(body.status || "");

      if (!/^[0-9a-f-]{36}$/i.test(id)) {
        return fail(res, 400, "Invalid comment ID.");
      }

      if (!["approved", "rejected"].includes(status)) {
        return fail(res, 400, "Invalid moderation decision.");
      }

      const rows = await db`
        UPDATE community_messages
        SET status = ${status}
        WHERE id = ${id}
        RETURNING id, status
      `;

      if (!rows.length) {
        return fail(res, 404, "Comment not found.");
      }

      return setJson(res, 200, {
        success: true,
        comment: rows[0]
      });
    }

    return methodNotAllowed(res, ["GET", "POST"]);
  } catch (error) {
    return serverError(res, error);
  }
}
