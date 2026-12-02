const express = require("express");
const { body, param, query } = require("express-validator");
const validate = require("../middleware/validate");
const { requireAuth } = require("../middleware/auth");
const orderController = require("../controllers/orderController");

const router = express.Router();
router.use(requireAuth);

const checkoutValidation = [
  body().custom((value) => {
    const hasId = value.addressId !== undefined;
    const hasAddress = value.address !== undefined;
    return hasId !== hasAddress;
  }).withMessage("Provide either addressId or address"),
  body("addressId").if(body("addressId").exists()).isInt({ min: 1 }).toInt().withMessage("addressId must be a positive integer"),
  body("address").if(body("address").exists()).isObject().withMessage("address must be an object"),
  body("address.full_name").if(body("address").exists()).trim().isLength({ min: 2, max: 191 }).withMessage("Shipping name is required"),
  body("address.phone").if(body("address").exists()).trim().isLength({ min: 3, max: 32 }).withMessage("Valid shipping phone is required"),
  body("address.line1").if(body("address").exists()).trim().isLength({ min: 1, max: 191 }).withMessage("Shipping address line 1 is required"),
  body("address.line2").optional({ nullable: true }).trim().isLength({ max: 191 }).withMessage("Address line 2 is too long"),
  body("address.city").if(body("address").exists()).trim().isLength({ min: 1, max: 100 }).withMessage("City is required"),
  body("address.state").if(body("address").exists()).trim().isLength({ min: 1, max: 100 }).withMessage("State is required"),
  body("address.postal_code").if(body("address").exists()).trim().isLength({ min: 1, max: 32 }).withMessage("Postal code is required"),
  body("address.country").if(body("address").exists()).trim().isLength({ min: 1, max: 100 }).withMessage("Country is required"),
  body("paymentMethod").isIn(["cod", "bank_transfer"]).withMessage("Invalid payment method"),
  body("notes").optional({ nullable: true }).trim().isLength({ max: 2000 }).withMessage("Notes are too long")
];

router.post("/", validate(checkoutValidation), orderController.create);
router.get("/", validate([
  query("page").optional().isInt({ min: 1 }).toInt().withMessage("Page must be a positive integer"),
  query("limit").optional().isInt({ min: 1, max: 50 }).toInt().withMessage("Limit must be between 1 and 50")
]), orderController.list);
router.get("/:id", validate([
  param("id").isInt({ min: 1 }).toInt().withMessage("Order ID must be a positive integer")
]), orderController.get);
router.post("/:id/cancel", validate([
  param("id").isInt({ min: 1 }).toInt().withMessage("Order ID must be a positive integer")
]), orderController.cancel);

module.exports = router;
