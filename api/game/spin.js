
import crypto from "node:crypto";

import {
  setJson,
  methodNotAllowed,
  readJson,
  fail,
  serverError
} from "../_lib/http.js";

import { sql } from "../_lib/db.js";
import { getOrCreateSession } from "../_lib/session.js";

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
    // Automatically create or retrieve an anonymous session.
    const session = await getOrCreateSession(req, res);

    if (!session) {
      return fail(res, 500, "Unable to initialize the game.");
    }

    // The server always determines the prize.
    const body = readJson(req) || {};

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

    const status =
      prize.amount > 0
        ? "pending_verification"
        : "no_prize";

    const saved = await db`
      WITH updated_session AS (
        UPDATE game_sessions
        SET
          country_code = 'NG',
          country_name = 'Nigeria',
          currency = 'NGN',
          currency_symbol = '₦',
          spin_count = COALESCE(spin_count, 0) + 1
        WHERE id = ${session.id}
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
        'NGN',
        1,
        ${prize.amount}
      FROM updated_session
      RETURNING
        id,
        currency,
        exchange_rate,
        displayed_prize_amount
    `;

    if (!saved.length) {
      return fail(res, 500, "Unable to save this spin.");
    }

    return setJson(res, 200, {
      success: true,
      spinId: saved[0].id,
      segmentIndex: prize.segmentIndex,
      prizeLabel:
        prize.amount > 0
          ? `₦${prize.amount.toLocaleString("en-NG")}`
          : "Try Again",
      prizeAmount: prize.amount,
      displayedPrizeAmount: prize.amount,
      currency: "NGN",
      currencySymbol: "₦",
      exchangeRate: 1,
      won: prize.amount > 0,
      resultStatus: status
    });

  } catch (error) {
    console.error("Spin error:", error);
    return serverError(res, error);
  }
}
