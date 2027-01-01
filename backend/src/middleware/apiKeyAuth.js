import crypto from "crypto";
import ApiKey from "../models/ApiKey.js";
import User from "../models/User.js";

export const apiKeyAuth = async (req, res, next) => {
  try {
    const key = req.headers["x-api-key"];
    if (!key)
      return res.status(401).json({ success: false, message: "API key required" });

    const hashed = crypto.createHash("sha256").update(key).digest("hex");
    let apiKey = await ApiKey.findOne({ key: hashed, status: "active" });
    // Old plain-text keys: accept once, then store the hash
    if (!apiKey && key.startsWith("tsk_")) {
      apiKey = await ApiKey.findOne({ key, status: "active" });
      if (apiKey) apiKey.key = hashed;
    }
    if (!apiKey)
      return res.status(401).json({ success: false, message: "Invalid or revoked API key" });

    const user = await User.findById(apiKey.user);
    if (!user)
      return res.status(401).json({ success: false, message: "User not found" });
    if (user.status === "suspended" || (user.plan || "free") === "free")
      return res.status(403).json({ success: false, message: "API access is not available for this account" });

    apiKey.lastUsed = new Date();
    apiKey.usageCount = (apiKey.usageCount || 0) + 1;
    await apiKey.save();

    req.user = user;
    req.apiKey = apiKey;
    req.permissions = apiKey.permissions;
    next();
  } catch (err) {
    res.status(500).json({ success: false, message: "API key authentication failed" });
  }
};