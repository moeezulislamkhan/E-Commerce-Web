const db = require("../config/db");

function executor(connection) {
  return connection
    ? async (sql, params) => {
        const [rows] = await connection.execute(sql, params);
        return rows;
      }
    : (sql, params) => db.query(sql, params);
}

/** Find contact message by id. */
async function findById(id, connection) {
  return (await executor(connection)("SELECT * FROM contact_messages WHERE id = ?", [id]))[0] || null;
}

/** List contact messages with pagination. @returns {Promise<{rows: object[], total: number}>} */
async function list({ page = 1, limit = 20, unreadOnly = false } = {}, connection) {
  const run = executor(connection);
  const safePage = Math.max(1, Number.parseInt(page, 10) || 1);
  const safeLimit = Math.min(50, Math.max(1, Number.parseInt(limit, 10) || 20));
  const offset = (safePage - 1) * safeLimit;
  const where = unreadOnly ? "WHERE is_read = FALSE" : "";
  const [rows, countRows] = await Promise.all([
    run(`SELECT * FROM contact_messages ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`, [safeLimit, offset]),
    run(`SELECT COUNT(*) AS total FROM contact_messages ${where}`)
  ]);
  return { rows, total: Number(countRows[0].total) };
}

/** Create contact message. */
async function create(data, connection) {
  return executor(connection)(
    "INSERT INTO contact_messages (name, email, subject, message) VALUES (?, ?, ?, ?)",
    [data.name, data.email, data.subject, data.message]
  );
}

/** Mark message read or unread. */
async function setRead(id, isRead, connection) {
  return executor(connection)("UPDATE contact_messages SET is_read = ? WHERE id = ?", [Boolean(isRead), id]);
}

/** Remove contact message. */
async function remove(id, connection) {
  return executor(connection)("DELETE FROM contact_messages WHERE id = ?", [id]);
}

module.exports = { findById, list, create, setRead, remove };
