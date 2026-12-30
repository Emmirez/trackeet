import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import { faqAPI } from "../../services/api.js";

export default function StoreFaqCard() {
  const qc = useQueryClient();
  const [draft, setDraft] = useState(null); // null = no unsaved changes
  const [confirmReset, setConfirmReset] = useState(false);
  const { data } = useQuery({
    queryKey: ["faq-settings"],
    queryFn: () => faqAPI.get().then((r) => r.data),
  });

  const { mutate, isPending } = useMutation({
    mutationFn: (action) => action(),
    onSuccess: (r) => {
      qc.setQueryData(["faq-settings"], r.data);
      setDraft(null);
      setConfirmReset(false);
      toast.success("FAQ saved");
    },
    onError: (e) => toast.error(e.response?.data?.message || "Couldn't save"),
  });

  if (!data) return null;
  const items = draft ?? data.items;
  const edit = (i, key, value) =>
    setDraft(items.map((f, n) => (n === i ? { ...f, [key]: value } : f)));

  return (
    <div className="card space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-bold text-dark dark:text-white">Store FAQ</h2>
          <p className="text-xs text-dark-400">Questions buyers see on your store</p>
        </div>
        <button
          onClick={() => mutate(() => faqAPI.update({ enabled: !data.enabled }))}
          className={`w-12 h-6 rounded-full relative flex-shrink-0 ${data.enabled ? "bg-primary" : "bg-gray-200 dark:bg-gray-700"}`}
        >
          <div className={`w-5 h-5 bg-white rounded-full absolute top-0.5 shadow transition-all ${data.enabled ? "left-6" : "left-0.5"}`} />
        </button>
      </div>

      {data.enabled && (
        <>
          {items.map((f, i) => (
            <div key={i} className="p-3 bg-gray-50 dark:bg-dark rounded-xl space-y-2">
              <div className="flex gap-2">
                <input
                  value={f.q}
                  maxLength={150}
                  onChange={(e) => edit(i, "q", e.target.value)}
                  placeholder="Question"
                  className="input flex-1 py-2 text-sm font-semibold"
                />
                <button
                  onClick={() => setDraft(items.filter((_, n) => n !== i))}
                  className="p-2 text-dark-400 hover:text-danger"
                >
                  <Trash2 size={14} />
                </button>
              </div>
              <textarea
                value={f.a}
                maxLength={600}
                rows={2}
                onChange={(e) => edit(i, "a", e.target.value)}
                placeholder="Answer"
                className="input resize-none text-sm"
              />
            </div>
          ))}

          {items.length < 8 && (
            <button
              onClick={() => setDraft([...items, { q: "", a: "" }])}
              className="text-xs font-semibold text-primary flex items-center gap-1"
            >
              <Plus size={13} /> Add question
            </button>
          )}

          <div className="flex gap-2">
            <button
              onClick={() => mutate(() => faqAPI.update({ items }))}
              disabled={!draft || isPending}
              className="btn btn-primary btn-sm flex-1"
            >
              {isPending ? "Saving..." : "Save"}
            </button>
            {(data.custom || draft) && (
              <button
                onClick={() => (confirmReset ? mutate(faqAPI.reset) : setConfirmReset(true))}
                className="btn btn-ghost btn-sm border border-dark-200 dark:border-gray-700"
              >
                {confirmReset ? "Tap again to reset" : "Use ready-made"}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}