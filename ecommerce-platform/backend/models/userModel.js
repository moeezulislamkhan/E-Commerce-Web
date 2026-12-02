const db = require("../config/db");

const USER_COLUMNS = "id, name, email, role, phone, is_active, failed_login_count, locked_until, created_at, updated_at";

function executor(connection) {
  return connection
    ? async (sql, params) => {
        const [rows] = await connection.execute(sql, params);
        return rows;
      }
    : (sql, params) => db.query(sql, params);
}

function normalizePagination(page = 1, limit = 20) {
  const safePage = Math.max(1, Number.parseInt(page, 10) || 1);
  const safeLimit = Math.min(50, Math.max(1, Number.parseInt(limit, 10) || 20));
  return { page: safePage, limit: safeLimit, offset: (safePage - 1) * safeLimit };
}

/** Find a user by id without returning password_hash. */
async function findById(id, connection) {
  const run = executor(connection);
  return (await run(`SELECT ${USER_COLUMNS} FROM users WHERE id = ?`, [id]))[0] || null;
}

/** Find a user by email without returning password_hash. */
async function findByEmail(email, connection) {
  const run = executor(connection);
  return (await run(`SELECT ${USER_COLUMNS} FROM users WHERE email = ?`, [email]))[0] || null;
}

/** Find authentication fields by email, including password_hash. Intended only for auth. */
async function findAuthByEmail(email, connection) {
  const run = executor(connection);
  return (await run("SELECT id, name, email, password_hash, role, is_active, failed_login_count, locked_until FROM users WHERE email = ?", [email]))[0] || null;
}

/** List users with pagination. @returns {Promise<{rows: object[], total: number}>} */
async function list({ page = 1, limit = 20, role } = {}, connection) {
  const run = executor(connection);
  const paging = normalizePagination(page, limit);
  const filters = [];
  const params = [];
  if (role === "customer" || role === "admin") {
    filters.push("role = ?");
    params.push(role);
  }
  const where = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
  const [rows, countRows] = await Promise.all([
    run(`SELECT ${USER_COLUMNS} FROM users ${where} ORDER BY id DESC LIMIT ? OFFSET ?`, [...params, paging.limit, paging.offset]),
    run(`SELECT COUNT(*) AS total FROM users ${where}`, params)
  ]);
  return { rows, total: Number(countRows[0].total) };
}

/** Create a user. @param {object} data @param {object} [connection] */
async function create(data, connection) {
  const run = executor(connection);
  return run(
    "INSERT INTO users (name, email, password_hash, role, phone, is_active) VALUES (?, ?, ?, ?, ?, ?)",
    [data.name, data.email, data.password_hash, data.role || "customer", data.phone || null, data.is_active !== false]
  );
}

/** Update permitted public user fields. */
async function update(id, data, connection) {
  const run = executor(connection);
  return run(
    "UPDATE users SET name = ?, phone = ?, is_active = ? WHERE id = ?",
    [data.name, data.phone || null, data.is_active !== false, id]
  );
}

/** Remove a user. */
async function remove(id, connection) {
  return executor(connection)("DELETE FROM users WHERE id = ?", [id]);
}

/** Update account lock and failed-login state. */
async function updateLoginState(id, failedLoginCount, lockedUntil, connection) {
  return executor(connection)(
    "UPDATE users SET failed_login_count = ?, locked_until = ? WHERE id = ?",
    [failedLoginCount, lockedUntil, id]
  );
}

/** Update password hash. */
async function updatePassword(id, passwordHash, connection) {
  return executor(connection)("UPDATE users SET password_hash = ? WHERE id = ?", [passwordHash, id]);
}

module.exports = {
  findById,
  findByEmail,
  findAuthByEmail,
  list,
  create,
  update,
  updateLoginState,
  updatePassword,
  remove
};
