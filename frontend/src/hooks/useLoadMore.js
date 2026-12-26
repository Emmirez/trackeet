import { useState, useEffect } from "react";

// Shows products in pages: first `pageSize`, then `pageSize` more on each "Load more".
// Resets to the first page whenever the filtered list changes (search / category).
export default function useLoadMore(items = [], pageSize = 16) {
  const [count, setCount] = useState(pageSize);
  const signature = `${items.length}:${items[0]?._id || ""}`;

  useEffect(() => {
    setCount(pageSize);
  }, [signature, pageSize]);

  return {
    visible: items.slice(0, count),
    hasMore: items.length > count,
    loadMore: () => setCount((c) => c + pageSize),
    shown: Math.min(count, items.length),
    total: items.length,
  };
}