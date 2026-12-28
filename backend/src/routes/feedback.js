import express from "express";
import {
  submitFeedback,
  getMyFeedback,
  getAllFeedback,
  replyFeedback,
  deleteFeedback,
  getPublicFeedback,
  featureFeedback,
} from "../controllers/feedbackController.js";
import { protect, authorize } from "../middleware/auth.js";

const r = express.Router();

// Public — landing page (approved, 4★+, first name only)
r.get("/public", getPublicFeedback);

r.use(protect);

r.post("/", submitFeedback);
r.get("/my", getMyFeedback);

// Admin only
r.get("/admin", authorize("admin", "superadmin"), getAllFeedback);
r.post("/:id/reply", authorize("admin", "superadmin"), replyFeedback);
r.patch("/:id/feature", authorize("admin", "superadmin"), featureFeedback);
r.delete("/:id", authorize("admin", "superadmin"), deleteFeedback);

export default r;
