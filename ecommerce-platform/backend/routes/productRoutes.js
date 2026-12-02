const express = require("express");
const { query, param, body } = require("express-validator");
const validate = require("../middleware/validate");
const { requireAuth } = require("../middleware/auth");
const catalogController = require("../controllers/catalogController");

const router = express.Router();
const slugValidation = param("slug")
  .trim()
  .matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .withMessage("Invalid product slug");

router.get("/", validate([
  query("page").optional().isInt({ min: 1 }).toInt().withMessage("Page must be a positive integer"),
  query("limit").optional().isInt({ min: 1, max: 48 }).toInt().withMessage("Limit must be between 1 and 48"),
  query("category").optional().trim().matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).withMessage("Invalid category slug"),
  query("q").optional().trim().isLength({ max: 100 }).withMessage("Search text is too long"),
  query("minPrice").optional().isFloat({ min: 0 }).toFloat().withMessage("minPrice must be non-negative"),
  query("maxPrice").optional().isFloat({ min: 0 }).toFloat().withMessage("maxPrice must be non-negative"),
  query("inStock").optional().isIn(["true", "false"]).withMessage("inStock must be true or false"),
  query("featured").optional().isIn(["true", "false"]).withMessage("featured must be true or false"),
  query("sort").optional().isIn(["newest", "price_asc", "price_desc", "name"]).withMessage("Invalid sort value")
]), catalogController.listProducts);

router.get("/featured", catalogController.featuredProducts);

router.get("/:slug/reviews", validate([
  slugValidation,
  query("page").optional().isInt({ min: 1 }).toInt().withMessage("Page must be a positive integer"),
  query("limit").optional().isInt({ min: 1, max: 48 }).toInt().withMessage("Limit must be between 1 and 48")
]), catalogController.listReviews);

router.post("/:slug/reviews", requireAuth, validate([
  slugValidation,
  body("rating").isInt({ min: 1, max: 5 }).toInt().withMessage("Rating must be between 1 and 5"),
  body("title").optional().trim().isLength({ max: 191 }).withMessage("Title is too long"),
  body("body").optional().trim().isLength({ max: 5000 }).withMessage("Review body is too long")
]), catalogController.createReview);

router.get("/:slug", validate([
  slugValidation
]), catalogController.getProduct);

module.exports = router;
