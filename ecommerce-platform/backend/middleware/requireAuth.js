const AppError = require("../utils/AppError");

function requireAuth(req, res, next) {
  if (!req.session || !req.session.userId) {
    return next(new AppError(401, "Authentication required", "UNAUTHORIZED"));
  }
  next();
}

module.exports = requireAuth;
