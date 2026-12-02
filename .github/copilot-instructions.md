# STACK (MANDATORY)

- Frontend: HTML5, CSS3, Vanilla JavaScript (ES6+ modules), Flexbox + CSS Grid, Fetch API, Lucide or Font Awesome icons.
- Backend: Node.js + Express.js, RESTful API, middleware-based, server-side validation, centralized error handling.
- Database: MySQL 8.0+ using the mysql2 driver (mysql2/promise) directly. Parameterized queries only. Transactions for multi-step writes.
- Security: express-session, bcrypt, role-based access control, HttpOnly cookies, express-validator, express-rate-limit, CSRF protection, helmet, dotenv.

# FORBIDDEN

- React, Next.js, Vue, Angular, TypeScript, JSX, any frontend framework.
- Prisma, Sequelize, TypeORM, Knex or any ORM/query builder. No PostgreSQL, MongoDB, SQLite.

# NON-NEGOTIABLE RULES

- Separate HTML, CSS and JS files. No inline `<script>` logic and no inline style attributes for layout.
- Never hardcode product, category or order data in HTML/JS. Every product and category page fetches real MySQL records through the REST API.
- Every form submits to a working backend endpoint. Admin actions must write to MySQL.
- Never concatenate user input into SQL. Use `?` placeholders with `pool.execute()`.
- Never trust the client: prices, totals, stock, roles and ownership are always resolved server-side.
- Escape or use `textContent` for all user/DB-provided text rendered in the DOM (prevent XSS).
- Reusable modules and shared CSS (CSS variables, no duplicated styles).
- After each task: run the app, exercise the feature with real requests, fix failures, and report what you tested. Do not declare completion without testing.
- If a requirement is ambiguous, choose the simplest secure option, state the assumption, and continue.

# PROJECT STRUCTURE

- `ecommerce-platform/`
  - `frontend/` (index.html, pages/, admin/, assets/, css/, js/)
  - `backend/` (config/, controllers/, middleware/, models/, routes/, services/, utils/, server.js)
  - `database/` (schema.sql, seed.sql, migrations/)
  - `tests/`
  - `uploads/`
  - `.env.example`
  - `.gitignore`
  - `package.json`
  - `README.md`

# RESPONSE FORMAT

- At the end of each task, list: files created/changed, commands run, tests performed with results, and any assumptions.
