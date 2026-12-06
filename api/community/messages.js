
import {
  setJson,
  methodNotAllowed,
  readJson,
  fail,
  serverError
} from "../_lib/http.js";

import { sql } from "../_lib/db.js";
import { getOrCreateSession } from "../_lib/session.js";

export default async function handler(req, res) {
  try {
    const db = sql();

    // GET: Return publicly visible community messages.
    if (req.method === "GET") {
      const rows = await db`
        SELECT
          id,
          display_name,
          message,
          created_at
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

    // POST: Publish a new text message immediately.
    if (req.method === "POST") {
      const session = await getOrCreateSession(req, res);

      if (!session || !session.id) {
        return fail(res, 401, "Unable to create your community session. Please try again.");
      }

      const body = readJson(req) || {};

      const message =
        typeof body.message === "string"
          ? body.message.trim()
          : "";

      const displayName =
        typeof body.displayName === "string"
          ? body.displayName.trim()
          : "Visitor";

      if (!message || message.length > 500) {
        return fail(
          res,
          400,
          "Message must contain 1 to 500 characters."
        );
      }

      if (displayName.length > 40) {
        return fail(
          res,
          400,
          "Display name must not exceed 40 characters."
        );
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
          'approved'
        )
        RETURNING
          id,
          display_name,
          message,
          created_at
      `;

      return setJson(res, 201, {
        success: true,
        message: "Your message has been published successfully!",
        published: true,
        data: rows[0]
      });
    }

    return methodNotAllowed(res, ["GET", "POST"]);

  } catch (error) {
    console.error("Community messages error:", error);
    return serverError(res, error);
  }
}
