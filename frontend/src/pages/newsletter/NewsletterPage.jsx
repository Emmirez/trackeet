import PageTitle from "../../components/PageTitle.jsx";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Mail, Send, Trash2, Users, X, Copy, UserPlus } from "lucide-react";
import { subscriberAPI } from "../../services/api.js";
import dayjs from "dayjs";
import toast from "react-hot-toast";
import { Link } from "react-router-dom";
import useAuthStore from "../../store/authStore.js";

export default function NewsletterPage() {
  const qc = useQueryClient();
  const { user } = useAuthStore();
  const canSend = ["business", "enterprise"].includes(user?.plan);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [showCompose, setShowCompose] = useState(false);
  const [toRemove, setToRemove] = useState(null);

  const { data, isLoading } = useQuery({
    queryKey: ["subscribers"],
    queryFn: () => subscriberAPI.getAll().then((r) => r.data),
  });

  const { mutate: sendNewsletter, isPending: sending } = useMutation({
    mutationFn: () => subscriberAPI.sendNewsletter({ subject, message }),
    onSuccess: (res) => {
      toast.success(res.data.message);
      setShowCompose(false);
      setSubject("");
      setMessage("");
    },
    onError: (err) =>
      toast.error(err.response?.data?.message || "Failed to send"),
  });

  const { mutate: remove } = useMutation({
    mutationFn: (id) => subscriberAPI.delete(id),
    onSuccess: () => {
      toast.success("Subscriber removed");
      qc.invalidateQueries(["subscribers"]);
    },
  });

  const subscribers = data?.subscribers || [];
  const total = data?.total || 0;
  const thisMonth = subscribers.filter((s) =>
    dayjs(s.createdAt).isSame(dayjs(), "month"),
  ).length;

  const copyEmails = () => {
    navigator.clipboard.writeText(subscribers.map((s) => s.email).join(", "));
    toast.success(`${total} email${total !== 1 ? "s" : ""} copied`);
  };



  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <PageTitle>Newsletter</PageTitle>
          <p className="text-sm text-dark-600">
            {total} subscriber{total !== 1 ? "s" : ""} from your store
          </p>
        </div>
        {canSend ? (
          <button
            onClick={() => setShowCompose(true)}
            disabled={total === 0}
            className="btn btn-primary w-full justify-center sm:w-auto flex-shrink-0"
          >
            <Send size={18} /> Send Newsletter
          </button>
        ) : (
          <Link
            to="/dashboard/subscription"
            className="btn btn-secondary w-full justify-center sm:w-auto flex-shrink-0"
          >
            🔒 Upgrade to send
          </Link>
        )}
      </div>

      {!canSend && (
        <div className="card border border-primary/20 bg-primary-light/40 dark:bg-primary/10">
          <div className="flex items-start gap-3">
            <span className="text-2xl">📬</span>
            <div className="flex-1">
              <p className="text-sm font-bold text-dark dark:text-white">
                Email your subscribers on Business or Enterprise
              </p>
              <p className="text-xs text-dark-400 mt-0.5">
                Your store keeps collecting subscribers on every plan. Upgrade to
                send them newsletters about new products, sales and offers.
              </p>
              <Link
                to="/dashboard/subscription"
                className="btn btn-primary btn-sm mt-3 inline-flex"
              >
                Upgrade now
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3">
        <div className="card text-center py-4">
          <div className="w-10 h-10 bg-primary-light rounded-xl flex items-center justify-center mx-auto mb-2">
            <Users size={18} className="text-primary" />
          </div>
          <p className="text-2xl font-black text-primary">{total}</p>
          <p className="text-xs text-dark-400">Total Subscribers</p>
        </div>
        <div className="card text-center py-4">
          <div className="w-10 h-10 bg-success-light rounded-xl flex items-center justify-center mx-auto mb-2">
            <UserPlus size={18} className="text-success" />
          </div>
          <p className="text-2xl font-black text-success">{thisMonth}</p>
          <p className="text-xs text-dark-400">New this month</p>
        </div>
      </div>

      {/* Subscribers list */}
      {total > 0 && (
        <button
          onClick={copyEmails}
          className="btn btn-ghost btn-sm border border-dark-200 dark:border-gray-700"
        >
          <Copy size={14} /> Copy all emails
        </button>
      )}
      <div className="card p-0 overflow-hidden">
        {isLoading ? (
          <div className="p-4 space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="skeleton h-14 rounded-xl" />
            ))}
          </div>
        ) : subscribers.length === 0 ? (
          <div className="empty-state py-16">
            <Mail size={40} className="text-dark-200" />
            <p className="font-semibold text-dark dark:text-white">
              No subscribers yet
            </p>
            <p className="text-dark-400 text-sm">
              Subscribers will appear here when customers sign up from your
              store
            </p>
          </div>
        ) : (
          <div className="divide-y divide-dark-100 dark:divide-gray-700/30">
            {subscribers.map((sub) => (
              <div key={sub._id} className="flex items-center gap-3 px-4 py-3">
                <div className="w-9 h-9 bg-primary-light rounded-xl flex items-center justify-center flex-shrink-0">
                  <span className="text-primary font-black text-sm">
                    {(sub.name || sub.email)?.[0]?.toUpperCase()}
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  {sub.name && (
                    <p className="text-sm font-semibold text-dark dark:text-white truncate">
                      {sub.name}
                    </p>
                  )}
                  <p className="text-xs text-dark-400 truncate">{sub.email}</p>
                  <p className="text-[10px] text-dark-300">
                    {dayjs(sub.createdAt).format("D MMM YYYY")}
                  </p>
                </div>
                <button
                  onClick={() => setToRemove(sub)}
                  className="p-1.5 rounded-lg hover:bg-danger-light text-dark-400 hover:text-danger transition-colors flex-shrink-0"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

            {toRemove && (
        <div
          className="fixed inset-0 z-[60] bg-black/40 flex items-center justify-center p-4"
          onClick={() => setToRemove(null)}
        >
          <div
            className="bg-white dark:bg-surface w-full max-w-sm rounded-3xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="font-bold text-dark dark:text-white">Remove subscriber?</p>
            <p className="text-sm text-dark-400 break-all">
              {toRemove.email} will stop receiving your newsletters.
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setToRemove(null)}
                className="flex-1 py-2.5 rounded-xl bg-gray-100 text-dark text-sm font-bold"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  remove(toRemove._id);
                  setToRemove(null);
                }}
                className="flex-1 py-2.5 rounded-xl bg-danger text-white text-sm font-bold"
              >
                Remove
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Compose modal */}
      {showCompose && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center p-4">
          <div className="bg-white dark:bg-surface rounded-3xl shadow-2xl w-full max-w-md">
            <div className="flex items-center justify-between p-5 border-b border-dark-200 dark:border-gray-700">
              <div>
                <h3 className="font-bold text-dark dark:text-white">
                  Send Newsletter
                </h3>
                <p className="text-xs text-dark-400">
                  To {total} subscriber{total !== 1 ? "s" : ""}
                </p>
              </div>
              <button
                onClick={() => setShowCompose(false)}
                className="p-2 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800"
              >
                <X size={18} className="text-dark-400" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="label">Subject *</label>
                <input
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g. New Arrivals This Week! 🎉"
                  className="input"
                />
              </div>
              <div>
                <label className="label">Message *</label>
                <textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Write your newsletter message..."
                  rows={6}
                  className="input resize-none"
                />
              </div>
              <div className="flex gap-3">
                <button
                  onClick={() => setShowCompose(false)}
                  className="btn btn-secondary flex-1"
                >
                  Cancel
                </button>
                <button
                  onClick={() => sendNewsletter()}
                  disabled={sending || !subject.trim() || !message.trim()}
                  className="btn btn-primary flex-1"
                >
                  {sending ? (
                    "Sending..."
                  ) : (
                    <>
                      <Send size={14} /> Send
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
