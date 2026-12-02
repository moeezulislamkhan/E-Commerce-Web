const request = require("supertest");
const app = require("../backend/app");
const db = require("../backend/config/db");

async function main() {
  const categories = await request(app).get("/api/categories");
  console.log("CATEGORIES", categories.status, JSON.stringify(categories.body));

  const category = await request(app).get("/api/categories/electronics");
  console.log("CATEGORY_DETAIL", category.status, JSON.stringify(category.body));

  const products = await request(app).get("/api/products?page=1&limit=48&category=electronics&sort=price_asc");
  console.log("PRODUCTS", products.status, JSON.stringify(products.body));

  const featured = await request(app).get("/api/products/featured");
  console.log("FEATURED", featured.status, JSON.stringify(featured.body));

  const product = await request(app).get("/api/products/wireless-noise-canceling-headphones");
  console.log("PRODUCT_DETAIL", product.status, JSON.stringify(product.body));

  const reviews = await request(app).get("/api/products/wireless-noise-canceling-headphones/reviews?page=1&limit=10");
  console.log("REVIEWS", reviews.status, JSON.stringify(reviews.body));

  const invalidSort = await request(app).get("/api/products?sort=unknown");
  console.log("INVALID_SORT", invalidSort.status, JSON.stringify(invalidSort.body));

  const invalidPrice = await request(app).get("/api/products?minPrice=-1");
  console.log("INVALID_PRICE", invalidPrice.status, JSON.stringify(invalidPrice.body));

  const unknown = await request(app).get("/api/products/unknown-product");
  console.log("UNKNOWN_SLUG", unknown.status, JSON.stringify(unknown.body));

  const pageTooLow = await request(app).get("/api/products?page=0");
  console.log("PAGE_TOO_LOW", pageTooLow.status, JSON.stringify(pageTooLow.body));

  const limitTooHigh = await request(app).get("/api/products?limit=49");
  console.log("LIMIT_TOO_HIGH", limitTooHigh.status, JSON.stringify(limitTooHigh.body));

  const validLimit = await request(app).get("/api/products?page=999&limit=48");
  console.log("EMPTY_PAGE", validLimit.status, JSON.stringify(validLimit.body));
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.pool.end();
  });
