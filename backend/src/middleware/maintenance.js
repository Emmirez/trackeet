import PlatformSettings from "../models/PlatformSettings.js";

export const maintenanceCheck = async (req, res, next) => {
  // Skip for admin routes and auth routes
  const path = req.path;
  if (
    !(path.startsWith("/api/") || path.startsWith("/v1")) || // link previews
    path === "/api/health" ||
    path.includes("/admin") ||
    (path.startsWith("/api/auth/") && path !== "/api/auth/register") ||
    path.endsWith("/webhook") || // Paystack must still get through
    path.startsWith("/api/checkout/verify/") // people who already paid
  )
    return next();

  try {
    const settings = await PlatformSettings.findOne();
    if (settings?.maintenanceMode) {
      return res.status(503).json({
        success: false,
        message: "Platform is under maintenance. Please check back later.",
        maintenance: true,
      });
    }
  } catch {}

  next();
};
