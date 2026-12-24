import express from "express";
import mongoose from "mongoose";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import authRoutes from "./routes/authRoutes.js";
import linkRoutes from "./routes/linkRoutes.js";
import analyticsRoutes from "./routes/analyticsRoutes.js";
import { redirectLink } from "./controllers/linkController.js";
import { errorHandler } from "./middleware/errorHandler.js";

const app = express();

// Render (and similar hosts) run behind one reverse proxy hop.
// Setting this to 1 lets Express and express-rate-limit see the real client IP.
app.set("trust proxy", 1);

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "https://cdn.jsdelivr.net"],
        styleSrc: ["'self'"],
        imgSrc: ["'self'", "data:"],
        connectSrc: ["'self'", "https://cdn.jsdelivr.net"],
        // Keep disabled so local http:// development works without breaking asset URLs
        upgradeInsecureRequests: null,
      },
    },
  })
);

app.use(cookieParser());
app.use(express.json({ limit: "16kb" }));
app.use(express.static("public"));

const DB_STATES = {
  0: "disconnected",
  1: "connected",
  2: "connecting",
  3: "disconnecting",
};

app.get("/health", (req, res) => {
  const readyState = mongoose.connection.readyState;
  const dbStatus = DB_STATES[readyState] || "unknown";
  const isConnected = readyState === 1;

  res.status(isConnected ? 200 : 503).json({
    status: "ok",
    database: dbStatus,
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/links", linkRoutes);
app.use("/api/analytics", analyticsRoutes);

app.use("/api", (req, res) => {
  res.status(404).json({ error: "API route not found." });
});

app.get("/:shortCode", redirectLink);

app.use(errorHandler);

export default app;
