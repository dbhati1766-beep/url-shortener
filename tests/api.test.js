import "dotenv/config";
import mongoose from "mongoose";
import request from "supertest";
import app from "../app.js";
import Url from "../models/Url.js";
import Click from "../models/Click.js";

const testMongoUri = (process.env.TEST_MONGODB_URI || "").trim();
const prodMongoUri = (process.env.MONGODB_URI || "").trim();

if (!testMongoUri) {
  throw new Error(
    "Refusing to run tests: TEST_MONGODB_URI is missing in your .env file."
  );
}

if (prodMongoUri && testMongoUri === prodMongoUri) {
  throw new Error(
    "Refusing to run tests: TEST_MONGODB_URI must NOT be the same as MONGODB_URI."
  );
}

const baseUrl = (process.env.BASE_URL || "").replace(/\/+$/, "");
const adminUsername = process.env.ADMIN_USERNAME;
const adminPassword = process.env.ADMIN_PASSWORD;
const jwtSecret = process.env.JWT_SECRET;

if (!baseUrl || !adminUsername || !adminPassword || !jwtSecret) {
  throw new Error(
    "Refusing to run tests: BASE_URL, ADMIN_USERNAME, ADMIN_PASSWORD, and JWT_SECRET must be set in .env."
  );
}

beforeAll(async () => {
  await mongoose.connect(testMongoUri);
  await Url.syncIndexes();
});

beforeEach(async () => {
  await Click.deleteMany({});
  await Url.deleteMany({});
});

afterAll(async () => {
  if (mongoose.connection.readyState === 1) {
    await Click.deleteMany({});
    await Url.deleteMany({});
  }
  await mongoose.disconnect();
});

