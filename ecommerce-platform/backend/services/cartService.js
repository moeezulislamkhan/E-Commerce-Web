const db = require("../config/db");
const cartModel = require("../models/cartModel");
const AppError = require("../utils/AppError");

async function resolveCart(req, connection) {
  const userId = req.session?.userId || null;
  const sessionId = userId ? null : req.sessionID;
  let cart = await cartModel.findByOwner(userId, sessionId, connection);

  if (!cart) {
    const result = await cartModel.create(
      userId ? { user_id: userId, session_id: null } : { user_id: null, session_id: sessionId },
      connection
    );
    cart = {
      id: result.insertId,
      user_id: userId,
      session_id: sessionId
    };
  }
  return cart;
}

async function getCart(req) {
  const cart = await resolveCart(req);
  const items = await db.query(
    "SELECT ci.product_id, ci.quantity, p.name, p.slug, p.price, p.stock_quantity, p.is_active, pi.image_url AS primary_image_url FROM cart_items ci JOIN products p ON p.id = ci.product_id LEFT JOIN product_images pi ON pi.product_id = p.id AND pi.is_primary = TRUE WHERE ci.cart_id = ? ORDER BY ci.id ASC",
    [cart.id]
  );

  let subtotal = 0;
  let itemCount = 0;
  const mappedItems = items.map((item) => {
    const price = Number(item.price);
    const quantity = Number(item.quantity);
    const stockQuantity = Number(item.stock_quantity);
    const inactive = !Boolean(item.is_active);
    const insufficientStock = quantity > stockQuantity;
    itemCount += quantity;
    if (!inactive) subtotal += price * quantity;
    return {
      productId: item.product_id,
      name: item.name,
      slug: item.slug,
      price,
      primaryImage: item.primary_image_url,
      stock: stockQuantity,
      quantity,
      lineTotal: Number((price * quantity).toFixed(2)),
      flags: {
        inactive,
        insufficientStock
      }
    };
  });

  return {
    cartId: cart.id,
    items: mappedItems,
    subtotal: Number(subtotal.toFixed(2)),
    itemCount
  };
}

async function addItem(req, productId, quantity) {
  if (!Number.isInteger(quantity) || quantity < 1) {
    throw new AppError(422, "Quantity must be a positive integer", "VALIDATION_ERROR");
  }

  return db.withTransaction(async (connection) => {
    const cart = await resolveCart(req, connection);
    const [productRows] = await connection.execute(
      "SELECT id, stock_quantity, is_active FROM products WHERE id = ? FOR UPDATE",
      [productId]
    );
    const product = productRows[0];
    if (!product) throw new AppError(404, "Product not found", "NOT_FOUND");
    if (!product.is_active) throw new AppError(409, "Product is inactive", "PRODUCT_INACTIVE");
    if (quantity > product.stock_quantity) {
      throw new AppError(409, `Requested quantity exceeds available stock (${product.stock_quantity})`, "INSUFFICIENT_STOCK");
    }

    const [existingRows] = await connection.execute(
      "SELECT quantity FROM cart_items WHERE cart_id = ? AND product_id = ? FOR UPDATE",
      [cart.id, productId]
    );
    const nextQuantity = (existingRows[0]?.quantity || 0) + quantity;
    if (nextQuantity > product.stock_quantity) {
      throw new AppError(409, `Requested quantity exceeds available stock (${product.stock_quantity})`, "INSUFFICIENT_STOCK");
    }

    await connection.execute(
      "INSERT INTO cart_items (cart_id, product_id, quantity) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE quantity = ?",
      [cart.id, productId, nextQuantity, nextQuantity]
    );
  });
}

async function setItem(req, productId, quantity) {
  if (!Number.isInteger(quantity) || quantity < 0) {
    throw new AppError(422, "Quantity must be a non-negative integer", "VALIDATION_ERROR");
  }
  if (quantity === 0) return removeItem(req, productId);

  return db.withTransaction(async (connection) => {
    const cart = await resolveCart(req, connection);
    const [productRows] = await connection.execute(
      "SELECT stock_quantity, is_active FROM products WHERE id = ? FOR UPDATE",
      [productId]
    );
    const product = productRows[0];
    if (!product) throw new AppError(404, "Product not found", "NOT_FOUND");
    if (!product.is_active) throw new AppError(409, "Product is inactive", "PRODUCT_INACTIVE");
    if (quantity > product.stock_quantity) {
      throw new AppError(409, `Requested quantity exceeds available stock (${product.stock_quantity})`, "INSUFFICIENT_STOCK");
    }
    await connection.execute(
      "INSERT INTO cart_items (cart_id, product_id, quantity) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE quantity = ?",
      [cart.id, productId, quantity, quantity]
    );
  });
}

async function removeItem(req, productId) {
  return db.withTransaction(async (connection) => {
    const cart = await resolveCart(req, connection);
    await connection.execute(
      "DELETE FROM cart_items WHERE cart_id = ? AND product_id = ?",
      [cart.id, productId]
    );
  });
}

async function clearCart(req) {
  return db.withTransaction(async (connection) => {
    const cart = await resolveCart(req, connection);
    await connection.execute("DELETE FROM cart_items WHERE cart_id = ?", [cart.id]);
  });
}

module.exports = { getCart, addItem, setItem, removeItem, clearCart };
