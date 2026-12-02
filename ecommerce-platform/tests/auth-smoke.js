const request = require("supertest");
const app = require("../backend/app");
const db = require("../backend/config/db");

async function main() {
  const agent = request.agent(app);
  const suffix = Date.now();
  const email = `auth.test.${suffix}@example.com`;
  const password = "AuthPass123";

  const register = await agent.post("/api/auth/register").send({
    name: "Auth Smoke",
    email,
    password,
    confirmPassword: password,
    role: "admin"
  });
  console.log("REGISTER", register.status, JSON.stringify(register.body));

  const beforeLoginMe = await agent.get("/api/auth/me");
  console.log("ME_BEFORE_LOGIN", beforeLoginMe.status, JSON.stringify(beforeLoginMe.body));

  const login = await agent.post("/api/auth/login").send({ email, password });
  console.log("LOGIN", login.status, JSON.stringify(login.body));
  console.log("LOGIN_COOKIE", login.headers["set-cookie"]?.join("; "));

  const me = await agent.get("/api/auth/me");
  console.log("ME_AFTER_LOGIN", me.status, JSON.stringify(me.body));

  const wrongResponses = [];
  for (let attempt = 1; attempt <= 6; attempt += 1) {
    const wrongAgent = request(app);
    const wrong = await wrongAgent.post("/api/auth/login").send({
      email,
      password: "WrongPass123"
    });
    wrongResponses.push(`${attempt}:${wrong.status}:${wrong.body.message}`);
  }
  console.log("WRONG_PASSWORD_ATTEMPTS", JSON.stringify(wrongResponses));

  const locked = await request(app).post("/api/auth/login").send({ email, password });
  console.log("LOCKOUT_CHECK", locked.status, JSON.stringify(locked.body));

  const logout = await agent.post("/api/auth/logout");
  console.log("LOGOUT", logout.status, JSON.stringify(logout.body));
  console.log("LOGOUT_COOKIE", logout.headers["set-cookie"]?.join("; "));

  const afterLogoutMe = await agent.get("/api/auth/me");
  console.log("ME_AFTER_LOGOUT", afterLogoutMe.status, JSON.stringify(afterLogoutMe.body));
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.pool.end();
  });
