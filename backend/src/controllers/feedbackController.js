import Feedback from "../models/Feedback.js";
import { asyncHandler, AppError } from "../utils/appError.js";

const CATEGORIES = ["general", "invoicing", "whatsapp", "store", "support", "pricing"];

export const submitFeedback = asyncHandler(async (req, res) => {
  const rating = Math.round(Number(req.body.rating));
  const message = String(req.body.message || "").trim();
  const { category, isPublic } = req.body;

  if (!Number.isFinite(rating) || rating < 1 || rating > 5)
    throw new AppError("Rating must be between 1 and 5", 400);
  if (message.length > 500)
    throw new AppError("Message is too long (max 500 characters)", 400);

  // One rating per 7 days
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const existing = await Feedback.findOne({
    user: req.user._id,
    createdAt: { $gte: since },
  });
  if (existing)
    throw new AppError("You rated Trackeet recently — thank you! You can rate again next week.", 400);

  const feedback = await Feedback.create({
    user: req.user._id,
    rating,
    category: CATEGORIES.includes(category) ? category : "general",
    message: message || undefined,
    isPublic: isPublic === true,
  });

  res.status(201).json({ success: true, feedback });
});

// Public — landing page. Only approved, 4★+, with a message. First name + initial only.
export const getPublicFeedback = asyncHandler(async (req, res) => {
  const list = await Feedback.find({
    isPublic: true,
    featured: true,
    rating: { $gte: 4 },
    message: { $exists: true, $ne: "" },
  })
    .populate("user", "firstName lastName businessCategory")
    .sort({ createdAt: -1 })
    .limit(6)
    .lean();

  const feedback = list.map((f) => ({
    _id: f._id,
    rating: f.rating,
    message: f.message,
    category: f.category,
    user: {
      firstName: f.user?.firstName || "Trackeet user",
      lastName: f.user?.lastName ? `${f.user.lastName[0]}.` : "",
      businessCategory: f.user?.businessCategory,
    },
  }));

  res.json({ success: true, feedback });
});

// Admin — show/hide on landing page
export const featureFeedback = asyncHandler(async (req, res) => {
  const feedback = await Feedback.findById(req.params.id);
  if (!feedback) throw new AppError("Feedback not found", 404);
  if (!feedback.isPublic)
    throw new AppError("This user didn't allow their review to be public", 400);
  feedback.featured = !feedback.featured;
  await feedback.save();
  res.json({ success: true, feedback });
});

export const getMyFeedback = asyncHandler(async (req, res) => {
  const feedback = await Feedback.find({ user: req.user._id })
    .sort({ createdAt: -1 })
    .limit(10);
  res.json({ success: true, feedback });
});

// Admin
export const getAllFeedback = asyncHandler(async (req, res) => {
  const { rating, category, page = 1, limit = 20 } = req.query;
  const query = {};
  if (rating) query.rating = parseInt(rating);
  if (category) query.category = category;

  const feedback = await Feedback.find(query)
    .populate("user", "firstName lastName email plan businessName")
    .sort({ createdAt: -1 })
    .limit(limit * 1)
    .skip((page - 1) * limit);

  const total = await Feedback.countDocuments(query);
  const stats = await Feedback.aggregate([
    { $group: { _id: "$rating", count: { $sum: 1 } } },
  ]);
  const allCount = stats.reduce((s, x) => s + x.count, 0);

  const avgRating = allCount
    ? (stats.reduce((s, x) => s + x._id * x.count, 0) / allCount).toFixed(1)
    : 0;

  const ratingBreakdown = [5, 4, 3, 2, 1].map((r) => {
    const count = stats.find((x) => x._id === r)?.count || 0;
    return {
      rating: r,
      count,
      percent: allCount ? Math.round((count / allCount) * 100) : 0,
    };
  });

  res.json({
    success: true,
    feedback,
    total,
    avgRating,
    ratingBreakdown,
  });
});

export const replyFeedback = asyncHandler(async (req, res) => {
  const reply = String(req.body.reply || "").trim().slice(0, 1000);
  const feedback = await Feedback.findByIdAndUpdate(
    req.params.id,
    { adminReply: reply || null, repliedAt: reply ? new Date() : null },
    { new: true },
  ).populate("user", "firstName lastName email");
  if (!feedback) throw new AppError("Feedback not found", 404);
  res.json({ success: true, feedback });
});

export const deleteFeedback = asyncHandler(async (req, res) => {
  const deleted = await Feedback.findByIdAndDelete(req.params.id);
  if (!deleted) throw new AppError("Feedback not found", 404);
  res.json({ success: true, message: "Feedback deleted" });
});
