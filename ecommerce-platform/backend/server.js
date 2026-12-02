const env = require("./config/env");
const db = require("./config/db");
const app = require("./app");

let httpServer;

async function start() {
  try {
    await db.testConnection();
    console.log("Database connection established.");
  } catch (error) {
    const code = error && error.code ? ` (${error.code})` : "";
    console.error(
      `Database connection failed${code}: unable to connect to ${env.DB_HOST}:${env.DB_PORT}.`
    );
    process.exit(1);
  }

  httpServer = app.listen(env.PORT, () => {
    console.log(`Server listening on http://localhost:${env.PORT}`);
  });
}

async function shutdown(signal) {
  console.log(`${signal} received. Shutting down gracefully.`);
  if (app.locals.sessionStore?._expirationInterval) {
    clearInterval(app.locals.sessionStore._expirationInterval);
  }
  if (httpServer) {
    await new Promise((resolve, reject) => {
      httpServer.close((error) => (error ? reject(error) : resolve()));
    });
  }
  await db.pool.end();
  process.exit(0);
}

process.once("SIGINT", () => shutdown("SIGINT").catch(() => process.exit(1)));
process.once("SIGTERM", () => shutdown("SIGTERM").catch(() => process.exit(1)));

start();
