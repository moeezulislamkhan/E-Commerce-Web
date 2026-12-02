const request = require("supertest");
const app = require("../backend/app");
const db = require("../backend/config/db");
const env = require("../backend/config/env");

async function main() {
  const agent = request.agent(app);
  const initialToken = await agent.get("/api/csrf-token");
  const login = await agent
    .post("/api/auth/login")
    .set("X-CSRF-Token", initialToken.body.data.csrfToken)
    .send({ email: env.ADMIN_EMAIL, password: env.ADMIN_PASSWORD });
  if (login.status !== 200 || login.body.data.user.role !== "admin") {
    throw new Error(`Admin test login failed (${login.status}).`);
  }
  const csrfResponse = await agent.get("/api/csrf-token");
  const csrfToken = csrfResponse.body.data.csrfToken;
  const suffix = Date.now();
  let categoryId;
  let productId;
  let orderBefore;

  try {
    const categoryResponse = await agent
      .post("/api/admin/categories")
      .set("X-CSRF-Token", csrfToken)
      .send({ name: `Admin Smoke ${suffix}` });
    console.log("CREATE_CATEGORY", categoryResponse.status);
    categoryId = categoryResponse.body.data?.category?.id;

    const productResponse = await agent
      .post("/api/admin/products")
      .set("X-CSRF-Token", csrfToken)
      .send({
        category_id: categoryId,
        name: `Admin Smoke Product ${suffix}`,
        sku: `ADMIN-SMOKE-${suffix}`,
        price: 99.5,
        stock_quantity: 3,
        is_active: true,
        is_featured: false
      });
    console.log("CREATE_PRODUCT", productResponse.status, JSON.stringify(productResponse.body));
    productId = productResponse.body.data?.product?.id;
    const slug = productResponse.body.data?.product?.slug;

    const [persisted] = await db.query("SELECT id, slug FROM products WHERE id = ?", [productId]);
    const publicResponse = await request(app).get(`/api/products/${slug}`);
    console.log("PRODUCT_PERSISTED", JSON.stringify(persisted));
    console.log("PUBLIC_PRODUCT", publicResponse.status, JSON.stringify(publicResponse.body));

    const [pendingOrders] = await db.query(
      "SELECT id, status FROM orders WHERE status = 'pending' ORDER BY id LIMIT 1"
    );
    if (pendingOrders) {
      orderBefore = pendingOrders;
      const statusResponse = await agent
        .patch(`/api/admin/orders/${pendingOrders.id}/status`)
        .set("X-CSRF-Token", csrfToken)
        .send({ status: "confirmed" });
      const [history] = await db.query(
        "SELECT id, status, changed_by FROM order_status_history WHERE order_id = ? ORDER BY id DESC LIMIT 1",
        [pendingOrders.id]
      );
      console.log("ORDER_STATUS", statusResponse.status, JSON.stringify(history));
    } else {
      console.log("ORDER_STATUS", "skipped: no pending seeded order");
    }

    const dashboard = await agent.get("/api/admin/dashboard");
    console.log("DASHBOARD", dashboard.status);
  } finally {
    if (orderBefore) {
      await db.query("UPDATE orders SET status = ? WHERE id = ?", [orderBefore.status, orderBefore.id]);
      await db.query(
        "DELETE FROM order_status_history WHERE id = (SELECT history_id FROM (SELECT id AS history_id FROM order_status_history WHERE order_id = ? AND note = 'Status updated by admin' ORDER BY id DESC LIMIT 1) recent)",
        [orderBefore.id]
      );
    }
    if (productId) await db.query("DELETE FROM products WHERE id = ?", [productId]);
    if (categoryId) await db.query("DELETE FROM categories WHERE id = ?", [categoryId]);
  }
}

main()
  .catch((error) => {
    console.error(`Admin smoke test failed: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    clearInterval(app.locals.sessionStore?._expirationInterval);
    await db.pool.end();
    process.exit(process.exitCode || 0);
  });
