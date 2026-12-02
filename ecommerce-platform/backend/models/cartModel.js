const db = require("../config/db");

function executor(connection) {
  return connection
    ? async (sql, params) => {
        const [rows] = await connection.execute(sql, params);
        return rows;
      }
    : (sql, params) => db.query(sql, params);
}

/** Find a cart and its items. @param {number|null} userId @param {string|null} sessionId */
async function findByOwner(userId, sessionId, connection) {
  const run = executor(connection);
  const owner = userId
    ? "c.user_id = ?"
    : "c.session_id = ?";
  const ownerValue = userId || sessionId;
  if (!ownerValue) return null;
  const carts = await run(`SELECT * FROM carts c WHERE ${owner}`, [ownerValue]);
  if (!carts[0]) return null;
  const items = await run(
    "SELECT ci.*, p.name, p.slug, p.price, p.stock_quantity FROM cart_items ci JOIN products p ON p.id = ci.product_id WHERE ci.cart_id = ?",
    [carts[0].id]
  );
  return { ...carts[0], items };
}

/** Create a cart for a user or session. */
async function create({ user_id = null, session_id = null }, connection) {
  return executor(connection)(
    "INSERT INTO carts (user_id, session_id) VALUES (?, ?)",
    [user_id, session_id]
  );
}

/** Add or increment a cart item atomically. */
async function setItem(cartId, productId, quantity, connection) {
  if (!Number.isInteger(quantity) || quantity < 1) throw new Error("Quantity must be a positive integer.");
  return executor(connection)(
    "INSERT INTO cart_items (cart_id, product_id, quantity) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE quantity = ?",
    [cartId, productId, quantity, quantity]
  );
}

/** Remove an item from a cart. */
async function removeItem(cartId, productId, connection) {
  return executor(connection)(
    "DELETE FROM cart_items WHERE cart_id = ? AND product_id = ?",
    [cartId, productId]
  );
}

/** Clear all items in a cart. */
async function removeAllItems(cartId, connection) {
  return executor(connection)("DELETE FROM cart_items WHERE cart_id = ?", [cartId]);
}

/** Remove a cart. */
async function remove(cartId, connection) {
  return executor(connection)("DELETE FROM carts WHERE id = ?", [cartId]);
}

/** Merge a guest cart into a user's cart and remove the guest cart. */
async function mergeGuestCart(userId, sessionId, connection) {
  if (!sessionId) return null;
  const run = executor(connection);
  const guestCarts = await run("SELECT id FROM carts WHERE session_id = ? FOR UPDATE", [sessionId]);
  if (!guestCarts[0]) return null;

  let userCarts = await run("SELECT id FROM carts WHERE user_id = ? FOR UPDATE", [userId]);
  let userCartId;
  if (userCarts[0]) {
    userCartId = userCarts[0].id;
  } else {
    const result = await run("INSERT INTO carts (user_id, session_id) VALUES (?, NULL)", [userId]);
    userCartId = result.insertId;
  }

  const guestItems = await run(
    "SELECT ci.product_id, ci.quantity, p.stock_quantity, p.is_active FROM cart_items ci JOIN products p ON p.id = ci.product_id WHERE ci.cart_id = ?",
    [guestCarts[0].id]
  );
  for (const item of guestItems) {
    if (!item.is_active) continue;
    const [existing] = await connection.execute(
      "SELECT quantity FROM cart_items WHERE cart_id = ? AND product_id = ? FOR UPDATE",
      [userCartId, item.product_id]
    );
    const combined = (existing[0]?.quantity || 0) + item.quantity;
    const cappedQuantity = Math.min(combined, Number(item.stock_quantity));
    if (cappedQuantity < 1) continue;
    await run(
      "INSERT INTO cart_items (cart_id, product_id, quantity) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE quantity = ?",
      [userCartId, item.product_id, cappedQuantity, cappedQuantity]
    );
  }
  await run("DELETE FROM carts WHERE id = ?", [guestCarts[0].id]);
  return userCartId;
}

module.exports = {
  findByOwner,
  create,
  setItem,
  removeItem,
  removeAllItems,
  mergeGuestCart,
  remove
};
