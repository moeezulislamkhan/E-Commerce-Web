const fs = require("fs");
const path = require("path");
const slugify = require("slugify");
const db = require("../config/db");
const AppError = require("../utils/AppError");

const ORDER_STATUSES = ["pending", "confirmed", "processing", "shipped", "delivered", "cancelled"];
const STATUS_TRANSITIONS = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["processing", "cancelled"],
  processing: ["shipped", "cancelled"],
  shipped: ["delivered"],
  delivered: [],
  cancelled: []
};
const PAYMENT_TRANSITIONS = {
  unpaid: ["paid"],
  paid: ["refunded"],
  refunded: []
};
const UPLOAD_ROOT = path.resolve(__dirname, "../../uploads");

function pagination(page = 1, limit = 20, max = 50) {
  const parsedPage = Math.max(1, Number.parseInt(page, 10) || 1);
  const parsedLimit = Math.min(max, Math.max(1, Number.parseInt(limit, 10) || 20));
  return { page: parsedPage, limit: parsedLimit, offset: (parsedPage - 1) * parsedLimit };
}

function escapeLike(value) {
  return String(value).replace(/[\\%_]/g, "\\$&");
}

function uniqueSlug(name, suffix = "") {
  const base = slugify(name, { lower: true, strict: true }) || "item";
  return suffix ? `${base}-${suffix}` : base;
}

async function availableSlug(table, base, excludeId) {
  if (!["products", "categories"].includes(table)) throw new Error("Unsupported slug table.");
  let slug = base;
  let sequence = 1;
  while (true) {
    const params = [slug];
    let sql = `SELECT id FROM ${table} WHERE slug = ?`;
    if (excludeId) {
      sql += " AND id <> ?";
      params.push(excludeId);
    }
    if (!(await db.query(sql, params))[0]) return slug;
    slug = `${base}-${sequence}`;
    sequence += 1;
  }
}

async function dashboard() {
  const [[totals], byStatus, sales7, sales30, lowStock, recentOrders] = await Promise.all([
    db.query(
      "SELECT (SELECT COALESCE(SUM(total), 0) FROM orders WHERE payment_status = 'paid' AND status <> 'cancelled') AS revenue, (SELECT COUNT(*) FROM orders) AS orders, (SELECT COUNT(*) FROM users WHERE role = 'customer') AS customers, (SELECT COUNT(*) FROM products WHERE is_active = TRUE) AS products"
    ),
    db.query("SELECT status, COUNT(*) AS count FROM orders GROUP BY status"),
    salesSeries(7),
    salesSeries(30),
    db.query(
      "SELECT id, name, slug, sku, stock_quantity FROM products WHERE is_active = TRUE AND stock_quantity <= 5 ORDER BY stock_quantity ASC, name ASC LIMIT 20"
    ),
    db.query(
      "SELECT o.id, o.order_number, o.status, o.total, o.created_at, u.name AS customer_name, u.email AS customer_email FROM orders o JOIN users u ON u.id = o.user_id ORDER BY o.created_at DESC LIMIT 10"
    )
  ]);
  return {
    totals: {
      revenue: Number(totals.revenue),
      orders: Number(totals.orders),
      customers: Number(totals.customers),
      products: Number(totals.products)
    },
    ordersByStatus: byStatus.map((row) => ({ status: row.status, count: Number(row.count) })),
    sales: { last7Days: sales7, last30Days: sales30 },
    lowStockProducts: lowStock,
    recentOrders
  };
}

async function salesSeries(days) {
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  start.setUTCDate(start.getUTCDate() - days + 1);
  const startDate = start.toISOString().slice(0, 10);
  const rows = await db.query(
    "SELECT DATE(created_at) AS day, COALESCE(SUM(total), 0) AS revenue FROM orders WHERE payment_status = 'paid' AND status <> 'cancelled' AND created_at >= ? GROUP BY DATE(created_at) ORDER BY day ASC",
    [startDate]
  );
  const revenueByDay = new Map(rows.map((row) => [new Date(row.day).toISOString().slice(0, 10), Number(row.revenue)]));
  return Array.from({ length: days }, (_, index) => {
    const day = new Date(start);
    day.setUTCDate(start.getUTCDate() + index);
    const key = day.toISOString().slice(0, 10);
    return { date: key, revenue: revenueByDay.get(key) || 0 };
  });
}

