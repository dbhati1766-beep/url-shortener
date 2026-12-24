import jwt from "jsonwebtoken";

export const AUTH_COOKIE_NAME = "auth_token";

export function requireAuth(req, res, next) {
  const jwtSecret = process.env.JWT_SECRET;

  if (!jwtSecret) {
    return res
      .status(500)
      .json({ error: "JWT_SECRET is not configured on the server." });
  }

  const token = req.cookies?.[AUTH_COOKIE_NAME];

  if (!token) {
    return res.status(401).json({ error: "Authentication required." });
  }

  try {
    const payload = jwt.verify(token, jwtSecret);
    req.user = payload;
    return next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired session." });
  }
}
