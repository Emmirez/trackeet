import User from "../models/User.js";
import { asyncHandler, AppError } from "../utils/appError.js";

// Meta (Facebook/Instagram) Pixel for the store — Starter plan and above
export const PIXEL_PLANS = ["starter", "business", "enterprise"];

export const getPixelSettings = asyncHandler(async (req, res) => {
  res.json({
    success: true,
    metaPixelId: req.user.metaPixelId || "",
    eligible: PIXEL_PLANS.includes(req.user.plan),
  });
});

export const updatePixelSettings = asyncHandler(async (req, res) => {
  const id = String(req.body.metaPixelId || "").replace(/\s/g, "");
  if (id && !PIXEL_PLANS.includes(req.user.plan)) {
    throw new AppError("Meta Pixel is available on the Starter plan and above", 403);
  }
  if (id && !/^\d{8,20}$/.test(id)) {
    throw new AppError("A Pixel ID is a number, usually 15–16 digits. Copy it from Facebook Events Manager.", 400);
  }
  await User.updateOne({ _id: req.user._id }, { $set: { metaPixelId: id } });
  res.json({ success: true, metaPixelId: id, eligible: PIXEL_PLANS.includes(req.user.plan) });
});