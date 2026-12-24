import Url from "../models/Url.js";
import Click from "../models/Click.js";

const TIMEZONE = "Asia/Kolkata";

const istDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function getLast7DaysInIST() {
  const todayStr = istDateFormatter.format(new Date()); // YYYY-MM-DD in Asia/Kolkata
  const todayUtcMidnight = new Date(`${todayStr}T00:00:00Z`);

  const dates = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(todayUtcMidnight);
    d.setUTCDate(d.getUTCDate() - i);
    dates.push(d.toISOString().slice(0, 10));
  }

  // Asia/Kolkata is always UTC+05:30 (no daylight saving time)
  const startDate = new Date(`${dates[0]}T00:00:00+05:30`);
  const endExclusive = new Date(
    new Date(`${dates[dates.length - 1]}T00:00:00+05:30`).getTime() +
      24 * 60 * 60 * 1000
  );

  return { dates, startDate, endExclusive };
}

export async function getSummary(req, res) {
  const baseUrl = (process.env.BASE_URL || "").replace(/\/+$/, "");

  if (!baseUrl) {
    return res
      .status(500)
      .json({ error: "BASE_URL is not configured on the server." });
  }

  try {
    const [result] = await Url.aggregate([
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: null,
                totalLinks: { $sum: 1 },
                totalClicks: { $sum: "$clickCount" },
              },
            },
          ],
          top: [
            { $sort: { clickCount: -1, createdAt: -1 } },
            { $limit: 1 },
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
        },
      },
    ]);

    const totals = result?.totals?.[0] || { totalLinks: 0, totalClicks: 0 };
    const averageClicks =
      totals.totalLinks > 0
        ? Number((totals.totalClicks / totals.totalLinks).toFixed(2))
        : 0;

    const topDoc = result?.top?.[0] || null;
    const topLink = topDoc
      ? {
          originalUrl: topDoc.originalUrl,
          shortCode: topDoc.shortCode,
          shortUrl: `${baseUrl}/${topDoc.shortCode}`,
          clickCount: topDoc.clickCount,
          createdAt: topDoc.createdAt,
        }
      : null;

    return res.json({
      totalLinks: totals.totalLinks,
      totalClicks: totals.totalClicks,
      averageClicks,
      topLink,
    });
  } catch (error) {
    console.error("Error fetching analytics summary:", error.message);
    return res.status(500).json({ error: "Internal server error." });
  }
}

export async function getClicksOverTime(req, res) {
  try {
    const { dates, startDate, endExclusive } = getLast7DaysInIST();

    const rows = await Click.aggregate([
      {
        $match: {
          timestamp: { $gte: startDate, $lt: endExclusive },
        },
      },
      {
        $group: {
          _id: {
            $dateToString: {
              format: "%Y-%m-%d",
              date: "$timestamp",
              timezone: TIMEZONE,
            },
          },
          clicks: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]);

    const clicksByDate = new Map(rows.map((row) => [row._id, row.clicks]));
    const days = dates.map((date) => ({
      date,
      clicks: clicksByDate.get(date) || 0,
    }));

    return res.json({
      timezone: TIMEZONE,
      days,
    });
  } catch (error) {
    console.error("Error fetching clicks over time:", error.message);
    return res.status(500).json({ error: "Internal server error." });
  }
}
