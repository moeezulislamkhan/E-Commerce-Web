const request = require("supertest");
const app = require("../backend/app");
const db = require("../backend/config/db");

async function main() {
  const agent = request.agent(app);
  const csrfBefore = await agent.get("/api/csrf-token");
  console.log("CSRF_TOKEN", csrfBefore.status, JSON.stringify(csrfBefore.body));
  const csrfToken = csrfBefore.body.data?.csrfToken;

  const missingCsrf = await agent.post("/api/auth/logout").send({});
  console.log("POST_WITHOUT_CSRF", missingCsrf.status, JSON.stringify(missingCsrf.body));

  const validCsrf = await agent
    .post("/api/auth/logout")
    .set("X-CSRF-Token", csrfToken)
    .send({});
  console.log("POST_WITH_CSRF", validCsrf.status, JSON.stringify(validCsrf.body));

  const anonymousAdmin = await request(app).get("/api/admin/health");
  console.log("ANONYMOUS_ADMIN", anonymousAdmin.status, JSON.stringify(anonymousAdmin.body));

  const customerAgent = request.agent(app);
  const customerCsrf = await customerAgent.get("/api/csrf-token");
  const customerToken = customerCsrf.body.data?.csrfToken;
  const customerLogin = await customerAgent.post("/api/auth/login").send({
    email: "demo.customer1@example.com",
    password: "DemoPassword123!"
  }).set("X-CSRF-Token", customerToken);
  console.log("CUSTOMER_LOGIN", customerLogin.status);

  const customerAdmin = await customerAgent.get("/api/admin/health");
  console.log("CUSTOMER_ADMIN", customerAdmin.status, JSON.stringify(customerAdmin.body));

  const limiterAgent = request.agent(app);
  const limiterTokenResponse = await limiterAgent.get("/api/csrf-token");
  const limiterToken = limiterTokenResponse.body.data?.csrfToken;
  let lastStatus = 0;
  for (let attempt = 1; attempt <= 12; attempt += 1) {
    const response = await limiterAgent
      .post("/api/auth/login")
      .set("X-CSRF-Token", limiterToken)
      .send({ email: "nobody@example.com", password: "WrongPass123" });
    lastStatus = response.status;
  }
  console.log("AUTH_LIMITER_LAST_STATUS", lastStatus);

  await db.query("SELECT 1");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.pool.end();
  });
