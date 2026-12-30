import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { faqAPI } from "../../../services/api.js";

export default function StoreFaq({ storeName }) {
  const [open, setOpen] = useState(null);
  const { data } = useQuery({
    queryKey: ["store-faq", storeName],
    queryFn: () => faqAPI.getPublic(storeName).then((r) => r.data),
    staleTime: 0,
    refetchInterval: 20000,
    refetchOnWindowFocus: true,
  });
  const items = data?.items || [];
  if (!items.length) return null;

  return (
    <div className="px-4 mb-4">
      <div className="bg-gray-50 rounded-2xl p-4">
        <p className="font-black text-gray-800 text-sm text-center mb-2">❓ Frequently Asked Questions</p>
        <div className="divide-y divide-gray-200">
          {items.map((f, i) => (
            <div key={i}>
              <button
                onClick={() => setOpen(open === i ? null : i)}
                className="w-full flex items-center justify-between gap-3 py-3 text-left"
              >
                <span className="text-sm font-semibold text-gray-700">{f.q}</span>
                <ChevronDown
                  size={16}
                  className={`text-gray-400 flex-shrink-0 transition-transform ${open === i ? "rotate-180" : ""}`}
                />
              </button>
              {open === i && <p className="text-sm text-gray-500 pb-3 whitespace-pre-wrap">{f.a}</p>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}