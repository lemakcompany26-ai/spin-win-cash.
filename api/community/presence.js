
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

    if (req.method === "GET") {
      const rows = await db`
        SELECT
          display_name,
          COUNT(*) OVER() AS total_typing
        FROM community_presence
        WHERE last_seen_at > NOW() - INTERVAL '90 seconds'
          AND typing_until > NOW()
        ORDER BY typing_until DESC
        LIMIT 2
      `;

      const countRows = await db`
        SELECT COUNT(*)::int AS active_count
        FROM community_presence
        WHERE last_seen_at > NOW() - INTERVAL '90 seconds'
      `;

      return setJson(res, 200, {
        success: true,
        activeCount: countRows[0]?.active_count || 0,
        typing: rows.map(row => row.display_name)
      });
    }

    if (req.method === "POST") {
      const session = await getOrCreateSession(req, res);
      const body = readJson(req) || {};

      const displayName = String(
        body.displayName || "Guest"
      ).trim().slice(0, 40);

      const isTyping = body.isTyping === true;

      await db`
        INSERT INTO community_presence (
          session_key,
          display_name,
          last_seen_at,
          typing_until
        )
        VALUES (
          ${String(session.id)},
          ${displayName || "Guest"},
          NOW(),
          CASE
            WHEN ${isTyping}
            THEN NOW() + INTERVAL '15 seconds'
            ELSE NULL
          END
        )
        ON CONFLICT (session_key)
        DO UPDATE SET
          display_name = EXCLUDED.display_name,
          last_seen_at = NOW(),
          typing_until = EXCLUDED.typing_until
      `;

      return setJson(res, 200, {
        success: true,
        message: "Presence updated."
      });
    }

    return methodNotAllowed(res, ["GET", "POST"]);
  } catch (error) {
    return serverError(res, error);
  }
}
