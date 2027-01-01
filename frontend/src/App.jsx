import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import { useEffect, useState, lazy, Suspense } from "react";
import useAuthStore from "./store/authStore.js";
import useThemeStore from "./store/themeStore.js";
import api from "./services/api.js";

import { getCustomDomainStore, toStorePath } from "./components/CustomDomainGate.jsx";
import { initSocket } from "./services/socket.js";
import MaintenancePage from "./components/MaintenancePage.jsx";
import InstallAppBanner from "./components/InstallAppBanner.jsx";
import CookieConsent from "./components/CookieConsent.jsx";
import PageLoader from "./components/PageLoader.jsx";

// ── Loaded straight away: what most visitors open first ──
import LandingPage from "./pages/landing/LandingPage.jsx";
import StorefrontPage from "./pages/store/StorefrontPage.jsx";
import ProductStorePage from "./pages/store/ProductStorePage.jsx";
import OrderStatusPage from "./pages/store/OrderStatusPage.jsx";
import ErrorPage from "./pages/ErrorPage.jsx";


// ── Loaded only when opened ──
// If a new version was deployed while someone had the site open, their old page files
// no longer exist; reload once to get the new ones instead of showing an error.
const lazyPage = (load) =>
  lazy(() =>
    load().catch((err) => {
      const key = "trackeet_chunk_reload";
      const last = Number(sessionStorage.getItem(key) || 0);
      if (Date.now() - last > 10000) {
        sessionStorage.setItem(key, String(Date.now()));
        window.location.reload();
        return new Promise(() => {});
      }
      throw err;
    }),
  );

const DashboardLayout = lazyPage(() => import("./layouts/DashboardLayout.jsx"));
const AdminLayout = lazyPage(() => import("./layouts/AdminLayout.jsx"));

const LoginPage = lazyPage(() => import("./pages/auth/LoginPage.jsx"));
const RegisterPage = lazyPage(() => import("./pages/auth/RegisterPage.jsx"));
const ForgotPasswordPage = lazyPage(() => import("./pages/auth/ForgotPasswordPage.jsx"));
const ResetPasswordPage = lazyPage(() => import("./pages/auth/ResetPasswordPage.jsx"));
const VerifyEmailPage = lazyPage(() => import("./pages/auth/VerifyEmailPage.jsx"));
const AcceptInvitePage = lazyPage(() => import("./pages/auth/AcceptInvitePage.jsx"));

const FeaturesPage = lazyPage(() => import("./pages/landing/FeaturesPage.jsx"));
const PricingPage = lazyPage(() => import("./pages/landing/PricingPage.jsx"));
const HowItWorksPage = lazyPage(() => import("./pages/landing/HowItWorksPage.jsx"));
const FAQPage = lazyPage(() => import("./pages/landing/FAQPage.jsx"));
const AboutPage = lazyPage(() => import("./pages/landing/AboutPage.jsx"));
const ContactPage = lazyPage(() => import("./pages/landing/Contact.jsx"));
const HelpCenterPage = lazyPage(() => import("./pages/landing/HelpCenterPage.jsx"));
const PrivacyPolicyPage = lazyPage(() => import("./pages/landing/PrivacyPolicyPage.jsx"));
const TermsOfServicePage = lazyPage(() => import("./pages/landing/TermsOfServicePage.jsx"));
const CareersPage = lazyPage(() => import("./pages/landing/CareersPage.jsx"));
const BlogPage = lazyPage(() => import("./pages/landing/BlogPage.jsx"));
const ChangelogPage = lazyPage(() => import("./pages/landing/ChangelogPage.jsx"));
const RoadmapPage = lazyPage(() => import("./pages/landing/RoadmapPage.jsx"));
const SLAPage = lazyPage(() => import("./pages/landing/SLAPage.jsx"));
const UnsubscribePage = lazyPage(() => import("./pages/newsletter/UnsubscribePage.jsx"));

