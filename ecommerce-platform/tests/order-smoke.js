const bcrypt = require("bcrypt");
const request = require("supertest");
const app = require("../backend/app");
const db = require("../backend/config/db");
const env = require("../backend/config/env");

const address = {
  full_name: "Checkout Smoke",
  phone: "0300-1112223",
  line1: "1 Test Street",
  city: "Lahore",
  state: "Punjab",
  postal_code: "54000",
  country: "Pakistan"
};
const password = "OrderSmoke123";

async function prepareFixture() {
  const suffix = Date.now();
  const emails = [`order-smoke-a-${suffix}@example.com`, `order-smoke-b-${suffix}@example.com`];
  const passwordHash = await bcrypt.hash(password, env.BCRYPT_ROUNDS);
  const userResults = [];
  for (const [index, email] of emails.entries()) {
    userResults.push(await db.query(
      "INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'customer')",
      [`Order Smoke ${index + 1}`, email, passwordHash]
    ));
  }
  const categoryResult = await db.query(
    "INSERT INTO categories (name, slug, is_active) VALUES (?, ?, TRUE)",
    ["Order Smoke", `order-smoke-${suffix}`]
  );
  const [normalProductResult, lastUnitProductResult] = await Promise.all([
    db.query(
      "INSERT INTO products (category_id, name, slug, sku, price, stock_quantity, is_active) VALUES (?, ?, ?, ?, ?, ?, TRUE)",
      [categoryResult.insertId, "Order Smoke Product", `order-smoke-product-${suffix}`, `OS-${suffix}-1`, 1250, 5]
    ),
    db.query(
      "INSERT INTO products (category_id, name, slug, sku, price, stock_quantity, is_active) VALUES (?, ?, ?, ?, ?, ?, TRUE)",
      [categoryResult.insertId, "Order Smoke Last Unit", `order-smoke-last-${suffix}`, `OS-${suffix}-2`, 800, 1]
    )
  ]);
  const userIds = userResults.map((result) => result.insertId);
  const productIds = [normalProductResult.insertId, lastUnitProductResult.insertId];

  for (const userId of userIds) {
    const [cart] = await db.query("INSERT INTO carts (user_id) VALUES (?)", [userId]);
    await db.query(
      "INSERT INTO cart_items (cart_id, product_id, quantity) VALUES (?, ?, 1)",
      [cart.insertId, productIds[0]]
    );
  }
  return { emails, userIds, categoryId: categoryResult.insertId, productIds };
}

async function login(email) {
  const agent = request.agent(app);
  const csrf = await agent.get("/api/csrf-token");
  const response = await agent
    .post("/api/auth/login")
    .set("X-CSRF-Token", csrf.body.data.csrfToken)
    .send({ email, password });
  if (response.status !== 200) throw new Error(`Fixture login failed: ${response.status}`);
  const token = await agent.get("/api/csrf-token");
  return { agent, csrfToken: token.body.data.csrfToken };
}

async function checkout(agent, csrfToken) {
  return agent
    .post("/api/orders")
    .set("X-CSRF-Token", csrfToken)
    .send({ address, paymentMethod: "cod" });
}

async function cleanup(fixture) {
  await db.query("DELETE FROM orders WHERE user_id IN (?, ?)", fixture.userIds);
  await db.query("DELETE FROM carts WHERE user_id IN (?, ?)", fixture.userIds);
  await db.query("DELETE FROM products WHERE id IN (?, ?)", fixture.productIds);
  await db.query("DELETE FROM categories WHERE id = ?", [fixture.categoryId]);
  await db.query("DELETE FROM users WHERE id IN (?, ?)", fixture.userIds);
}

async function main() {
  const fixture = await prepareFixture();
  try {
    const [customerA, customerB] = await Promise.all(fixture.emails.map(login));
    const firstOrder = await checkout(customerA.agent, customerA.csrfToken);
    console.log("PLACE_ORDER", firstOrder.status, JSON.stringify(firstOrder.body));

    const productId = fixture.productIds[0];
    const [stockAfterOrder] = await db.query("SELECT stock_quantity FROM products WHERE id = ?", [productId]);
    const [cartAfterOrder] = await db.query(
      "SELECT COUNT(*) AS count FROM cart_items WHERE cart_id IN (SELECT id FROM carts WHERE user_id = ?)",
      [fixture.userIds[0]]
    );
    console.log("POST_CHECKOUT_DB", JSON.stringify({
      stock: Number(stockAfterOrder.stock_quantity),
      cartItems: Number(cartAfterOrder.count)
    }));

    const otherUserRead = await customerB.agent.get(`/api/orders/${firstOrder.body.data.order.id}`);
    console.log("OTHER_USER_ORDER", otherUserRead.status, JSON.stringify(otherUserRead.body));

    const cancel = await customerA.agent
      .post(`/api/orders/${firstOrder.body.data.order.id}/cancel`)
      .set("X-CSRF-Token", customerA.csrfToken);
    const [stockAfterCancel] = await db.query("SELECT stock_quantity FROM products WHERE id = ?", [productId]);
    console.log("CANCEL_ORDER", cancel.status, JSON.stringify({
      response: cancel.body,
      restoredStock: Number(stockAfterCancel.stock_quantity)
    }));

    for (const userId of fixture.userIds) {
      const [cart] = await db.query("SELECT id FROM carts WHERE user_id = ?", [userId]);
      await db.query("DELETE FROM cart_items WHERE cart_id = ?", [cart.id]);
      await db.query("INSERT INTO cart_items (cart_id, product_id, quantity) VALUES (?, ?, 1)", [
        cart.id,
        fixture.productIds[1]
      ]);
    }

    const concurrent = await Promise.all([
      checkout(customerA.agent, customerA.csrfToken),
      checkout(customerB.agent, customerB.csrfToken)
    ]);
    console.log("CONCURRENT_CHECKOUTS", JSON.stringify(concurrent.map((response) => ({
      status: response.status,
      message: response.body.message
    }))));
    const winner = concurrent.find((response) => response.status === 201);
    const [remainingStock] = await db.query(
      "SELECT stock_quantity FROM products WHERE id = ?",
      [fixture.productIds[1]]
    );
    console.log("LAST_UNIT_STOCK", Number(remainingStock.stock_quantity));
    if (winner) {
      const winnerAgent = concurrent[0] === winner ? customerA : customerB;
      const cancelled = await winnerAgent.agent
        .post(`/api/orders/${winner.body.data.order.id}/cancel`)
        .set("X-CSRF-Token", winnerAgent.csrfToken);
      console.log("CANCEL_CONCURRENT_WINNER", cancelled.status);
    }
  } finally {
    await cleanup(fixture);
  }
}

main()
  .catch((error) => {
    console.error(`Order smoke test failed: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.pool.end();
    process.exit(process.exitCode || 0);
  });