describe("URL Shortener API", () => {
  describe("POST /api/links (creation and validation)", () => {
    test("creates a short link for a valid https URL", async () => {
      const res = await request(app)
        .post("/api/links")
        .send({ originalUrl: "https://example.com/article" });

      expect(res.status).toBe(201);
      expect(res.body.originalUrl).toBe("https://example.com/article");
      expect(typeof res.body.shortCode).toBe("string");
      expect(res.body.shortCode).toHaveLength(6);
      expect(res.body.shortUrl).toBe(`${baseUrl}/${res.body.shortCode}`);
    });

    test("rejects an empty request body with 400", async () => {
      const res = await request(app).post("/api/links").send({});

      expect(res.status).toBe(400);
      expect(res.body.error).toBeDefined();
    });

    test("rejects an invalid URL with 400", async () => {
      const res = await request(app)
        .post("/api/links")
        .send({ originalUrl: "not-a-valid-url" });

      expect(res.status).toBe(400);
      expect(res.body.error).toBeDefined();
    });

    test("rejects a non-http(s) URL with 400", async () => {
      const res = await request(app)
        .post("/api/links")
        .send({ originalUrl: "ftp://example.com/file.txt" });

      expect(res.status).toBe(400);
      expect(res.body.error).toBeDefined();
    });

    test("blocks shortening a URL pointing to BASE_URL", async () => {
      const res = await request(app)
        .post("/api/links")
        .send({ originalUrl: `${baseUrl}/abc123` });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/this service/i);
    });

    test("rejects malformed JSON with 400", async () => {
      const res = await request(app)
        .post("/api/links")
        .set("Content-Type", "application/json")
        .send("{bad json");

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/invalid json/i);
    });

    test("rejects oversized JSON body with 413", async () => {
      const hugeUrl = `https://example.com/${"a".repeat(20000)}`;
      const res = await request(app)
        .post("/api/links")
        .send({ originalUrl: hugeUrl });

      expect(res.status).toBe(413);
      expect(res.body.error).toMatch(/too large/i);
    });
  });

  describe("GET /:shortCode (redirect, 404, click counting)", () => {
    test("redirects with 302, increments clickCount, and saves Click doc", async () => {
      const created = await request(app)
        .post("/api/links")
        .send({ originalUrl: "https://example.com/target" });

      const { shortCode } = created.body;

      const res1 = await request(app)
        .get(`/${shortCode}`)
        .set("Referer", "https://ref.example/home")
        .set("User-Agent", "JestTestAgent/1.0");

      expect(res1.status).toBe(302);
      expect(res1.headers.location).toBe("https://example.com/target");

      const res2 = await request(app).get(`/${shortCode}`);
      expect(res2.status).toBe(302);

      const urlDoc = await Url.findOne({ shortCode });
      expect(urlDoc).not.toBeNull();
      expect(urlDoc.clickCount).toBe(2);

      const clicks = await Click.find({ urlId: urlDoc._id }).sort({ timestamp: 1 });
      expect(clicks).toHaveLength(2);
      expect(clicks[0].referrer).toBe("https://ref.example/home");
      expect(clicks[0].userAgent).toBe("JestTestAgent/1.0");
      expect(clicks[0].timestamp).toBeInstanceOf(Date);
    });

    test("returns 404 HTML page for an unknown shortCode", async () => {
      const res = await request(app).get("/nope99");

      expect(res.status).toBe(404);
      expect(res.headers["content-type"]).toMatch(/text\/html/i);
      expect(res.text).toContain("404 - Short Link Not Found");
    });
  });

  describe("Protected dashboard APIs and admin auth", () => {
    test("returns 401 for protected routes when not logged in", async () => {
      const linksRes = await request(app).get("/api/links");
      const summaryRes = await request(app).get("/api/analytics/summary");
      const chartRes = await request(app).get("/api/analytics/clicks-over-time");

      expect(linksRes.status).toBe(401);
      expect(summaryRes.status).toBe(401);
      expect(chartRes.status).toBe(401);
    });

    test("rejects wrong admin credentials with 401", async () => {
      const res = await request(app)
        .post("/api/auth/login")
        .send({ username: adminUsername, password: "wrong-password" });

      expect(res.status).toBe(401);
      expect(res.headers["set-cookie"]).toBeUndefined();
    });

    test("logs in with httpOnly SameSite cookie, accesses protected routes, and logs out", async () => {
      await request(app)
        .post("/api/links")
        .send({ originalUrl: "https://example.com/one" });

      const agent = request.agent(app);

      const loginRes = await agent
        .post("/api/auth/login")
        .send({ username: adminUsername, password: adminPassword });

      expect(loginRes.status).toBe(200);
      expect(loginRes.body.authenticated).toBe(true);

      const setCookie = loginRes.headers["set-cookie"]?.[0] || "";
      expect(setCookie).toMatch(/auth_token=/);
      expect(setCookie).toMatch(/HttpOnly/i);
      expect(setCookie).toMatch(/SameSite=Lax/i);

      const linksRes = await agent.get("/api/links");
      expect(linksRes.status).toBe(200);
      expect(linksRes.body.links).toHaveLength(1);

      const summaryRes = await agent.get("/api/analytics/summary");
      expect(summaryRes.status).toBe(200);
      expect(summaryRes.body.totalLinks).toBe(1);

      const chartRes = await agent.get("/api/analytics/clicks-over-time");
      expect(chartRes.status).toBe(200);
      expect(chartRes.body.days).toHaveLength(7);

      const logoutRes = await agent.post("/api/auth/logout");
      expect(logoutRes.status).toBe(200);
      expect(logoutRes.body.authenticated).toBe(false);

      const afterLogout = await agent.get("/api/links");
      expect(afterLogout.status).toBe(401);
    });
  });

  describe("Security headers", () => {
    test("sets Helmet security headers and CSP allowing Chart.js CDN", async () => {
      const res = await request(app).get("/dashboard.html");

      expect(res.status).toBe(200);
      expect(res.headers["x-content-type-options"]).toBe("nosniff");
      expect(res.headers["content-security-policy"]).toContain("https://cdn.jsdelivr.net");
    });
  });
});
