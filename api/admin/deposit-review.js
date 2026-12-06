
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

    const id = String(body.id || "").trim();
    const decision = String(body.decision || "").trim();
    const notes = String(body.notes || "").trim().slice(0, 1000);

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

    /*
      A single SQL statement performs:
      1. Deposit review.
      2. Matching spin update.
      3. Admin activity recording.

      The database statement succeeds as a unit.
    */

    const result = await db`
      WITH target_deposit AS (
        SELECT
          d.id,
          d.session_id,
          d.spin_id,
          d.status AS old_status
        FROM manual_deposit_requests d
        INNER JOIN game_spins gs
          ON gs.id = d.spin_id
         AND gs.session_id = d.session_id
        WHERE d.id = ${id}
        LIMIT 1
      ),

      reviewed_deposit AS (
        UPDATE manual_deposit_requests d
        SET
          status = ${decision},
          admin_notes = ${notes},
          reviewed_at = NOW(),
          updated_at = NOW()
        FROM target_deposit t
        WHERE d.id = t.id
          AND t.old_status = 'pending_review'
          AND d.status = 'pending_review'
        RETURNING
          d.id,
          d.session_id,
          d.spin_id,
          d.status,
          d.amount,
          d.currency,
          d.payment_method
      ),

      updated_spin AS (
        UPDATE game_spins gs
        SET
          manual_skip_status = ${decision},
          result_status = CASE
            WHEN ${decision} = 'approved'
              THEN 'skip_approved_pending_review'
            ELSE 'pending_verification'
          END
        FROM reviewed_deposit d
        WHERE gs.id = d.spin_id
          AND gs.session_id = d.session_id
        RETURNING gs.id
      ),

      activity AS (
        INSERT INTO admin_activity (
          admin_email,
          action,
          record_type,
          record_id,
          details
        )
        SELECT
          ${process.env.ADMIN_EMAIL || "admin"},
          ${decision === "approved"
            ? "deposit_approved"
            : "deposit_rejected"},
          'deposit',
          d.id,
          ${JSON.stringify({
            notes,
            actualPaymentVerified: decision === "approved"
          })}::jsonb
        FROM reviewed_deposit d
        INNER JOIN updated_spin gs
          ON gs.id = d.spin_id
        RETURNING id
      )

      SELECT
        d.id,
        d.session_id,
        d.spin_id,
        d.status,
        d.amount,
        d.currency,
        d.payment_method
      FROM reviewed_deposit d
      INNER JOIN updated_spin gs
        ON gs.id = d.spin_id
      INNER JOIN activity a
        ON TRUE
    `;

    if (!result.length) {
      return fail(
        res,
        404,
        "Pending deposit not found, already reviewed, or its linked spin is invalid."
      );
    }

    return setJson(res, 200, {
      success: true,
      message: `Deposit ${decision}.`,
      deposit: result[0]
    });

  } catch (error) {
    return serverError(res, error);
  }
}
