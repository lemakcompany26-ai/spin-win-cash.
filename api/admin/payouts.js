
import { sql } from "../_lib/db.js";
import {
  setJson,
  methodNotAllowed,
  fail,
  serverError
} from "../_lib/http.js";
import { requireAdmin } from "../_lib/admin-auth.js";
import { decryptPayoutDetails } from "../_lib/payout-crypto.js";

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
        country, payout_method, currency, encrypted_details,
        amount, status, admin_notes, transfer_reference,
        created_at, updated_at
      FROM payout_requests
      ORDER BY created_at DESC
      LIMIT 200
    `;

    const payouts = rows.map(row => {
      let payoutDetails = null;

      try {
        payoutDetails = decryptPayoutDetails(row.encrypted_details);
      } catch {
        payoutDetails = { error: "Unable to decrypt payout details." };
      }

      const { encrypted_details, ...safeRow } = row;

      return {
        ...safeRow,
        payoutDetails
      };
    });

    return setJson(res, 200, {
      success: true,
      payouts
    });
  } catch (error) {
    return serverError(res, error);
  }
}
