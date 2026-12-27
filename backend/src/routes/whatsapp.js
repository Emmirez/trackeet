import express from "express";
import {
  getStatus,
  getQR,
  disconnect,
  getSettings,
  updateSettings,
  getCampaigns,
  createCampaign,
  getLogs,
  deleteCampaign,
  uploadCampaignImage,
  takeOver,
  releaseChat,
} from "../controllers/whatsappController.js";
import { protect } from "../middleware/auth.js";
import multer from "multer";
import { getWhatsAppPairingCode } from "../services/whatsappService.js";

const r = express.Router();

const upload = multer({ dest: "uploads/" });

r.use(protect);
r.get("/status", getStatus);
r.get("/qr", getQR);
r.post("/pair", async (req, res) => {
  try {
    const out = await getWhatsAppPairingCode(req.user._id, req.body.phone);
    res.json({ success: true, ...out });
  } catch (e) {
    res.status(400).json({ success: false, message: e.message });
  }
});
r.post("/disconnect", disconnect);
r.get("/settings", getSettings);
r.put("/settings", updateSettings);
r.get("/campaigns", getCampaigns);
r.post("/campaigns", createCampaign);
r.delete("/campaigns/:id", deleteCampaign);
r.get("/logs", getLogs);
r.post("/campaign-image", upload.single("image"), uploadCampaignImage);
r.post("/takeover", protect, takeOver);
r.post("/release", protect, releaseChat);
export default r;
