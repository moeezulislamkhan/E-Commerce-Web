const fs = require("fs");
const path = require("path");
const request = require("supertest");
const app = require("../backend/app");
const db = require("../backend/config/db");
const env = require("../backend/config/env");

async function main() {
  const agent = request.agent(app);
  const firstToken = await agent.get("/api/csrf-token");
  const login = await agent
    .post("/api/auth/login")
    .set("X-CSRF-Token", firstToken.body.data.csrfToken)
    .send({ email: env.ADMIN_EMAIL, password: env.ADMIN_PASSWORD });
  if (login.status !== 200 || login.body.data.user.role !== "admin") {
    throw new Error(`Admin test login failed (${login.status}).`);
  }
  const tokenResponse = await agent.get("/api/csrf-token");
  const token = tokenResponse.body.data.csrfToken;
  const [products] = await db.query("SELECT id FROM products WHERE is_active = TRUE LIMIT 1");
  if (!products) throw new Error("No active product exists for upload testing.");

  let uploadedImageId;
  let uploadedFile;
  try {
    const validPng = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lP8AAAAASUVORK5CYII=",
      "base64"
    );
    const valid = await agent
      .post(`/api/admin/products/${products.id}/images`)
      .set("X-CSRF-Token", token)
      .attach("images", validPng, { filename: "valid.png", contentType: "image/png" });
    uploadedImageId = valid.body.data?.images?.find((image) => image.image_url.includes("/uploads/products/"))?.id;
    uploadedFile = valid.body.data?.images?.find((image) => image.id === uploadedImageId)?.image_url;
    console.log("VALID_IMAGE", valid.status, JSON.stringify(valid.body));

    if (uploadedFile) {
      const served = await request(app).get(uploadedFile);
      console.log("STATIC_IMAGE", served.status, served.headers["x-content-type-options"], served.headers["content-type"]);
      const imagePath = path.resolve(__dirname, "../uploads", uploadedFile.replace(/^\/uploads\//, ""));
      console.log("FILE_EXISTS_BEFORE_DELETE", fs.existsSync(imagePath));
      const removed = await agent
        .delete(`/api/admin/products/${products.id}/images/${uploadedImageId}`)
        .set("X-CSRF-Token", token);
      console.log("DELETE_IMAGE", removed.status, "fileExists=", fs.existsSync(imagePath));
    }

    const disguisedPhp = await agent
      .post(`/api/admin/products/${products.id}/images`)
      .set("X-CSRF-Token", token)
      .attach("images", Buffer.from("<?php echo 'not an image'; ?>"), {
        filename: "disguised.jpg",
        contentType: "image/jpeg"
      });
    console.log("DISGUISED_PHP", disguisedPhp.status, JSON.stringify(disguisedPhp.body));

    const oversized = await agent
      .post(`/api/admin/products/${products.id}/images`)
      .set("X-CSRF-Token", token)
      .attach("images", Buffer.alloc(env.UPLOAD_MAX_MB * 1024 * 1024 + 1), {
        filename: "oversized.png",
        contentType: "image/png"
      });
    console.log("OVERSIZED_IMAGE", oversized.status, JSON.stringify(oversized.body));
  } finally {
    if (uploadedImageId) {
      await db.query("DELETE FROM product_images WHERE id = ?", [uploadedImageId]);
    }
  }
}

main()
  .catch((error) => {
    console.error(`Upload smoke test failed: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    clearInterval(app.locals.sessionStore?._expirationInterval);
    await db.pool.end();
    process.exit(process.exitCode || 0);
  });
