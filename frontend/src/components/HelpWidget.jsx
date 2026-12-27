import { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  HelpCircle,
  X,
  Search,
  ChevronRight,
  ArrowLeft,
  MessageCircle,
  Ticket,
  ThumbsUp,
  ThumbsDown,
  ExternalLink,
  BookOpen,
} from "lucide-react";
import { helpAPI } from "../services/api.js";
import useAuthStore from "../store/authStore.js";
import HelpBody from "./HelpBody.jsx";

// Floating Help button + panel for the dashboard:
// guides for the current page, search, categories, and WhatsApp / ticket support.

const PAGE_NAMES = {
  dashboard: "Dashboard",
  products: "Products",
  orders: "Orders",
  sales: "Quick Sales",
  invoices: "Invoices",
  recurring: "Recurring invoices",
  whatsapp: "WhatsApp",
  domain: "Custom domain",
  settings: "Settings",
  subscription: "Subscription",
  coupons: "Coupons",
  banners: "Banners",
  customers: "Customers",
  payments: "Payments",
  expenses: "Expenses",
  reports: "Reports",
  deliveries: "Deliveries",
};

const pageKeyFrom = (pathname) => {
  const part = pathname.replace(/^\/dashboard\/?/, "").split("/")[0];
  return part || "dashboard";
};

function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

function ArticleRow({ a, onOpen }) {
  return (
    <button
      onClick={() => onOpen(a.slug)}
      className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-gray-50 dark:hover:bg-gray-800/40 transition-colors"
    >
      <BookOpen size={16} className="text-primary flex-shrink-0" />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-dark dark:text-white truncate">{a.title}</p>
        {a.summary && <p className="text-xs text-dark-400 truncate">{a.summary}</p>}
      </div>
      <ChevronRight size={16} className="text-dark-300 flex-shrink-0" />
    </button>
  );
}