const DashboardHome = lazyPage(() => import("./pages/dashboard/DashboardHome.jsx"));
const InvoicesPage = lazyPage(() => import("./pages/invoices/InvoicesPage.jsx"));
const CreateInvoicePage = lazyPage(() => import("./pages/invoices/CreateInvoicePage.jsx"));
const InvoiceDetailPage = lazyPage(() => import("./pages/invoices/InvoiceDetailPage.jsx"));
const PaymentsPage = lazyPage(() => import("./pages/payments/PaymentsPage.jsx"));
const CustomersPage = lazyPage(() => import("./pages/customers/CustomersPage.jsx"));
const CustomerDetailPage = lazyPage(() => import("./pages/customers/CustomerDetailPage.jsx"));
const WhatsAppPage = lazyPage(() => import("./pages/whatsapp/WhatsAppPage.jsx"));
const ReportsPage = lazyPage(() => import("./pages/reports/ReportsPage.jsx"));
const SettingsPage = lazyPage(() => import("./pages/settings/SettingsPage.jsx"));
const DomainPage = lazyPage(() => import("./pages/settings/DomainPage.jsx"));
const SubscriptionPage = lazyPage(() => import("./pages/settings/SubscriptionPage.jsx"));
const NotificationsPage = lazyPage(() => import("./pages/notifications/NotificationsPage.jsx"));
const TicketsPage = lazyPage(() => import("./pages/tickets/TicketsPage.jsx"));
const TeamPage = lazyPage(() => import("./pages/settings/TeamPage.jsx"));
const ActivityPage = lazyPage(() => import("./pages/activity/ActivityPage.jsx"));
const ApiKeysPage = lazyPage(() => import("./pages/settings/ApiKeysPage.jsx"));
const WebhooksPage = lazyPage(() => import("./pages/settings/WebhooksPage.jsx"));
const InvoiceTemplatesPage = lazyPage(() => import("./pages/settings/InvoiceTemplatesPage.jsx"));
const RecurringPage = lazyPage(() => import("./pages/recurring/RecurringPage.jsx"));
const ExpensesPage = lazyPage(() => import("./pages/expenses/ExpensesPage.jsx"));
const SalesPage = lazyPage(() => import("./pages/sales/SalesPage.jsx"));
const ProductsPage = lazyPage(() => import("./pages/products/ProductsPage.jsx"));
const ReviewsPage = lazyPage(() => import("./pages/reviews/ReviewsPage.jsx"));
const StoreOrdersPage = lazyPage(() => import("./pages/orders/StoreOrdersPage.jsx"));
const BannersPage = lazyPage(() => import("./pages/banners/BannersPage.jsx"));
const DeliveriesPage = lazyPage(() => import("./pages/deliveries/DeliveriesPage.jsx"));
const NewsletterPage = lazyPage(() => import("./pages/newsletter/NewsletterPage.jsx"));
const ReferralPage = lazyPage(() => import("./pages/referral/ReferralPage.jsx"));
const StoreCouponsPage = lazyPage(() => import("./pages/coupons/StoreCouponsPage.jsx"));

const AdminDashboard = lazyPage(() => import("./pages/admin/AdminDashboard.jsx"));
const AdminUsers = lazyPage(() => import("./pages/admin/AdminUsers.jsx"));
const AdminSubscriptions = lazyPage(() => import("./pages/admin/AdminSubscriptions.jsx"));
const AdminTickets = lazyPage(() => import("./pages/admin/AdminTickets.jsx"));
const AdminSettingsPage = lazyPage(() => import("./pages/admin/AdminSettingsPage.jsx"));
const AdminNotificationsPage = lazyPage(() => import("./pages/admin/AdminNotificationsPage.jsx"));
const AdminUserDetail = lazyPage(() => import("./pages/admin/AdminUserDetailPage.jsx"));
const AdminBroadcastPage = lazyPage(() => import("./pages/admin/AdminBroadcastPage.jsx"));
const AdminBannersPage = lazyPage(() => import("./pages/admin/AdminBannersPage.jsx"));
const AdminAuditLogsPage = lazyPage(() => import("./pages/admin/AdminAuditLogsPage.jsx"));
const AdminPaymentsPage = lazyPage(() => import("./pages/admin/AdminPaymentsPage.jsx"));
const AdminRevenueAnalyticsPage = lazyPage(() => import("./pages/admin/AdminRevenueAnalyticsPage.jsx"));
const AdminPromoCodesPage = lazyPage(() => import("./pages/admin/AdminPromoCodesPage.jsx"));
const AdminFeedbackPage = lazyPage(() => import("./pages/admin/AdminFeedbackPage.jsx"));
const AdminSystemHealthPage = lazyPage(() => import("./pages/admin/AdminSystemHealthPage.jsx"));
const AdminChangelogPage = lazyPage(() => import("./pages/admin/AdminChangelogPage.jsx"));
const AdminHelpPage = lazyPage(() => import("./pages/admin/AdminHelpPage.jsx"));

