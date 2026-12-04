import {
  setJson,
  methodNotAllowed,
  fail,
  serverError
} from "../_lib/http.js";

import { sql } from "../_lib/db.js";
import { requireSession } from "../_lib/session.js";

const REQUIRED_QUESTIONS = 40;
const PASS_SCORE = 32;

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return methodNotAllowed(res, ["GET"]);
  }

  try {
    const session = await requireSession(req);

    if (!session) {
      return fail(res, 401, "Your session has expired. Refresh the page.");
    }

    const db = sql();

    const spins = await db`
      SELECT id, prize_amount, result_status
      FROM game_spins
      WHERE session_id = ${session.id}
      LIMIT 1
    `;

    if (!spins.length || Number(spins[0].prize_amount) <= 0) {
      return fail(res, 403, "The quiz is available after a winning spin.");
    }

    const answers = await db`
      SELECT
        COUNT(*)::int AS answered,
        COUNT(*) FILTER (WHERE is_correct = TRUE)::int AS correct
      FROM quiz_answers
      WHERE session_id = ${session.id}
    `;

    const answered = answers[0].answered;
    const correct = answers[0].correct;

    if (answered >= REQUIRED_QUESTIONS) {
      return setJson(res, 200, {
        success: true,
        completed: true,
        passed: correct >= PASS_SCORE,
        answered,
        total: REQUIRED_QUESTIONS,
        score: correct,
        requiredScore: PASS_SCORE
      });
    }

    const questionRows = await db`
      SELECT
        q.id,
        q.question_text,
        q.options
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

    if (!questionRows.length) {
      return fail(
        res,
        503,
        "The quiz is not ready. Please contact support."
      );
    }

    return setJson(res, 200, {
      success: true,
      completed: false,
      answered,
      total: REQUIRED_QUESTIONS,
      score: correct,
      requiredScore: PASS_SCORE,
      question: {
        id: questionRows[0].id,
        text: questionRows[0].question_text,
        options: questionRows[0].options
      }
    });
  } catch (error) {
    return serverError(res, error);
  }
}
