const multer = require("multer");
const AppError = require("../utils/AppError");

function errorHandler(error, req, res, next) {
  let statusCode = 500;
  let code = "INTERNAL_ERROR";
  let message = "Internal server error";
  let errors;

  if (error instanceof AppError) {
    statusCode = error.statusCode;
    code = error.code;
    message = error.message;
    errors = error.details;
  } else if (error && error.type === "entity.parse.failed") {
    statusCode = 400;
    code = "MALFORMED_JSON";
    message = "Malformed JSON in request body";
  } else if (error instanceof multer.MulterError || error?.name === "MulterError") {
    statusCode = 400;
    code = "UPLOAD_ERROR";
    message = error.message;
  } else if (error?.code === "ER_DUP_ENTRY") {
    statusCode = 409;
    code = "DUPLICATE_ENTRY";
    message = "A record with that value already exists";
  } else if (
    error?.code === "ER_NO_REFERENCED_ROW" ||
    error?.code === "ER_NO_REFERENCED_ROW_2" ||
    error?.code === "ER_ROW_IS_REFERENCED" ||
    error?.code === "ER_ROW_IS_REFERENCED_2" ||
    error?.code === "ER_FK_INCOMPLETE"
  ) {
    statusCode = 409;
    code = "FOREIGN_KEY_CONFLICT";
    message = "The operation conflicts with a related record";
  } else if (Array.isArray(error?.errors)) {
    statusCode = 422;
    code = "VALIDATION_ERROR";
    message = "Validation failed";
    errors = error.errors;
  }

  const body = { success: false, message };
  if (errors) body.errors = errors;

  if (req.app.get("env") !== "production") {
    body.code = code;
  }
  res.status(statusCode).json(body);
}

module.exports = errorHandler;