const Guard = ({ children, roles }) => {
  const { user, token } = useAuthStore();
  if (!token || !user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role))
    return <Navigate to="/dashboard" replace />;
  return children;
};

const Public = ({ children }) => {
  const { token, user } = useAuthStore();
  if (token && user) {
    if (user.role === "admin" || user.role === "superadmin") {
      return <Navigate to="/admin" replace />;
    }
    return <Navigate to="/dashboard" replace />;
  }
  return children;
};

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname]);
  return null;
}

export default function App() {
  const location = useLocation();
  // On a store's own domain, read clean links (/product/1) as store links (/store/name/product/1)
  const routesLocation = getCustomDomainStore()
    ? toStorePath(location.pathname) + location.search + location.hash
    : location;
  const { isDark, init } = useThemeStore();
  const { initAuth, user } = useAuthStore();
  const [maintenance, setMaintenance] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    initAuth();
  }, []);

  useEffect(() => {
    init(isDark);
  }, []);

  useEffect(() => {
    if (user?._id) initSocket();
  }, [user?._id]);

  useEffect(() => {
    const check = () =>
      api
        .get("/admin/platform-settings/public")
        .then((res) => setMaintenance(res.data.maintenance || false))
        .catch(() => {})
        .finally(() => setChecking(false));

    check();
    const timer = setInterval(check, 15000);
    window.addEventListener("focus", check);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", check);
    };
  }, []);

  const isAdmin = user?.role === "admin" || user?.role === "superadmin";

  // Show nothing while checking maintenance status
  if (checking) return null;

  // Show maintenance page for non-admins
  const openPages = [
    "/", "/features", "/pricing", "/how-it-works", "/faq", "/about",
    "/contact", "/privacy", "/terms", "/login",
  ];
  const isOpen = !getCustomDomainStore() && openPages.includes(location.pathname);

  if (maintenance && !isAdmin && !isOpen) return <MaintenancePage />;

  return (
    <div className="overflow-x-hidden max-w-full">
      <ScrollToTop />
      <InstallAppBanner />
      <CookieConsent />
      <Suspense fallback={<PageLoader />}>
        <Routes location={routesLocation}>
          <Route path="/" element={<LandingPage />} />
          <Route path="/features" element={<FeaturesPage />} />
          <Route path="/pricing" element={<PricingPage />} />
          <Route path="/how-it-works" element={<HowItWorksPage />} />
          <Route path="/faq" element={<FAQPage />} />

          <Route path="/about" element={<AboutPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/help" element={<HelpCenterPage />} />
          <Route path="/privacy" element={<PrivacyPolicyPage />} />
          <Route path="/terms" element={<TermsOfServicePage />} />
          <Route path="/careers" element={<CareersPage />} />
          <Route path="/unsubscribe/:token" element={<UnsubscribePage />} />
          <Route
            path="/login"
            element={
              <Public>
                <LoginPage />
              </Public>
            }
          />
          <Route
            path="/register"
            element={
              <Public>
                <RegisterPage />
              </Public>
            }
          />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/blog" element={<BlogPage />} />
          <Route path="/changelog" element={<ChangelogPage />} />
          <Route path="/roadmap" element={<RoadmapPage />} />
          <Route path="/team/accept" element={<AcceptInvitePage />} />
          <Route path="/sla" element={<SLAPage />} />
          <Route path="/reset-password/:token" element={<ResetPasswordPage />} />
          <Route path="/store/:storeName" element={<StorefrontPage />} />
          <Route
            path="/store/:storeName/product/:productId"
            element={<ProductStorePage />}
          />
          <Route path="/store/:storeName/order/:reference" element={<OrderStatusPage />} />
          {/* Protected Routes */}

          <Route
            path="/dashboard"
            element={
              <Guard>
                <DashboardLayout />
              </Guard>
            }
          >
            <Route index element={<DashboardHome />} />
            <Route path="invoices" element={<InvoicesPage />} />
            <Route path="orders" element={<StoreOrdersPage />} />
            <Route path="invoices/new" element={<CreateInvoicePage />} />
            <Route path="invoices/:id/edit" element={<CreateInvoicePage />} />
            <Route path="invoices/:id" element={<InvoiceDetailPage />} />
            <Route path="payments" element={<PaymentsPage />} />
            <Route path="customers" element={<CustomersPage />} />
            <Route path="customers/:id" element={<CustomerDetailPage />} />
            <Route path="whatsapp" element={<WhatsAppPage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="domain" element={<DomainPage />} />
            <Route path="subscription" element={<SubscriptionPage />} />
            <Route path="notifications" element={<NotificationsPage />} />
            <Route path="tickets" element={<TicketsPage />} />
            <Route path="team" element={<TeamPage />} />
            <Route path="activity" element={<ActivityPage />} />
            <Route path="api-keys" element={<ApiKeysPage />} />
            <Route path="webhooks" element={<WebhooksPage />} />
            <Route path="invoice-templates" element={<InvoiceTemplatesPage />} />
            <Route path="recurring" element={<RecurringPage />} />
            <Route path="expenses" element={<ExpensesPage />} />
            <Route path="sales" element={<SalesPage />} />
            <Route path="products" element={<ProductsPage />} />
            <Route path="reviews" element={<ReviewsPage />} />
            <Route path="banners" element={<BannersPage />} />

            <Route path="newsletter" element={<NewsletterPage />} />
            <Route path="deliveries" element={<DeliveriesPage />} />
            <Route path="referral" element={<ReferralPage />} />
            <Route path="coupons" element={<StoreCouponsPage />} />
          </Route>

          <Route
            path="/admin"
            element={
              <Guard roles={["admin", "superadmin"]}>
                <AdminLayout />
              </Guard>
            }
          >
            <Route index element={<AdminDashboard />} />
            <Route path="users" element={<AdminUsers />} />
            <Route path="subscriptions" element={<AdminSubscriptions />} />
            <Route path="tickets" element={<AdminTickets />} />
            <Route path="settings" element={<AdminSettingsPage />} />
            <Route path="notifications" element={<AdminNotificationsPage />} />
            <Route path="broadcast" element={<AdminBroadcastPage />} />
            <Route path="/admin/users/:id" element={<AdminUserDetail />} />

            <Route path="banners" element={<AdminBannersPage />} />

            <Route path="promo-codes" element={<AdminPromoCodesPage />} />
            <Route path="revenue" element={<AdminRevenueAnalyticsPage />} />
            <Route path="payments" element={<AdminPaymentsPage />} />
            <Route path="audit-logs" element={<AdminAuditLogsPage />} />
            <Route path="feedback" element={<AdminFeedbackPage />} />
            <Route path="system-health" element={<AdminSystemHealthPage />} />
            <Route path="changelog" element={<AdminChangelogPage />} />
            <Route path="help" element={<AdminHelpPage />} />
          </Route>

          <Route path="*" element={<ErrorPage />} />
        </Routes>
      </Suspense>
    </div>
  );
}