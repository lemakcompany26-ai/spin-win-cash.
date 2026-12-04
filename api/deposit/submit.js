
import { sql } from "../_lib/db.js";
import {
  setJson,
  methodNotAllowed,
  readJson,
  fail,
  serverError
} from "../_lib/http.js";
import { requireSession } from "../_lib/session.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return methodNotAllowed(res, ["POST"]);
  }

  try {
    const session = await requireSession(req);
    if (!session) return fail(res, 401, "Please refresh your session.");

    const body = readJson(req);
    const method = String(body.paymentMethod || "");
    const payerName = String(body.payerName || "").trim();
    const reference = String(body.paymentReference || "").trim();
    const dateValue = String(body.transferDate || "").trim();

    if (!["wema_bank", "paypal"].includes(method)) {
      return fail(res, 400, "Choose a supported payment method.");
    }

    if (payerName.length < 2 || payerName.length > 120) {
      return fail(res, 400, "Enter the payer's full name.");
    }

    if (reference.length < 4 || reference.length > 150) {
      return fail(res, 400, "Enter a valid transfer reference.");
    }

    let amount;
    let currency;

    if (method === "wema_bank") {
      amount = 1000;
      currency = "NGN";
    } else {
      amount = 5;
      currency = "USD";
    }

    let transferDate = null;

    if (dateValue) {
      const parsed = new Date(dateValue);
      if (Number.isNaN(parsed.getTime())) {
        return fail(res, 400, "Invalid payment date.");
      }
      transferDate = parsed.toISOString();
    }

    const db = sql();

    const spins = await db`
      SELECT id, prize_amount, result_status, manual_skip_status
      FROM game_spins
      WHERE session_id = ${session.id}
      LIMIT 1
    `;

    if (!spins.length || Number(spins[0].prize_amount) <= 0) {
      return fail(res, 403, "A winning spin is required for quiz skip.");
    }

    const spin = spins[0];

    if (spin.result_status !== "pending_verification") {
      return fail(res, 409, "This spin is not eligible for a quiz-skip payment.");
    }

    if (!["not_requested", "rejected"].includes(spin.manual_skip_status)) {
      return fail(res, 409, "A quiz-skip request already exists.");
    }

    const existing = await db`
      SELECT id
      FROM manual_deposit_requests
      WHERE spin_id = ${spin.id}
      LIMIT 1
    `;

    if (existing.length) {
      return fail(res, 409, "A payment request already exists for this spin.");
    }

    const rows = await db`
      INSERT INTO manual_deposit_requests (
        session_id,
        spin_id,
        payment_method,
        amount,
        currency,
        depositor_name,
        transfer_reference,
        transfer_date,
        status
      )
      VALUES (
        ${session.id},
        ${spin.id},
        ${method},
        ${amount},
        ${currency},
        ${payerName},
        ${reference},
        ${transferDate},
        'pending_review'
      )
      RETURNING id, amount, currency, status, created_at
    `;

    await db`
      UPDATE game_spins
      SET manual_skip_status = 'pending_review'
      WHERE id = ${spin.id}
    `;

    return setJson(res, 201, {
      success: true,
      message: "Payment details submitted for administrator verification.",
      deposit: rows[0]
    });
  } catch (error) {
    return serverError(res, error);
  }
}
