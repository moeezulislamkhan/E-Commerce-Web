const db = require("../config/db");

function executor(connection) {
  return connection
    ? async (sql, params) => {
        const [rows] = await connection.execute(sql, params);
        return rows;
      }
    : (sql, params) => db.query(sql, params);
}

/** Find an order by id. */
async function findById(id, connection) {
  const run = executor(connection);
  const order = (await run("SELECT * FROM orders WHERE id = ?", [id]))[0] || null;
  if (!order) return null;
  const items = await run(
    "SELECT oi.*, p.slug AS product_slug FROM order_items oi LEFT JOIN products p ON p.id = oi.product_id WHERE oi.order_id = ?",
    [id]
  );
  return { ...order, items };
}

/** Find an order by unique order number. */
async function findByOrderNumber(orderNumber, connection) {
  const run = executor(connection);
  const order = (await run("SELECT * FROM orders WHERE order_number = ?", [orderNumber]))[0] || null;
  return order ? findById(order.id, connection) : null;
}

/** List orders with pagination. @returns {Promise<{rows: object[], total: number}>} */
async function list({ page = 1, limit = 20, userId, status } = {}, connection) {
  const run = executor(connection);
  const safePage = Math.max(1, Number.parseInt(page, 10) || 1);
  const safeLimit = Math.min(50, Math.max(1, Number.parseInt(limit, 10) || 20));
  const offset = (safePage - 1) * safeLimit;
  const filters = [];
  const params = [];
  if (userId) {
    filters.push("user_id = ?");
    params.push(userId);
  }
  if (["pending", "confirmed", "processing", "shipped", "delivered", "cancelled"].includes(status)) {
    filters.push("status = ?");
    params.push(status);
  }
  const where = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
  const [rows, countRows] = await Promise.all([
    run(`SELECT * FROM orders ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`, [...params, safeLimit, offset]),
    run(`SELECT COUNT(*) AS total FROM orders ${where}`, params)
  ]);
  return { rows, total: Number(countRows[0].total) };
}

async function createInside(connection, data) {
  const run = executor(connection);
  if (!Array.isArray(data.items) || data.items.length === 0) throw new Error("Order must contain at least one item.");

  const snapshots = [];
  let subtotal = 0;
  for (const item of data.items) {
    const quantity = Number.parseInt(item.quantity, 10);
    if (!Number.isInteger(quantity) || quantity < 1) throw new Error("Invalid item quantity.");
    const products = await run("SELECT id, name, sku, price, stock_quantity FROM products WHERE id = ? AND is_active = TRUE FOR UPDATE", [item.product_id]);
    const product = products[0];
    if (!product) throw new Error(`Product ${item.product_id} is unavailable.`);
    if (product.stock_quantity < quantity) throw new Error(`Insufficient stock for ${product.name}.`);
    const unitPrice = Number(product.price);
    const lineTotal = unitPrice * quantity;
    subtotal += lineTotal;
    snapshots.push({ product, quantity, unitPrice, lineTotal });
  }

  const shippingFee = Number(data.shipping_fee || 0);
  const tax = Number(data.tax || 0);
  const total = Number((subtotal + shippingFee + tax).toFixed(2));
  const [orderResult] = await connection.execute(
    "INSERT INTO orders (order_number, user_id, status, payment_method, payment_status, subtotal, shipping_fee, tax, total, shipping_full_name, shipping_phone, shipping_line1, shipping_line2, shipping_city, shipping_state, shipping_postal_code, shipping_country, notes) VALUES (?, ?, 'pending', ?, 'unpaid', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [
      data.order_number,
      data.user_id,
      data.payment_method,
      subtotal,
      shippingFee,
      tax,
      total,
      data.shipping_full_name,
      data.shipping_phone,
      data.shipping_line1,
      data.shipping_line2 || null,
      data.shipping_city,
      data.shipping_state,
      data.shipping_postal_code,
      data.shipping_country,
      data.notes || null
    ]
  );

  for (const snapshot of snapshots) {
    await connection.execute(
      "INSERT INTO order_items (order_id, product_id, product_name, sku, unit_price, quantity, line_total) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [orderResult.insertId, snapshot.product.id, snapshot.product.name, snapshot.product.sku, snapshot.unitPrice, snapshot.quantity, snapshot.lineTotal]
    );
    await connection.execute(
      "UPDATE products SET stock_quantity = stock_quantity - ? WHERE id = ?",
      [snapshot.quantity, snapshot.product.id]
    );
  }
  await connection.execute(
    "INSERT INTO order_status_history (order_id, status, note, changed_by) VALUES (?, 'pending', ?, ?)",
    [orderResult.insertId, data.notes || "Order created", data.user_id]
  );
  return findById(orderResult.insertId, connection);
}

/** Create an order atomically, resolving prices and stock from the database. */
async function create(data, connection) {
  if (connection) return createInside(connection, data);
  return db.withTransaction((transactionConnection) => createInside(transactionConnection, data));
}

/** Update order status and append status history. */
async function updateStatus(id, status, note, changedBy, connection) {
  if (!["pending", "confirmed", "processing", "shipped", "delivered", "cancelled"].includes(status)) throw new Error("Invalid order status.");
  if (connection) {
    await connection.execute("UPDATE orders SET status = ? WHERE id = ?", [status, id]);
    return connection.execute(
      "INSERT INTO order_status_history (order_id, status, note, changed_by) VALUES (?, ?, ?, ?)",
      [id, status, note || null, changedBy || null]
    );
  }
  return db.withTransaction(async (transactionConnection) => {
    await transactionConnection.execute("UPDATE orders SET status = ? WHERE id = ?", [status, id]);
    return transactionConnection.execute(
      "INSERT INTO order_status_history (order_id, status, note, changed_by) VALUES (?, ?, ?, ?)",
      [id, status, note || null, changedBy || null]
    );
  });
}

module.exports = { findById, findByOrderNumber, list, create, updateStatus };
