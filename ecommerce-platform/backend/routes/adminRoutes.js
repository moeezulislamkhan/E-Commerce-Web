const express = require("express");
const { body, param, query } = require("express-validator");
const { requireRole } = require("../middleware/auth");
const { csrfProtection } = require("../middleware/csrf");
const validate = require("../middleware/validate");
const upload = require("../middleware/upload");
const controller = require("../controllers/adminController");

const router = express.Router();
router.use(requireRole("admin"));
router.use(csrfProtection);

const id = (name = "id") => param(name).isInt({ min: 1 }).toInt().withMessage(`${name} must be a positive integer`);
const pageFields = [
  query("page").optional().isInt({ min: 1 }).toInt().withMessage("Page must be a positive integer"),
  query("limit").optional().isInt({ min: 1, max: 50 }).toInt().withMessage("Limit must be between 1 and 50")
];
const productFields = [
  body("category_id").isInt({ min: 1 }).toInt().withMessage("Category is required"),
  body("name").trim().isLength({ min: 2, max: 191 }).withMessage("Name must be 2 to 191 characters"),
  body("sku").trim().isLength({ min: 1, max: 64 }).withMessage("SKU is required"),
  body("description").optional({ nullable: true }).trim().isLength({ max: 20000 }).withMessage("Description is too long"),
  body("price").isFloat({ min: 0, max: 99999999.99 }).toFloat().withMessage("Price must be non-negative"),
  body("compare_at_price").optional({ nullable: true }).isFloat({ min: 0, max: 99999999.99 }).toFloat().withMessage("Compare price must be non-negative"),
  body("stock_quantity").optional().isInt({ min: 0, max: 4294967295 }).toInt().withMessage("Stock must be a non-negative integer"),
  body("is_active").optional().isBoolean().toBoolean(),
  body("is_featured").optional().isBoolean().toBoolean()
];
const categoryFields = [
  body("parent_id").optional({ nullable: true }).isInt({ min: 1 }).toInt().withMessage("Parent category is invalid"),
  body("name").trim().isLength({ min: 2, max: 191 }).withMessage("Name must be 2 to 191 characters"),
  body("description").optional({ nullable: true }).trim().isLength({ max: 20000 }).withMessage("Description is too long"),
  body("image_url").optional({ nullable: true }).isURL({ require_protocol: false }).isLength({ max: 2048 }).withMessage("Image URL is invalid"),
  body("is_active").optional().isBoolean().toBoolean(),
  body("sort_order").optional().isInt({ min: 0, max: 4294967295 }).toInt().withMessage("Sort order must be a non-negative integer")
];

router.get("/health", (req, res) => {
  res.json({ success: true, data: { role: req.user.role } });
});
router.get("/dashboard", controller.dashboard);

router.get("/products", validate([
  ...pageFields,
  query("search").optional().trim().isLength({ max: 100 }),
  query("active").optional().isIn(["true", "false"])
]), controller.listProducts);
router.post("/products", validate(productFields), controller.createProduct);
router.get("/products/:id", validate([id()]), controller.getProduct);
router.put("/products/:id", validate([id(), ...productFields]), controller.updateProduct);
router.delete("/products/:id", validate([id()]), controller.deleteProduct);
router.patch("/products/:id/stock", validate([
  id(),
  body("stock_quantity").isInt({ min: 0, max: 4294967295 }).toInt().withMessage("Stock must be a non-negative integer")
]), controller.updateStock);
router.patch("/products/:id/featured", validate([
  id(),
  body("is_featured").isBoolean().toBoolean().withMessage("is_featured must be boolean")
]), controller.updateFeatured);
router.post(
  "/products/:id/images",
  validate([id()]),
  ...upload.productImages("images"),
  controller.addProductImages
);
router.delete("/products/:id/images/:imageId", validate([id(), id("imageId")]), controller.deleteProductImage);
router.patch("/products/:id/images/:imageId/primary", validate([id(), id("imageId")]), controller.setPrimaryImage);
router.put("/products/:id/images/reorder", validate([
  id(),
  body("imageIds").isArray({ min: 1, max: 6 }).withMessage("imageIds must contain 1 to 6 image IDs"),
  body("imageIds.*").isInt({ min: 1 }).toInt().withMessage("Image IDs must be positive integers"),
  body("imageIds").custom((ids) => Array.isArray(ids) && new Set(ids.map(Number)).size === ids.length).withMessage("Image IDs must be unique")
]), controller.reorderProductImages);

router.get("/categories", validate(pageFields), controller.listCategories);
router.post("/categories", validate(categoryFields), controller.createCategory);
router.get("/categories/:id", validate([id()]), controller.getCategory);
router.put("/categories/:id", validate([id(), ...categoryFields]), controller.updateCategory);
router.delete("/categories/:id", validate([id()]), controller.deleteCategory);

router.get("/orders", validate([
  ...pageFields,
  query("status").optional().isIn(["pending", "confirmed", "processing", "shipped", "delivered", "cancelled"]),
  query("from").optional().isISO8601({ strict: true }).withMessage("from must be a valid date"),
  query("to").optional().isISO8601({ strict: true }).withMessage("to must be a valid date"),
  query("search").optional().trim().isLength({ max: 100 })
]), controller.listOrders);
router.get("/orders/:id", validate([id()]), controller.getOrder);
router.patch("/orders/:id/status", validate([
  id(),
  body("status").isIn(["pending", "confirmed", "processing", "shipped", "delivered", "cancelled"]).withMessage("Invalid order status")
]), controller.updateOrderStatus);
router.patch("/orders/:id/payment-status", validate([
  id(),
  body("payment_status").isIn(["unpaid", "paid", "refunded"]).withMessage("Invalid payment status")
]), controller.updatePaymentStatus);

router.get("/users", validate([
  ...pageFields,
  query("search").optional().trim().isLength({ max: 100 })
]), controller.listUsers);
router.get("/users/:id", validate([id()]), controller.getUser);
router.patch("/users/:id/role", validate([
  id(),
  body("role").isIn(["customer", "admin"]).withMessage("Role must be customer or admin")
]), controller.updateUserRole);
router.patch("/users/:id/status", validate([
  id(),
  body("is_active").isBoolean().toBoolean().withMessage("is_active must be boolean")
]), controller.setUserActive);

router.get("/messages", validate([
  ...pageFields,
  query("unread").optional().isIn(["true", "false"])
]), controller.listMessages);
router.patch("/messages/:id/read", validate([
  id(),
  body("is_read").isBoolean().toBoolean().withMessage("is_read must be boolean")
]), controller.markMessageRead);
router.delete("/messages/:id", validate([id()]), controller.deleteMessage);

module.exports = router;
