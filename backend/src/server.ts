import { once } from "node:events";
import { createServer } from "node:http";
import app from "./app.js";
import { env } from "./config/env.js";
import { pool } from "./db/database.pool.js";

async function runServer() {
  const { port } = env;
  const server = createServer(app);
  const shutdown = new AbortController();
  let shutdownTimeout: NodeJS.Timeout | undefined;

  function requestShutdown() {
    if (shutdown.signal.aborted) return;

    console.log("Shutting down the CiteDesk backend.");
    shutdownTimeout = setTimeout(() => {
      console.error("CiteDesk shutdown timed out.");
      process.exit(1);
    }, 10_000).unref();
    shutdown.abort();
  }

  process.on("SIGINT", requestShutdown);
  process.on("SIGTERM", requestShutdown);

  try {
    const startupQuery = { text: "SELECT 1", query_timeout: 5_000 };
    try {
      await pool.query(startupQuery);
    } catch (error) {
      if (
        error instanceof Error &&
        "code" in error &&
        (error.code === "ENOTFOUND" || error.code === "EAI_AGAIN" || error.code === "EAI_FAIL")
      ) {
        throw new Error("PostgreSQL connection check failed. The database hostname could not be resolved.");
      }
      throw new Error("PostgreSQL connection check failed. Verify DATABASE_URL and database availability.");
    }
    console.log("PostgreSQL connection verified.");

    if (shutdown.signal.aborted) return;

    const listening = once(server, "listening");
    server.listen(port, "0.0.0.0");
    try {
      await listening;
    } catch {
      throw new Error(`Unable to start the HTTP server on port ${port}.`);
    }

    server.on("error", () => {
      console.error("CiteDesk HTTP server failed.");
      process.exitCode = 1;
      requestShutdown();
    });
    console.log(`CiteDesk backend listening on port ${port}`);

    if (!shutdown.signal.aborted) {
      await once(shutdown.signal, "abort");
    }
  } finally {
    try {
      if (server.listening) {
        await new Promise<void>((resolve, reject) => {
          server.close((error) => {
            if (error) reject(new Error("Unable to close the HTTP server."));
            else resolve();
          });
        });
      }
    } finally {
      try {
        await pool.end();
      } catch {
        throw new Error("Unable to close the PostgreSQL pool.");
      } finally {
        clearTimeout(shutdownTimeout);
        process.off("SIGINT", requestShutdown);
        process.off("SIGTERM", requestShutdown);
      }
    }
  }
}

void runServer().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "CiteDesk backend failed.");
  process.exitCode = 1;
});
