import { useQuery } from "@tanstack/react-query";
import { domainAPI } from "../services/api.js";

// The link owners should share: their custom domain when it's live,
// otherwise gettrackeet.com/store/<name>.
export default function useStoreUrl(storeName) {
  const { data } = useQuery({
    queryKey: ["custom-domain"],
    queryFn: () => domainAPI.get().then((r) => r.data),
    staleTime: 5 * 60 * 1000,
  });

  const domain = data?.domain;
  if (domain?.status === "active" && domain.domain) return `https://${domain.domain}`;
  return `${window.location.origin}/store/${storeName}`;
}