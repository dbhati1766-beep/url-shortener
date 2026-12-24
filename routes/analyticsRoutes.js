import express from "express";
import {
  getSummary,
  getClicksOverTime,
} from "../controllers/analyticsController.js";

const router = express.Router();

router.get("/summary", getSummary);
router.get("/clicks-over-time", getClicksOverTime);

export default router;
