import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, ChevronDown, BookOpen } from "lucide-react";
import { helpAPI } from "../../services/api.js";
import HelpBody from "../../components/HelpBody.jsx";

// Step-by-step guides on the public Help Center page (same guides as the dashboard Help panel)
export default function PublicHelpGuides() {
  const [query, setQuery] = useState("");
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [openSlug, setOpenSlug] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => setQ(query.trim()), 300);
    return () => clearTimeout(t);
  }, [query]);

  const { data, isLoading } = useQuery({
    queryKey: ["public-help", q, category],
    queryFn: () =>
      helpAPI
        .list({ ...(q.length >= 2 ? { q } : {}), ...(category ? { category } : {}) })
        .then((r) => r.data),
    staleTime: 5 * 60 * 1000,
  });

  const { data: article } = useQuery({
    queryKey: ["help-article", openSlug],
    queryFn: () => helpAPI.get(openSlug).then((r) => r.data.article),
    enabled: !!openSlug,
  });

  const articles = data?.articles || [];
  const categories = data?.categories || [];

  return (
    <section className="py-16 bg-white dark:bg-dark">
      <div className="max-w-3xl mx-auto px-4">
        <div className="text-center mb-8">
          <h2 className="text-2xl md:text-3xl font-black text-dark dark:text-white">Step-by-step guides</h2>
          <p className="text-dark-400 mt-2">Learn how to use every part of Trackeet.</p>
        </div>

        <div className="relative mb-4">
          <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-dark-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search guides, e.g. Paystack, variants, domain..."
            className="w-full pl-11 pr-4 py-3.5 rounded-2xl border border-dark-200 dark:border-gray-700 bg-white dark:bg-surface text-dark dark:text-white outline-none focus:border-primary"
          />
        </div>

        <div className="flex gap-2 overflow-x-auto pb-2 mb-4 no-scrollbar">
          {[{ key: "", label: "All" }, ...categories].map((c) => (
            <button
              key={c.key || "all"}
              onClick={() => setCategory(c.key)}
              className={`px-4 py-2 rounded-full text-sm font-semibold whitespace-nowrap flex-shrink-0 transition-all ${
                category === c.key
                  ? "bg-primary text-white"
                  : "bg-gray-100 dark:bg-surface text-dark-500 dark:text-gray-300 hover:bg-gray-200"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="rounded-2xl border border-dark-100 dark:border-gray-700 divide-y divide-dark-100 dark:divide-gray-700 overflow-hidden">
          {isLoading && <p className="p-6 text-center text-sm text-dark-400">Loading guides...</p>}
          {!isLoading && articles.length === 0 && (
            <p className="p-6 text-center text-sm text-dark-400">No guides found.</p>
          )}
          {articles.map((a) => {
            const isOpen = openSlug === a.slug;
            return (
              <div key={a.slug}>
                <button
                  onClick={() => setOpenSlug(isOpen ? null : a.slug)}
                  className="w-full flex items-center gap-3 px-5 py-4 text-left hover:bg-gray-50 dark:hover:bg-surface"
                >
                  <BookOpen size={18} className="text-primary flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-dark dark:text-white">{a.title}</p>
                    {a.summary && <p className="text-sm text-dark-400">{a.summary}</p>}
                  </div>
                  <ChevronDown size={18} className={`text-dark-400 flex-shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                </button>
                {isOpen && (
                  <div className="px-5 pb-5 pl-12">
                    {article?.slug === a.slug ? (
                      <HelpBody text={article.body} />
                    ) : (
                      <p className="text-sm text-dark-400">Loading...</p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}