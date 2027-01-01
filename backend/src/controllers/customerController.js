import Customer from "../models/Customer.js";
import Invoice from "../models/Invoice.js";
import { asyncHandler, AppError } from "../utils/appError.js";
import { logActivity } from "../utils/activityLogger.js";
import { triggerWebhook } from "../services/webhookService.js";

const customerLimit = async (plan = "free") => {
  if (plan === "starter") return 100;
  if (plan === "business") return 1000;
  if (plan === "enterprise") return Infinity;
  const PlatformSettings = (await import("../models/PlatformSettings.js")).default;
  return (await PlatformSettings.findOne())?.freeCustomerLimit ?? 10;
};

// Fields a request must never set
const clean = ({ user, _id, totalInvoices, totalSpent, outstandingBalance, ...rest }) => rest;

const notify = async (userId, event, list) => {
  for (const data of list) await triggerWebhook({ userId, event, data });
};

export const getCustomers = asyncHandler(async (req, res) => {
  const { search } = req.query;
  const query = { user: req.user._id };
  if (search) {
    const safe = String(search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    query.$or = [{ name: { $regex: safe, $options: "i" } }, { phone: { $regex: safe } }];
  }
  const customers = await Customer.find(query).sort({ createdAt: -1 });
  res.json({ success: true, customers });
});

export const getCustomer = asyncHandler(async (req, res) => {
  const customer = await Customer.findOne({
    _id: req.params.id,
    user: req.user._id,
  });
  if (!customer) throw new AppError("Customer not found", 404);
  const invoices = await Invoice.find({
    customer: customer._id,
    user: req.user._id,
  })
    .sort({ createdAt: -1 })
    .limit(20);
  res.json({ success: true, customer, invoices });
});

export const createCustomer = asyncHandler(async (req, res) => {
  const plan = req.user.plan || "free";
  const limit = await customerLimit(plan);
  if (limit !== Infinity) {
    const customerCount = await Customer.countDocuments({ user: req.user._id });
    if (customerCount >= limit) {
      throw new AppError(
        `You've reached the ${limit} customer limit on the ${plan} plan. Upgrade to add more customers.`,
        403,
      );
    }
  }

  const customer = await Customer.create({ ...clean(req.body), user: req.user._id });

  await logActivity({
    userId: req.user._id,
    action: "Added customer",
    entity: "customer",
    entityId: customer._id,
    details: `${customer.name} — ${customer.phone}`,
    ip: req.ip,
    userName: `${req.user.firstName} ${req.user.lastName}`,
  });
  notify(req.user._id, "customer.created", [customer]);
  res.status(201).json({ success: true, customer });
});

export const updateCustomer = asyncHandler(async (req, res) => {
  const customer = await Customer.findOneAndUpdate(
    { _id: req.params.id, user: req.user._id },
    clean(req.body),
    { new: true, runValidators: true },
  );
  if (!customer) throw new AppError("Customer not found", 404);
  res.json({ success: true, customer });
});

export const deleteCustomer = asyncHandler(async (req, res) => {
  const customer = await Customer.findOneAndDelete({
    _id: req.params.id,
    user: req.user._id,
  });

  if (!customer) throw new AppError("Customer not found", 404);
  await logActivity({
    userId: req.user._id,
    action: "Deleted customer",
    entity: "customer",
    entityId: customer._id,
    details: customer.name,
    ip: req.ip,
    userName: `${req.user.firstName} ${req.user.lastName}`,
  });
  notify(req.user._id, "customer.deleted", [customer]);
  res.json({ success: true, message: "Customer deleted" });
});

export const importCustomers = asyncHandler(async (req, res) => {
  const { customers } = req.body;
  if (!customers?.length) throw new AppError("No customers provided", 400);

  // Plan limit check
  const plan = req.user.plan || "free";
  const limit = await customerLimit(plan);
  const room = limit - (await Customer.countDocuments({ user: req.user._id }));
  if (room <= 0) throw new AppError(`You've reached the ${limit} customer limit on the ${plan} plan.`, 403);
  const created = [];

  const results = { imported: 0, skipped: 0, errors: [] };

  for (const row of customers) {
    try {
      const name = row.name?.trim();
      const phone = row.phone?.toString().trim();
      const email = row.email?.trim() || "";

      if (!name || !phone) {
        results.skipped++;
        results.errors.push(
          `Skipped: missing name or phone — ${name || "unknown"}`,
        );
        continue;
      }

      // Skip if phone already exists
      const existing = await Customer.findOne({ user: req.user._id, phone });
      if (existing) {
        results.skipped++;
        results.errors.push(`Skipped: ${name} — phone already exists`);
        continue;
      }

      if (results.imported >= room) {
        results.skipped++;
        results.errors.push(`Skipped: ${name} — plan limit reached`);
        continue;
      }      

      const added = await Customer.create({      
        user: req.user._id,
        name,
        phone,
        email,
        businessName: row.businessName?.trim() || "",
      });
    created.push(added);
      results.imported++;
    } catch (err) {
      results.skipped++;
      results.errors.push(`Failed: ${row.name || "unknown"} — ${err.message}`);
    }
  }
notify(req.user._id, "customer.created", created);
  res.json({ success: true, ...results });
});


// Delete many customers at once (only the owner's own)
export const deleteManyCustomers = asyncHandler(async (req, res) => {
  const ids = Array.isArray(req.body.ids)
    ? [...new Set(req.body.ids.map(String))].filter((id) => /^[a-f\d]{24}$/i.test(id))
    : [];
  if (!ids.length) throw new AppError("Select at least one customer", 400);
  if (ids.length > 1000) throw new AppError("You can delete up to 1,000 customers at a time", 400);

  const removed = await Customer.find({ _id: { $in: ids }, user: req.user._id });

  const { deletedCount } = await Customer.deleteMany({ _id: { $in: ids }, user: req.user._id });

  await logActivity({
    userId: req.user._id,
    action: "Deleted customers",
    entity: "customer",
    details: `${deletedCount} customers`,
    ip: req.ip,
    userName: `${req.user.firstName} ${req.user.lastName}`,
  });
  notify(req.user._id, "customer.deleted", removed);
  res.json({ success: true, deleted: deletedCount });
});
