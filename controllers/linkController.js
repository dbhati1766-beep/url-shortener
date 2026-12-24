import { nanoid } from "nanoid";
import Url from "../models/Url.js";
import Click from "../models/Click.js";

const MAX_RETRIES = 5;

function isValidHttpUrl(value) {
  try {
    const parsedUrl = new URL(value);
    return parsedUrl.protocol === "http:" || parsedUrl.protocol === "https:";
  } catch {
    return false;
  }
}

export async function createLink(req, res) {
  const { originalUrl } = req.body ?? {};

  if (typeof originalUrl !== "string" || !originalUrl.trim()) {
    return res.status(400).json({ error: "originalUrl is required." });
  }

  const trimmedUrl = originalUrl.trim();

  if (!isValidHttpUrl(trimmedUrl)) {
    return res
      .status(400)
      .json({ error: "Please provide a valid http or https URL." });
  }

  const baseUrl = (process.env.BASE_URL || "").replace(/\/+$/, "");

  if (!baseUrl) {
    return res
      .status(500)
      .json({ error: "BASE_URL is not configured on the server." });
  }

  try {
    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      const shortCode = nanoid(6);

      try {
        const newUrl = await Url.create({
          originalUrl: trimmedUrl,
          shortCode,
        });

        return res.status(201).json({
          originalUrl: newUrl.originalUrl,
          shortCode: newUrl.shortCode,
          shortUrl: `${baseUrl}/${newUrl.shortCode}`,
        });
      } catch (error) {
        // Error code 11000 means the generated shortCode already exists in MongoDB
        if (error.code === 11000 && attempt < MAX_RETRIES) {
          continue;
        }
        throw error;
      }
    }
  } catch (error) {
    console.error("Error creating short link:", error.message);

    if (error.code === 11000) {
      return res
        .status(500)
        .json({ error: "Could not generate a unique short code. Please try again." });
    }

    return res.status(500).json({ error: "Internal server error." });
  }
}

export async function redirectLink(req, res) {
  const { shortCode } = req.params;

  try {
    const url = await Url.findOneAndUpdate(
      { shortCode },
      { $inc: { clickCount: 1 } },
      { returnDocument: "after" }
    );

    if (!url) {
      return res.status(404).send(`<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>404 - Link Not Found</title>
  </head>
  <body>
    <h1>404 - Short Link Not Found</h1>
    <p>The short link you requested does not exist.</p>
  </body>
</html>`);
    }

    try {
      await Click.create({
        urlId: url._id,
        timestamp: new Date(),
        referrer: req.get("referrer") || "",
        userAgent: req.get("user-agent") || "",
      });
    } catch (clickError) {
      console.error("Failed to save click analytics:", clickError.message);
    }

    return res.redirect(302, url.originalUrl);
  } catch (error) {
    console.error("Error redirecting short link:", error.message);
    return res.status(500).json({ error: "Internal server error." });
  }
}
