const db = require("../config/db");

function executor(connection) {
  return connection
    ? async (sql, params) => {
        const [rows] = await connection.execute(sql, params);
        return rows;
      }
    : (sql, params) => db.query(sql, params);
}

function pagination(page, limit) {
  const safePage = Math.max(1, Number.parseInt(page, 10) || 1);
  const safeLimit = Math.min(50, Math.max(1, Number.parseInt(limit, 10) || 20));
  return { limit: safeLimit, offset: (safePage - 1) * safeLimit };
}

/** Find category by id. */
async function findById(id, connection) {
  return (await executor(connection)("SELECT * FROM categories WHERE id = ?", [id]))[0] || null;
}

/** Find category by slug. */
async function findBySlug(slug, connection) {
  return (await executor(connection)("SELECT * FROM categories WHERE slug = ?", [slug]))[0] || null;
}

/** List categories with pagination. @returns {Promise<{rows: object[], total: number}>} */
async function list({ page = 1, limit = 20, activeOnly = false } = {}, connection) {
  const run = executor(connection);
  const paging = pagination(page, limit);
  const where = activeOnly ? "WHERE is_active = TRUE" : "";
  const [rows, countRows] = await Promise.all([
    run(`SELECT * FROM categories ${where} ORDER BY sort_order ASC, name ASC LIMIT ? OFFSET ?`, [paging.limit, paging.offset]),
    run(`SELECT COUNT(*) AS total FROM categories ${where}`)
  ]);
  return { rows, total: Number(countRows[0].total) };
}

/** Create category. */
async function create(data, connection) {
  return executor(connection)(
    "INSERT INTO categories (parent_id, name, slug, description, image_url, is_active, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [data.parent_id || null, data.name, data.slug, data.description || null, data.image_url || null, data.is_active !== false, data.sort_order || 0]
  );
}

/** Update category. */
async function update(id, data, connection) {
  return executor(connection)(
    "UPDATE categories SET parent_id = ?, name = ?, slug = ?, description = ?, image_url = ?, is_active = ?, sort_order = ? WHERE id = ?",
    [data.parent_id || null, data.name, data.slug, data.description || null, data.image_url || null, data.is_active !== false, data.sort_order || 0, id]
  );
}

/** Remove category. */
async function remove(id, connection) {
  return executor(connection)("DELETE FROM categories WHERE id = ?", [id]);
}

module.exports = { findById, findBySlug, list, create, update, remove };
