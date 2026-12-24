export function errorHandler(err, req, res, next) {
  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res.status(400).json({ error: "Invalid JSON in request body." });
  }

  if (err.type === "entity.too.large" || err.status === 413) {
    return res.status(413).json({ error: "Request body is too large." });
  }

  const statusCode =
    Number.isInteger(err.statusCode) && err.statusCode >= 400
      ? err.statusCode
      : Number.isInteger(err.status) && err.status >= 400
        ? err.status
        : 500;

  if (statusCode >= 500) {
    console.error("Server error:", err.message);
  }

  return res.status(statusCode).json({
    error: statusCode < 500 ? err.message : "Internal server error.",
  });
}
