
import { Router } from "express";
import { z } from "zod";
import { query } from "../db.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

router.get("/", requireAuth, async (req, res, next) => {
  try {
    const [user, transactions] = await Promise.all([
      query(
        `SELECT id, name, email, wallet_balance, created_at
         FROM users WHERE id = $1`,
        [req.user.id]
      ),
      query(
        `SELECT id, type, amount, description, created_at
         FROM wallet_transactions WHERE user_id = $1
         ORDER BY created_at DESC LIMIT 50`,
        [req.user.id]
      )
    ]);

    res.json({
      account: user.rows[0],
      transactions: transactions.rows
    });
  } catch (error) {
    next(error);
  }
});

router.put("/profile", requireAuth, async (req, res, next) => {
  try {
    const parsed = z.object({
      name: z.string().trim().min(2).max(120)
    }).safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid name." });
    }

    const result = await query(
      `UPDATE users SET name = $1
       WHERE id = $2
       RETURNING id, name, email`,
      [parsed.data.name, req.user.id]
    );

    res.json({ user: result.rows[0] });
  } catch (error) {
    next(error);
  }
});

export default router;
