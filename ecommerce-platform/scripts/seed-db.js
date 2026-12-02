const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");
const env = require("../backend/config/env");

async function executeSeedSql(connection) {
  const seedPath = path.resolve(__dirname, "../database/seed.sql");
  const seedSql = fs.readFileSync(seedPath, "utf8");
  const statements = seedSql
    .split(/;\s*(?:\r?\n|$)/)
    .map((statement) => statement.trim())
    .filter(Boolean);

  for (const statement of statements) {
    await connection.execute(statement);
  }
}

async function seedDatabase() {
  const connection = await mysql.createConnection({
    host: env.DB_HOST,
    port: env.DB_PORT,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
    namedPlaceholders: false
  });

  try {
    await executeSeedSql(connection);
  } finally {
    await connection.end();
  }

  const seedUsers = require("../database/seed-users");
  await seedUsers();
  console.log("Database seeded successfully.");
}

seedDatabase().catch((error) => {
  console.error(`Database seeding failed: ${error.message}`);
  process.exit(1);
});
