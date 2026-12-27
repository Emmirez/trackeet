import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { BarChart3, Crown, CheckCircle2 } from "lucide-react";
import toast from "react-hot-toast";
import { marketingAPI } from "../../services/api.js";

// Meta (Facebook & Instagram) Pixel ID for the store
export default function MetaPixelCard() {
  const qc = useQueryClient();
  const [pixelId, setPixelId] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["meta-pixel"],
    queryFn: () => marketingAPI.getPixel().then((r) => r.data),
  });

  useEffect(() => {
    if (data) setPixelId(data.metaPixelId || "");
  }, [data]);

  const { mutate: save, isPending } = useMutation({
    mutationFn: (id) => marketingAPI.updatePixel({ metaPixelId: id }),
    onSuccess: (r) => {
      qc.setQueryData(["meta-pixel"], r.data);
      toast.success(r.data.metaPixelId ? "Meta Pixel connected" : "Meta Pixel removed");
    },
    onError: (e) => toast.error(e.response?.data?.message || "Couldn't save"),
  });

  if (isLoading) return null;

  const saved = data?.metaPixelId || "";
  const changed = pixelId.trim() !== saved;

  return (
    <div className="card space-y-3">
      <div className="flex items-center gap-2">
        <BarChart3 size={18} className="text-primary" />
        <h2 className="font-bold text-dark dark:text-white">Meta Pixel (Facebook & Instagram ads)</h2>
      </div>

      {!data?.eligible ? (
        <div className="flex items-start gap-3 bg-primary-light/40 rounded-xl p-3">
          <Crown size={18} className="text-primary flex-shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="text-dark dark:text-white">
              Track which Facebook and Instagram ads bring you sales. Available on the Starter plan and above.
            </p>
            <Link to="/dashboard/subscription" className="text-xs font-semibold text-primary mt-1 inline-block">
              Upgrade plan →
            </Link>
          </div>
        </div>
      ) : (
        <>
          <p className="text-xs text-dark-400">
            Paste your Pixel ID from Facebook <b>Events Manager → Data sources</b>. We'll report store visits, product
            views, add to cart, checkouts, online purchases and WhatsApp order taps to Meta, so you can measure and
            improve your ads.
          </p>
          <div className="flex gap-2">
            <input
              value={pixelId}
              onChange={(e) => setPixelId(e.target.value.replace(/\D/g, ""))}
              inputMode="numeric"
              placeholder="e.g. 1234567890123456"
              className="input flex-1 font-mono"
            />
            <button
              onClick={() => save(pixelId.trim())}
              disabled={!changed || isPending}
              className="btn btn-primary btn-sm flex-shrink-0"
            >
              {isPending ? "Saving..." : "Save"}
            </button>
          </div>
          {saved && !changed && (
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-success">
                <CheckCircle2 size={13} /> Connected to your store
              </p>
              <button onClick={() => save("")} className="text-xs font-semibold text-danger">
                Remove
              </button>
            </div>
          )}
          <p className="text-[11px] text-dark-400">
            The pixel only runs for visitors who accept cookies, and only on your store pages.
          </p>
        </>
      )}
    </div>
  );
}