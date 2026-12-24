import express from "express";
import { createLink, listLinks } from "../controllers/linkController.js";
import { requireAuth } from "../middleware/auth.js";
import { createLinkLimiter } from "../middleware/rateLimiter.js";

const router = express.Router();

router.get("/", requireAuth, listLinks);
router.post("/", createLinkLimiter, createLink);

export default router;
