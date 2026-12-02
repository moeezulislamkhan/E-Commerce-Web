const path = require("path");

require("dotenv").config({ path: path.resolve(__dirname, "../../.env") });

const defaults = {
  NODE_ENV: "development",
  PORT: "3000",
  DB_HOST: "localhost",
  DB_PORT: "3306",
  DB_USER: "root",
  DB_PASSWORD: "",
  DB_NAME: "ecommerce_db",
  DB_TEST_NAME: "ecommerce_test",
  TRUST_PROXY: "false",
  SESSION_SECRET: "change-this-local-development-secret",
  SESSION_NAME: "ecommerce_session",
  SESSION_MAX_AGE_MS: "86400000",
  COOKIE_SECURE: "false",
  ADMIN_EMAIL: "admin@example.com",
  ADMIN_PASSWORD: "ChangeMe123!",
  STORE_NAME: "E-Commerce Store",
  CURRENCY: "PKR",
  SHIPPING_FREE_THRESHOLD: "10000",
  SHIPPING_FLAT_FEE: "250",
  TAX_RATE_PERCENT: "0",
  UPLOAD_MAX_MB: "5",
  BCRYPT_ROUNDS: "12"
};

const env = {};
for (const [key, defaultValue] of Object.entries(defaults)) {
  env[key] = process.env[key] ?? defaultValue;
}

const required = [
  "NODE_ENV",
  "PORT",
  "DB_HOST",
  "DB_PORT",
  "DB_USER",
  "DB_NAME",
  "DB_TEST_NAME",
  "TRUST_PROXY",
  "SESSION_SECRET",
  "SESSION_NAME",
  "SESSION_MAX_AGE_MS",
  "COOKIE_SECURE",
  "ADMIN_EMAIL",
  "ADMIN_PASSWORD",
  "STORE_NAME",
  "CURRENCY",
  "UPLOAD_MAX_MB",
  "BCRYPT_ROUNDS"
];

const missing = required.filter((key) => env[key] === undefined || String(env[key]).trim() === "");
if (missing.length > 0) {
  console.error(`Missing required environment variables: ${missing.join(", ")}`);
  process.exit(1);
}

env.PORT = Number(env.PORT);
env.DB_PORT = Number(env.DB_PORT);
env.SESSION_MAX_AGE_MS = Number(env.SESSION_MAX_AGE_MS);
env.UPLOAD_MAX_MB = Number(env.UPLOAD_MAX_MB);
env.BCRYPT_ROUNDS = Number(env.BCRYPT_ROUNDS);
env.SHIPPING_FREE_THRESHOLD = Number(env.SHIPPING_FREE_THRESHOLD);
env.SHIPPING_FLAT_FEE = Number(env.SHIPPING_FLAT_FEE);
env.TAX_RATE_PERCENT = Number(env.TAX_RATE_PERCENT);
env.COOKIE_SECURE =
  env.NODE_ENV === "production" ? true : env.COOKIE_SECURE === "true";

const numericVariables = [
  ["PORT", env.PORT],
  ["DB_PORT", env.DB_PORT],
  ["SESSION_MAX_AGE_MS", env.SESSION_MAX_AGE_MS],
  ["UPLOAD_MAX_MB", env.UPLOAD_MAX_MB],
  ["BCRYPT_ROUNDS", env.BCRYPT_ROUNDS],
  ["SHIPPING_FREE_THRESHOLD", env.SHIPPING_FREE_THRESHOLD],
  ["SHIPPING_FLAT_FEE", env.SHIPPING_FLAT_FEE],
  ["TAX_RATE_PERCENT", env.TAX_RATE_PERCENT]
];

const invalidNumbers = numericVariables
  .filter(([key, value]) =>
    !Number.isFinite(value) ||
    (key !== "TAX_RATE_PERCENT" && key !== "SHIPPING_FREE_THRESHOLD" && value <= 0) ||
    value < 0
  )
  .map(([key]) => key);

if (invalidNumbers.length > 0) {
  console.error(`Invalid numeric environment variables: ${invalidNumbers.join(", ")}`);
  process.exit(1);
}

const weakSecrets = new Set(["", "change-this-local-development-secret", "secret", "changeme"]);
if (env.NODE_ENV === "production" && weakSecrets.has(String(env.SESSION_SECRET).trim().toLowerCase())) {
  console.error("Refusing to start in production with a weak or default SESSION_SECRET.");
  process.exit(1);
}

module.exports = env;
