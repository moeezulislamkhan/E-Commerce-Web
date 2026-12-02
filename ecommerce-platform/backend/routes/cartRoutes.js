const express = require("express");
const { body, param } = require("express-validator");
const validate = require("../middleware/validate");
const cartController = require("../controllers/cartController");

const router = express.Router();

router.get("/", cartController.getCart);

router.post("/items", validate([
  body("productId").isInt({ min: 1 }).toInt().withMessage("Product ID must be a positive integer"),
  body("quantity").isInt({ min: 1 }).toInt().withMessage("Quantity must be a positive integer")
]), cartController.addItem);

router.put("/items/:productId", validate([
  param("productId").isInt({ min: 1 }).toInt().withMessage("Product ID must be a positive integer"),
  body("quantity").isInt({ min: 0 }).toInt().withMessage("Quantity must be a non-negative integer")
]), cartController.setItem);

router.delete("/items/:productId", validate([
  param("productId").isInt({ min: 1 }).toInt().withMessage("Product ID must be a positive integer")
]), cartController.removeItem);

router.delete("/", cartController.clearCart);

module.exports = router;
