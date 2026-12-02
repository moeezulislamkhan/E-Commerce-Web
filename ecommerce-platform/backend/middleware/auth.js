const userModel = require("../models/userModel");
const AppError = require("../utils/AppError");

async function attachUser(req, res, next) {
  if (!req.session || !req.session.userId) {
    req.user = null;
    return next();
  }
  try {
    req.user = await userModel.findById(req.session.userId);
    if (!req.user || !req.user.is_active) {
      req.user = null;
      req.session.userId = null;
      req.session.role = null;
    }
    next();
  } catch (error) {
    next(error);
  }
}

function requireAuth(req, res, next) {
  if (!req.session || !req.session.userId) {
    return next(new AppError(401, "Authentication required", "UNAUTHORIZED"));
  }
  if (!req.user) {
    return next(new AppError(401, "Authentication required", "UNAUTHORIZED"));
  }
  next();
}

function requireRole(...roles) {
  const allowedRoles = new Set(roles);
  return function roleGuard(req, res, next) {
    if (!req.session || !req.session.userId) {
      return next(new AppError(401, "Authentication required", "UNAUTHORIZED"));
    }
    if (!req.user || !allowedRoles.has(req.user.role)) {
      return next(new AppError(403, "Forbidden", "FORBIDDEN"));
    }
    next();
  };
}

module.exports = { attachUser, requireAuth, requireRole };
