import dns from "dns/promises";
import net from "net";
import { AppError } from "./appError.js";

const blocked = new net.BlockList();
[["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
 ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.168.0.0", 16]]
  .forEach(([ip, bits]) => blocked.addSubnet(ip, bits, "ipv4"));
[["::", 128], ["::1", 128], ["fc00::", 7], ["fe80::", 10]]
  .forEach(([ip, bits]) => blocked.addSubnet(ip, bits, "ipv6"));

export const assertSafeUrl = async (value) => {
  let list;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") throw new Error();
    list = await dns.lookup(url.hostname.replace(/^\[|\]$/g, ""), { all: true });
  } catch {
    throw new AppError("Enter a valid public https:// URL", 400);
  }
  if (list.some((a) => blocked.check(a.address, a.family === 6 ? "ipv6" : "ipv4")))
    throw new AppError("That URL isn't allowed", 400);
};