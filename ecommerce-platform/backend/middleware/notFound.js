const AppError = require("../utils/AppError");

function notFound(req, res, next) {
  if (req.originalUrl.startsWith("/api/")) {
    return next(new AppError(404, "API route not found", "NOT_FOUND"));
  }
  res.sendStatus(404);
}

module.exports = notFound;
