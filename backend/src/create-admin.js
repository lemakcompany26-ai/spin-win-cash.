
import bcrypt from "bcrypt";
import { pool, query } from "./db.js";

const [emailArg, nameArg, passwordArg] = process.argv.slice(2);

try {
  if (!emailArg || !nameArg || !passwordArg || passwordArg.length < 12) {
    throw new Error(
      'Usage: npm run admin:create -- admin@example.com "Admin Name" "StrongPassword123!"'
    );
  }

  const existing = await query(
    "SELECT id FROM users WHERE role = 'admin' LIMIT 1"
  );

  if (existing.rowCount > 0) {
    throw new Error("An administrator already exists. Use the secured admin process to manage roles.");
  }

  const passwordHash = await bcrypt.hash(passwordArg, 12);

  const result = await query(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ($1, LOWER($2), $3, 'admin')
     RETURNING id, name, email, role`,
    [nameArg, emailArg, passwordHash]
  );

  console.log("Administrator created:", result.rows[0]);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
