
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
        id,
        session_id,
        spin_id,
        payment_method,
        amount,
        currency,
        depositor_name,
        transfer_reference,
        transfer_date,
        status,
        admin_notes,
        receipt_filename,
        receipt_mime_type,
        receipt_bytes,
        receipt_uploaded_at,
        created_at,
        updated_at,
        CASE
          WHEN receipt_public_id IS NOT NULL THEN TRUE
          ELSE FALSE
        END AS receipt_available
      FROM manual_deposit_requests
      ORDER BY
        CASE
          WHEN status = 'pending_review' THEN 0
          ELSE 1
        END,
        created_at DESC
      LIMIT 200
    `;

    const deposits = rows.map(row => {
      const {
        receipt_available,
        receipt_filename,
        receipt_mime_type,
        receipt_bytes,
        receipt_uploaded_at,
        ...deposit
      } = row;

      return {
        ...deposit,
        receipt: receipt_available
          ? {
              available: true,
              filename: receipt_filename,
              mimeType: receipt_mime_type,
              sizeBytes: Number(receipt_bytes || 0),
              uploadedAt: receipt_uploaded_at
            }
          : {
              available: false
            }
      };
    });

    return setJson(res, 200, {
      success: true,
      total: deposits.length,
      deposits
    });

  } catch (error) {
    console.error("Admin deposits error:", error);
    return serverError(res, error);
  }
}
