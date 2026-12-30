import PageTitle from "../../components/PageTitle.jsx";
import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Edit3, Trash2, X, ThumbsUp, ThumbsDown, MessageCircle, Eye, EyeOff } from "lucide-react";
import toast from "react-hot-toast";
import { helpAPI } from "../../services/api.js";
import RoundedSelect from "../../components/RoundedSelect.jsx";
import HelpBody from "../../components/HelpBody.jsx";

const EMPTY = {
  title: "",
  slug: "",
  category: "getting-started",
  summary: "",
  body: "",
  pages: "",
  link: "",
  keywords: "",
  order: 100,
  published: true,
};

function SupportCard() {
  const qc = useQueryClient();
  const [number, setNumber] = useState("");
  const { data } = useQuery({
    queryKey: ["help-support"],
    queryFn: () => helpAPI.support().then((r) => r.data),
  });
  useEffect(() => {
    if (data) setNumber(data.whatsapp || "");
  }, [data]);

  const { mutate, isPending } = useMutation({
    mutationFn: () => helpAPI.adminUpdateSupport({ whatsapp: number }),
    onSuccess: (r) => {
      qc.setQueryData(["help-support"], r.data);
      setNumber(r.data.whatsapp || "");
      toast.success("Support WhatsApp saved");
    },
    onError: (e) => toast.error(e.response?.data?.message || "Couldn't save"),
  });

  return (
    <div className="card space-y-3">
      <div className="flex items-center gap-2">
        <MessageCircle size={18} className="text-success" />
        <h2 className="font-bold text-dark dark:text-white">Support WhatsApp number</h2>
      </div>
      <p className="text-xs text-dark-400">
        The "Chat with us on WhatsApp" button in the Help panel opens this number, with the user's store and the page
        they need help with already typed in.
      </p>
      <div className="flex gap-2">
        <input
          value={number}
          onChange={(e) => setNumber(e.target.value)}
          inputMode="tel"
          placeholder="e.g. 0803 123 4567"
          className="input flex-1"
        />
        <button onClick={() => mutate()} disabled={isPending} className="btn btn-primary btn-sm flex-shrink-0">
          {isPending ? "Saving..." : "Save"}
        </button>
      </div>
      {!data?.whatsapp && (
        <p className="text-[11px] text-warning font-semibold">Not set yet — the WhatsApp button is hidden until you add one.</p>
      )}
    </div>
  );
}

