const userModel = require("../backend/models/userModel");
const categoryModel = require("../backend/models/categoryModel");
const productModel = require("../backend/models/productModel");
const cartModel = require("../backend/models/cartModel");
const orderModel = require("../backend/models/orderModel");
const reviewModel = require("../backend/models/reviewModel");
const messageModel = require("../backend/models/messageModel");
const addressModel = require("../backend/models/addressModel");
const db = require("../backend/config/db");

async function main() {
  const users = await userModel.list({ page: 1, limit: 50 });
  const categories = await categoryModel.list({ page: 1, limit: 50, activeOnly: true });
  const products = await productModel.list({ page: 1, limit: 50, featured: true, sort: "price_asc" });
  const lowStockProducts = await productModel.list({ page: 1, limit: 50, inStock: true, sort: "name" });
  const product = await productModel.findBySlug("wireless-noise-canceling-headphones");
  const category = await categoryModel.findBySlug("electronics");
  const admin = await userModel.findByEmail("demo.customer1@example.com");
  const authUser = await userModel.findAuthByEmail("demo.customer1@example.com");
  const orders = await orderModel.list({ page: 1, limit: 50 });
  const reviews = await reviewModel.list({ page: 1, limit: 50, approvedOnly: true });
  const messages = await messageModel.list({ page: 1, limit: 50 });

  const firstCustomerId = users.rows.find((row) => row.role === "customer")?.id;
  const addresses = firstCustomerId
    ? await addressModel.list({ page: 1, limit: 50, userId: firstCustomerId })
    : { rows: [], total: 0 };
  const cart = await cartModel.findByOwner(firstCustomerId || null, "model-smoke-session");

  console.log(JSON.stringify({
    users: { count: users.rows.length, total: users.total },
    categories: { count: categories.rows.length, total: categories.total },
    featuredProducts: { count: products.rows.length, total: products.total },
    inStockProducts: { count: lowStockProducts.rows.length, total: lowStockProducts.total },
    finds: {
      product: product?.slug || null,
      category: category?.slug || null,
      user: admin?.email || null,
      authUserHasPasswordHash: Boolean(authUser?.password_hash)
    },
    addresses: { count: addresses.rows.length, total: addresses.total },
    cart: cart ? "found" : "none",
    orders: { count: orders.rows.length, total: orders.total },
    reviews: { count: reviews.rows.length, total: reviews.total },
    messages: { count: messages.rows.length, total: messages.total }
  }, null, 2));
}

main()
  .catch((error) => {
    console.error(`Model smoke test failed: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.pool.end();
  });
