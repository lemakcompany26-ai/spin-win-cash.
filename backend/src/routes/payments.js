
import { Router } from "express";
import { z } from "zod";
import { pool, query } from "../db.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

const paymentSchema = z.object({
  amount: z.coerce.number().positive().max(10000000),
  method: z.string().trim().min(2).max(50),
  reference: z.string().trim().min(4).max(150),
  proofPath: z.string().max(500).optional()
});

router.post("/", requireAuth, async (req, res, next) => {
  try {
    const parsed = paymentSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid payment details." });
    }

    const { amount, method, reference, proofPath } = parsed.data;

    const result = await query(
      `INSERT INTO payment_requests
       (user_id, amount, method, reference, proof_path)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, amount, method, reference, status, created_at`,
      [req.user.id, amount, method, reference, proofPath || null]
    );

    res.status(201).json({
      message: "Payment submitted. It is awaiting administrator verification.",
      payment: result.rows[0]
    });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({ error: "This reference has already been submitted." });
    }
    next(error);
  }
});

router.get("/mine", requireAuth, async (req, res, next) => {
  try {
    const result = await query(
      `SELECT id, amount, method, reference, status, created_at
       FROM payment_requests
       WHERE user_id = $1
       ORDER BY created_at DESC`,
      [req.user.id]
    );

    res.json({ payments: result.rows });
  } catch (error) {
    next(error);
  }
});

export async function approvePayment(paymentId, adminId) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const result = await client.query(
      `SELECT * FROM payment_requests
       WHERE id = $1 FOR UPDATE`,
      [paymentId]
    );

    const payment = result.rows[0];

    if (!payment || payment.status !== "pending") {
      throw new Error("Payment does not exist or has already been reviewed.");
    }

    await client.query(
      `UPDATE payment_requests
       SET status = 'approved', reviewed_by = $2, reviewed_at = NOW()
       WHERE id = $1`,
      [paymentId, adminId]
    );

    await client.query(
      `UPDATE users SET wallet_balance = wallet_balance + $1
       WHERE id = $2`,
      [payment.amount, payment.user_id]
    );

    await client.query(
      `INSERT INTO wallet_transactions
       (user_id, payment_request_id, type, amount, description)
       VALUES ($1, $2, 'deposit', $3, 'Manually verified deposit')`,
      [payment.user_id, payment.id, payment.amount]
    );

    await client.query("COMMIT");
    return { success: true };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function rejectPayment(paymentId, adminId) {
  const result = await query(
    `UPDATE payment_requests
     SET status = 'rejected', reviewed_by = $2, reviewed_at = NOW()
     WHERE id = $1 AND status = 'pending'
     RETURNING id`,
    [paymentId, adminId]
  );

  if (!result.rowCount) {
    throw new Error("Payment not found or already reviewed.");
  }

  return { success: true };
}

export default router;
