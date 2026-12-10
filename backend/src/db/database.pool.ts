import { Pool } from "pg";
import { env } from "../config/env.js";

const url = new URL(env.databaseUrl);
url.searchParams.set("sslmode", "verify-full");

export const pool = new Pool({
  connectionString: url.toString(),
  connectionTimeoutMillis: 5_000,
  ssl: { rejectUnauthorized: false },
});

pool.on("error", () => {
  console.error("An idle PostgreSQL connection failed.");
});