async function listProducts(options) {
  const page = pagination(options.page, options.limit);
  const filters = [];
  const params = [];
  if (options.search) {
    const term = `%${escapeLike(options.search)}%`;
    filters.push("(p.name LIKE ? ESCAPE '\\\\' OR p.sku LIKE ? ESCAPE '\\\\' OR p.slug LIKE ? ESCAPE '\\\\')");
    params.push(term, term, term);
  }
  if (options.active === "true" || options.active === "false") {
    filters.push("p.is_active = ?");
    params.push(options.active === "true");
  }
  const where = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
  const [rows, countRows] = await Promise.all([
    db.query(
      `SELECT p.*, c.name AS category_name FROM products p JOIN categories c ON c.id = p.category_id ${where} ORDER BY p.created_at DESC LIMIT ? OFFSET ?`,
      [...params, page.limit, page.offset]
    ),
    db.query(`SELECT COUNT(*) AS total FROM products p ${where}`, params)
  ]);
  return { items: rows, pagination: { page: page.page, limit: page.limit, total: Number(countRows[0].total), totalPages: Math.ceil(Number(countRows[0].total) / page.limit) } };
}

async function createProduct(data) {
  const slug = await availableSlug("products", uniqueSlug(data.name));
  const result = await db.query(
    "INSERT INTO products (category_id, name, slug, sku, description, price, compare_at_price, stock_quantity, is_active, is_featured) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [data.category_id, data.name, slug, data.sku, data.description || null, data.price, data.compare_at_price ?? null, data.stock_quantity ?? 0, data.is_active !== false, data.is_featured === true]
  );
  return getProduct(result.insertId);
}

async function getProduct(id) {
  const [rows] = await db.query(
    "SELECT p.*, c.name AS category_name FROM products p JOIN categories c ON c.id = p.category_id WHERE p.id = ?",
    [id]
  );
  if (!rows) throw new AppError(404, "Product not found", "NOT_FOUND");
  const images = await db.query(
    "SELECT id, image_url, alt_text, is_primary, sort_order FROM product_images WHERE product_id = ? ORDER BY sort_order, id",
    [id]
  );
  return { ...rows, images };
}

async function updateProduct(id, data) {
  const existing = await getProduct(id);
  const slug = data.name !== existing.name
    ? await availableSlug("products", uniqueSlug(data.name), id)
    : existing.slug;
  await db.query(
    "UPDATE products SET category_id = ?, name = ?, slug = ?, sku = ?, description = ?, price = ?, compare_at_price = ?, stock_quantity = ?, is_active = ?, is_featured = ? WHERE id = ?",
    [
      data.category_id,
      data.name,
      slug,
      data.sku,
      data.description || null,
      data.price,
      data.compare_at_price ?? null,
      data.stock_quantity ?? existing.stock_quantity,
      data.is_active ?? Boolean(existing.is_active),
      data.is_featured ?? Boolean(existing.is_featured),
      id
    ]
  );
  return getProduct(id);
}

async function deleteProduct(id) {
  const result = await db.withTransaction(async (connection) => {
    const [products] = await connection.execute("SELECT id FROM products WHERE id = ? FOR UPDATE", [id]);
    if (!products[0]) throw new AppError(404, "Product not found", "NOT_FOUND");
    const [references] = await connection.execute(
      "SELECT COUNT(*) AS count FROM order_items WHERE product_id = ?",
      [id]
    );
    if (Number(references[0].count) > 0) {
      await connection.execute("UPDATE products SET is_active = FALSE WHERE id = ?", [id]);
      return { deleted: false, softDeleted: true };
    }
    const [images] = await connection.execute(
      "SELECT image_url FROM product_images WHERE product_id = ?",
      [id]
    );
    await connection.execute("DELETE FROM products WHERE id = ?", [id]);
    return { deleted: true, softDeleted: false, imageUrls: images.map((image) => image.image_url) };
  });
  for (const imageUrl of result.imageUrls || []) removeUploadedFile(imageUrl);
  delete result.imageUrls;
  return result;
}

async function updateStock(id, quantity) {
  const [existing] = await db.query("SELECT id FROM products WHERE id = ?", [id]);
  if (!existing) throw new AppError(404, "Product not found", "NOT_FOUND");
  const result = await db.query("UPDATE products SET stock_quantity = ? WHERE id = ?", [quantity, id]);
  return getProduct(id);
}

