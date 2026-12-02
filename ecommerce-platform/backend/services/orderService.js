const crypto = require("crypto");
const db = require("../config/db");
const env = require("../config/env");
const AppError = require("../utils/AppError");

function orderNumber() {
  const date = new Date();
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(date.getUTCDate()).padStart(2, "0");
  return `ORD-${yyyy}${mm}${dd}-${String(crypto.randomInt(0, 1000000)).padStart(6, "0")}`;
}

function money(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

async function loadShippingAddress(connection, userId, request) {
  if (request.addressId) {
    const [rows] = await connection.execute(
      "SELECT full_name, phone, line1, line2, city, state, postal_code, country FROM addresses WHERE id = ? AND user_id = ? FOR UPDATE",
      [request.addressId, userId]
    );
    if (!rows[0]) throw new AppError(404, "Address not found", "ADDRESS_NOT_FOUND");
    return rows[0];
  }
  const address = request.address;
  if (!address) throw new AppError(422, "Provide addressId or address", "ADDRESS_REQUIRED");
  return {
    full_name: address.full_name,
    phone: address.phone,
    line1: address.line1,
    line2: address.line2 || null,
    city: address.city,
    state: address.state,
    postal_code: address.postal_code,
    country: address.country
  };
}

async function createOrder(userId, request) {
  if (!["cod", "bank_transfer"].includes(request.paymentMethod)) {
    throw new AppError(422, "Invalid payment method", "VALIDATION_ERROR");
  }

  return db.withTransaction(async (connection) => {
    const [cartRows] = await connection.execute(
      "SELECT id FROM carts WHERE user_id = ? FOR UPDATE",
      [userId]
    );
    if (!cartRows[0]) throw new AppError(409, "Your cart is empty", "EMPTY_CART");
    const cartId = cartRows[0].id;

    const [cartItems] = await connection.execute(
      "SELECT ci.product_id, ci.quantity, p.id AS matched_product_id, p.name, p.sku, p.price, p.stock_quantity, p.is_active FROM cart_items ci JOIN products p ON p.id = ci.product_id WHERE ci.cart_id = ? ORDER BY p.id ASC FOR UPDATE",
      [cartId]
    );
    if (cartItems.length === 0) throw new AppError(409, "Your cart is empty", "EMPTY_CART");

    const offendingItems = [];
    for (const item of cartItems) {
      if (!item.is_active || Number(item.quantity) > Number(item.stock_quantity)) {
        offendingItems.push({
          productId: item.product_id,
          quantity: Number(item.quantity),
          availableStock: Number(item.stock_quantity),
          reason: !item.is_active ? "inactive" : "insufficient_stock"
        });
      }
    }
    if (offendingItems.length) {
      throw new AppError(409, "Some cart items are unavailable or exceed current stock", "CART_ITEMS_INVALID", offendingItems);
    }

    const address = await loadShippingAddress(connection, userId, request);
    let subtotal = 0;
    const snapshots = cartItems.map((item) => {
      const unitPrice = Number(item.price);
      const quantity = Number(item.quantity);
      const lineTotal = money(unitPrice * quantity);
      subtotal = money(subtotal + lineTotal);
      return {
        product: {
          id: item.matched_product_id,
          name: item.name,
          sku: item.sku
        },
        quantity,
        unitPrice,
        lineTotal
      };
    });

    const shippingFee = subtotal >= env.SHIPPING_FREE_THRESHOLD ? 0 : env.SHIPPING_FLAT_FEE;
    const tax = money(subtotal * env.TAX_RATE_PERCENT / 100);
    const total = money(subtotal + shippingFee + tax);
    const [orderResult] = await connection.execute(
      "INSERT INTO orders (order_number, user_id, status, payment_method, payment_status, subtotal, shipping_fee, tax, total, shipping_full_name, shipping_phone, shipping_line1, shipping_line2, shipping_city, shipping_state, shipping_postal_code, shipping_country, notes) VALUES (?, ?, 'pending', ?, 'unpaid', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [
        orderNumber(),
        userId,
        request.paymentMethod,
        subtotal,
        shippingFee,
        tax,
        total,
        address.full_name,
        address.phone,
        address.line1,
        address.line2 || null,
        address.city,
        address.state,
        address.postal_code,
        address.country,
        request.notes || null
      ]
    );

    for (const snapshot of snapshots) {
      const [updateResult] = await connection.execute(
        "UPDATE products SET stock_quantity = stock_quantity - ? WHERE id = ? AND stock_quantity >= ? AND is_active = TRUE",
        [snapshot.quantity, snapshot.product.id, snapshot.quantity]
      );
      if (updateResult.affectedRows !== 1) {
        throw new AppError(409, "Stock changed during checkout. Please review your cart.", "STOCK_CHANGED", [{
          field: "items",
          message: `Insufficient stock for product ${snapshot.product.id}`
        }]);
      }
      await connection.execute(
        "INSERT INTO order_items (order_id, product_id, product_name, sku, unit_price, quantity, line_total) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [
          orderResult.insertId,
          snapshot.product.id,
          snapshot.product.name,
          snapshot.product.sku,
          snapshot.unitPrice,
          snapshot.quantity,
          snapshot.lineTotal
        ]
      );
    }

    await connection.execute(
      "INSERT INTO order_status_history (order_id, status, note, changed_by) VALUES (?, 'pending', ?, ?)",
      [orderResult.insertId, request.notes || "Order placed", userId]
    );
    await connection.execute("DELETE FROM cart_items WHERE cart_id = ?", [cartId]);

    const [orderRows] = await connection.execute("SELECT * FROM orders WHERE id = ?", [orderResult.insertId]);
    const [orderItemRows] = await connection.execute(
      "SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC",
      [orderResult.insertId]
    );
    return { ...orderRows[0], items: orderItemRows };
  });
}

