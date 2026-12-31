import express from "express";
import Invoice from "../models/Invoice.js";
import Order from "../models/Order.js";
import User from "../models/User.js";

const r = express.Router();

// Public order lookup from a store's "Track" button.
//   ORD-...  → a paid online (Paystack) store order
//   INV-...  → an invoice
// ?store=storeName limits the search to that store (invoice numbers repeat across businesses).
r.get("/:number", async (req, res) => {
  try {
    // Numbers copied from WhatsApp can contain look-alike dashes or spaces
    const number = String(req.params.number || "")
      .replace(/[\u2010-\u2015\u2212]/g, "-")
      .replace(/\s/g, "")
      .toUpperCase();
    let owner = null;
    if (req.query.store) {
      owner = await User.findOne({ storeName: String(req.query.store) }).select("_id businessName storeName");
      if (!owner) return res.status(404).json({ success: false, message: "Store not found" });
    }

    // Online store orders
    if (number.startsWith("ORD-")) {
      const q = { orderNumber: number, paymentMethod: "paystack", paymentStatus: "paid" };
      if (owner) q.user = owner._id;
      const order = await Order.findOne(q).select("orderNumber paystackRef status grandTotal createdAt customerName");
      if (!order) return res.status(404).json({ success: false, message: "Order not found" });
      return res.json({
        success: true,
        order: {
          type: "checkout",
          orderNumber: order.orderNumber,
          reference: order.paystackRef,
          status: order.status,
          totalAmount: order.grandTotal,
          customerName: order.customerName,
          createdAt: order.createdAt,
        },
      });
    }

    // Invoices
    const iq = { invoiceNumber: number };
    if (owner) iq.user = owner._id;
    const invoice = await Invoice.findOne(iq)
      .populate("customer", "name phone")
      .populate("user", "businessName storeName");

    if (!invoice) {
      return res.status(404).json({ success: false, message: "Order not found" });
    }

    res.json({
      success: true,
      order: {
        type: "invoice",
        invoiceNumber: invoice.invoiceNumber,
        customerName: invoice.customer?.name,
        totalAmount: invoice.totalAmount,
        amountPaid: invoice.amountPaid,
        status: invoice.status,
        createdAt: invoice.createdAt,
        delivery: invoice.delivery,
        businessName: invoice.user?.businessName,
        storeName: invoice.user?.storeName,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

export default r;