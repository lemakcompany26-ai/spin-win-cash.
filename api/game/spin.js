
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

const DEFAULT_COUNTRY = "NG";
const DEFAULT_COUNTRY_NAME = "Nigeria";
const DEFAULT_CURRENCY = "NGN";
const DEFAULT_SYMBOL = "₦";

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

    const prize = choosePrize();

    const status = prize.amount > 0
      ? "pending_verification"
      : "no_prize";

    const displayedAmount = prize.amount;

    // Assign Nigeria/NGN automatically and consume the spin
    // only if the session has not already spun.
    const saved = await db`
      WITH updated_session AS (
        UPDATE game_sessions
        SET
          country_code = ${DEFAULT_COUNTRY},
          country_name = ${DEFAULT_COUNTRY_NAME},
          currency = ${DEFAULT_CURRENCY},
          currency_symbol = ${DEFAULT_SYMBOL},
          spin_count = spin_count + 1
        WHERE id = ${session.id}
          AND COALESCE(spin_count, 0) = 0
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
        ${DEFAULT_CURRENCY},
        1,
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

    return setJson(res, 200, {
      success: true,
      spinId: saved[0].id,
      segmentIndex: prize.segmentIndex,
      prizeLabel: prize.amount > 0
        ? `${DEFAULT_SYMBOL}${displayedAmount.toLocaleString("en-NG")}`
        : "Try Again",
      prizeAmount: prize.amount,
      displayedPrizeAmount: displayedAmount,
      currency: DEFAULT_CURRENCY,
      currencySymbol: DEFAULT_SYMBOL,
      exchangeRate: 1,
      won: prize.amount > 0,
      resultStatus: status
    });

  } catch (error) {
    console.error("Spin error:", error);
    return serverError(res, error);
  }
}
