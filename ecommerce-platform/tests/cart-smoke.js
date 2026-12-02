const request = require("supertest");
const app = require("../backend/app");
const db = require("../backend/config/db");

async function main() {
  const agent = request.agent(app);
  const csrfResponse = await agent.get("/api/csrf-token");
  const csrfToken = csrfResponse.body.data.csrfToken;

  const initial = await agent.get("/api/cart");
  console.log("GUEST_CART_INITIAL", initial.status, JSON.stringify(initial.body));

  const add = await agent
    .post("/api/cart/items")
    .set("X-CSRF-Token", csrfToken)
    .send({ productId: 1, quantity: 2 });
  console.log("GUEST_ADD", add.status, JSON.stringify(add.body));

  const login = await agent
    .post("/api/auth/login")
    .set("X-CSRF-Token", csrfToken)
    .send({ email: "demo.customer1@example.com", password: "DemoPassword123!" });
  console.log("LOGIN_AFTER_GUEST_CART", login.status, JSON.stringify(login.body));

  const merged = await agent.get("/api/cart");
  console.log("MERGED_CART", merged.status, JSON.stringify(merged.body));

  const exceed = await agent
    .post("/api/cart/items")
    .set("X-CSRF-Token", csrfToken)
    .send({ productId: 1, quantity: 100000 });
  console.log("EXCEED_STOCK", exceed.status, JSON.stringify(exceed.body));

  const remove = await agent
    .delete("/api/cart/items/1")
    .set("X-CSRF-Token", csrfToken);
  console.log("REMOVE_ITEM", remove.status, JSON.stringify(remove.body));

  const clear = await agent
    .delete("/api/cart")
    .set("X-CSRF-Token", csrfToken);
  console.log("CLEAR_CART", clear.status, JSON.stringify(clear.body));
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.pool.end();
  });