async function updateFeatured(id, featured) {
  const [existing] = await db.query("SELECT id FROM products WHERE id = ?", [id]);
  if (!existing) throw new AppError(404, "Product not found", "NOT_FOUND");
  await db.query("UPDATE products SET is_featured = ? WHERE id = ?", [featured, id]);
  return getProduct(id);
}

async function addProductImages(productId, files) {
  return db.withTransaction(async (connection) => {
    const [products] = await connection.execute("SELECT id FROM products WHERE id = ? FOR UPDATE", [productId]);
    if (!products[0]) throw new AppError(404, "Product not found", "NOT_FOUND");
    const [countRows] = await connection.execute(
      "SELECT COUNT(*) AS count FROM product_images WHERE product_id = ?",
      [productId]
    );
    if (Number(countRows[0].count) + files.length > 6) {
      throw new AppError(409, "A product may have at most 6 images", "IMAGE_LIMIT");
    }
    const [primaryRows] = await connection.execute(
      "SELECT id FROM product_images WHERE product_id = ? AND is_primary = TRUE",
      [productId]
    );
    for (const [index, file] of files.entries()) {
      const isPrimary = primaryRows.length === 0 && index === 0;
      await connection.execute(
        "INSERT INTO product_images (product_id, image_url, alt_text, is_primary, sort_order) VALUES (?, ?, ?, ?, ?)",
        [productId, `/uploads/products/${file.filename}`, null, isPrimary, Number(countRows[0].count) + index]
      );
    }
    return connection.execute(
      "SELECT id, image_url, alt_text, is_primary, sort_order FROM product_images WHERE product_id = ? ORDER BY sort_order, id",
      [productId]
    ).then(([rows]) => rows);
  });
}

function removeUploadedFile(imageUrl) {
  const match = /^\/uploads\/products\/([a-zA-Z0-9-]+\.(?:jpg|jpeg|png|webp|gif))$/.exec(imageUrl);
  if (!match) return;
  const filePath = path.resolve(UPLOAD_ROOT, "products", match[1]);
  if (!filePath.startsWith(`${UPLOAD_ROOT}${path.sep}`)) return;
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
}

async function deleteProductImage(productId, imageId) {
  return db.withTransaction(async (connection) => {
    const [images] = await connection.execute(
      "SELECT id, image_url, is_primary FROM product_images WHERE id = ? AND product_id = ? FOR UPDATE",
      [imageId, productId]
    );
    if (!images[0]) throw new AppError(404, "Product image not found", "NOT_FOUND");
    await connection.execute("DELETE FROM product_images WHERE id = ?", [imageId]);
    if (images[0].is_primary) {
      const [next] = await connection.execute(
        "SELECT id FROM product_images WHERE product_id = ? ORDER BY sort_order, id LIMIT 1 FOR UPDATE",
        [productId]
      );
      if (next[0]) await connection.execute("UPDATE product_images SET is_primary = TRUE WHERE id = ?", [next[0].id]);
    }
    return images[0].image_url;
  }).then((imageUrl) => {
    removeUploadedFile(imageUrl);
    return true;
  });
}

async function setPrimaryImage(productId, imageId) {
  return db.withTransaction(async (connection) => {
    const [images] = await connection.execute(
      "SELECT id FROM product_images WHERE id = ? AND product_id = ?",
      [imageId, productId]
    );
    if (!images[0]) throw new AppError(404, "Product image not found", "NOT_FOUND");
    await connection.execute("UPDATE product_images SET is_primary = FALSE WHERE product_id = ?", [productId]);
    await connection.execute("UPDATE product_images SET is_primary = TRUE WHERE id = ?", [imageId]);
  });
}

async function reorderProductImages(productId, imageIds) {
  return db.withTransaction(async (connection) => {
    const [existing] = await connection.execute(
      "SELECT id FROM product_images WHERE product_id = ? ORDER BY id",
      [productId]
    );
    if (existing.length !== imageIds.length || !existing.every((row) => imageIds.includes(Number(row.id)))) {
      throw new AppError(422, "imageIds must contain every image for this product exactly once", "VALIDATION_ERROR");
    }
    for (const [sortOrder, id] of imageIds.entries()) {
      await connection.execute(
        "UPDATE product_images SET sort_order = ? WHERE id = ? AND product_id = ?",
        [sortOrder, id, productId]
      );
    }
  });
}

