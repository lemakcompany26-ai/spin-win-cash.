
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

    const [deposits, payouts, spins, comments] = await Promise.all([
      db`
        SELECT
          COUNT(*) FILTER (WHERE status = 'pending_review')::int AS pending,
          COUNT(*) FILTER (WHERE status = 'approved')::int AS approved,
          COUNT(*) FILTER (WHERE status = 'rejected')::int AS rejected
        FROM manual_deposit_requests
      `,
      db`
        SELECT
          COUNT(*) FILTER (WHERE status IN ('pending_review','processing'))::int AS pending,
          COUNT(*) FILTER (WHERE status = 'paid')::int AS paid,
          COALESCE(SUM(amount) FILTER (WHERE status = 'paid'), 0)::numeric AS total_paid
        FROM payout_requests
      `,
      db`
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE prize_amount > 0)::int AS winners
        FROM game_spins
      `,
      db`
        SELECT COUNT(*)::int AS pending
        FROM community_messages
        WHERE status = 'pending'
      `
    ]);

    return setJson(res, 200, {
      success: true,
      statistics: {
        deposits: deposits[0],
        payouts: payouts[0],
        spins: spins[0],
        comments: comments[0]
      }
    });
  } catch (error) {
    return serverError(res, error);
  }
}
