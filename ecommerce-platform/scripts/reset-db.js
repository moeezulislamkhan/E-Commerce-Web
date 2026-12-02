const mysql = require("mysql2/promise");
const env = require("../backend/config/env");
const { spawn } = require("child_process");

async function resetDatabase() {
  if (env.NODE_ENV === "production") {
    console.error("Database reset is refused when NODE_ENV=production.");
    process.exit(1);
  }

  const connection = await mysql.createConnection({
    host: env.DB_HOST,
    port: env.DB_PORT,
    user: env.DB_USER,
    password: env.DB_PASSWORD
  });

  try {
    await connection.query("DROP DATABASE IF EXISTS ??", [env.DB_NAME]);
  } finally {
    await connection.end();
  }

  await runScript("scripts/init-db.js");
  await runScript("scripts/seed-db.js");
  console.log("Database reset completed.");
}

function runScript(scriptPath) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [scriptPath], {
      cwd: path.resolve(__dirname, ".."),
      stdio: "inherit",
      env: process.env
    });

    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`Script ${scriptPath} exited with code ${code}.`));
    });
  });
}

const path = require("path");

resetDatabase().catch((error) => {
  console.error(`Database reset failed: ${error.message}`);
  process.exit(1);
});
