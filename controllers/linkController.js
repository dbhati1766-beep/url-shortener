import { nanoid } from "nanoid";
import Url from "../models/Url.js";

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
