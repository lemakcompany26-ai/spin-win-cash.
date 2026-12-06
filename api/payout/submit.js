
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

const MAX_LENGTH = {
  fullName: 100,
  email: 254,
  whatsapp: 30,
  bankName: 120,
  accountHolder: 100,
  accountNumber: 100,
  paypalEmail: 254,
  bitcoinAddress: 150,
  cryptoNetwork: 50,
  otherDestination: 120,
  otherDetails: 1000
};

function clean(value) {
  return String(value ?? "").trim();
}

function validEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return methodNotAllowed(res, ["POST"]);
  }

  try {
    const session = await requireSession(req);

    if (!session) {
      return fail(
        res,
        401,
        "Your session has expired. Please refresh the page."
      );
    }

    const body = readJson(req);

    const fullName = clean(body.fullName);
    const email = clean(body.email).toLowerCase();
    const whatsapp = clean(body.whatsapp);
    const payoutMethod = clean(body.payoutMethod).toLowerCase();

    if (!fullName || !email || !whatsapp || !payoutMethod) {
      return fail(res, 400, "Complete your personal and payout details.");
    }

    if (
      fullName.length > MAX_LENGTH.fullName ||
      email.length > MAX_LENGTH.email ||
      whatsapp.length > MAX_LENGTH.whatsapp
    ) {
      return fail(res, 400, "One or more fields are too long.");
    }

    if (!validEmail(email)) {
      return fail(res, 400, "Enter a valid contact email address.");
    }

    const allowedMethods = [
      "bank_transfer",
      "paypal",
      "crypto",
      "other"
    ];

    if (!allowedMethods.includes(payoutMethod)) {
      return fail(res, 400, "Select a valid payout destination.");
    }

    const payoutDetails = {
      payoutMethod
    };

    if (payoutMethod === "bank_transfer") {
      payoutDetails.bankName = clean(body.bankName);
      payoutDetails.bankCode = clean(body.bankCode);
      payoutDetails.accountHolder = clean(body.accountHolder);
      payoutDetails.accountNumber = clean(body.accountNumber);

      if (
        !payoutDetails.bankName ||
        !payoutDetails.accountHolder ||
        !payoutDetails.accountNumber
      ) {
        return fail(
          res,
          400,
          "Enter your bank name, account holder and account number."
        );
      }

      if (
        payoutDetails.bankName.length > MAX_LENGTH.bankName ||
        payoutDetails.accountHolder.length > MAX_LENGTH.accountHolder ||
        payoutDetails.accountNumber.length > MAX_LENGTH.accountNumber
      ) {
        return fail(res, 400, "Your bank details are too long.");
      }
    }

    if (payoutMethod === "paypal") {
      payoutDetails.paypalEmail = clean(body.paypalEmail);

      if (
        !validEmail(payoutDetails.paypalEmail) ||
        payoutDetails.paypalEmail.length > MAX_LENGTH.paypalEmail
      ) {
        return fail(res, 400, "Enter a valid PayPal receiving email.");
      }
    }

    if (payoutMethod === "crypto") {
      payoutDetails.bitcoinAddress = clean(body.bitcoinAddress);
      payoutDetails.cryptoNetwork = clean(body.cryptoNetwork) || "Bitcoin";

      if (
        !payoutDetails.bitcoinAddress ||
        payoutDetails.bitcoinAddress.length > MAX_LENGTH.bitcoinAddress ||
        payoutDetails.cryptoNetwork.length > MAX_LENGTH.cryptoNetwork
      ) {
        return fail(res, 400, "Enter a valid Bitcoin wallet address and network.");
      }
    }

    if (payoutMethod === "other") {
      payoutDetails.otherDestination = clean(body.otherDestination);
      payoutDetails.otherDetails = clean(body.otherDetails);

      if (
        !payoutDetails.otherDestination ||
        !payoutDetails.otherDetails
      ) {
        return fail(
          res,
          400,
          "Describe your preferred payout destination and its payment details."
        );
      }

      if (
        payoutDetails.otherDestination.length > MAX_LENGTH.otherDestination ||
        payoutDetails.otherDetails.length > MAX_LENGTH.otherDetails
      ) {
        return fail(res, 400, "Your alternative payout details are too long.");
      }
    }

    const db = sql();

    // Read the winning spin and the country selected before the wheel.
    const spins = await db`
      SELECT
        gs.id,
        gs.prize_amount,
        gs.displayed_prize_amount,
        gs.currency AS spin_currency,
        gs.result_status,
        gs.manual_skip_status,
        s.country_code,
        s.country_name,
        s.currency AS session_currency
      FROM game_spins gs
      INNER JOIN game_sessions s
        ON s.id = gs.session_id
      WHERE gs.session_id = ${session.id}
      LIMIT 1
    `;

    if (!spins.length || Number(spins[0].prize_amount) <= 0) {
      return fail(res, 403, "No winning spin was found for this session.");
    }

    const spin = spins[0];

    if (!spin.country_code || !spin.country_name) {
      return fail(
        res,
        400,
        "Your country selection is missing. Please contact support."
      );
    }

    const quizPassed =
      spin.result_status === "quiz_passed_pending_review";

    const skipApproved =
      spin.manual_skip_status === "approved" ||
      spin.result_status === "skip_approved_pending_review";

    if (!quizPassed && !skipApproved) {
      return fail(
        res,
        403,
        "You must pass the quiz or have your optional quiz-skip payment approved before claiming your prize."
      );
    }

    const currency = clean(spin.spin_currency || spin.session_currency);

    if (!currency) {
      return fail(res, 400, "Your prize currency could not be determined.");
    }

    const payoutAmount = Number(
      spin.displayed_prize_amount ?? spin.prize_amount
    );

    if (!Number.isFinite(payoutAmount) || payoutAmount <= 0) {
      return fail(res, 400, "Your prize amount is invalid.");
    }

    // Sensitive destination information is encrypted before storage.
    const encryptedDetails = encryptPayoutDetails({
      ...payoutDetails,
      country: spin.country_name,
      countryCode: spin.country_code
    });

    // One SQL statement inserts the payout and updates the spin.
    // Both changes succeed together or neither change is committed.
    const inserted = await db`
      WITH eligible_spin AS (
        SELECT
          gs.id,
          gs.prize_amount,
          gs.displayed_prize_amount,
          gs.currency,
          s.country_code,
          s.country_name
        FROM game_spins gs
        INNER JOIN game_sessions s
          ON s.id = gs.session_id
        WHERE gs.id = ${spin.id}
          AND gs.session_id = ${session.id}
          AND gs.prize_amount > 0
          AND s.country_code = ${spin.country_code}
          AND (
            gs.result_status = 'quiz_passed_pending_review'
            OR gs.manual_skip_status = 'approved'
            OR gs.result_status = 'skip_approved_pending_review'
          )
      ),
      new_payout AS (
        INSERT INTO payout_requests (
          session_id,
          spin_id,
          full_name,
          email,
          whatsapp,
          encrypted_details,
          amount,
          status,
          country,
          country_code,
          payout_method,
          currency
        )
        SELECT
          ${session.id},
          eligible_spin.id,
          ${fullName},
          ${email},
          ${whatsapp},
          ${encryptedDetails},
          COALESCE(
            eligible_spin.displayed_prize_amount,
            eligible_spin.prize_amount
          ),
          'pending_review',
          eligible_spin.country_name,
          eligible_spin.country_code,
          ${payoutMethod},
          COALESCE(eligible_spin.currency, ${currency})
        FROM eligible_spin
        ON CONFLICT (session_id) DO NOTHING
        RETURNING id, spin_id
      ),
      updated_spin AS (
        UPDATE game_spins
        SET result_status = 'claim_submitted'
        WHERE id IN (
          SELECT spin_id FROM new_payout
        )
        RETURNING id
      )
      SELECT new_payout.id
      FROM new_payout
      INNER JOIN updated_spin
        ON updated_spin.id = new_payout.spin_id
    `;

    if (!inserted.length) {
      return fail(
        res,
        409,
        "A payout claim already exists, or your prize is no longer eligible for claiming."
      );
    }

    return setJson(res, 201, {
      success: true,
      message: "Your payout request has been submitted. Please wait for administrator review and notification.",
      claimId: inserted[0].id,
      payout: {
        id: inserted[0].id,
        amount: payoutAmount,
        currency,
        method: payoutMethod,
        status: "pending_review"
      }
    });

  } catch (error) {
    return serverError(res, error);
  }
}