export default function HelpWidget() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState({ type: "home" }); // home | category | article
  const [query, setQuery] = useState("");
  const [voted, setVoted] = useState(null);
  const q = useDebounced(query.trim());

  const pageKey = pageKeyFrom(location.pathname);
  const pageName = PAGE_NAMES[pageKey] || "Trackeet";

  // Close and reset when moving to another page
  useEffect(() => {
    setOpen(false);
    setView({ type: "home" });
    setQuery("");
  }, [location.pathname]);

  const { data: pageData } = useQuery({
    queryKey: ["help-page", pageKey],
    queryFn: () => helpAPI.list({ page: pageKey }).then((r) => r.data),
    enabled: open,
    staleTime: 5 * 60 * 1000,
  });

  const { data: allData } = useQuery({
    queryKey: ["help-all"],
    queryFn: () => helpAPI.list().then((r) => r.data),
    enabled: open,
    staleTime: 5 * 60 * 1000,
  });

  const { data: searchData, isFetching: searching } = useQuery({
    queryKey: ["help-search", q],
    queryFn: () => helpAPI.list({ q }).then((r) => r.data),
    enabled: open && q.length >= 2,
    staleTime: 60 * 1000,
  });

  const { data: articleData, isLoading: articleLoading } = useQuery({
    queryKey: ["help-article", view.slug],
    queryFn: () => helpAPI.get(view.slug).then((r) => r.data.article),
    enabled: open && view.type === "article" && !!view.slug,
  });

  const { data: support } = useQuery({
    queryKey: ["help-support"],
    queryFn: () => helpAPI.support().then((r) => r.data),
    enabled: open,
    staleTime: 10 * 60 * 1000,
  });

  useEffect(() => {
    if (view.type === "article" && view.slug) {
      try {
        setVoted(localStorage.getItem(`help_vote_${view.slug}`));
      } catch {
        setVoted(null);
      }
    }
  }, [view]);

  const openArticle = (slug) => setView({ type: "article", slug });

  const vote = async (helpful) => {
    if (!view.slug || voted) return;
    const v = helpful ? "up" : "down";
    setVoted(v);
    try {
      localStorage.setItem(`help_vote_${view.slug}`, v);
    } catch {}
    helpAPI.feedback(view.slug, helpful).catch(() => {});
  };

  const topic = view.type === "article" && articleData ? articleData.title : `the ${pageName} page`;
  const store = user?.storeName || user?.businessName || "";
  const waLink = support?.whatsapp
    ? `https://wa.me/${support.whatsapp}?text=${encodeURIComponent(
        `Hi Trackeet 👋 I need help with: ${topic}.${store ? `\nMy store: ${store}` : ""}`,
      )}`
    : null;

  const categories = allData?.categories || [];
  const allArticles = allData?.articles || [];
  const pageArticles = pageData?.articles || [];
  const searchResults = searchData?.articles || [];

  const ContactBlock = (
    <div className="p-4 space-y-2 border-t border-dark-100 dark:border-gray-700">
      <p className="text-xs font-bold text-dark-400 uppercase tracking-wide">Still need help?</p>
      {waLink && (
        <a
          href={waLink}
          target="_blank"
          rel="noreferrer"
          className="flex items-center justify-center gap-2 w-full bg-[#25D366] hover:bg-[#1ebe5b] text-white py-3 rounded-xl font-bold text-sm transition-colors"
        >
          <MessageCircle size={16} /> Chat with us on WhatsApp
        </a>
      )}
      <button
        onClick={() => {
          setOpen(false);
          navigate("/dashboard/tickets");
        }}
        className="flex items-center justify-center gap-2 w-full border border-dark-200 dark:border-gray-700 text-dark dark:text-white py-3 rounded-xl font-semibold text-sm hover:bg-gray-50 dark:hover:bg-gray-800/40 transition-colors"
      >
        <Ticket size={16} /> Open a support ticket
      </button>
    </div>
  );

  return (
    <>
      {/* Floating button */}
      {!open && (
        <button
          onClick={() => setOpen(true)}
          aria-label="Help"
          className="fixed right-4 bottom-40 lg:bottom-20 z-30 w-12 h-12 rounded-full bg-white dark:bg-surface text-primary shadow-lg border border-dark-100 dark:border-gray-700 flex items-center justify-center hover:scale-105 transition-transform"
        >
          <HelpCircle size={24} />
        </button>
      )}

      {open && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={() => setOpen(false)}>
          <div
            className="bg-white dark:bg-surface w-full sm:max-w-md h-full flex flex-col shadow-2xl animate-fade-in"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="bg-gradient-to-br from-primary to-purple-700 text-white px-5 pt-5 pb-6">
              <div className="flex items-center justify-between mb-3">
                {view.type !== "home" ? (
                  <button
                    onClick={() => setView({ type: "home" })}
                    className="flex items-center gap-1.5 h-8 pl-2.5 pr-3.5 rounded-full bg-white/15 hover:bg-white/25 text-sm font-semibold text-white transition-colors"
                  >
                    <ArrowLeft size={15} /> Back
                  </button>
                ) : (
                  <span className="text-sm font-semibold text-white/90">Help & Support</span>
                )}
                <button
                  onClick={() => setOpen(false)}
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center"
                >
                  <X size={16} />
                </button>
              </div>
              {view.type === "home" && (
                <>
                  <h2 className="text-xl font-black mb-3">How can we help?</h2>
                  <div className="relative">
                    <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-dark-400" />
                    <input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Search guides, e.g. variants, Paystack..."
                      className="w-full pl-9 pr-3 py-3 rounded-xl text-sm text-dark bg-white outline-none"
                    />
                  </div>
                </>
              )}
            </div>

            <div className="flex-1 overflow-y-auto">
              {/* Article view */}
              {view.type === "article" && (
                <div>
                  {articleLoading || !articleData ? (
                    <p className="p-6 text-sm text-dark-400 text-center">Loading guide...</p>
                  ) : (
                    <div className="p-5 space-y-4">
                      <h3 className="text-lg font-black text-dark dark:text-white">{articleData.title}</h3>
                      <HelpBody text={articleData.body} />
                      {articleData.link && (
                        <button
                          onClick={() => {
                            setOpen(false);
                            navigate(articleData.link);
                          }}
                          className="flex items-center justify-center gap-2 w-full btn btn-secondary"
                        >
                          <ExternalLink size={15} /> Take me there
                        </button>
                      )}
                      <div className="flex items-center justify-between bg-gray-50 dark:bg-dark rounded-xl px-4 py-3">
                        <p className="text-sm text-dark dark:text-white">
                          {voted ? "Thanks for your feedback!" : "Was this helpful?"}
                        </p>
                        {!voted && (
                          <div className="flex gap-2">
                            <button
                              onClick={() => vote(true)}
                              className="w-9 h-9 rounded-lg bg-white dark:bg-surface border border-dark-100 dark:border-gray-700 flex items-center justify-center hover:text-success"
                            >
                              <ThumbsUp size={15} />
                            </button>
                            <button
                              onClick={() => vote(false)}
                              className="w-9 h-9 rounded-lg bg-white dark:bg-surface border border-dark-100 dark:border-gray-700 flex items-center justify-center hover:text-danger"
                            >
                              <ThumbsDown size={15} />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Category view */}
              {view.type === "category" && (
                <div>
                  <p className="px-4 pt-4 pb-2 text-sm font-bold text-dark dark:text-white">{view.label}</p>
                  {allArticles
                    .filter((a) => a.category === view.key)
                    .map((a) => (
                      <ArticleRow key={a.slug} a={a} onOpen={openArticle} />
                    ))}
                </div>
              )}

              {/* Home */}
              {view.type === "home" && (
                <div>
                  {q.length >= 2 ? (
                    <div>
                      <p className="px-4 pt-4 pb-2 text-xs font-bold text-dark-400 uppercase tracking-wide">
                        {searching ? "Searching..." : `${searchResults.length} result${searchResults.length === 1 ? "" : "s"}`}
                      </p>
                      {searchResults.map((a) => (
                        <ArticleRow key={a.slug} a={a} onOpen={openArticle} />
                      ))}
                      {!searching && searchResults.length === 0 && (
                        <p className="px-4 py-3 text-sm text-dark-400">
                          No guides found. Chat with us below and we'll help.
                        </p>
                      )}
                    </div>
                  ) : (
                    <>
                      {pageArticles.length > 0 && (
                        <div className="pt-2">
                          <p className="px-4 pt-3 pb-1 text-xs font-bold text-dark-400 uppercase tracking-wide">
                            Help with {pageName}
                          </p>
                          {pageArticles.map((a) => (
                            <ArticleRow key={a.slug} a={a} onOpen={openArticle} />
                          ))}
                        </div>
                      )}
                      <div className="pt-2 pb-2">
                        <p className="px-4 pt-3 pb-1 text-xs font-bold text-dark-400 uppercase tracking-wide">
                          Browse by topic
                        </p>
                        {categories.map((c) => {
                          const count = allArticles.filter((a) => a.category === c.key).length;
                          if (!count) return null;
                          return (
                            <button
                              key={c.key}
                              onClick={() => setView({ type: "category", key: c.key, label: c.label })}
                              className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-gray-50 dark:hover:bg-gray-800/40"
                            >
                              <span className="text-sm font-semibold text-dark dark:text-white">{c.label}</span>
                              <span className="flex items-center gap-1 text-xs text-dark-400">
                                {count} <ChevronRight size={14} />
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

            {ContactBlock}
          </div>
        </div>
      )}
    </>
  );
}