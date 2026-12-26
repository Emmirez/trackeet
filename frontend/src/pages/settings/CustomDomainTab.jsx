import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Globe, CheckCircle2, Clock, Copy, RefreshCw, Trash2, Crown, AlertTriangle, ExternalLink } from "lucide-react";
import toast from "react-hot-toast";
import dayjs from "dayjs";
import { domainAPI } from "../../services/api.js";

const copy = (text) => {
  navigator.clipboard?.writeText(text).then(
    () => toast.success("Copied"),
    () => toast.error("Couldn't copy"),
  );
};

function RemoveModal({ domain, onConfirm, onClose, loading }) {
  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white dark:bg-surface rounded-2xl w-full max-w-sm p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
        <h3 className="font-bold text-dark dark:text-white">Remove {domain}?</h3>
        <p className="text-sm text-dark-400">
          Your store will stop opening on this domain. Your normal Trackeet store link keeps working.
        </p>
        <div className="flex gap-2">
          <button onClick={onClose} className="btn btn-ghost flex-1">Keep it</button>
          <button onClick={onConfirm} disabled={loading} className="btn btn-danger flex-1">
            {loading ? "Removing..." : "Remove"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function CustomDomainTab() {
  const qc = useQueryClient();
  const [input, setInput] = useState("");
  const [confirmRemove, setConfirmRemove] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["custom-domain"],
    queryFn: () => domainAPI.get().then((r) => r.data),
    // While waiting for DNS, check again every 30 seconds
    refetchInterval: (q) => (q.state.data?.domain?.status === "pending" ? 30000 : false),
  });

  const setData = (d) => qc.setQueryData(["custom-domain"], d);

  const { mutate: connect, isPending: connecting } = useMutation({
    mutationFn: () => domainAPI.connect(input),
    onSuccess: (r) => {
      setData(r.data);
      setInput("");
      toast.success("Domain added — now add the DNS record below");
    },
    onError: (e) => toast.error(e.response?.data?.message || "Couldn't add domain"),
  });

  const { mutate: verify, isPending: verifying } = useMutation({
    mutationFn: () => domainAPI.verify(),
    onSuccess: (r) => {
      setData(r.data);
      if (r.data.domain?.status === "active") toast.success("Your domain is live! 🎉");
      else toast("Not connected yet. DNS changes can take a few minutes to a few hours.", { icon: "⏳" });
    },
    onError: (e) => toast.error(e.response?.data?.message || "Couldn't check domain"),
  });

  const { mutate: remove, isPending: removing } = useMutation({
    mutationFn: () => domainAPI.remove(),
    onSuccess: (r) => {
      setData(r.data);
      setConfirmRemove(false);
      toast.success("Domain removed");
    },
    onError: (e) => toast.error(e.response?.data?.message || "Couldn't remove domain"),
  });

  if (isLoading) {
    return <div className="card text-center py-10 text-sm text-dark-400">Loading...</div>;
  }

  const d = data?.domain;

  // ── Not on Business / Enterprise ──
  if (!data?.eligible && !d) {
    return (
      <div className="card text-center py-10 space-y-3">
        <div className="w-14 h-14 rounded-2xl bg-primary-light flex items-center justify-center mx-auto">
          <Crown size={26} className="text-primary" />
        </div>
        <h2 className="font-bold text-dark dark:text-white text-lg">Use your own domain</h2>
        <p className="text-sm text-dark-400 max-w-sm mx-auto">
          Open your store on <b>yourbrand.com</b> instead of a Trackeet link. Available on the Business and
          Enterprise plans.
        </p>
        <Link to="/dashboard/subscription" className="btn btn-primary btn-sm inline-flex">
          Upgrade plan
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Grace period warning */}
      {d?.graceUntil && (
        <div className="card-sm flex items-start gap-3 border border-warning/40">
          <AlertTriangle size={20} className="text-yellow-600 flex-shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-bold text-dark dark:text-white">Your domain will disconnect soon</p>
            <p className="text-dark-400 text-xs mt-0.5">
              Custom domains need the Business plan or higher. {d.domain} stops working on{" "}
              <b>{dayjs(d.graceUntil).format("D MMM YYYY")}</b> unless you upgrade.
            </p>
            <Link to="/dashboard/subscription" className="text-xs font-semibold text-primary mt-1 inline-block">
              Upgrade now →
            </Link>
          </div>
        </div>
      )}

      <div className="card space-y-4">
        <div className="flex items-center gap-2">
          <Globe size={18} className="text-primary" />
          <h2 className="font-bold text-dark dark:text-white">Custom domain</h2>
        </div>

        {!d ? (
          <>
            <p className="text-sm text-dark-400">
              Buy a domain from any registrar (Namecheap, Whogohost, GoDaddy...), then connect it here.
            </p>
            <div>
              <label className="input-label">Your domain</label>
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="e.g. trendova.com or shop.trendova.com"
                className="input"
                autoCapitalize="none"
                autoCorrect="off"
              />
            </div>
            <button
              onClick={() => connect()}
              disabled={!input.trim() || connecting}
              className="btn btn-primary w-full"
            >
              {connecting ? "Adding..." : "Connect domain"}
            </button>
          </>
        ) : (
          <>
            {/* Status */}
            <div className="flex items-center justify-between gap-3 bg-gray-50 dark:bg-dark rounded-xl p-4">
              <div className="min-w-0">
                <p className="font-bold text-dark dark:text-white truncate">{d.domain}</p>
                {d.wwwDomain && <p className="text-xs text-dark-400">{d.wwwDomain} redirects here</p>}
              </div>
              {d.status === "active" ? (
                <span className="badge bg-success-light text-green-800 flex items-center gap-1 flex-shrink-0">
                  <CheckCircle2 size={12} /> Live
                </span>
              ) : (
                <span className="badge bg-warning-light text-yellow-800 flex items-center gap-1 flex-shrink-0">
                  <Clock size={12} /> Waiting for DNS
                </span>
              )}
            </div>

            {d.status === "active" ? (
              <a
                href={`https://${d.domain}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-center gap-2 btn btn-secondary w-full"
              >
                <ExternalLink size={15} /> Open {d.domain}
              </a>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-dark dark:text-white font-semibold">
                  {d.records.length > 1
                    ? "Add these new records in your domain's DNS settings:"
                    : `Add a new ${d.records[0]?.type} record in your domain's DNS settings:`}
                </p>
                {d.records.map((rec, i) => (
                  <div key={i} className="rounded-xl border border-dark-200 dark:border-gray-700 p-3 space-y-2 text-sm">
                    {[
                      ["Type", rec.type],
                      ["Host / Name", rec.host],
                      ["Value / Points to", rec.value],
                    ].map(([label, value]) => (
                      <div key={label} className="flex items-center justify-between gap-2">
                        <span className="text-dark-400 text-xs w-28 flex-shrink-0">{label}</span>
                        <span className="font-mono text-dark dark:text-white text-xs break-all flex-1">{value}</span>
                        {label !== "Type" && (
                          <button onClick={() => copy(value)} className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-dark flex-shrink-0">
                            <Copy size={13} className="text-dark-400" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                ))}
                <p className="text-[11px] text-dark-400">
                  Your existing A, CNAME, email and other records stay the same — don't change them. Just add the new
                  record{d.records.length > 1 ? "s" : ""} above. If your registrar says a record with the same Host
                  already exists, edit that one to the new Value instead. Changes can take a few minutes to a few hours.
                  We check automatically, and SSL (https) is added once it connects.
                </p>
                <button onClick={() => verify()} disabled={verifying} className="btn btn-primary w-full flex items-center justify-center gap-2">
                  <RefreshCw size={15} className={verifying ? "animate-spin" : ""} />
                  {verifying ? "Checking..." : "Check now"}
                </button>
              </div>
            )}

            <button
              onClick={() => setConfirmRemove(true)}
              className="flex items-center gap-1.5 text-xs font-semibold text-danger"
            >
              <Trash2 size={13} /> Remove domain
            </button>
          </>
        )}
      </div>

      {confirmRemove && d && (
        <RemoveModal domain={d.domain} loading={removing} onClose={() => setConfirmRemove(false)} onConfirm={() => remove()} />
      )}
    </div>
  );
}