async function listCategories(options) {
  const page = pagination(options.page, options.limit);
  const [rows, countRows] = await Promise.all([
    db.query(
      "SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id) AS product_count, (SELECT COUNT(*) FROM categories child WHERE child.parent_id = c.id) AS child_count FROM categories c ORDER BY c.sort_order, c.name LIMIT ? OFFSET ?",
      [page.limit, page.offset]
    ),
    db.query("SELECT COUNT(*) AS total FROM categories")
  ]);
  return { items: rows, pagination: { page: page.page, limit: page.limit, total: Number(countRows[0].total), totalPages: Math.ceil(Number(countRows[0].total) / page.limit) } };
}

async function createCategory(data) {
  const slug = await availableSlug("categories", uniqueSlug(data.name));
  const result = await db.query(
    "INSERT INTO categories (parent_id, name, slug, description, image_url, is_active, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [data.parent_id ?? null, data.name, slug, data.description || null, data.image_url || null, data.is_active !== false, data.sort_order ?? 0]
  );
  return getCategory(result.insertId);
}

async function getCategory(id) {
  const [category] = await db.query(
    "SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id) AS product_count, (SELECT COUNT(*) FROM categories child WHERE child.parent_id = c.id) AS child_count FROM categories c WHERE c.id = ?",
    [id]
  );
  if (!category) throw new AppError(404, "Category not found", "NOT_FOUND");
  return category;
}

async function ensureNoCategoryCycle(id, parentId, connection) {
  let currentId = parentId;
  const seen = new Set([Number(id)]);
  while (currentId) {
    if (seen.has(Number(currentId))) throw new AppError(409, "Category parent would create a cycle", "CATEGORY_CYCLE");
    seen.add(Number(currentId));
    const [rows] = await connection.execute("SELECT parent_id FROM categories WHERE id = ?", [currentId]);
    if (!rows[0]) throw new AppError(404, "Parent category not found", "NOT_FOUND");
    currentId = rows[0].parent_id;
  }
}

async function updateCategory(id, data) {
  return db.withTransaction(async (connection) => {
    const [existing] = await connection.execute("SELECT id FROM categories WHERE id = ? FOR UPDATE", [id]);
    if (!existing[0]) throw new AppError(404, "Category not found", "NOT_FOUND");
    if (data.parent_id) await ensureNoCategoryCycle(id, data.parent_id, connection);
    const slug = await availableSlug("categories", uniqueSlug(data.name), id);
    await connection.execute(
      "UPDATE categories SET parent_id = ?, name = ?, slug = ?, description = ?, image_url = ?, is_active = ?, sort_order = ? WHERE id = ?",
      [data.parent_id ?? null, data.name, slug, data.description || null, data.image_url || null, data.is_active !== false, data.sort_order ?? 0, id]
    );
    const [rows] = await connection.execute(
      "SELECT * FROM categories WHERE id = ?",
      [id]
    );
    return rows[0];
  });
}

async function deleteCategory(id) {
  return db.withTransaction(async (connection) => {
    const [categories] = await connection.execute("SELECT id FROM categories WHERE id = ? FOR UPDATE", [id]);
    if (!categories[0]) throw new AppError(404, "Category not found", "NOT_FOUND");
    const [[products]] = await connection.execute("SELECT COUNT(*) AS count FROM products WHERE category_id = ?", [id]);
    const [[children]] = await connection.execute("SELECT COUNT(*) AS count FROM categories WHERE parent_id = ?", [id]);
    if (Number(products[0].count) || Number(children[0].count)) {
      throw new AppError(409, "Cannot delete a category with products or child categories", "CATEGORY_NOT_EMPTY");
    }
    await connection.execute("DELETE FROM categories WHERE id = ?", [id]);
  });
}

async function listOrders(options) {
  const page = pagination(options.page, options.limit);
  const filters = [];
  const params = [];
  if (options.status) {
    filters.push("o.status = ?");
    params.push(options.status);
  }
  if (options.from) {
    filters.push("o.created_at >= ?");
    params.push(options.from);
  }
  if (options.to) {
    filters.push("o.created_at < DATE_ADD(?, INTERVAL 1 DAY)");
    params.push(options.to);
  }
  if (options.search) {
    const term = `%${escapeLike(options.search)}%`;
    filters.push("(o.order_number LIKE ? ESCAPE '\\\\' OR u.email LIKE ? ESCAPE '\\\\')");
    params.push(term, term);
  }
  const where = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
  const [items, countRows] = await Promise.all([
    db.query(
      `SELECT o.id, o.order_number, o.user_id, o.status, o.payment_method, o.payment_status, o.total, o.created_at, u.name AS customer_name, u.email AS customer_email FROM orders o JOIN users u ON u.id = o.user_id ${where} ORDER BY o.created_at DESC LIMIT ? OFFSET ?`,
      [...params, page.limit, page.offset]
    ),
    db.query(`SELECT COUNT(*) AS total FROM orders o JOIN users u ON u.id = o.user_id ${where}`, params)
  ]);
  return { items, pagination: { page: page.page, limit: page.limit, total: Number(countRows[0].total), totalPages: Math.ceil(Number(countRows[0].total) / page.limit) } };
}

