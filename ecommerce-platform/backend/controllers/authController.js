const asyncHandler = require("../utils/asyncHandler");
const { sendSuccess } = require("../utils/response");
const authService = require("../services/authService");
const env = require("../config/env");

async function destroySession(req) {
  return new Promise((resolve, reject) => {
    req.session.destroy((error) => (error ? reject(error) : resolve()));
  });
}

exports.register = asyncHandler(async (req, res) => {
  const user = await authService.register({
    name: req.body.name,
    email: req.body.email,
    password: req.body.password
  });
  sendSuccess(res, { user }, "Registration successful", 201);
});

exports.login = asyncHandler(async (req, res) => {
  const guestSessionId = req.sessionID;
  const user = await authService.login(req.body.email, req.body.password);

  await new Promise((resolve, reject) => {
    req.session.regenerate((error) => (error ? reject(error) : resolve()));
  });

  req.session.userId = user.id;
  req.session.role = user.role;

  await authService.mergeGuestCart(user.id, guestSessionId);
  await new Promise((resolve, reject) => {
    req.session.save((error) => (error ? reject(error) : resolve()));
  });

  sendSuccess(res, { user }, "Login successful");
});

exports.logout = asyncHandler(async (req, res) => {
  await destroySession(req);
  res.clearCookie(env.SESSION_NAME, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.COOKIE_SECURE
  });
  sendSuccess(res, null, "Logout successful");
});

exports.me = asyncHandler(async (req, res) => {
  if (!req.session || !req.session.userId) {
    return sendSuccess(res, { user: null });
  }
  const userModel = require("../models/userModel");
  const user = await userModel.findById(req.session.userId);
  sendSuccess(res, { user: authService.safeUser(user) });
});

exports.updateProfile = asyncHandler(async (req, res) => {
  const user = await authService.updateProfile(req.session.userId, {
    name: req.body.name,
    phone: req.body.phone
  });
  sendSuccess(res, { user }, "Profile updated");
});

exports.updatePassword = asyncHandler(async (req, res) => {
  await authService.updatePassword(
    req.session.userId,
    req.body.currentPassword,
    req.body.newPassword,
    req.sessionID
  );
  sendSuccess(res, null, "Password updated");
});
