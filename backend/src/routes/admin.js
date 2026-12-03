
import { Router } from "express";
import { pool, query } from "../db.js";
import { requireAuth, requireAdmin } from "../middleware/auth.js";
import { approvePayment, rejectPayment } from "./payments.js";

const router = Router();

router.use(requireAuth, requireAdmin);

router.get("/dashboard", async (_req, res, next) => {
  try {
    const result = await query(`
      SELECT
        (SELECT COUNT(*) FROM users) AS total_users,
        (SELECT COUNT(*) FROM payment_requests WHERE status = 'pending') AS pending_payments,
        (SELECT COUNT(*) FROM withdrawals WHERE status = 'pending') AS pending_withdrawals,
        (SELECT COALESCE(SUM(wallet_balance), 0) FROM users) AS total_wallet_balance
    `);

    res.json({ statistics: result.rows[0] });
  } catch (error) {
    next(error);
  }
});

router.get("/payments", async (_req, res, next) => {
  try {
    const result = await query(`
      SELECT p.id, p.user_id, u.name, u.email, p.amount,
             p.method, p.reference, p.proof_path, p.status, p.created_at
      FROM payment_requests p
      JOIN users u ON u.id = p.user_id
      ORDER BY p.created_at DESC
      LIMIT 200
    `);

    res.json({ payments: result.rows });
  } catch (error) {
    next(error);
  }
});

router.post("/payments/:id/approve", async (req, res, next) => {
  try {
    await approvePayment(Number(req.params.id), req.user.id);
    res.json({ message: "Payment approved and wallet credited." });
  } catch (error) {
    next(error);
  }
});

router.post("/payments/:id/reject", async (req, res, next) => {
  try {
    await rejectPayment(Number(req.params.id), req.user.id);
    res.json({ message: "Payment rejected." });
  } catch (error) {
    next(error);
  }
});

router.get("/withdrawals", async (_req, res, next) => {
  try {
    const result = await query(`
      SELECT id, user_id, amount, bank_name, account_name,
             status, created_at
      FROM withdrawals
      ORDER BY created_at DESC
      LIMIT 200
    `);

    res.json({ withdrawals: result.rows });
  } catch (error) {
    next(error);
  }
});

router.post("/withdrawals/:id/review", async (req, res, next) => {
  const { decision } = req.body;

  if (!["paid", "rejected"].includes(decision)) {
    return res.status(400).json({ error: "Decision must be paid or rejected." });
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const result = await client.query(
      `SELECT * FROM withdrawals WHERE id = $1 FOR UPDATE`,
      [req.params.id]
    );

    const withdrawal = result.rows[0];

    if (!withdrawal || withdrawal.status !== "pending") {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "Withdrawal is not pending." });
    }

    await client.query(
      `UPDATE withdrawals SET status = $1, reviewed_by = $2
       WHERE id = $3`,
      [decision, req.user.id, withdrawal.id]
    );

    if (decision === "rejected") {
      await client.query(
        `UPDATE users SET wallet_balance = wallet_balance + $1
         WHERE id = $2`,
        [withdrawal.amount, withdrawal.user_id]
      );

      await client.query(
        `INSERT INTO wallet_transactions
         (user_id, type, amount, description)
         VALUES ($1, 'withdrawal_refund', $2, 'Rejected withdrawal refunded')`,
        [withdrawal.user_id, withdrawal.amount]
      );
    }

    await client.query("COMMIT");
    res.json({ message: `Withdrawal marked ${decision}.` });
  } catch (error) {
    await client.query("ROLLBACK");
    next(error);
  } finally {
    client.release();
  }
});

router.get("/users", async (_req, res, next) => {
  try {
    const result = await query(
      `SELECT id, name, email, role, wallet_balance, created_at
       FROM users ORDER BY created_at DESC LIMIT 200`
    );

    res.json({ users: result.rows });
  } catch (error) {
    next(error);
  }
});

router.delete("/chat/:id", async (req, res, next) => {
  try {
    const result = await query(
      "DELETE FROM chat_messages WHERE id = $1 RETURNING id",
      [req.params.id]
    );

    if (!result.rowCount) {
      return res.status(404).json({ error: "Message not found." });
    }

    req.app.get("io").emit("chat:deleted", { id: Number(req.params.id) });
    res.json({ message: "Chat message removed." });
  } catch (error) {
    next(error);
  }
});

export default router;
