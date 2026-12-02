const db = require("../config/db");
const categoryModel = require("../models/categoryModel");
const productModel = require("../models/productModel");
const AppError = require("../utils/AppError");

async function categoryTree() {
  const categories = await db.query(
    "SELECT c.*, COUNT(p.id) AS product_count FROM categories c LEFT JOIN products p ON p.category_id = c.id AND p.is_active = TRUE WHERE c.is_active = TRUE GROUP BY c.id ORDER BY c.sort_order ASC, c.name ASC"
  );
  const byId = new Map(categories.map((category) => [category.id, {
    ...category,
    product_count: Number(category.product_count),
    children: []
  }]));
  const roots = [];
  for (const category of byId.values()) {
    if (category.parent_id && byId.has(category.parent_id)) {
      byId.get(category.parent_id).children.push(category);
    } else {
      roots.push(category);
    }
  }
  return roots;
}

async function getCategoryBySlug(slug) {
  const category = await db.query(
    "SELECT c.*, COUNT(p.id) AS product_count FROM categories c LEFT JOIN products p ON p.category_id = c.id AND p.is_active = TRUE WHERE c.slug = ? AND c.is_active = TRUE GROUP BY c.id",
    [slug]
  );
  if (!category[0]) throw new AppError(404, "Category not found", "NOT_FOUND");
  const result = { ...category[0], product_count: Number(category[0].product_count), breadcrumb: [] };
  let current = result;
  while (current) {
    result.breadcrumb.unshift({ id: current.id, name: current.name, slug: current.slug });
    if (!current.parent_id) break;
    const parent = await db.query(
      "SELECT id, name, slug, parent_id FROM categories WHERE id = ? AND is_active = TRUE",
      [current.parent_id]
    );
    current = parent[0] || null;
  }
  return result;
}

async function categoryIdsIncludingChildren(categorySlug) {
  if (!categorySlug) return null;
  const category = await categoryModel.findBySlug(categorySlug);
  if (!category || !category.is_active) throw new AppError(404, "Category not found", "NOT_FOUND");
  const descendants = await db.query(
    "SELECT id FROM categories WHERE parent_id = ? AND is_active = TRUE",
    [category.id]
  );
  return [category.id, ...descendants.map((row) => row.id)];
}

async function listProducts(filters) {
  filters.page = Number(filters.page) || 1;
  filters.limit = Number(filters.limit) || 20;
  filters.limit = Math.min(filters.limit, 48);
  const categoryIds = await categoryIdsIncludingChildren(filters.category);
  const options = { ...filters, categorySlug: undefined, categoryIds };
  const result = await productModel.list(options);
  const page = Number(filters.page);
  const limit = Number(filters.limit);
  return {
    items: result.rows,
    pagination: {
      page,
      limit,
      total: result.total,
      totalPages: Math.ceil(result.total / limit)
    }
  };
}

async function getProductDetail(slug) {
  const rows = await db.query(
    "SELECT p.*, c.id AS category_id_value, c.name AS category_name, c.slug AS category_slug FROM products p JOIN categories c ON c.id = p.category_id WHERE p.slug = ? AND p.is_active = TRUE AND c.is_active = TRUE",
    [slug]
  );
  if (!rows[0]) throw new AppError(404, "Product not found", "NOT_FOUND");

  const product = rows[0];
  const images = await db.query(
    "SELECT id, image_url, alt_text, is_primary, sort_order FROM product_images WHERE product_id = ? ORDER BY is_primary DESC, sort_order ASC, id ASC",
    [product.id]
  );
  const ratingRows = await db.query(
    "SELECT COALESCE(AVG(rating), 0) AS average_rating, COUNT(*) AS review_count FROM reviews WHERE product_id = ? AND is_approved = TRUE",
    [product.id]
  );
  const related = await db.query(
    "SELECT p.*, pi.image_url AS primary_image_url FROM products p LEFT JOIN product_images pi ON pi.product_id = p.id AND pi.is_primary = TRUE WHERE p.category_id = ? AND p.id <> ? AND p.is_active = TRUE LIMIT 4",
    [product.category_id, product.id]
  );
  return {
    ...product,
    images,
    category: { id: product.category_id_value, name: product.category_name, slug: product.category_slug },
    average_rating: Number(Number(ratingRows[0].average_rating).toFixed(2)),
    review_count: Number(ratingRows[0].review_count),
    related_products: related
  };
}

async function listFeatured() {
  const result = await productModel.list({ page: 1, limit: 48, featured: true, sort: "newest" });
  return result.rows;
}

async function listReviews(slug, page, limit) {
  page = Number(page) || 1;
  limit = Math.min(Number(limit) || 20, 48);
  const product = await db.query(
    "SELECT id FROM products WHERE slug = ? AND is_active = TRUE",
    [slug]
  );
  if (!product[0]) throw new AppError(404, "Product not found", "NOT_FOUND");
  const offset = (page - 1) * limit;
  const [rows, countRows] = await Promise.all([
    db.query(
      "SELECT r.id, r.rating, r.title, r.body, r.created_at, u.name AS user_name FROM reviews r JOIN users u ON u.id = r.user_id WHERE r.product_id = ? AND r.is_approved = TRUE ORDER BY r.created_at DESC LIMIT ? OFFSET ?",
      [product[0].id, limit, offset]
    ),
    db.query(
      "SELECT COUNT(*) AS total FROM reviews WHERE product_id = ? AND is_approved = TRUE",
      [product[0].id]
    )
  ]);
  return {
    items: rows,
    pagination: { page, limit, total: Number(countRows[0].total), totalPages: Math.ceil(Number(countRows[0].total) / limit) }
  };
}

async function createReview(slug, userId, data) {
  const product = await db.query(
    "SELECT id, name FROM products WHERE slug = ? AND is_active = TRUE",
    [slug]
  );
  if (!product[0]) throw new AppError(404, "Product not found", "NOT_FOUND");

  const delivered = await db.query(
    "SELECT 1 FROM orders o JOIN order_items oi ON oi.order_id = o.id WHERE o.user_id = ? AND o.status = 'delivered' AND oi.product_id = ? LIMIT 1",
    [userId, product[0].id]
  );
  if (!delivered[0]) {
    throw new AppError(403, "You can review only products from delivered orders", "REVIEW_NOT_ELIGIBLE");
  }
  const existing = await db.query(
    "SELECT id FROM reviews WHERE product_id = ? AND user_id = ?",
    [product[0].id, userId]
  );
  if (existing[0]) throw new AppError(409, "You have already reviewed this product", "REVIEW_EXISTS");

  const result = await db.query(
    "INSERT INTO reviews (product_id, user_id, rating, title, body, is_approved) VALUES (?, ?, ?, ?, ?, FALSE)",
    [product[0].id, userId, data.rating, data.title || null, data.body || null]
  );
  return { id: result.insertId, product_id: product[0].id, rating: data.rating, title: data.title || null, body: data.body || null, is_approved: false };
}

module.exports = {
  categoryTree,
  getCategoryBySlug,
  listProducts,
  getProductDetail,
  listFeatured,
  listReviews,
  createReview
};
