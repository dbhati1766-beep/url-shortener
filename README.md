# LinkLite — URL Shortener with Click Analytics

A simple, beginner-friendly URL shortener with click tracking and a password-protected analytics dashboard, built with Node.js, Express, MongoDB (Mongoose), and plain HTML/CSS/JavaScript.

## Features

- **Shorten URLs (`/` / `index.html`):** Paste any valid `http` or `https` URL to generate a 6-character short code (`nanoid`) and copy the resulting short link.
- **Fast redirects with click tracking (`GET /:shortCode`):** Redirects with HTTP `302`, increments `clickCount` atomically in MongoDB (`$inc`), and records a `Click` document (`urlId`, `timestamp`, `referrer`, `userAgent`). If saving analytics fails, the error is logged and the redirect still works. Unknown codes return a simple `404` HTML page.
- **Protected analytics dashboard (`/dashboard.html`):**
  - Admin login/logout using a signed JWT stored in an `httpOnly`, `sameSite: "lax"` cookie (`secure` in production).
  - Summary cards for total links, total clicks, average clicks per link, and top link.
  - 7-day line chart of daily clicks (in `Asia/Kolkata` time, including today and filling `0` for empty days) powered by Chart.js from jsDelivr CDN.
  - Paginated table of all links (newest first, `10` per page, maximum `50` via API) with click counts and Copy buttons.
  - Loading, empty, and error states, responsive mobile layout, and safe DOM rendering (`textContent`, never `innerHTML`).
- **Security safeguards:**
  - `helmet` security headers with a CSP configured for local assets, Chart.js CDN, and inline SVG favicon.
  - Rate limiting on `POST /api/links` (30 requests / 15 min) and `POST /api/auth/login` (10 requests / 15 min), with `trust proxy` set to `1` for hosting behind Render.
  - JSON body size limit (`16kb`) and central error handling.
  - Blocks shortening URLs pointing to the app's own `BASE_URL` to prevent redirect loops.
  - Startup validation stops the server with a clear message if required environment variables are missing.
- **Automated tests:** Jest + Supertest suite (ES modules) running against a separate `TEST_MONGODB_URI` database.

## Tech Stack

- **Backend:** Node.js (ES modules), Express 5, Mongoose 9, `nanoid`
- **Database:** MongoDB (local or MongoDB Atlas)
- **Frontend:** Plain HTML, CSS, JavaScript, Chart.js (via CDN)
- **Security:** `helmet`, `express-rate-limit`, `jsonwebtoken`, `cookie-parser`, `dotenv`, `crypto.timingSafeEqual`
- **Testing & Dev:** Jest, Supertest, Nodemon

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Create a `.env` file in the project root by copying `.env.example` and filling in your own values (see **Environment Variables** below).
3. Start the server:
   - Development (auto-restarts on file changes):
     ```bash
     npm run dev
     ```
   - Production:
     ```bash
     npm start
     ```
4. Open `http://localhost:3000` (or your configured `PORT`) in your browser:
   - Shortener page: `/` or `/index.html`
   - Analytics dashboard: `/dashboard.html`

## Environment Variables

Do **not** commit your `.env` file. Use `.env.example` as a reference for variable names.

| Variable | Required in Production | Purpose |
| :--- | :--- | :--- |
| `PORT` | Optional (defaults to `3000`; set automatically by Render) | Port the HTTP server listens on |
| `MONGODB_URI` | Yes | MongoDB connection string (e.g., MongoDB Atlas URI) |
| `BASE_URL` | Yes | Public `http://` or `https://` base URL used to build `shortUrl` and block self-shortening |
| `ADMIN_USERNAME` | Yes | Admin username for dashboard login |
| `ADMIN_PASSWORD` | Yes | Admin password for dashboard login |
| `JWT_SECRET` | Yes | Long random secret string used to sign login JWT cookies |
| `NODE_ENV` | Recommended (`production` on Render) | Enables `secure: true` on the auth cookie when set to `production` |
| `TEST_MONGODB_URI` | No (tests only) | Separate MongoDB URI for `npm test`. Must **not** equal `MONGODB_URI`. |

## Deploying on Render (with MongoDB Atlas)