async function getOrder(id) {
  const [order] = await db.query(
    "SELECT o.*, u.name AS customer_name, u.email AS customer_email FROM orders o JOIN users u ON u.id = o.user_id WHERE o.id = ?",
    [id]
  );
  if (!order) throw new AppError(404, "Order not found", "NOT_FOUND");
  const items = await db.query("SELECT * FROM order_items WHERE order_id = ? ORDER BY id", [id]);
  const history = await db.query(
    "SELECT h.*, u.name AS changed_by_name FROM order_status_history h LEFT JOIN users u ON u.id = h.changed_by WHERE h.order_id = ? ORDER BY h.id",
    [id]
  );
  return { ...order, items, history };
}

async function updateOrderStatus(id, status, adminId) {
  return db.withTransaction(async (connection) => {
    const [orders] = await connection.execute("SELECT status FROM orders WHERE id = ? FOR UPDATE", [id]);
    const order = orders[0];
    if (!order) throw new AppError(404, "Order not found", "NOT_FOUND");
    if (!STATUS_TRANSITIONS[order.status]?.includes(status)) {
      throw new AppError(409, `Cannot transition order from ${order.status} to ${status}`, "INVALID_STATUS_TRANSITION");
    }
    if (status === "cancelled") {
      const [items] = await connection.execute(
        "SELECT product_id, quantity FROM order_items WHERE order_id = ? ORDER BY product_id ASC",
        [id]
      );
      const ids = items.map((item) => item.product_id);
      if (ids.length) {
        const marks = ids.map(() => "?").join(", ");
        await connection.execute(`SELECT id FROM products WHERE id IN (${marks}) ORDER BY id FOR UPDATE`, ids);
      }
      for (const item of items) {
        await connection.execute("UPDATE products SET stock_quantity = stock_quantity + ? WHERE id = ?", [item.quantity, item.product_id]);
      }
    }
    await connection.execute("UPDATE orders SET status = ? WHERE id = ?", [status, id]);
    await connection.execute(
      "INSERT INTO order_status_history (order_id, status, note, changed_by) VALUES (?, ?, ?, ?)",
      [id, status, "Status updated by admin", adminId]
    );
  });
}

async function updatePaymentStatus(id, paymentStatus, adminId) {
  return db.withTransaction(async (connection) => {
    const [orders] = await connection.execute("SELECT payment_status FROM orders WHERE id = ? FOR UPDATE", [id]);
    const order = orders[0];
    if (!order) throw new AppError(404, "Order not found", "NOT_FOUND");
    if (!PAYMENT_TRANSITIONS[order.payment_status]?.includes(paymentStatus)) {
      throw new AppError(409, `Cannot transition payment from ${order.payment_status} to ${paymentStatus}`, "INVALID_PAYMENT_TRANSITION");
    }
    await connection.execute("UPDATE orders SET payment_status = ? WHERE id = ?", [paymentStatus, id]);
    await connection.execute(
      "INSERT INTO order_status_history (order_id, status, note, changed_by) VALUES (?, ?, ?, ?)",
      [id, order.status || "pending", `Payment marked ${paymentStatus} by admin`, adminId]
    );
  });
}

