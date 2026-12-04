
import { sql } from "../_lib/db.js";
import {
  setJson,
  methodNotAllowed,
  fail,
  serverError
} from "../_lib/http.js";
import { requireAdmin } from "../_lib/admin-auth.js";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return methodNotAllowed(res, ["GET"]);
  }

  if (!requireAdmin(req)) {
    return fail(res, 401, "Administrator login required.");
  }

  try {
    const db = sql();

    const rows = await db`
      SELECT
        id, session_id, spin_id, full_name, email, whatsapp,
        amount, status, admin_notes, created_at, updated_at
      FROM payout_requests
      ORDER BY created_at DESC
      LIMIT 200
    `;

    return setJson(res, 200, {
      success: true,
      payouts: rows
    });
  } catch (error) {
    return serverError(res, error);
  }
}
