import { next } from "@vercel/functions";

// Only product pages get a preview card
export const config = {
  matcher: ["/store/:store/product/:id", "/product/:id"],
};

// Link-preview robots (WhatsApp, Facebook, X, Telegram, etc.)
const BOTS =
  /whatsapp|facebookexternalhit|facebot|twitterbot|telegrambot|slackbot|linkedinbot|discordbot|pinterest|skypeuripreview|googlebot|bingbot|applebot|redditbot|vkshare/i;

export default async function middleware(request) {
  const ua = request.headers.get("user-agent") || "";
  if (!BOTS.test(ua)) return next(); // real visitors get the normal app

  const url = new URL(request.url);
  const id = url.pathname.split("/").filter(Boolean).pop();
  const api = (process.env.VITE_API_URL || "").replace(/\/$/, "");
  if (!api || !/^[a-f0-9]{24}$/i.test(id)) return next();

  try {
    const res = await fetch(
      `${api}/og/product/${id}?url=${encodeURIComponent(request.url)}`,
      { signal: AbortSignal.timeout(8000) },
    );
    if (!res.ok) return next();
    return new Response(await res.text(), {
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "public, max-age=600",
      },
    });
  } catch {
    return next();
  }
}