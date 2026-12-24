import "dotenv/config";
import { validateEnv } from "./config/env.js";
import { connectDB } from "./config/db.js";
import app from "./app.js";

const PORT = process.env.PORT || 3000;

async function startServer() {
  validateEnv();
  await connectDB();

  app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
  });
}

startServer();
