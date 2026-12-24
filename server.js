import "dotenv/config";
import express from "express";
import mongoose from "mongoose";
import { connectDB } from "./config/db.js";
import linkRoutes from "./routes/linkRoutes.js";
import analyticsRoutes from "./routes/analyticsRoutes.js";
import { redirectLink } from "./controllers/linkController.js";

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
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

app.use("/api/links", linkRoutes);
app.use("/api/analytics", analyticsRoutes);

app.get("/:shortCode", redirectLink);

app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res.status(400).json({ error: "Invalid JSON in request body." });
  }
  console.error("Server error:", err.message);
  res.status(500).json({ error: "Internal server error." });
});

async function startServer() {
  await connectDB();

  app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
  });
}

startServer();
