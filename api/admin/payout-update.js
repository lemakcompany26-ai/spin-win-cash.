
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
    const status = String(body.status || "");
    const reference = String(body.transferReference || "").trim();
    const notes = String(body.notes || "").slice(0, 1000);

    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      return fail(res, 400, "Invalid payout ID.");
    }

    if (!["pending_review", "processing", "rejected", "paid"].includes(status)) {
      return fail(res, 400, "Invalid payout status.");
    }

    if (status === "paid") {
      if (reference.length < 4 || reference.length > 150) {
        return fail(res, 400, "Enter the actual transfer reference.");
      }

      if (body.transferConfirmed !== true) {
        return fail(res, 400, "Confirm that the transfer was actually completed.");
      }
    }

    const db = sql();

    const rows = await db`
      UPDATE payout_requests
      SET
        status = ${status},
        transfer_reference = ${
          status === "paid" ? reference : null
        },
        admin_notes = ${notes},
        updated_at = NOW()
      WHERE id = ${id}
        AND status <> 'paid'
      RETURNING id, session_id, spin_id, amount, currency,
                status, transfer_reference
    `;

    if (!rows.length) {
      return fail(res, 404, "Payout not found or already completed.");
    }

    if (status === "paid") {
      await db`
        UPDATE game_spins
        SET result_status = 'paid'
        WHERE id = ${rows[0].spin_id}
      `;
    }

    await db`
      INSERT INTO admin_activity (
        admin_email, action, record_type, record_id, details
      )
      VALUES (
        ${process.env.ADMIN_EMAIL},
        ${"payout_" + status},
        'payout',
        ${id},
        ${JSON.stringify({ transferReference: status === "paid" ? reference : null, notes })}
      )
    `;

    return setJson(res, 200, {
      success: true,
      message: `Payout status updated to ${status}.`,
      payout: rows[0]
    });
  } catch (error) {
    return serverError(res, error);
  }
}
