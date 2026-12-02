const express = require("express");
const { param } = require("express-validator");
const validate = require("../middleware/validate");
const catalogController = require("../controllers/catalogController");

const router = express.Router();

router.get("/", catalogController.listCategories);
router.get("/:slug", validate([
  param("slug").trim().matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).withMessage("Invalid category slug")
]), catalogController.getCategory);

module.exports = router;
