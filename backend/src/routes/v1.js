import express from "express";
import { apiKeyAuth } from "../middleware/apiKeyAuth.js";
import { createInvoice } from "../controllers/invoiceController.js";
import Invoice from "../models/Invoice.js";
import Customer from "../models/Customer.js";
import Payment from "../models/Payment.js";
import { asyncHandler } from "../utils/appError.js";
import rateLimit from "express-rate-limit";
import Order from "../models/Order.js";
import Sale from "../models/Sale.js";

const r = express.Router();
r.use(apiKeyAuth);
r.use(
  rateLimit({
    windowMs: 60 * 1000,
    limit: 60,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => String(req.user._id),
    message: { success: false, message: "Too many requests. Try again in a minute." },
  }),
);

const allow = (permission) => (req, res, next) =>
  req.permissions.includes(permission)
    ? next()
    : res.status(403).json({ success: false, message: `This key has no ${permission} permission` });

// ?page=1&limit=50 (max 100), only the key owner's records
const list = (Model, name) =>
  asyncHandler(async (req, res) => {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 50));
    const query = { user: req.user._id };
    const [rows, total] = await Promise.all([
      Model.find(query).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
      Model.countDocuments(query),
    ]);
    res.json({ success: true, [name]: rows, total, page });
  });

r.get("/invoices", allow("invoices"), list(Invoice, "invoices"));
r.post("/invoices", allow("invoices"), createInvoice);
r.get("/customers", allow("customers"), list(Customer, "customers"));
r.get("/payments", allow("payments"), list(Payment, "payments"));
// Invoice summary. Optional: ?from=2026-01-01&to=2026-12-31
r.get(
  "/reports/summary",
  allow("reports"),
  asyncHandler(async (req, res) => {
    const match = { user: req.user._id, status: { $nin: ["draft", "refunded"] } };
    const from = new Date(req.query.from ? `${req.query.from}T00:00:00+01:00` : NaN);
    const to = new Date(req.query.to ? `${req.query.to}T23:59:59.999+01:00` : NaN);
    if (!isNaN(from)) match.createdAt = { $gte: from };
    if (!isNaN(to)) match.createdAt = { ...match.createdAt, $lte: to };

    const rows = await Invoice.aggregate([
      { $match: match },
      {
        $group: {
          _id: "$status",
          count: { $sum: 1 },
          invoiced: { $sum: "$totalAmount" },
          collected: { $sum: "$amountPaid" },
          outstanding: { $sum: "$balance" },
        },
      },
    ]);

    const summary = { invoices: 0, invoiced: 0, collected: 0, outstanding: 0, byStatus: {} };
    for (const row of rows) {
      summary.invoices += row.count;
      summary.invoiced += row.invoiced;
      summary.collected += row.collected;
      summary.outstanding += row.outstanding;
      summary.byStatus[row._id] = row.count;
    }

    const paid = { user: req.user._id, paymentStatus: "paid", status: { $ne: "cancelled" } };
    if (match.createdAt) paid.paymentDate = match.createdAt;
    const [store] = await Order.aggregate([
      { $match: paid },
      { $group: { _id: null, count: { $sum: 1 }, customerPaid: { $sum: "$grandTotal" }, youReceived: { $sum: "$vendorAmount" } } },
      { $project: { _id: 0 } },
    ]);
    summary.storeOrders = store || { count: 0, customerPaid: 0, youReceived: 0 };

     // Sales. Those created from an invoice are already in the invoice totals
    const saleMatch = { user: req.user._id, status: { $ne: "refunded" }, invoice: null };
    if (match.createdAt) saleMatch.createdAt = match.createdAt;
    const [sales] = await Sale.aggregate([
      { $match: saleMatch },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          total: { $sum: "$totalAmount" },
          collected: { $sum: "$amountPaid" },
          outstanding: { $sum: "$balance" },
        },
      },
      { $project: { _id: 0 } },
    ]);
    summary.sales = sales || { count: 0, total: 0, collected: 0, outstanding: 0 };   
    res.json({ success: true, summary });
  }),
);

export default r;