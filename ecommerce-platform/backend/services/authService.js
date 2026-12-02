const bcrypt = require("bcrypt");
const userModel = require("../models/userModel");
const cartModel = require("../models/cartModel");
const db = require("../config/db");
const env = require("../config/env");
const AppError = require("../utils/AppError");

const DUMMY_HASH = "$2b$12$C6UzMDM.H6dfI/f/IKcEe.OzXxGvK1Hh1bU9vE2X0M4pM1tM1Q2O";

function safeUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    phone: user.phone || null,
    is_active: user.is_active,
    created_at: user.created_at,
    updated_at: user.updated_at
  };
}

async function register({ name, email, password }) {
  const existing = await userModel.findByEmail(email);
  if (existing) throw new AppError(409, "An account with that email already exists", "EMAIL_EXISTS");

  const passwordHash = await bcrypt.hash(password, env.BCRYPT_ROUNDS);
  const result = await userModel.create({
    name,
    email,
    password_hash: passwordHash,
    role: "customer",
    is_active: true
  });
  return safeUser(await userModel.findById(result.insertId));
}

async function comparePassword(password, hash) {
  return bcrypt.compare(password, hash);
}

async function login(email, password) {
  let user = await userModel.findAuthByEmail(email);
  const hash = user?.password_hash || DUMMY_HASH;
  const passwordMatches = await comparePassword(password, hash);

  if (!user) throw new AppError(401, "Invalid email or password", "INVALID_CREDENTIALS");
  if (!user.is_active) throw new AppError(403, "This account is inactive", "ACCOUNT_INACTIVE");

  if (user.locked_until && new Date(user.locked_until).getTime() > Date.now()) {
    throw new AppError(423, "Account locked for 15 minutes", "ACCOUNT_LOCKED");
  }

  if (!passwordMatches) {
    const failedCount = (user.failed_login_count || 0) + 1;
    const lockedUntil = failedCount >= 5
      ? new Date(Date.now() + 15 * 60 * 1000)
      : null;
    await userModel.updateLoginState(user.id, failedCount, lockedUntil);
    throw new AppError(401, "Invalid email or password", "INVALID_CREDENTIALS");
  }

  await userModel.updateLoginState(user.id, 0, null);
  user = await userModel.findById(user.id);
  return safeUser(user);
}

async function mergeGuestCart(userId, sessionId) {
  await db.withTransaction((connection) => cartModel.mergeGuestCart(userId, sessionId, connection));
}

async function updateProfile(userId, data) {
  const user = await userModel.findById(userId);
  if (!user) throw new AppError(401, "Authentication required", "UNAUTHORIZED");
  await userModel.update(userId, {
    name: data.name,
    phone: data.phone,
    is_active: user.is_active
  });
  return safeUser(await userModel.findById(userId));
}

async function updatePassword(userId, currentPassword, newPassword, keepSessionId) {
  const user = await userModel.findAuthByEmail((await userModel.findById(userId)).email);
  if (!user) throw new AppError(401, "Authentication required", "UNAUTHORIZED");
  const matches = await bcrypt.compare(currentPassword, user.password_hash);
  if (!matches) throw new AppError(401, "Current password is incorrect", "INVALID_PASSWORD");

  const passwordHash = await bcrypt.hash(newPassword, env.BCRYPT_ROUNDS);
  await userModel.updatePassword(userId, passwordHash);
  await db.query(
    "UPDATE users SET failed_login_count = 0, locked_until = NULL WHERE id = ?",
    [userId]
  );
  await invalidateOtherSessions(userId, keepSessionId);
  return true;
}

async function invalidateOtherSessions(userId, keepSessionId) {
  const rows = await db.query("SELECT session_id, data FROM sessions");
  for (const row of rows) {
    let data;
    try {
      data = typeof row.data === "string" ? JSON.parse(row.data) : row.data;
    } catch {
      continue;
    }
    if (data?.userId === userId && row.session_id !== keepSessionId) {
      await db.query("DELETE FROM sessions WHERE session_id = ?", [row.session_id]);
    }
  }
}

module.exports = {
  safeUser,
  register,
  login,
  mergeGuestCart,
  updateProfile,
  updatePassword
};
