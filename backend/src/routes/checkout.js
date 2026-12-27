import express from "express";
import { protect } from "../middleware/auth.js";
import {
  getCheckoutSettings,
  updateCheckoutSettings,
  getBanks,
  resolveBankAccount,
  savePayoutAccount,
  getCheckoutOptions,
  initializeCheckout,
  verifyCheckout,
  resumeCheckout,
  getStoreOrders,
  updateStoreOrderStatus,
} from "../controllers/checkoutController.js";

const r = express.Router();

// Public (storefront customers)
r.get("/store/:storeName/options", getCheckoutOptions);
r.post("/store/:storeName/initialize", initializeCheckout);
r.get("/verify/:reference", verifyCheckout);
r.post("/resume/:reference", resumeCheckout);

// Store owner
r.use(protect);
r.get("/settings", getCheckoutSettings);
r.put("/settings", updateCheckoutSettings);
r.get("/banks", getBanks);
r.post("/resolve-account", resolveBankAccount);
r.post("/payout", savePayoutAccount);
r.get("/orders", getStoreOrders);
r.patch("/orders/:id/status", updateStoreOrderStatus);

export default r;