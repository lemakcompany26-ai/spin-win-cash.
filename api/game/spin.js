
import crypto from "node:crypto";

import {
  setJson,
  methodNotAllowed,
  readJson,
  fail,
  serverError
} from "../_lib/http.js";

import { sql } from "../_lib/db.js";
import { requireSession } from "../_lib/session.js";

const PRIZES = [
  { label: "1,000", amount: 1000, weight: 30 },
  { label: "2,000", amount: 2000, weight: 22 },
  { label: "5,000", amount: 5000, weight: 15 },
  { label: "10,000", amount: 10000, weight: 10 },
  { label: "20,000", amount: 20000, weight: 6 },
  { label: "50,000", amount: 50000, weight: 3 },
  { label: "100,000", amount: 100000, weight: 1 },
  { label: "Try Again", amount: 0, weight: 13 }
];

function choosePrize() {
  const totalWeight = PRIZES.reduce(
    (sum, prize) => sum + prize.weight,
    0
  );

  let pick = crypto.randomInt(totalWeight);

  for (let i = 0; i < PRIZES.length; i++) {
    pick -= PRIZES[i].weight;

    if (pick < 0) {
      return {
        ...PRIZES[i],
        segmentIndex: i
      };
    }
  }

  return {
    ...PRIZES[PRIZES.length - 1],
    segmentIndex: PRIZES.length - 1
  };
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return methodNotAllowed(res, ["POST"]);
  }

  try {
    const session = await requireSession(req);

    if (!session) {
      return fail(res, 401, "Please refresh your session.");
    }

    const body = readJson(req);

    if (
      body.prize !== undefined ||
      body.amount !== undefined ||
      body.segmentIndex !== undefined
    ) {
      return fail(
        res,
        400,
        "The server determines the spin result."
      );
    }

    const db = sql();

    const sessions = await db`
      SELECT
        country_code,
        country_name,
        currency,
        currency_symbol,
        spin_count
      FROM game_sessions
      WHERE id = ${session.id}
      LIMIT 1
    `;

    if (!sessions.length || !sessions[0].country_code ||
        !sessions[0].currency) {
      return fail(
        res,
        409,
        "Please select your country before spinning."
      );
    }

    if (Number(sessions[0].spin_count) !== 0) {
      return fail(
        res,
        409,
        "This session has already used its spin."
      );
    }

    const selectedCountry = sessions[0];

    const rates = await db`
      SELECT ngn_per_unit
      FROM currency_exchange_rates
      WHERE currency = ${selectedCountry.currency}
        AND active = TRUE
      LIMIT 1
    `;

    if (!rates.length) {
      return fail(
        res,
        409,
        "This currency is not yet available. Please contact support."
      );
    }

    const ngnPerUnit = Number(rates[0].ngn_per_unit);

    if (!Number.isFinite(ngnPerUnit) || ngnPerUnit <= 0) {
      return fail(
        res,
        503,
        "The exchange rate is currently unavailable."
      );
    }

    const prize = choosePrize();

    const displayedAmount = prize.amount === 0
      ? 0
      : Number((prize.amount / ngnPerUnit).toFixed(2));

    const status = prize.amount > 0
      ? "pending_verification"
      : "no_prize";

    // One database statement updates the session and creates
    // the spin together. A failed insert cannot consume the spin.
    const saved = await db`
      WITH updated_session AS (
        UPDATE game_sessions
        SET spin_count = spin_count + 1
        WHERE id = ${session.id}
          AND spin_count = 0
          AND country_code IS NOT NULL
          AND currency = ${selectedCountry.currency}
        RETURNING id
      )
      INSERT INTO game_spins (
        session_id,
        prize_label,
        prize_amount,
        segment_index,
        result_status,
        currency,
        exchange_rate,
        displayed_prize_amount
      )
      SELECT
        id,
        ${prize.label},
        ${prize.amount},
        ${prize.segmentIndex},
        ${status},
        ${selectedCountry.currency},
        ${ngnPerUnit},
        ${displayedAmount}
      FROM updated_session
      RETURNING
        id,
        currency,
        exchange_rate,
        displayed_prize_amount
    `;

    if (!saved.length) {
      return fail(
        res,
        409,
        "This session has already used its spin."
      );
    }

    const symbol = selectedCountry.currency_symbol;

    return setJson(res, 200, {
      success: true,
      spinId: saved[0].id,
      segmentIndex: prize.segmentIndex,
      prizeLabel: prize.amount > 0
        ? `${symbol}${displayedAmount.toLocaleString("en-US", {
            minimumFractionDigits: 0,
            maximumFractionDigits: 2
          })}`
        : "Try Again",
      prizeAmount: prize.amount,
      displayedPrizeAmount: displayedAmount,
      currency: saved[0].currency,
      currencySymbol: symbol,
      exchangeRate: ngnPerUnit,
      won: prize.amount > 0,
      resultStatus: status
    });

  } catch (error) {
    return serverError(res, error);
  }
}
