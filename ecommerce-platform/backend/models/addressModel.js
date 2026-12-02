const db = require("../config/db");

function executor(connection) {
  return connection
    ? async (sql, params) => {
        const [rows] = await connection.execute(sql, params);
        return rows;
      }
    : (sql, params) => db.query(sql, params);
}

/** Find address by id. */
async function findById(id, connection) {
  return (await executor(connection)("SELECT * FROM addresses WHERE id = ?", [id]))[0] || null;
}

/** List an address owner's addresses. @returns {Promise<{rows: object[], total: number}>} */
async function list({ page = 1, limit = 20, userId } = {}, connection) {
  if (!userId) throw new Error("userId is required.");
  const run = executor(connection);
  const safePage = Math.max(1, Number.parseInt(page, 10) || 1);
  const safeLimit = Math.min(50, Math.max(1, Number.parseInt(limit, 10) || 20));
  const offset = (safePage - 1) * safeLimit;
  const [rows, countRows] = await Promise.all([
    run("SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id ASC LIMIT ? OFFSET ?", [userId, safeLimit, offset]),
    run("SELECT COUNT(*) AS total FROM addresses WHERE user_id = ?", [userId])
  ]);
  return { rows, total: Number(countRows[0].total) };
}

/** Create address, clearing other defaults when requested. */
async function create(data, connection) {
  const run = executor(connection);
  if (data.is_default) await run("UPDATE addresses SET is_default = FALSE WHERE user_id = ?", [data.user_id]);
  return run(
    "INSERT INTO addresses (user_id, label, full_name, phone, line1, line2, city, state, postal_code, country, is_default) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [data.user_id, data.label, data.full_name, data.phone, data.line1, data.line2 || null, data.city, data.state, data.postal_code, data.country, data.is_default === true]
  );
}

/** Update address. */
async function update(id, data, connection) {
  const run = executor(connection);
  if (data.is_default) await run("UPDATE addresses SET is_default = FALSE WHERE user_id = ?", [data.user_id]);
  return run(
    "UPDATE addresses SET label = ?, full_name = ?, phone = ?, line1 = ?, line2 = ?, city = ?, state = ?, postal_code = ?, country = ?, is_default = ? WHERE id = ?",
    [data.label, data.full_name, data.phone, data.line1, data.line2 || null, data.city, data.state, data.postal_code, data.country, data.is_default === true, id]
  );
}

/** Remove address. */
async function remove(id, connection) {
  return executor(connection)("DELETE FROM addresses WHERE id = ?", [id]);
}

module.exports = { findById, list, create, update, remove };
