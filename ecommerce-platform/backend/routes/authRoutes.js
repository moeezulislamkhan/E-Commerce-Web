const express = require("express");
const { body } = require("express-validator");
const validate = require("../middleware/validate");
const requireAuth = require("../middleware/requireAuth");
const authController = require("../controllers/authController");

const router = express.Router();

router.post("/register", validate([
  body("name").trim().isLength({ min: 2, max: 80 }).withMessage("Name must be 2 to 80 characters"),
  body("email").trim().isEmail().normalizeEmail().withMessage("A valid email is required"),
  body("password")
    .isLength({ min: 8 }).withMessage("Password must be at least 8 characters")
    .matches(/[A-Z]/).withMessage("Password must contain an uppercase letter")
    .matches(/[a-z]/).withMessage("Password must contain a lowercase letter")
    .matches(/[0-9]/).withMessage("Password must contain a number"),
  body("confirmPassword").custom((value, { req }) => value === req.body.password).withMessage("Passwords do not match")
]), authController.register);

router.post("/login", validate([
  body("email").trim().isEmail().normalizeEmail().withMessage("A valid email is required"),
  body("password").isString().notEmpty().withMessage("Password is required")
]), authController.login);

router.post("/logout", authController.logout);
router.get("/me", authController.me);

router.put("/profile", requireAuth, validate([
  body("name").trim().isLength({ min: 2, max: 80 }).withMessage("Name must be 2 to 80 characters"),
  body("phone").optional({ nullable: true }).isString().isLength({ max: 32 }).withMessage("Phone must be 32 characters or fewer")
]), authController.updateProfile);

router.put("/password", requireAuth, validate([
  body("currentPassword").isString().notEmpty().withMessage("Current password is required"),
  body("newPassword")
    .isLength({ min: 8 }).withMessage("Password must be at least 8 characters")
    .matches(/[A-Z]/).withMessage("Password must contain an uppercase letter")
    .matches(/[a-z]/).withMessage("Password must contain a lowercase letter")
    .matches(/[0-9]/).withMessage("Password must contain a number"),
  body("confirmPassword").custom((value, { req }) => value === req.body.newPassword).withMessage("Passwords do not match")
]), authController.updatePassword);

module.exports = router;
