const db = require("../config/db");

function executor(connection) {
  return connection
    ? async (sql, params) => {
        const [rows] = await connection.execute(sql, params);
        return rows;
      }
    : (sql, params) => db.query(sql, params);
}

/** Find review by id. */
async function findById(id, connection) {
  return (await executor(connection)("SELECT * FROM reviews WHERE id = ?", [id]))[0] || null;
}

/** List reviews with pagination. @returns {Promise<{rows: object[], total: number}>} */
async function list({ page = 1, limit = 20, productId, approvedOnly = false } = {}, connection) {
  const run = executor(connection);
  const safePage = Math.max(1, Number.parseInt(page, 10) || 1);
  const safeLimit = Math.min(50, Math.max(1, Number.parseInt(limit, 10) || 20));
  const offset = (safePage - 1) * safeLimit;
  const filters = [];
  const params = [];
  if (productId) {
    filters.push("r.product_id = ?");
    params.push(productId);
  }
  if (approvedOnly) filters.push("r.is_approved = TRUE");
  const where = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
  const [rows, countRows] = await Promise.all([
    run(`SELECT r.*, u.name AS user_name FROM reviews r JOIN users u ON u.id = r.user_id ${where} ORDER BY r.created_at DESC LIMIT ? OFFSET ?`, [...params, safeLimit, offset]),
    run(`SELECT COUNT(*) AS total FROM reviews r ${where}`, params)
  ]);
  return { rows, total: Number(countRows[0].total) };
}

/** Create or update a user's review for a product. */
async function create(data, connection) {
  if (!Number.isInteger(data.rating) || data.rating < 1 || data.rating > 5) throw new Error("Rating must be between 1 and 5.");
  return executor(connection)(
    "INSERT INTO reviews (product_id, user_id, rating, title, body, is_approved) VALUES (?, ?, ?, ?, ?, FALSE) ON DUPLICATE KEY UPDATE rating = VALUES(rating), title = VALUES(title), body = VALUES(body), is_approved = FALSE",
    [data.product_id, data.user_id, data.rating, data.title || null, data.body || null]
  );
}

/** Set review approval. */
async function setApproved(id, isApproved, connection) {
  return executor(connection)("UPDATE reviews SET is_approved = ? WHERE id = ?", [Boolean(isApproved), id]);
}

/** Remove review. */
async function remove(id, connection) {
  return executor(connection)("DELETE FROM reviews WHERE id = ?", [id]);
}

module.exports = { findById, list, create, setApproved, remove };
