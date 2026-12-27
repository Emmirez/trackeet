import express from "express";
import { protect } from "../middleware/auth.js";
import { getStockAlertSettings, updateStockAlertSettings } from "../controllers/stockAlertController.js";

const r = express.Router();

r.use(protect);
r.get("/settings", getStockAlertSettings);
r.put("/settings", updateStockAlertSettings);

export default r;