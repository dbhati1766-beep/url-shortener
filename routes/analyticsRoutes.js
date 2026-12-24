import express from "express";
import {
  getSummary,
  getClicksOverTime,
} from "../controllers/analyticsController.js";
import { requireAuth } from "../middleware/auth.js";

const router = express.Router();

router.use(requireAuth);
router.get("/summary", getSummary);
router.get("/clicks-over-time", getClicksOverTime);

export default router;
