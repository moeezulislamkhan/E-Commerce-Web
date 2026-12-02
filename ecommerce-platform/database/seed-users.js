const bcrypt = require("bcrypt");
const mysql = require("mysql2/promise");
const env = require("../backend/config/env");

async function seedUsers() {
  const connection = await mysql.createConnection({
    host: env.DB_HOST,
    port: env.DB_PORT,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
    namedPlaceholders: false
  });

  try {
    await connection.beginTransaction();

    const passwordRecords = [
      [env.ADMIN_EMAIL, env.ADMIN_PASSWORD, "Store Admin", "admin"],
      ["demo.customer1@example.com", "DemoPassword123!", "Ayesha Khan", "customer"],
      ["demo.customer2@example.com", "DemoPassword123!", "Hamza Ali", "customer"]
    ];

    for (const [email, password, name, role] of passwordRecords) {
      if (!email || !password) {
        throw new Error("Seed account email and password environment values are required.");
      }
      const passwordHash = await bcrypt.hash(password, env.BCRYPT_ROUNDS);
      await connection.execute(
        "INSERT INTO users (name, email, password_hash, role, phone, is_active) VALUES (?, ?, ?, ?, ?, TRUE) ON DUPLICATE KEY UPDATE name = VALUES(name), password_hash = VALUES(password_hash), role = VALUES(role), is_active = TRUE",
        [name, email, passwordHash, role, role === "customer" ? "0300-0000000" : null]
      );
    }

    const [customerRows] = await connection.execute(
      "SELECT id, email FROM users WHERE email IN (?, ?)",
      ["demo.customer1@example.com", "demo.customer2@example.com"]
    );
    const [productRows] = await connection.execute(
      "SELECT id, name, sku, price FROM products WHERE is_active = TRUE ORDER BY id LIMIT 3"
    );
    const [adminRows] = await connection.execute(
      "SELECT id FROM users WHERE email = ?",
      [env.ADMIN_EMAIL]
    );

    if (customerRows.length < 2 || productRows.length < 3 || adminRows.length !== 1) {
      throw new Error("Unable to find seeded users or products for sample data.");
    }

    const customerByEmail = new Map(customerRows.map((row) => [row.email, row.id]));

    await connection.execute(
      "INSERT INTO reviews (product_id, user_id, rating, title, body, is_approved) VALUES (?, ?, 5, 'Excellent quality', 'I would happily recommend this product.', TRUE) ON DUPLICATE KEY UPDATE rating = VALUES(rating), title = VALUES(title), body = VALUES(body), is_approved = TRUE",
      [productRows[0].id, customerByEmail.get("demo.customer1@example.com")]
    );
    await connection.execute(
      "INSERT INTO reviews (product_id, user_id, rating, title, body, is_approved) VALUES (?, ?, 4, 'Great purchase', 'Good value and quick delivery.', TRUE) ON DUPLICATE KEY UPDATE rating = VALUES(rating), title = VALUES(title), body = VALUES(body), is_approved = TRUE",
      [productRows[1].id, customerByEmail.get("demo.customer2@example.com")]
    );
    await connection.execute(
      "INSERT INTO reviews (product_id, user_id, rating, title, body, is_approved) VALUES (?, ?, 5, 'Very useful', 'Works exactly as described.', TRUE) ON DUPLICATE KEY UPDATE rating = VALUES(rating), title = VALUES(title), body = VALUES(body), is_approved = TRUE",
      [productRows[2].id, customerByEmail.get("demo.customer1@example.com")]
    );

    await connection.execute(
      "DELETE FROM orders WHERE order_number IN (?, ?, ?)",
      ["DEMO-1001", "DEMO-1002", "DEMO-1003"]
    );

    const sampleOrders = [
      ["DEMO-1001", "demo.customer1@example.com", "delivered", "cod", "paid", productRows[0]],
      ["DEMO-1002", "demo.customer2@example.com", "processing", "bank_transfer", "paid", productRows[1]],
      ["DEMO-1003", "demo.customer1@example.com", "pending", "cod", "unpaid", productRows[2]]
    ];

    for (const [orderNumber, customerEmail, status, paymentMethod, paymentStatus, product] of sampleOrders) {
      const userId = customerByEmail.get(customerEmail);
      const subtotal = Number(product.price);
      const shippingFee = 250;
      const tax = Number((subtotal * 0.05).toFixed(2));
      const total = Number((subtotal + shippingFee + tax).toFixed(2));

      const [orderResult] = await connection.execute(
        "INSERT INTO orders (order_number, user_id, status, payment_method, payment_status, subtotal, shipping_fee, tax, total, shipping_full_name, shipping_phone, shipping_line1, shipping_line2, shipping_city, shipping_state, shipping_postal_code, shipping_country, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?)",
        [
          orderNumber,
          userId,
          status,
          paymentMethod,
          paymentStatus,
          subtotal,
          shippingFee,
          tax,
          total,
          "Demo Customer",
          "0300-0000000",
          "123 Sample Street",
          "Lahore",
          "Punjab",
          "54000",
          "Pakistan",
          "Seeded sample order"
        ]
      );

      await connection.execute(
        "INSERT INTO order_items (order_id, product_id, product_name, sku, unit_price, quantity, line_total) VALUES (?, ?, ?, ?, ?, 1, ?)",
        [orderResult.insertId, product.id, product.name, product.sku, subtotal, subtotal]
      );
      await connection.execute(
        "INSERT INTO order_status_history (order_id, status, note, changed_by) VALUES (?, ?, ?, ?)",
        [orderResult.insertId, status, "Sample order seeded", adminRows[0].id]
      );
    }

    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    await connection.end();
  }
}

module.exports = seedUsers;

if (require.main === module) {
  seedUsers().catch((error) => {
    console.error(`User seeding failed: ${error.message}`);
    process.exit(1);
  });
}
