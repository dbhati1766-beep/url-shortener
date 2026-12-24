import express from "express";
import { createLink, listLinks } from "../controllers/linkController.js";

const router = express.Router();

router.get("/", listLinks);
router.post("/", createLink);

export default router;
