const path = require("path");
const express = require("express");
const helmet = require("helmet");
const compression = require("compression");
const morgan = require("morgan");
const session = require("express-session");
const MySQLStoreFactory = require("express-mysql-session");
const env = require("./config/env");
const db = require("./config/db");
const notFound = require("./middleware/notFound");
const errorHandler = require("./middleware/errorHandler");
const { attachUser } = require("./middleware/auth");
const { getSessionToken, csrfProtection } = require("./middleware/csrf");
const { apiLimiter, authLimiter, contactLimiter } = require("./middleware/rateLimiters");

const app = express();
const frontendPath = path.resolve(__dirname, "../frontend");
const uploadsPath = path.resolve(__dirname, "../uploads");

app.disable("x-powered-by");
app.set("trust proxy", env.TRUST_PROXY === "true" || env.TRUST_PROXY === "1");

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'"],
        imgSrc: ["'self'", "data:"],
        fontSrc: ["'self'", "data:"],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        frameAncestors: ["'self'"]
      }
    }
  })
);
app.use(compression());
app.use(morgan(env.NODE_ENV === "production" ? "combined" : "dev"));
app.use(express.json({ limit: "100kb" }));
app.use(express.urlencoded({ extended: true, limit: "100kb" }));

const MySQLStore = MySQLStoreFactory(session);
const sessionStore = new MySQLStore({
  clearExpired: true,
  checkExpirationInterval: 900000,
  createDatabaseTable: true,
  schema: {
    tableName: "sessions",
    columnNames: {
      session_id: "session_id",
      expires: "expires",
      data: "data"
    }
  }
}, db.pool);
app.locals.sessionStore = sessionStore;

app.use(session({
  name: env.SESSION_NAME,
  secret: env.SESSION_SECRET,
  store: sessionStore,
  resave: false,
  saveUninitialized: false,
  rolling: true,
  cookie: {
    httpOnly: true,
    sameSite: "lax",
    secure: env.COOKIE_SECURE,
    maxAge: env.SESSION_MAX_AGE_MS
  }
}));

app.use("/api", apiLimiter);
app.use("/api", attachUser);
app.use("/api", csrfProtection);

app.get("/api/csrf-token", (req, res) => {
  res.status(200).json({
    success: true,
    data: { csrfToken: getSessionToken(req) }
  });
});

app.use("/api/health", async (req, res) => {
  try {
    await db.query("SELECT 1");
    res.status(200).json({ success: true, data: { status: "ok", db: "ok" } });
  } catch (error) {
    res.status(503).json({ success: false, message: "Database unavailable", data: { status: "ok", db: "error" } });
  }
});

app.use("/api/auth", authLimiter, require("./routes/authRoutes"));
app.use("/api/admin", require("./routes/adminRoutes"));
app.use("/api/categories", require("./routes/categoryRoutes"));
app.use("/api/products", require("./routes/productRoutes"));
app.use("/api/cart", require("./routes/cartRoutes"));
app.use("/api/orders", require("./routes/orderRoutes"));
app.use("/api/addresses", require("./routes/addressRoutes"));

app.use("/uploads", express.static(uploadsPath, {
  dotfiles: "deny",
  index: false,
  redirect: false,
  setHeaders(res) {
    res.setHeader("X-Content-Type-Options", "nosniff");
  }
}));
app.use(express.static(frontendPath));

app.use(notFound);
app.use(errorHandler);

module.exports = app;
