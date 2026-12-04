
import { sql } from "../_lib/db.js";
import {
  setJson,
  methodNotAllowed,
  fail,
  serverError
} from "../_lib/http.js";
import { requireSession } from "../_lib/session.js";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return methodNotAllowed(res, ["GET"]);
  }

  try {
    const session = await requireSession(req);
    if (!session) return fail(res, 401, "Session not found.");

    const db = sql();

    const [deposits, payouts, messages] = await Promise.all([
      db`
        SELECT id, amount, currency, payment_method, status,
               admin_notes, created_at, reviewed_at
        FROM manual_deposit_requests
        WHERE session_id = ${session.id}
        ORDER BY created_at DESC
        LIMIT 10
      `,
      db`
        SELECT id, amount, currency, payout_method, status,
               admin_notes, transfer_reference, created_at, updated_at
        FROM payout_requests
        WHERE session_id = ${session.id}
        ORDER BY created_at DESC
        LIMIT 10
      `,
      db`
        SELECT id, subject, message, status, created_at
        FROM user_messages
        WHERE session_id = ${session.id}
        ORDER BY created_at DESC
        LIMIT 20
      `
    ]);

    return setJson(res, 200, {
      success: true,
      deposits,
      payouts,
      messages
    });
  } catch (error) {
    return serverError(res, error);
  }
}
