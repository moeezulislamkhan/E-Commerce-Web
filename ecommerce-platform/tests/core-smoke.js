const request = require("supertest");
const app = require("../backend/app");
const db = require("../backend/config/db");
const errorHandler = require("../backend/middleware/errorHandler");

async function main() {
  const unknown = await request(app).get("/api/unknown-route");
  console.log("UNKNOWN_API", unknown.status, JSON.stringify(unknown.body));

  const malformed = await request(app)
    .post("/api/test")
    .set("Content-Type", "application/json")
    .send("{");
  console.log("MALFORMED_JSON", malformed.status, JSON.stringify(malformed.body));

  try {
    await db.query(
      "INSERT INTO categories (name, slug) VALUES (?, ?)",
      ["Duplicate Electronics", "electronics"]
    );
  } catch (error) {
    let duplicateStatus;
    let duplicateBody;
    const res = {
      status(code) {
        duplicateStatus = code;
        return this;
      },
      json(body) {
        duplicateBody = body;
        return this;
      }
    };
    const req = { app: { get: () => "development" } };
    errorHandler(error, req, res, () => {});
    console.log("DUPLICATE_KEY", duplicateStatus, JSON.stringify(duplicateBody));
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.pool.end();
  });
