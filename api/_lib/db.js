
import { neon } from "@neondatabase/serverless";

let database;

export function getDb() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL environment variable is missing.");
  }

  if (!database) {
    database = neon(process.env.DATABASE_URL);
  }

  return database;
}

export async function checkDatabase() {
  const sql = getDb();
  const result = await sql`SELECT NOW() AS server_time`;
  return result[0];
}
export const sql = getDb;
