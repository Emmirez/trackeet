import User from "../models/User.js";
import { asyncHandler, AppError } from "../utils/appError.js";
import { DEFAULT_LOW_STOCK } from "../services/stockAlertService.js";

// Store-wide low-stock level (products can override it individually)
export const getStockAlertSettings = asyncHandler(async (req, res) => {
  res.json({ success: true, lowStockThreshold: req.user.lowStockThreshold ?? DEFAULT_LOW_STOCK });
});

export const updateStockAlertSettings = asyncHandler(async (req, res) => {
  const n = Number(req.body.lowStockThreshold);
  if (!Number.isInteger(n) || n < 0 || n > 10000) {
    throw new AppError("Enter a whole number from 0 upwards", 400);
  }
  await User.updateOne({ _id: req.user._id }, { $set: { lowStockThreshold: n } });
  res.json({ success: true, lowStockThreshold: n });
});