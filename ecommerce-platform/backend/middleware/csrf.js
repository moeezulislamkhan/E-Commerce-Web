const crypto = require("crypto");
const AppError = require("../utils/AppError");

function getSessionToken(req) {
  if (!req.session) throw new AppError(403, "Invalid CSRF session", "CSRF_INVALID");
  if (!req.session.csrfToken) {
    req.session.csrfToken = crypto.randomBytes(32).toString("hex");
  }
  return req.session.csrfToken;
}

function csrfProtection(req, res, next) {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") {
    return next();
  }

  let sessionToken;
  try {
    sessionToken = getSessionToken(req);
  } catch (error) {
    return next(error);
  }

  const headerToken = req.get("X-CSRF-Token");
  if (typeof headerToken !== "string") {
    return next(new AppError(403, "CSRF token required", "CSRF_INVALID"));
  }

  const sessionBuffer = Buffer.from(sessionToken, "utf8");
  const headerBuffer = Buffer.from(headerToken, "utf8");
  if (
    sessionBuffer.length !== headerBuffer.length ||
    !crypto.timingSafeEqual(sessionBuffer, headerBuffer)
  ) {
    return next(new AppError(403, "CSRF token mismatch", "CSRF_INVALID"));
  }
  next();
}

module.exports = { getSessionToken, csrfProtection };
