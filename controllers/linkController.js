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

function isSameHostAsBaseUrl(targetUrl, baseUrl) {
  try {
    const target = new URL(targetUrl);
    const base = new URL(baseUrl);
    return target.host.toLowerCase() === base.host.toLowerCase();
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

  if (isSameHostAsBaseUrl(trimmedUrl, baseUrl)) {
    return res
      .status(400)
      .json({ error: "You cannot shorten a URL pointing to this service." });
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

export async function listLinks(req, res) {
  const baseUrl = (process.env.BASE_URL || "").replace(/\/+$/, "");

  if (!baseUrl) {
    return res
      .status(500)
      .json({ error: "BASE_URL is not configured on the server." });
  }

  const page = req.query.page === undefined ? 1 : Number(req.query.page);
  const rawLimit = req.query.limit === undefined ? 10 : Number(req.query.limit);

  if (!Number.isInteger(page) || page < 1) {
    return res.status(400).json({ error: "page must be a positive integer." });
  }

  if (!Number.isInteger(rawLimit) || rawLimit < 1) {
    return res.status(400).json({ error: "limit must be a positive integer." });
  }

  const limit = Math.min(rawLimit, 50);
  const skip = (page - 1) * limit;

  try {
    const [result] = await Url.aggregate([
      {
        $facet: {
          data: [
            { $sort: { createdAt: -1, _id: -1 } },
            { $skip: skip },
            { $limit: limit },
            {
              $project: {
                _id: 0,
                originalUrl: 1,
                shortCode: 1,
                clickCount: 1,
                createdAt: 1,
              },
            },
          ],
          totalCount: [{ $count: "count" }],
        },
      },
    ]);

    const totalLinks = result?.totalCount?.[0]?.count || 0;
    const totalPages = totalLinks === 0 ? 0 : Math.ceil(totalLinks / limit);
    const links = (result?.data || []).map((link) => ({
      ...link,
      shortUrl: `${baseUrl}/${link.shortCode}`,
    }));

    return res.json({
      links,
      pagination: {
        page,
        limit,
        totalLinks,
        totalPages,
      },
    });
  } catch (error) {
    console.error("Error listing links:", error.message);
    return res.status(500).json({ error: "Internal server error." });
  }
}