function EditorModal({ article, categories, onClose, onSaved }) {
  const [form, setForm] = useState(
    article
      ? { ...EMPTY, ...article, pages: (article.pages || []).join(", ") }
      : EMPTY,
  );
  const [preview, setPreview] = useState(false);
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  const { mutate, isPending } = useMutation({
    mutationFn: () => (article ? helpAPI.adminUpdate(article._id, form) : helpAPI.adminCreate(form)),
    onSuccess: () => {
      toast.success(article ? "Guide updated" : "Guide added");
      onSaved();
    },
    onError: (e) => toast.error(e.response?.data?.message || "Couldn't save guide"),
  });

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-white dark:bg-surface rounded-3xl w-full max-w-2xl max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-5 border-b border-dark-100 dark:border-gray-700 sticky top-0 bg-white dark:bg-surface z-10">
          <h3 className="font-bold text-dark dark:text-white">{article ? "Edit guide" : "New guide"}</h3>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800">
            <X size={18} className="text-dark-400" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div>
            <label className="label">Title *</label>
            <input value={form.title} onChange={(e) => set("title")(e.target.value)} className="input" placeholder="e.g. Add a product" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Topic</label>
              <RoundedSelect
                value={form.category}
                onChange={set("category")}
                options={categories.map((c) => ({ value: c.key, label: c.label }))}
              />
            </div>
            <div>
              <label className="label">Order (lower shows first)</label>
              <input type="number" value={form.order} onChange={(e) => set("order")(e.target.value)} className="input" />
            </div>
          </div>
          <div>
            <label className="label">One-line summary</label>
            <input value={form.summary} onChange={(e) => set("summary")(e.target.value)} className="input" placeholder="Shown under the title in lists" />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="label mb-0">Guide</label>
              <button type="button" onClick={() => setPreview((p) => !p)} className="text-xs font-semibold text-primary">
                {preview ? "Edit" : "Preview"}
              </button>
            </div>
            {preview ? (
              <div className="rounded-xl border border-dark-100 dark:border-gray-700 p-4">
                <HelpBody text={form.body} />
              </div>
            ) : (
              <textarea
                value={form.body}
                onChange={(e) => set("body")(e.target.value)}
                rows={12}
                className="input font-mono text-xs leading-relaxed"
                placeholder={"Short intro.\n\n1. First step with **bold** words.\n2. Second step.\n\n- A bullet point\n- Another bullet"}
              />
            )}
            <p className="text-[11px] text-dark-400 mt-1">
              Blank line = new paragraph · start lines with <b>1.</b> for steps or <b>-</b> for bullets · <b>**bold**</b> · <i>*italic*</i>
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">"Take me there" link</label>
              <input value={form.link} onChange={(e) => set("link")(e.target.value)} className="input" placeholder="/dashboard/products" />
            </div>
            <div>
              <label className="label">Show on pages</label>
              <input value={form.pages} onChange={(e) => set("pages")(e.target.value)} className="input" placeholder="products, sales" />
            </div>
          </div>
          <div>
            <label className="label">Extra search words</label>
            <input value={form.keywords} onChange={(e) => set("keywords")(e.target.value)} className="input" placeholder="stock inventory quantity" />
          </div>

          <div className="flex items-center justify-between bg-gray-50 dark:bg-dark rounded-xl px-4 py-3">
            <p className="text-sm font-semibold text-dark dark:text-white">Published</p>
            <button
              type="button"
              onClick={() => set("published")(!form.published)}
              className={`w-12 h-6 rounded-full relative transition-all ${form.published ? "bg-primary" : "bg-gray-300 dark:bg-gray-600"}`}
            >
              <span className={`w-5 h-5 bg-white rounded-full absolute top-0.5 shadow transition-all ${form.published ? "left-6" : "left-0.5"}`} />
            </button>
          </div>

          <button onClick={() => mutate()} disabled={isPending || !form.title.trim()} className="btn btn-primary w-full">
            {isPending ? "Saving..." : article ? "Save changes" : "Add guide"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AdminHelpPage() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(null); // null | "new" | article
  const [deleting, setDeleting] = useState(null);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-help"],
    queryFn: () => helpAPI.adminList().then((r) => r.data),
  });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["admin-help"] });
    qc.invalidateQueries({ queryKey: ["help-all"] });
    qc.invalidateQueries({ queryKey: ["help-page"] });
  };

  const { mutate: remove, isPending: removing } = useMutation({
    mutationFn: (id) => helpAPI.adminDelete(id),
    onSuccess: () => {
      toast.success("Guide deleted");
      setDeleting(null);
      refresh();
    },
    onError: (e) => toast.error(e.response?.data?.message || "Couldn't delete"),
  });

  const articles = data?.articles || [];
  const categories = data?.categories || [];
  const needsWork = articles.filter((a) => a.notHelpful > a.helpful && a.notHelpful >= 3);

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="section-header">
        <div>
          <PageTitle>Help & Support</PageTitle>
          <p className="text-xs text-dark-400">Guides shown in the dashboard Help panel and on /help</p>
        </div>
        <button onClick={() => setEditing("new")} className="btn btn-primary btn-sm">
          <Plus size={16} /> New guide
        </button>
      </div>

      <SupportCard />

      {needsWork.length > 0 && (
        <div className="card-sm border border-warning/40 text-sm">
          <p className="font-bold text-dark dark:text-white">⚠️ Guides people find unhelpful</p>
          <p className="text-xs text-dark-400 mt-0.5">{needsWork.map((a) => a.title).join(", ")}</p>
        </div>
      )}

      {isLoading ? (
        <div className="card text-center py-10 text-sm text-dark-400">Loading...</div>
      ) : (
        categories.map((c) => {
          const list = articles.filter((a) => a.category === c.key);
          if (!list.length) return null;
          return (
            <div key={c.key} className="card p-0 overflow-hidden">
              <p className="px-4 py-3 text-xs font-bold text-dark-400 uppercase tracking-wide border-b border-dark-100 dark:border-gray-700">
                {c.label} · {list.length}
              </p>
              {list.map((a) => (
                <div key={a._id} className="flex items-center gap-3 px-4 py-3 border-b border-dark-100/60 dark:border-gray-800 last:border-0">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-dark dark:text-white truncate flex items-center gap-2">
                      {a.title}
                      {!a.published && <span className="badge bg-gray-100 text-gray-500 text-[10px]">Hidden</span>}
                    </p>
                    <p className="text-xs text-dark-400 truncate">{a.summary}</p>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-dark-400 flex-shrink-0">
                    <span className="flex items-center gap-1"><ThumbsUp size={12} className="text-success" /> {a.helpful}</span>
                    <span className="flex items-center gap-1"><ThumbsDown size={12} className="text-danger" /> {a.notHelpful}</span>
                  </div>
                  <button
                    onClick={() => helpAPI.adminUpdate(a._id, { published: !a.published }).then(refresh)}
                    className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 flex-shrink-0"
                    title={a.published ? "Hide" : "Publish"}
                  >
                    {a.published ? <Eye size={14} className="text-dark-400" /> : <EyeOff size={14} className="text-dark-400" />}
                  </button>
                  <button onClick={() => setEditing(a)} className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 flex-shrink-0">
                    <Edit3 size={14} className="text-dark-400" />
                  </button>
                  <button onClick={() => setDeleting(a)} className="p-2 rounded-lg hover:bg-danger-light flex-shrink-0">
                    <Trash2 size={14} className="text-danger" />
                  </button>
                </div>
              ))}
            </div>
          );
        })
      )}

      {editing && (
        <EditorModal
          article={editing === "new" ? null : editing}
          categories={categories}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            refresh();
          }}
        />
      )}

      {deleting && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={() => setDeleting(null)}>
          <div className="bg-white dark:bg-surface rounded-2xl w-full max-w-sm p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-bold text-dark dark:text-white">Delete "{deleting.title}"?</h3>
            <p className="text-sm text-dark-400">This guide will be removed from the Help panel and the /help page.</p>
            <div className="flex gap-2">
              <button onClick={() => setDeleting(null)} className="btn btn-ghost flex-1">Keep it</button>
              <button onClick={() => remove(deleting._id)} disabled={removing} className="btn btn-danger flex-1">
                {removing ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}