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
  { label: "₦1,000", amount: 1000, weight: 30 },
  { label: "₦2,000", amount: 2000, weight: 22 },
  { label: "₦5,000", amount: 5000, weight: 15 },
  { label: "₦10,000", amount: 10000, weight: 10 },
  { label: "₦20,000", amount: 20000, weight: 6 },
  { label: "₦50,000", amount: 50000, weight: 3 },
  { label: "₦100,000", amount: 100000, weight: 1 },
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
    const session = await getOrCreateSession(req, res);
    const db = sql();

    const body = readJson(req);

    // The client cannot choose or submit its own prize.
    if (body.prize || body.amount || body.segmentIndex !== undefined) {
      return fail(res, 400, "The server determines the spin result.");
    }

    const existing = await db`
      SELECT id, prize_label, prize_amount, segment_index, result_status
      FROM game_spins
      WHERE session_id = ${session.id}
      LIMIT 1
    `;

    if (existing.length) {
      return fail(res, 409, "This session has already used its spin.");
    }

    const prize = choosePrize();

    const status = prize.amount > 0
      ? "pending_verification"
      : "no_prize";

    // The conditional update prevents two simultaneous spin requests.
    const updated = await db`
      UPDATE game_sessions
      SET spin_count = spin_count + 1
      WHERE id = ${session.id}
        AND spin_count = 0
      RETURNING id
    `;

    if (!updated.length) {
      return fail(res, 409, "This session has already used its spin.");
    }

    const saved = await db`
      INSERT INTO game_spins (
        session_id,
        prize_label,
        prize_amount,
        segment_index,
        result_status
      )
      VALUES (
        ${session.id},
        ${prize.label},
        ${prize.amount},
        ${prize.segmentIndex},
        ${status}
      )
      RETURNING id
    `;

    return setJson(res, 200, {
      success: true,
      spinId: saved[0].id,
      segmentIndex: prize.segmentIndex,
      prizeLabel: prize.label,
      prizeAmount: prize.amount,
      won: prize.amount > 0,
      resultStatus: status
    });
  } catch (error) {
    return serverError(res, error);
  }
}