async function listUsers(options) {
  const page = pagination(options.page, options.limit);
  const filters = [];
  const params = [];
  if (options.search) {
    const term = `%${escapeLike(options.search)}%`;
    filters.push("(name LIKE ? ESCAPE '\\\\' OR email LIKE ? ESCAPE '\\\\')");
    params.push(term, term);
  }
  const where = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
  const [items, countRows] = await Promise.all([
    db.query(
      `SELECT id, name, email, role, phone, is_active, created_at, updated_at FROM users ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [...params, page.limit, page.offset]
    ),
    db.query(`SELECT COUNT(*) AS total FROM users ${where}`, params)
  ]);
  return { items, pagination: { page: page.page, limit: page.limit, total: Number(countRows[0].total), totalPages: Math.ceil(Number(countRows[0].total) / page.limit) } };
}

async function getUser(id) {
  const [user] = await db.query(
    "SELECT id, name, email, role, phone, is_active, created_at, updated_at FROM users WHERE id = ?",
    [id]
  );
  if (!user) throw new AppError(404, "User not found", "NOT_FOUND");
  return user;
}

async function updateUserRole(targetId, role, adminId) {
  if (targetId === adminId && role !== "admin") {
    throw new AppError(409, "You cannot demote your own account", "SELF_DEMOTION");
  }
  return db.withTransaction(async (connection) => {
    const [users] = await connection.execute("SELECT id, role, is_active FROM users WHERE id = ? FOR UPDATE", [targetId]);
    const user = users[0];
    if (!user) throw new AppError(404, "User not found", "NOT_FOUND");
    if (user.role === "admin" && user.is_active && role !== "admin") {
      const [admins] = await connection.execute("SELECT id FROM users WHERE role = 'admin' AND is_active = TRUE FOR UPDATE");
      const count = { count: admins.length };
      if (Number(count.count) <= 1) throw new AppError(409, "The last active admin cannot be demoted", "LAST_ADMIN");
    }
    await connection.execute("UPDATE users SET role = ? WHERE id = ?", [role, targetId]);
  });
}

async function setUserActive(targetId, isActive, adminId) {
  if (targetId === adminId && !isActive) {
    throw new AppError(409, "You cannot deactivate your own account", "SELF_DEACTIVATION");
  }
  return db.withTransaction(async (connection) => {
    const [users] = await connection.execute("SELECT id, role, is_active FROM users WHERE id = ? FOR UPDATE", [targetId]);
    const user = users[0];
    if (!user) throw new AppError(404, "User not found", "NOT_FOUND");
    if (user.role === "admin" && user.is_active && !isActive) {
      const [admins] = await connection.execute("SELECT id FROM users WHERE role = 'admin' AND is_active = TRUE FOR UPDATE");
      const count = { count: admins.length };
      if (Number(count.count) <= 1) throw new AppError(409, "The last active admin cannot be deactivated", "LAST_ADMIN");
    }
    await connection.execute("UPDATE users SET is_active = ? WHERE id = ?", [isActive, targetId]);
  });
}

async function listMessages(options) {
  const page = pagination(options.page, options.limit);
  const filters = [];
  const params = [];
  if (options.unread === "true") filters.push("is_read = FALSE");
  if (options.unread === "false") filters.push("is_read = TRUE");
  const where = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
  const [items, countRows] = await Promise.all([
    db.query(`SELECT * FROM contact_messages ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`, [page.limit, page.offset]),
    db.query(`SELECT COUNT(*) AS total FROM contact_messages ${where}`)
  ]);
  return { items, pagination: { page: page.page, limit: page.limit, total: Number(countRows[0].total), totalPages: Math.ceil(Number(countRows[0].total) / page.limit) } };
}

async function setMessageRead(id, isRead) {
  const [existing] = await db.query("SELECT id FROM contact_messages WHERE id = ?", [id]);
  if (!existing) throw new AppError(404, "Contact message not found", "NOT_FOUND");
  await db.query("UPDATE contact_messages SET is_read = ? WHERE id = ?", [isRead, id]);
}

async function deleteMessage(id) {
  const result = await db.query("DELETE FROM contact_messages WHERE id = ?", [id]);
  if (!result.affectedRows) throw new AppError(404, "Contact message not found", "NOT_FOUND");
}

module.exports = {
  dashboard,
  listProducts,
  createProduct,
  getProduct,
  updateProduct,
  deleteProduct,
  updateStock,
  updateFeatured,
  addProductImages,
  deleteProductImage,
  setPrimaryImage,
  reorderProductImages,
  listCategories,
  createCategory,
  getCategory,
  updateCategory,
  deleteCategory,
  listOrders,
  getOrder,
  updateOrderStatus,
  updatePaymentStatus,
  listUsers,
  getUser,
  updateUserRole,
  setUserActive,
  listMessages,
  setMessageRead,
  deleteMessage,
  removeUploadedFile,
  ORDER_STATUSES
};
