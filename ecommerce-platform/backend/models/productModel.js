const db = require("../config/db");

const SORT_MAP = {
  newest: "p.created_at DESC",
  price_asc: "p.price ASC",
  price_desc: "p.price DESC",
  name: "p.name ASC"
};

function executor(connection) {
  return connection
    ? async (sql, params) => {
        const [rows] = await connection.execute(sql, params);
        return rows;
      }
    : (sql, params) => db.query(sql, params);
}

function escapeLike(value) {
  return String(value).replace(/[\\%_]/g, "\\$&");
}

/** Find product by id, including its primary image. */
async function findById(id, connection) {
  const rows = await executor(connection)(
    "SELECT p.*, pi.image_url AS primary_image_url FROM products p LEFT JOIN product_images pi ON pi.product_id = p.id AND pi.is_primary = TRUE WHERE p.id = ?",
    [id]
  );
  return rows[0] || null;
}

/** Find product by slug. */
async function findBySlug(slug, connection) {
  const rows = await executor(connection)("SELECT p.* FROM products p WHERE p.slug = ?", [slug]);
  return rows[0] || null;
}

/** List products with filters and pagination. @returns {Promise<{rows: object[], total: number}>} */
async function list(options = {}, connection) {
  const run = executor(connection);
  const page = Math.max(1, Number.parseInt(options.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(options.limit, 10) || 20));
  const offset = (page - 1) * limit;
  const filters = ["p.is_active = TRUE"];
  const params = [];

  if (options.categorySlug) {
    filters.push("c.slug = ?");
    params.push(options.categorySlug);
  }
  if (Array.isArray(options.categoryIds) && options.categoryIds.length > 0) {
    const placeholders = options.categoryIds.map(() => "?").join(", ");
    filters.push(`p.category_id IN (${placeholders})`);
    params.push(...options.categoryIds);
  }
  if (options.minPrice !== undefined && options.minPrice !== "") {
    filters.push("p.price >= ?");
    params.push(Number(options.minPrice));
  }
  if (options.maxPrice !== undefined && options.maxPrice !== "") {
    filters.push("p.price <= ?");
    params.push(Number(options.maxPrice));
  }
  if (options.search) {
    filters.push("(p.name LIKE ? ESCAPE '\\\\' OR p.description LIKE ? ESCAPE '\\\\')");
    const term = `%${escapeLike(options.search)}%`;
    params.push(term, term);
  }
  if (options.inStock === true || options.inStock === "true") filters.push("p.stock_quantity > 0");
  if (options.featured === true || options.featured === "true") filters.push("p.is_featured = TRUE");

  const where = `WHERE ${filters.join(" AND ")}`;
  const orderBy = SORT_MAP[options.sort] || SORT_MAP.newest;
  const [rows, countRows] = await Promise.all([
    run(
      `SELECT p.*, c.name AS category_name, c.slug AS category_slug, pi.image_url AS primary_image_url
       FROM products p
       JOIN categories c ON c.id = p.category_id
       LEFT JOIN product_images pi ON pi.product_id = p.id AND pi.is_primary = TRUE
       ${where} ORDER BY ${orderBy} LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    ),
    run(`SELECT COUNT(*) AS total FROM products p JOIN categories c ON c.id = p.category_id ${where}`, params)
  ]);
  return { rows, total: Number(countRows[0].total) };
}

/** Create a product. */
async function create(data, connection) {
  return executor(connection)(
    "INSERT INTO products (category_id, name, slug, sku, description, price, compare_at_price, stock_quantity, is_active, is_featured) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [data.category_id, data.name, data.slug, data.sku, data.description || null, data.price, data.compare_at_price || null, data.stock_quantity || 0, data.is_active !== false, data.is_featured === true]
  );
}

/** Update a product. */
async function update(id, data, connection) {
  return executor(connection)(
    "UPDATE products SET category_id = ?, name = ?, slug = ?, sku = ?, description = ?, price = ?, compare_at_price = ?, stock_quantity = ?, is_active = ?, is_featured = ? WHERE id = ?",
    [data.category_id, data.name, data.slug, data.sku, data.description || null, data.price, data.compare_at_price || null, data.stock_quantity || 0, data.is_active !== false, data.is_featured === true, id]
  );
}

/** Remove a product. */
async function remove(id, connection) {
  return executor(connection)("DELETE FROM products WHERE id = ?", [id]);
}

module.exports = { findById, findBySlug, list, create, update, remove };
