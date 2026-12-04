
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
  if (req.method !== "POST") {
    return methodNotAllowed(res, ["POST"]);
  }

  if (!requireAdmin(req)) {
    return fail(res, 401, "Administrator login required.");
  }

  try {
    const body = readJson(req);
    const id = String(body.id || "");
    const decision = String(body.decision || "");
    const notes = String(body.notes || "").slice(0, 1000);

    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      return fail(res, 400, "Invalid deposit ID.");
    }

    if (!["approved", "rejected"].includes(decision)) {
      return fail(res, 400, "Choose approved or rejected.");
    }

    if (decision === "approved" && body.bankVerified !== true) {
      return fail(
        res,
        400,
        "Confirm that the actual payment is visible in the receiving account."
      );
    }

    const db = sql();

    const rows = await db`
      UPDATE manual_deposit_requests
      SET
        status = ${decision},
        admin_notes = ${notes},
        reviewed_at = NOW()
      WHERE id = ${id}
        AND status = 'pending_review'
      RETURNING id, session_id, spin_id, status
    `;

    if (!rows.length) {
      return fail(res, 404, "Pending deposit not found.");
    }

    if (decision === "approved") {
      await db`
        UPDATE game_spins
        SET
          manual_skip_status = 'approved',
          result_status = 'skip_approved_pending_review'
        WHERE id = ${rows[0].spin_id}
      `;
    } else {
      await db`
        UPDATE game_spins
        SET manual_skip_status = 'rejected'
        WHERE id = ${rows[0].spin_id}
      `;
    }

    await db`
      INSERT INTO admin_activity (
        admin_email, action, record_type, record_id, details
      )
      VALUES (
        ${process.env.ADMIN_EMAIL},
        ${decision === "approved" ? "deposit_approved" : "deposit_rejected"},
        'deposit',
        ${id},
        ${JSON.stringify({ notes })}
      )
    `;

    return setJson(res, 200, {
      success: true,
      message: `Deposit ${decision}.`,
      deposit: rows[0]
    });
  } catch (error) {
    return serverError(res, error);
  }
}
