const express = require("express");
const { body, param, query } = require("express-validator");
const validate = require("../middleware/validate");
const { requireAuth } = require("../middleware/auth");
const addressController = require("../controllers/addressController");

const router = express.Router();
router.use(requireAuth);

const addressFields = [
  body("label").trim().isLength({ min: 1, max: 64 }).withMessage("Label is required"),
  body("full_name").trim().isLength({ min: 2, max: 191 }).withMessage("Full name is required"),
  body("phone").trim().isLength({ min: 3, max: 32 }).withMessage("Valid phone is required"),
  body("line1").trim().isLength({ min: 1, max: 191 }).withMessage("Address line 1 is required"),
  body("line2").optional({ nullable: true }).trim().isLength({ max: 191 }).withMessage("Address line 2 is too long"),
  body("city").trim().isLength({ min: 1, max: 100 }).withMessage("City is required"),
  body("state").trim().isLength({ min: 1, max: 100 }).withMessage("State is required"),
  body("postal_code").trim().isLength({ min: 1, max: 32 }).withMessage("Postal code is required"),
  body("country").trim().isLength({ min: 1, max: 100 }).withMessage("Country is required"),
  body("is_default").optional().isBoolean().toBoolean().withMessage("is_default must be boolean")
];

router.get("/", validate([
  query("page").optional().isInt({ min: 1 }).toInt(),
  query("limit").optional().isInt({ min: 1, max: 50 }).toInt()
]), addressController.list);
router.post("/", validate(addressFields), addressController.create);
router.put("/:id", validate([
  param("id").isInt({ min: 1 }).toInt().withMessage("Address ID must be a positive integer"),
  ...addressFields
]), addressController.update);
router.delete("/:id", validate([
  param("id").isInt({ min: 1 }).toInt().withMessage("Address ID must be a positive integer")
]), addressController.remove);

module.exports = router;
