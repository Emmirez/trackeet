const STAFF = ["invoices", "payments", "sales", "customers", "deliveries", "products", "orders"];
const MANAGER = [...STAFF, "expenses", "recurring", "reports", "activity", "reviews", "banners", "newsletter", "coupons"];
const PERSONAL = ["notifications", "tickets"];

export const canOpen = (user, path) => {
  if (!user?.teamRole) return true; // owners see everything
  const page = path.split("/")[2] || "";
  if (!page) return user.teamRole === "manager";
  const allowed = user.teamRole === "manager" ? MANAGER : STAFF;
  return allowed.includes(page) || PERSONAL.includes(page);
};