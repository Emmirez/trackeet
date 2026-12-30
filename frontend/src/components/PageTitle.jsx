import { useLocation } from "react-router-dom";
import {
  LayoutDashboard, FileText, CreditCard, Users, MessageSquare, BarChart3,
  Settings, Bell, Crown, Receipt, Ticket, UserCog, Activity, Key, Webhook,
  RefreshCw, ShoppingBag, Store, Star, Megaphone, Truck, Mail, Gift, Tag,
  Package, Globe,
} from "lucide-react";

const ICONS = {
  "": LayoutDashboard,
  invoices: FileText,
  "invoice-templates": FileText,
  payments: CreditCard,
  expenses: Receipt,
  sales: ShoppingBag,
  recurring: RefreshCw,
  customers: Users,
  whatsapp: MessageSquare,
  deliveries: Truck,
  products: Store,
  orders: Package,
  reviews: Star,
  banners: Megaphone,
  newsletter: Mail,
  coupons: Tag,
  domain: Globe,
  reports: BarChart3,
  activity: Activity,
  referral: Gift,
  settings: Settings,
  team: UserCog,
  "api-keys": Key,
  webhooks: Webhook,
  tickets: Ticket,
  notifications: Bell,
  subscription: Crown,
};

export default function PageTitle({ children }) {
  const [root, section = ""] = useLocation().pathname.split("/").filter(Boolean);
  const Icon = root === "dashboard" ? ICONS[section] : null;

  return (
    <h1 className="page-title flex items-center gap-2">
      {Icon && (
        <span className="w-9 h-9 rounded-xl bg-primary-light dark:bg-primary/10 text-primary flex items-center justify-center flex-shrink-0">
          <Icon size={18} />
        </span>
      )}
      <span>{children}</span>
    </h1>
  );
}