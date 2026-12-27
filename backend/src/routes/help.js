import express from "express";
import { protect, authorize } from "../middleware/auth.js";
import {
  listArticles,
  getArticle,
  articleFeedback,
  getSupportContact,
  adminListArticles,
  adminCreateArticle,
  adminUpdateArticle,
  adminDeleteArticle,
  adminUpdateSupportContact,
} from "../controllers/helpController.js";

const r = express.Router();

// Public (dashboard Help panel + /help page)
r.get("/articles", listArticles);
r.get("/articles/:slug", getArticle);
r.post("/articles/:slug/feedback", articleFeedback);
r.get("/support", getSupportContact);

// Admin
r.use("/admin", protect, authorize("admin", "superadmin"));
r.get("/admin/articles", adminListArticles);
r.post("/admin/articles", adminCreateArticle);
r.put("/admin/articles/:id", adminUpdateArticle);
r.delete("/admin/articles/:id", adminDeleteArticle);
r.put("/admin/support", adminUpdateSupportContact);

export default r;