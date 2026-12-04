
import { Router } from "express";
import { query } from "../db.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

router.get("/quiz/current", requireAuth, async (_req, res, next) => {
  try {
    const result = await query(
      `SELECT id, question, options
       FROM quizzes
       WHERE active = TRUE
       ORDER BY id`
    );

    res.json({ questions: result.rows });
  } catch (error) {
    next(error);
  }
});

router.post("/quiz/submit", requireAuth, async (req, res, next) => {
  try {
    const answers = req.body.answers;

    if (!Array.isArray(answers) || answers.length === 0 || answers.length > 100) {
      return res.status(400).json({ error: "Invalid quiz answers." });
    }

    const result = await query(
      `SELECT id, correct_answer FROM quizzes
       WHERE active = TRUE ORDER BY id`
    );

    const questions = result.rows;

    if (answers.length !== questions.length) {
      return res.status(400).json({ error: "Please answer every question." });
    }

    let correct = 0;

    for (let i = 0; i < questions.length; i++) {
      const answer = answers[i];

      if (
        Number(answer.questionId) === Number(questions[i].id) &&
        Number(answer.answerIndex) === Number(questions[i].correct_answer)
      ) {
        correct++;
      }
    }

    const score = Math.round((correct / questions.length) * 100);
    const passed = score >= 80;

    const attempt = await query(
      `INSERT INTO quiz_attempts (user_id, score, passed)
       VALUES ($1, $2, $3)
       RETURNING id, score, passed, created_at`,
      [req.user.id, score, passed]
    );

    res.json({
      attempt: attempt.rows[0],
      totalQuestions: questions.length,
      correctAnswers: correct
    });
  } catch (error) {
    next(error);
  }
});

export default router;
