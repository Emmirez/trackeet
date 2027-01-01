import Invoice from "../models/Invoice.js";
import { triggerWebhook } from "./webhookService.js";

export const markOverdue = async (filter = {}) => {
  const open = { $in: ["pending", "partial"] };
  const due = await Invoice.find({ ...filter, status: open, dueDate: { $lt: new Date() } })
    .select("_id")
    .limit(200);
  for (const { _id } of due) {
    const invoice = await Invoice.findOneAndUpdate(
      { _id, status: open },
      { $set: { status: "overdue" } },
      { new: true },
    ).populate("customer", "name phone email");
    if (invoice) triggerWebhook({ userId: invoice.user, event: "invoice.overdue", data: invoice });
  }
};