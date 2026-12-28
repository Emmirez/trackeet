import Review from "../models/Review.js";
import Product from "../models/Product.js";
import User from "../models/User.js";
import { asyncHandler, AppError } from "../utils/appError.js";
import { createNotification } from "../utils/createNotification.js";

const cleanPhone = (p = "") => {
  let d = String(p).replace(/\D/g, "");
  if (d.startsWith("234")) d = "0" + d.slice(3);
  if (d && !d.startsWith("0")) d = "0" + d;
  return d;
};

// Real visitor IP behind Render's proxy
const visitorIp = (req) =>
  String(req.headers["x-forwarded-for"] || req.ip || "").split(",")[0].trim();

// PUBLIC — submit review
export const submitReview = asyncHandler(async (req, res) => {
  const { storeName, productId } = req.params;
  const { name, comment } = req.body;
  const phone = cleanPhone(req.body.phone);
  const rating = Math.round(Number(req.body.rating));

  if (!name?.trim()) throw new AppError("Name is required", 400);
  if (name.trim().length > 60) throw new AppError("Name is too long", 400);
  if (!Number.isFinite(rating) || rating < 1 || rating > 5)
    throw new AppError("Rating must be 1-5", 400);
  if (!comment?.trim()) throw new AppError("Comment is required", 400);
  if (comment.trim().length > 1000)
    throw new AppError("Review is too long (max 1000 characters)", 400);

  // Spam limit: 5 reviews per visitor per day
  const ip = visitorIp(req);
  if (ip) {
    const recent = await Review.countDocuments({
      ip,
      createdAt: { $gt: new Date(Date.now() - 24 * 60 * 60 * 1000) },
    });
    if (recent >= 5)
      throw new AppError("Too many reviews today. Please try again tomorrow.", 429);
  }

  const owner = await User.findOne({ storeName, storeActive: true });
  if (!owner) throw new AppError("Store not found", 404);

  const product = await Product.findOne({
    _id: productId,
    user: owner._id,
    isActive: true,
  });
  if (!product) throw new AppError("Product not found", 404);

  // Prevent duplicate review from same phone
  if (phone) {
    const existing = await Review.findOne({ product: productId, phone });
    if (existing)
      throw new AppError("You have already reviewed this product", 400);
  }

  const review = await Review.create({
    store: storeName,
    user: owner._id,
    product: productId,
    name: name.trim(),
    phone: phone || undefined,
    rating,
    comment: comment.trim(),
    approved: false,
    ip,
  });

  // Let the owner know there's a review to approve
  createNotification({
    userId: owner._id,
    type: "system",
    title: "⭐ New review to approve",
    message: `${name.trim()} gave ${product.name} ${rating} star${rating === 1 ? "" : "s"}`,
    link: "/dashboard/reviews",
  }).catch(() => {});

  res
    .status(201)
    .json({
      success: true,
      message: "Review submitted! It will appear after approval.",
      review,
    });
});

// PUBLIC — get approved reviews for a product
export const getProductReviews = asyncHandler(async (req, res) => {
  const { storeName, productId } = req.params;

  // By product (not store name, which can change). Never send phone/ip to the public.
  const reviews = await Review.find({
    product: productId,
    approved: true,
  })
    .select("name rating comment reply createdAt")
    .sort({ createdAt: -1 });

  const avgRating = reviews.length
    ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1)
    : 0;

  res.json({
    success: true,
    reviews,
    avgRating: parseFloat(avgRating),
    total: reviews.length,
  });
});

// OWNER — get all reviews (approved + pending)
export const getMyReviews = asyncHandler(async (req, res) => {
  const { status } = req.query;
  const query = { user: req.user._id };
  if (status === "pending") query.approved = false;
  if (status === "approved") query.approved = true;

  const reviews = await Review.find(query)
    .populate("product", "name images")
    .sort({ createdAt: -1 });

  res.json({ success: true, reviews });
});

// OWNER — approve review
export const approveReview = asyncHandler(async (req, res) => {
  const review = await Review.findOne({
    _id: req.params.id,
    user: req.user._id,
  });
  if (!review) throw new AppError("Review not found", 404);
  review.approved = true;
  await review.save();
  res.json({ success: true, review });
});

// OWNER — reject/delete review
export const deleteReview = asyncHandler(async (req, res) => {
  const review = await Review.findOneAndDelete({
    _id: req.params.id,
    user: req.user._id,
  });
  if (!review) throw new AppError("Review not found", 404);
  res.json({ success: true, message: "Review deleted" });
});

// OWNER — reply to review
export const replyReview = asyncHandler(async (req, res) => {
  const { reply } = req.body;
  const review = await Review.findOne({
    _id: req.params.id,
    user: req.user._id,
  });
  if (!review) throw new AppError("Review not found", 404);
  const text = String(reply || "").trim();
  if (text.length > 500) throw new AppError("Reply is too long (max 500 characters)", 400);
  review.reply = text || undefined; // empty = remove the reply
  await review.save();
  res.json({ success: true, review });
});
