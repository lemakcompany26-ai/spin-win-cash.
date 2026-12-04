import {
  setJson,
  methodNotAllowed,
  readJson,
  fail,
  serverError
} from "../_lib/http.js";

import { sql } from "../_lib/db.js";
import { requireSession } from "../_lib/session.js";
import { encryptPayoutDetails } from "../_lib/payout-crypto.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return methodNotAllowed(res, ["POST"]);
  }

  try {
    const session = await requireSession(req);

    if (!session) {
      return fail(res, 401, "Your session has expired. Refresh the page.");
    }

    const body = readJson(req);

    const fullName = String(body.fullName || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const whatsapp = String(body.whatsapp || "").trim();
    const country = String(body.country || "").trim();
    const bankName = String(body.bankName || "").trim();
    const accountHolder = String(body.accountHolder || "").trim();
    const accountNumber = String(body.accountNumber || "").trim();

    if (
      !fullName ||
      !email ||
      !whatsapp ||
      !country ||
      !bankName ||
      !accountHolder ||
      !accountNumber
    ) {
      return fail(res, 400, "Complete all required payout details.");
    }

    if (
      fullName.length > 100 ||
      email.length > 254 ||
      whatsapp.length > 30 ||
      country.length > 80 ||
      bankName.length > 120 ||
      accountHolder.length > 100 ||
      accountNumber.length > 100
    ) {
      return fail(res, 400, "One or more payout fields are too long.");
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return fail(res, 400, "Enter a valid email address.");
    }

    const db = sql();

    const spins = await db`
      SELECT id, prize_amount, result_status
      FROM game_spins
      WHERE session_id = ${session.id}
      LIMIT 1
    `;

    if (!spins.length || Number(spins[0].prize_amount) <= 0) {
      return fail(res, 403, "No winning spin was found for this session.");
    }

    if (spins[0].result_status !== "quiz_passed_pending_review") {
      return fail(
        res,
        403,
        "Your quiz must be passed before submitting a payout claim."
      );
    }

    const payoutDetails = {
      country,
      bankName,
      accountHolder,
      accountNumber,
      additionalBankDetails: body.additionalBankDetails || {}
    };

    const encryptedDetails = encryptPayoutDetails(payoutDetails);

    const inserted = await db`
      INSERT INTO payout_requests (
        session_id,
        spin_id,
        full_name,
        email,
        whatsapp,
        encrypted_details,
        amount,
        status
      )
      VALUES (
        ${session.id},
        ${spins[0].id},
        ${fullName},
        ${email},
        ${whatsapp},
        ${encryptedDetails},
        ${Number(spins[0].prize_amount)},
        'pending_review'
      )
      ON CONFLICT (session_id) DO NOTHING
      RETURNING id
    `;

    if (!inserted.length) {
      return fail(res, 409, "A payout claim has already been submitted.");
    }

    await db`
      UPDATE game_spins
      SET result_status = 'claim_submitted'
      WHERE id = ${spins[0].id}
    `;

    return setJson(res, 201, {
      success: true,
      message: "Your payout claim has been submitted for review.",
      claimId: inserted[0].id,
      status: "pending_review"
    });
  } catch (error) {
    return serverError(res, error);
  }
      }
