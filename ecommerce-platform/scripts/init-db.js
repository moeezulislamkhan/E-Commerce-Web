const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");
const env = require("../backend/config/env");

async function initDatabase() {
  const connection = await mysql.createConnection({
    host: env.DB_HOST,
    port: env.DB_PORT,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    multipleStatements: true
  });

  try {
    const schemaPath = path.resolve(__dirname, "../database/schema.sql");
    const schema = fs.readFileSync(schemaPath, "utf8");
    await connection.query(schema);
    console.log(`Database schema initialized for ${env.DB_NAME}.`);
  } finally {
    await connection.end();
  }
}

initDatabase().catch((error) => {
  console.error(`Database initialization failed: ${error.message}`);
  process.exit(1);
});
