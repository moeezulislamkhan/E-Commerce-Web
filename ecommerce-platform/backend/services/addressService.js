const db = require("../config/db");
const AppError = require("../utils/AppError");

const ADDRESS_COLUMNS = "id, user_id, label, full_name, phone, line1, line2, city, state, postal_code, country, is_default";

async function list(userId, page = 1, limit = 20) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 20));
  const offset = (safePage - 1) * safeLimit;
  const [rows, countRows] = await Promise.all([
    db.query(
      `SELECT ${ADDRESS_COLUMNS} FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id ASC LIMIT ? OFFSET ?`,
      [userId, safeLimit, offset]
    ),
    db.query("SELECT COUNT(*) AS total FROM addresses WHERE user_id = ?", [userId])
  ]);
  const total = Number(countRows[0].total);
  return { items: rows, pagination: { page: safePage, limit: safeLimit, total, totalPages: Math.ceil(total / safeLimit) } };
}

async function create(userId, data) {
  return db.withTransaction(async (connection) => {
    if (data.is_default) {
      await connection.execute("UPDATE addresses SET is_default = FALSE WHERE user_id = ?", [userId]);
    }
    const [result] = await connection.execute(
      "INSERT INTO addresses (user_id, label, full_name, phone, line1, line2, city, state, postal_code, country, is_default) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [
        userId,
        data.label,
        data.full_name,
        data.phone,
        data.line1,
        data.line2 || null,
        data.city,
        data.state,
        data.postal_code,
        data.country,
        data.is_default === true
      ]
    );
    const [rows] = await connection.execute(
      `SELECT ${ADDRESS_COLUMNS} FROM addresses WHERE id = ? AND user_id = ?`,
      [result.insertId, userId]
    );
    return rows[0];
  });
}

async function update(userId, addressId, data) {
  return db.withTransaction(async (connection) => {
    const [existing] = await connection.execute(
      "SELECT id FROM addresses WHERE id = ? AND user_id = ? FOR UPDATE",
      [addressId, userId]
    );
    if (!existing[0]) throw new AppError(404, "Address not found", "NOT_FOUND");
    if (data.is_default) {
      await connection.execute("UPDATE addresses SET is_default = FALSE WHERE user_id = ?", [userId]);
    }
    await connection.execute(
      "UPDATE addresses SET label = ?, full_name = ?, phone = ?, line1 = ?, line2 = ?, city = ?, state = ?, postal_code = ?, country = ?, is_default = ? WHERE id = ? AND user_id = ?",
      [
        data.label,
        data.full_name,
        data.phone,
        data.line1,
        data.line2 || null,
        data.city,
        data.state,
        data.postal_code,
        data.country,
        data.is_default === true,
        addressId,
        userId
      ]
    );
    const [rows] = await connection.execute(
      `SELECT ${ADDRESS_COLUMNS} FROM addresses WHERE id = ? AND user_id = ?`,
      [addressId, userId]
    );
    return rows[0];
  });
}

async function remove(userId, addressId) {
  const result = await db.query(
    "DELETE FROM addresses WHERE id = ? AND user_id = ?",
    [addressId, userId]
  );
  if (!result.affectedRows) throw new AppError(404, "Address not found", "NOT_FOUND");
}

module.exports = { list, create, update, remove };
