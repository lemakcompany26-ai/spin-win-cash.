
import {
  setJson,
  methodNotAllowed,
  readJson,
  fail,
  serverError
} from "../_lib/http.js";

import { sql } from "../_lib/db.js";
import { requireSession } from "../_lib/session.js";

const TOTAL_QUESTIONS = 40;
const PASS_SCORE = 32;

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
    const questionId = Number(body.questionId);
    const optionId = String(body.optionId || "").trim();

    if (
      !Number.isSafeInteger(questionId) ||
      questionId <= 0 ||
      !optionId ||
      optionId.length > 100
    ) {
      return fail(res, 400, "Select an answer to continue.");
    }

    const db = sql();

    // Lock the session row so simultaneous submissions
    // for the same session cannot advance the quiz together.
    const locked = await db`
      SELECT id
      FROM game_sessions
      WHERE id = ${session.id}
      FOR UPDATE
    `;

    if (!locked.length) {
      return fail(res, 401, "Your session has expired.");
    }

    const spins = await db`
      SELECT prize_amount, result_status
      FROM game_spins
      WHERE session_id = ${session.id}
      LIMIT 1
    `;

    if (!spins.length || Number(spins[0].prize_amount) <= 0) {
      return fail(res, 403, "You must win a spin before taking the quiz.");
    }

    const totals = await db`
      SELECT
        COUNT(*)::int AS answered,
        COUNT(*) FILTER (WHERE is_correct = TRUE)::int AS correct
      FROM quiz_answers
      WHERE session_id = ${session.id}
    `;

    if (totals[0].answered >= TOTAL_QUESTIONS) {
      return fail(res, 409, "Your quiz attempt is already finished.");
    }

    const next = await db`
      SELECT id, correct_option_id
      FROM quiz_questions q
      WHERE q.active = TRUE
        AND NOT EXISTS (
          SELECT 1
          FROM quiz_answers a
          WHERE a.session_id = ${session.id}
            AND a.question_id = q.id
        )
      ORDER BY q.position ASC
      LIMIT 1
    `;

    if (!next.length || Number(next[0].id) !== questionId) {
      return fail(res, 409, "That is not the current quiz question.");
    }

    const isCorrect =
      String(next[0].correct_option_id) === optionId;

    await db`
      INSERT INTO quiz_answers (
        session_id,
        question_id,
        selected_option_id,
        is_correct
      )
      VALUES (
        ${session.id},
        ${questionId},
        ${optionId},
        ${isCorrect}
      )
    `;

    const updated = await db`
      SELECT
        COUNT(*)::int AS answered,
        COUNT(*) FILTER (WHERE is_correct = TRUE)::int AS correct
      FROM quiz_answers
      WHERE session_id = ${session.id}
    `;

    const answered = updated[0].answered;
    const score = updated[0].correct;
    const completed = answered === TOTAL_QUESTIONS;
    const passed = completed && score >= PASS_SCORE;

    if (completed) {
      await db`
        UPDATE game_spins
        SET result_status = ${
          passed ? "quiz_passed_pending_review" : "quiz_failed"
        }
        WHERE session_id = ${session.id}
          AND result_status = 'pending_verification'
      `;
    }

    return setJson(res, 200, {
      success: true,
      correct: isCorrect,
      answered,
      total: TOTAL_QUESTIONS,
      score,
      requiredScore: PASS_SCORE,
      completed,
      passed
    });

  } catch (error) {
    return serverError(res, error);
  }
}