1. Push your repository to GitHub (make sure `.env` and `node_modules` are ignored).
2. In MongoDB Atlas, allow network access from your Render service (and create a database user with least-needed permissions).
3. Create a new **Web Service** on Render connected to your repository:
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/health`
4. Add the required environment variables in Render's **Environment** settings:
   - `NODE_ENV=production`
   - `MONGODB_URI`
   - `BASE_URL` (your Render service URL, e.g., `https://your-app.onrender.com`)
   - `ADMIN_USERNAME`
   - `ADMIN_PASSWORD`
   - `JWT_SECRET`
   - *(Render provides `PORT` automatically; `TEST_MONGODB_URI` is not needed in production.)*

## API Documentation

### Public Routes

| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Returns `{ "status": "ok", "database": "connected" }` (`200`) or `503` if MongoDB is not connected. |
| `POST` | `/api/links` | Rate-limited (30 / 15 min). Body: `{ "originalUrl": "https://example.com" }`. Rejects empty, invalid, non-`http(s)`, and self-referencing URLs (`400`), malformed JSON (`400`), and bodies over `16kb` (`413`). Returns `201` with `{ originalUrl, shortCode, shortUrl }`. |
| `GET` | `/:shortCode` | Redirects to `originalUrl` (`302`), increments `clickCount` atomically, and logs a `Click` document. Returns a `404` HTML page if not found. |

### Authentication Routes

| Method | Path | Description |
| :--- | :--- | :--- |
| `POST` | `/api/auth/login` | Rate-limited (10 / 15 min). Body: `{ "username": "...", "password": "..." }`. Sets `httpOnly`, `sameSite: "lax"` cookie (`auth_token`, `secure` when `NODE_ENV=production`) on success (`200`). Returns `401` for invalid credentials. |
| `POST` | `/api/auth/logout` | Clears the `auth_token` cookie and returns `{ "authenticated": false }`. |
| `GET` | `/api/auth/me` | Returns `{ "authenticated": true, "username": "..." }` (`200`) if logged in, or `401` if not. |

### Protected Routes (Require `auth_token` cookie)

| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/api/links?page=1&limit=10` | Returns links newest first with `shortUrl`, `clickCount`, and `pagination` (`page`, `limit`, `totalLinks`, `totalPages`). `limit` defaults to `10` and is capped at `50`. |
| `GET` | `/api/analytics/summary` | Returns `{ totalLinks, totalClicks, averageClicks, topLink }` (`topLink` is `null` if no links exist) using MongoDB aggregation. |
| `GET` | `/api/analytics/clicks-over-time` | Returns clicks per day for the last 7 days including today in `Asia/Kolkata` timezone (`{ timezone, days: [{ date, clicks }] }`), filling `0` for days without clicks. |

## Running Tests

Make sure `TEST_MONGODB_URI` is set in `.env` and points to a **different** database than `MONGODB_URI`, then run:

```bash
npm test
```

The test suite refuses to run if `TEST_MONGODB_URI` is missing or matches `MONGODB_URI`.

## Simple Architecture Overview

```text
Browser (public/index.html, public/dashboard.html)
        │
        ▼
Express App (app.js) — started by server.js after env check & DB connect
  ├── helmet, cookie-parser, express.json (16kb limit), trust proxy = 1
  ├── Static files (public/)
  ├── GET  /health
  ├── /api/auth       (routes/authRoutes.js       → controllers/authController.js)
  ├── /api/links      (routes/linkRoutes.js       → controllers/linkController.js)
  ├── /api/analytics  (routes/analyticsRoutes.js  → controllers/analyticsController.js)
  ├── GET  /:shortCode (controllers/linkController.js → redirectLink)
  └── Central error handler (middleware/errorHandler.js)
        │
        ▼
MongoDB / Atlas (models/Url.js, models/Click.js)
```

- **`app.js` vs `server.js`:** `app.js` builds and exports the Express app without opening a network port so Supertest can test routes directly. `server.js` validates required environment variables, connects to MongoDB, and starts listening on `PORT`.
- **Route order matters:** Static files, `/health`, and `/api/*` are registered **before** `GET /:shortCode` so the catch-all redirect route never overrides pages, assets, or API endpoints.
- **Database models:** `Url` stores each shortened link and its atomic `clickCount`; `Click` stores individual click events linked by `urlId` for the 7-day analytics aggregation.
