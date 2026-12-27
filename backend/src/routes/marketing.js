import express from "express";
import { protect } from "../middleware/auth.js";
import { getPixelSettings, updatePixelSettings } from "../controllers/marketingController.js";

const r = express.Router();

r.use(protect);
r.get("/pixel", getPixelSettings);
r.put("/pixel", updatePixelSettings);

export default r;