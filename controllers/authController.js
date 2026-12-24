import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { AUTH_COOKIE_NAME } from "../middleware/auth.js";

function safeCompare(input, expected) {
  const hashA = crypto.createHash("sha256").update(String(input)).digest();
  const hashB = crypto.createHash("sha256").update(String(expected)).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function getCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 24 * 60 * 60 * 1000, // 1 day
  };
}

export function login(req, res) {
  const adminUsername = process.env.ADMIN_USERNAME;
  const adminPassword = process.env.ADMIN_PASSWORD;
  const jwtSecret = process.env.JWT_SECRET;

  if (!adminUsername || !adminPassword || !jwtSecret) {
    return res
      .status(500)
      .json({ error: "Admin authentication is not configured on the server." });
  }

  const { username, password } = req.body ?? {};

  if (typeof username !== "string" || typeof password !== "string") {
    return res
      .status(400)
      .json({ error: "Username and password are required." });
  }

  const usernameMatches = safeCompare(username, adminUsername);
  const passwordMatches = safeCompare(password, adminPassword);

  if (!usernameMatches || !passwordMatches) {
    return res.status(401).json({ error: "Invalid username or password." });
  }

  const token = jwt.sign({ role: "admin", username: adminUsername }, jwtSecret, {
    expiresIn: "1d",
  });

  res.cookie(AUTH_COOKIE_NAME, token, getCookieOptions());

  return res.json({
    authenticated: true,
    username: adminUsername,
  });
}

export function logout(req, res) {
  const { maxAge, ...clearOptions } = getCookieOptions();
  res.clearCookie(AUTH_COOKIE_NAME, clearOptions);
  return res.json({ authenticated: false });
}

export function getMe(req, res) {
  const jwtSecret = process.env.JWT_SECRET;

  if (!jwtSecret) {
    return res
      .status(500)
      .json({ error: "JWT_SECRET is not configured on the server." });
  }

  const token = req.cookies?.[AUTH_COOKIE_NAME];

  if (!token) {
    return res.status(401).json({ authenticated: false });
  }

  try {
    const payload = jwt.verify(token, jwtSecret);
    return res.json({
      authenticated: true,
      username: payload.username,
    });
  } catch {
    return res.status(401).json({ authenticated: false });
  }
}
