const REQUIRED_ENV_VARS = [
  "MONGODB_URI",
  "BASE_URL",
  "ADMIN_USERNAME",
  "ADMIN_PASSWORD",
  "JWT_SECRET",
];

export function validateEnv() {
  const missing = REQUIRED_ENV_VARS.filter((name) => {
    const value = process.env[name];
    return typeof value !== "string" || !value.trim();
  });

  if (missing.length > 0) {
    console.error(
      `Startup error: Missing required environment variable(s): ${missing.join(", ")}`
    );
    console.error("Add them to your .env file (locally) or hosting dashboard (production).");
    process.exit(1);
  }

  try {
    const parsedBaseUrl = new URL(process.env.BASE_URL.trim());
    if (parsedBaseUrl.protocol !== "http:" && parsedBaseUrl.protocol !== "https:") {
      throw new Error("Invalid protocol");
    }
  } catch {
    console.error(
      "Startup error: BASE_URL must be a valid URL starting with http:// or https://"
    );
    process.exit(1);
  }
}