async function listOrders(userId, page = 1, limit = 20) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 20));
  const offset = (safePage - 1) * safeLimit;
  const [rows, countRows] = await Promise.all([
    db.query(
      "SELECT id, order_number, status, payment_method, payment_status, subtotal, shipping_fee, tax, total, created_at FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?",
      [userId, safeLimit, offset]
    ),
    db.query("SELECT COUNT(*) AS total FROM orders WHERE user_id = ?", [userId])
  ]);
  const total = Number(countRows[0].total);
  return { items: rows, pagination: { page: safePage, limit: safeLimit, total, totalPages: Math.ceil(total / safeLimit) } };
}

async function getOrder(userId, orderId) {
  const [orders] = await db.query(
    "SELECT * FROM orders WHERE id = ? AND user_id = ?",
    [orderId, userId]
  );
  if (!orders) throw new AppError(404, "Order not found", "NOT_FOUND");
  const items = await db.query(
    "SELECT oi.*, p.slug AS product_slug FROM order_items oi LEFT JOIN products p ON p.id = oi.product_id WHERE oi.order_id = ? ORDER BY oi.id ASC",
    [orders.id]
  );
  const history = await db.query(
    "SELECT status, note, changed_by, created_at FROM order_status_history WHERE order_id = ? ORDER BY id ASC",
    [orders.id]
  );
  return { ...orders, items, history };
}

async function cancelOrder(userId, orderId) {
  return db.withTransaction(async (connection) => {
    const [orderRows] = await connection.execute(
      "SELECT id, status FROM orders WHERE id = ? AND user_id = ? FOR UPDATE",
      [orderId, userId]
    );
    const order = orderRows[0];
    if (!order) throw new AppError(404, "Order not found", "NOT_FOUND");
    if (!["pending", "confirmed"].includes(order.status)) {
      throw new AppError(409, "Only pending or confirmed orders can be cancelled", "ORDER_NOT_CANCELLABLE");
    }

    const [items] = await connection.execute(
      "SELECT product_id, quantity FROM order_items WHERE order_id = ? ORDER BY product_id ASC",
      [orderId]
    );
    const productIds = items.map((item) => item.product_id);
    if (productIds.length) {
      const placeholders = productIds.map(() => "?").join(", ");
      await connection.execute(
        `SELECT id FROM products WHERE id IN (${placeholders}) ORDER BY id ASC FOR UPDATE`,
        productIds
      );
    }
    for (const item of items) {
      await connection.execute(
        "UPDATE products SET stock_quantity = stock_quantity + ? WHERE id = ?",
        [item.quantity, item.product_id]
      );
    }
    await connection.execute("UPDATE orders SET status = 'cancelled' WHERE id = ?", [orderId]);
    await connection.execute(
      "INSERT INTO order_status_history (order_id, status, note, changed_by) VALUES (?, 'cancelled', 'Cancelled by customer', ?)",
      [orderId, userId]
    );
    return true;
  });
}

module.exports = { createOrder, listOrders, getOrder, cancelOrder };
