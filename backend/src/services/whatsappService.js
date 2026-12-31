import WhatsAppSettings from "../models/WhatsAppSettings.js";
import WhatsAppLog from "../models/WhatsAppLog.js";
import dayjs from "dayjs";
import pino from "pino";
import {
  makeWASocket,
  makeCacheableSignalKeyStore,
  fetchLatestBaileysVersion,
  DisconnectReason,
  Browsers,
  isPnUser,
  isLidUser,
} from "baileys";
import { useMongoAuthState, clearMongoAuthState, hasLinkedSession } from "./mongoAuthState.js";

// WhatsApp via Baileys (no Chrome/Puppeteer needed).
// Session is stored in MongoDB, so Render restarts don't log WhatsApp out.

const logger = pino({ level: process.env.BAILEYS_LOG_LEVEL || "error" });

const clients = new Map(); // userId -> Baileys socket
const qrCodes = new Map(); // userId -> latest QR string
const openSockets = new Set(); // userIds whose socket is connected & ready
const starting = new Map(); // userId -> pending start promise
const retryCounts = new Map(); // userId -> reconnect attempts
const manualStops = new Set(); // userIds being disconnected on purpose

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

//  Helpers
const fmtN = (n) => "₦" + (n || 0).toLocaleString("en-NG");

// Look-alike hyphens so WhatsApp doesn't turn INV-2026-0019 into a phone link
const noLink = (s = "") => String(s).replace(/-/g, "\u2011");

const normalizePhone = (phone) => {
  const p = phone.replace(/[^0-9]/g, "");
  return p.startsWith("0") ? "234" + p.slice(1) : p;
};

// Baileys format: 2348012345678@s.whatsapp.net
const getWaId = (phone) => normalizePhone(phone) + "@s.whatsapp.net";

// Store link: custom domain if active, otherwise gettrackeet.com/store/name
const storeLinkFor = async (userId, storeName) => {
  try {
    const { activeDomainFor } = await import("../controllers/domainController.js");
    const domain = await activeDomainFor(userId);
    if (domain) return `https://${domain}`;
  } catch {}
  return storeName
    ? `https://gettrackeet.com/store/${storeName}`
    : "https://gettrackeet.com";
};

//  Conversation Memory (in-memory, TTL 24h)
const conversationMemory = new Map();

const getMemory = (userId, phone) => {
  const key = `${userId}:${phone}`;
  const mem = conversationMemory.get(key);
  if (!mem) return null;
  // Expire after 24 hours
  if (Date.now() - mem.updatedAt > 86400000) {
    conversationMemory.delete(key);
    return null;
  }
  return mem;
};

const setMemory = (userId, phone, data) => {
  const key = `${userId}:${phone}`;
  const existing = conversationMemory.get(key) || {};
  conversationMemory.set(key, {
    ...existing,
    ...data,
    updatedAt: Date.now(),
  });
};

const clearMemory = (userId, phone) => {
  conversationMemory.delete(`${userId}:${phone}`);
};

//  Product Search
const searchProducts = async (userId, query) => {
  const Product = (await import("../models/Product.js")).default;
  const keywords = query
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length > 2);

  const products = await Product.find({
    user: userId,
    isActive: true,
    inStock: true,
    $or: [
      { name: { $regex: keywords.join("|"), $options: "i" } },
      { description: { $regex: keywords.join("|"), $options: "i" } },
      { tags: { $in: keywords.map((k) => new RegExp(k, "i")) } },
      { category: { $regex: keywords.join("|"), $options: "i" } },
    ],
  }).limit(5);

  return products;
};

//  Format product list for WhatsApp
const formatProductList = (products, storeUrl, bizName) => {
  if (!products.length) return null;

  const list = products
    .map((p, i) => {
      // Real size/colour choices from the product's option groups
      const options = (Array.isArray(p.variants) ? p.variants : [])
        .filter((v) => v.options?.length)
        .map((v) => `   ▫️ ${v.name}: ${v.options.join(", ")}\n`)
        .join("");

      return (
        `${i + 1}. *${p.name}*\n` +
        `   💰 ${fmtN(p.price)}` +
        (p.comparePrice > p.price ? ` ~${fmtN(p.comparePrice)}~` : "") +
        "\n" +
        options +
        (p.attributes?.portion ? `   🍽️ Portion: ${p.attributes.portion}\n` : "") +
        (p.attributes?.duration ? `   ⏱️ Duration: ${p.attributes.duration}\n` : "") +
        `   🔗 ${storeUrl}/product/${p._id}\n`
      );
    })
    .join("\n");

  return (
    `Here's what I found:\n\n${list}\n` +
    `🛍️ *Browse our full store:*\n${storeUrl}\n\n` +
    `Tap a link to see photos and order, or reply with the item number.\n\n` +
    `_${bizName}_`
  );
};

//  WhatsApp Commerce Handler
const handleCommerceMessage = async (msg, userId, settings) => {
  const User = (await import("../models/User.js")).default;
  const Invoice = (await import("../models/Invoice.js")).default;
  const Customer = (await import("../models/Customer.js")).default;

  const owner = await User.findById(userId).select(
    "businessName bankName bankAccountNumber bankAccountName storeName businessCategory",
  );
  const bizName = owner?.businessName || "Trackeet";
  const storeName = owner?.storeName || "";
  const storeUrl = await storeLinkFor(userId, storeName);

  const body = msg.body?.trim() || "";
  const bodyLow = body.toLowerCase();
  let phone = msg.from.replace("@c.us", "").replace("@lid", "");

  // Try to get real phone number from contact
  try {
    const contact = await msg.getContact();
    if (contact?.id?.user) {
      phone = contact.id.user;
    } else if (contact?.number) {
      phone = contact.number;
    }
    console.log(
      "Contact details:",
      JSON.stringify({
        number: contact?.number,
        id: contact?.id,
        name: contact?.name,
        pushname: contact?.pushname,
      }),
    );
  } catch (e) {
    console.log("Contact fetch failed:", e.message);
  }
  const memory = getMemory(userId, phone) || {};

  //  Human Handoff check
  if (memory.handedOff) {
    // Owner has taken over — don't auto-reply
    return null;
  }

  //  Handoff trigger
  if (
    bodyLow.match(
      /\b(human|agent|speak to someone|real person|owner|support|help me|talk to)\b/,
    )
  ) {
    setMemory(userId, phone, { handedOff: true, state: "support" });
    // Notify owner via socket
    try {
      const { emitToUser } = await import("../config/socket.js");
      console.log(`🔔 Emitting handoff to user ${userId} for phone ${phone}`);
      emitToUser(userId.toString(), "whatsapp_handoff", {
        phone,
        message: body,
        time: new Date(),
      });
      console.log(`✅ Handoff emitted`);
    } catch (e) {
      console.error(`❌ Handoff emit failed:`, e.message);
    }
    return (
      `Hello! 👋 I'm connecting you with a real person from *${bizName}* right now.\n\n` +
      `Please hold on — someone will respond to you shortly. ⏳\n\n` +
      `_${bizName}_`
    );
  }

  //  Order by number from previous search
  if (memory.lastProducts?.length && /^[1-5]$/.test(body.trim())) {
    const idx = parseInt(body.trim()) - 1;
    const product = memory.lastProducts[idx];
    if (product) {
      setMemory(userId, phone, { state: "ordering", lastProduct: product });
      return (
        `Great choice! 🎉\n\n` +
        `*${product.name}*\n` +
        `💰 ${fmtN(product.price)}\n\n` +
        `To complete your order, please send:\n` +
        `• Your full name\n` +
        `• Delivery address (if needed)\n` +
        `• Quantity\n\n` +
        `Or visit our store to order directly:\n` +
        `🛍️ ${storeUrl}/product/${product._id}\n\n` +
        `_${bizName}_`
      );
    }
  }

  //  Store link
  if (
    bodyLow.match(
      /\b(browse store|view store|open store|store link|shop link|see store|visit store|your store|our store|catalogue|catalog|all products|full menu|see all)\b/,
    )
  ) {
    return (
      `Hello! 👋 Welcome to *${bizName}*! 🛍️\n\n` +
      `Browse all our products and services here:\n\n` +
      `🔗 ${storeUrl}\n\n` +
      `You can also ask me:\n` +
      `• *"Do you have [item]?"* — search products\n` +
      `• *"My balance"* — check what you owe\n` +
      `• *"My order"* — track your order\n` +
      `• *"Payment details"* — get bank account\n\n` +
      `_${bizName}_`
    );
  }

  //  Product Discovery
  const productKeywords = [
    "do you have",
    "do you sell",
    "show me",
    "i need",
    "i want",
    "looking for",
    "got any",
    "any",
    "available",
    "buy",
    "price of",
    "how much is",
    "what about",
    "products",
    "items",
    "catalogue",
    "catalog",
    "menu",
    "services",
    "packages",
    "what do you sell",
    "what do you have",
  ];
  const isProductQuery =
    productKeywords.some((k) => bodyLow.includes(k)) ||
    bodyLow.match(
      /\b(shoe|bag|cloth|dress|shirt|trouser|jean|food|meal|rice|chicken|phone|laptop|drug|medicine|hair|nail|sofa|table|bed|print|logo|design|website)\b/,
    );

  if (isProductQuery) {
    const cleanQuery = bodyLow
      .replace(
        /do you have|do you sell|show me|i need|i want|looking for|got any|any|available|buy|price of|how much is|what about/g,
        "",
      )
      .trim()
      // Remove generic words that aren't product names
      .replace(
        /\b(product|products|item|items|something|anything|stuff)\b/g,
        "",
      )
      .trim();

    // If query is empty after cleaning — show featured/all products
    const Product = (await import("../models/Product.js")).default;
    const products =
      cleanQuery.length > 1
        ? await searchProducts(userId, cleanQuery)
        : await Product.find({ user: userId, isActive: true, inStock: true })
            .sort({ isFeatured: -1, isBestSeller: -1 })
            .limit(5);

    if (products.length > 0) {
      setMemory(userId, phone, {
        lastProducts: products,
        lastKeyword: cleanQuery || bodyLow,
        state: "browsing",
      });
      return `Hello! 👋\n\n${formatProductList(products, storeUrl, bizName)}`;
    } else {
      // No products found
      return (
        `Hello! 👋 Sorry, I couldn't find that in our catalogue.\n\n` +
        `🛍️ Browse all our products:\n` +
        `${storeUrl}\n\n` +
        `Or describe what you're looking for and I'll help!\n\n` +
        `_${bizName}_`
      );
    }
  }

  //  Follow-up on previous search context
  if (memory.lastProducts?.length && bodyLow.length > 2) {
    const followUps = [
      "size",
      "color",
      "available",
      "stock",
      "more",
      "other",
      "different",
      "colour",
    ];
    if (followUps.some((f) => bodyLow.includes(f))) {
      const products = await searchProducts(
        userId,
        `${memory.lastKeyword} ${bodyLow}`,
      );
      if (products.length > 0) {
        setMemory(userId, phone, { lastProducts: products });
        return `Here are more options:\n\n${formatProductList(products, storeUrl, bizName)}`;
      }
    }
  }

  // Balance / Invoice check
  if (
    bodyLow.match(
      /\b(balance|owe|debt|outstanding|how much|owing|my balance|my invoice)\b/,
    )
  ) {
    const customer = await Customer.findOne({
      user: userId,
      phone: { $regex: normalizePhone(phone), $options: "i" },
    });

    if (customer) {
      const invoices = await Invoice.find({
        user: userId,
        customer: customer._id,
        status: { $in: ["pending", "partial", "overdue"] },
      });

      if (invoices.length > 0) {
        const totalBalance = invoices.reduce((s, i) => s + (i.balance || 0), 0);
        const list = invoices
          .map(
            (i) => `• *${noLink(i.invoiceNumber)}* — ${fmtN(i.balance)} (${i.status})`,
          )
          .join("\n");

        return (
          `Hello ${customer.name}! 👋\n\n` +
          `💰 *Your Outstanding Balance:*\n${list}\n\n` +
          `*Total Due:* ${fmtN(totalBalance)}\n\n` +
          `Please make payment at your earliest convenience.\n\n` +
          `_${bizName}_`
        );
      } else {
        return (
          `Hello ${customer.name}! 👋\n\n` +
          `✅ Great news! You have *no outstanding balance*.\n\n` +
          `All your invoices are settled. Thank you! 🙏\n\n` +
          `_${bizName}_`
        );
      }
    } else {
      return (
        `Hello! 👋 I couldn't find your account.\n\n` +
        `Please contact us directly so we can check your balance.\n\n` +
        `_${bizName}_`
      );
    }
  }

  //  Order/delivery tracking
  if (
    bodyLow.match(
      /\b(order|delivery|track|shipped|dispatch|where is|status|my order)\b/,
    )
  ) {
    const Order = (await import("../models/Order.js")).default;
    const orders = await Order.find({
      user: userId,
      customerPhone: { $regex: normalizePhone(phone), $options: "i" },
    })
      .sort({ createdAt: -1 })
      .limit(3);

    if (orders.length > 0) {
      const latest = orders[0];
      const statusEmoji = {
        pending: "⏳",
        confirmed: "✅",
        processing: "🔄",
        shipped: "🚚",
        delivered: "📦",
        cancelled: "❌",
      };

      return (
        `Hello! 👋 Here's your latest order update:\n\n` +
        `📦 *Order:* ${latest.orderNumber}\n` +
        `${statusEmoji[latest.status] || "📦"} *Status:* ${latest.status?.toUpperCase()}\n` +
        `💰 *Total:* ${fmtN(latest.totalAmount)}\n` +
        `📅 *Date:* ${dayjs(latest.createdAt).format("D MMM YYYY")}\n` +
        (latest.deliveryAddress
          ? `📍 *Address:* ${latest.deliveryAddress}\n`
          : "") +
        (latest.status === "shipped" && latest.shippedAt
          ? `🚚 *Shipped:* ${dayjs(latest.shippedAt).format("D MMM YYYY")}\n`
          : "") +
        (latest.status === "delivered"
          ? `\n✅ Your order has been delivered!`
          : `\nWe'll update you when the status changes.`) +
        `\n\n_${bizName}_`
      );
    } else {
      return (
        `Hello! 👋 I couldn't find any orders for your number.\n\n` +
        `If you placed an order recently, please contact us directly.\n\n` +
        `🛍️ Shop here: ${storeUrl}\n\n` +
        `_${bizName}_`
      );
    }
  }

  //  Welcome / Navigation
  if (
    bodyLow.match(
      /\b(hello|hi|hey|good morning|good afternoon|good evening|start|menu|help|options)\b/,
    )
  ) {
    const examples = "";

    setMemory(userId, phone, { state: "browsing" });

    const category = owner?.businessCategory || "general";

    // Build menu based on business category
    const isService = [
      "beauty",
      "home_services",
      "freelance",
      "printing",
    ].includes(category);
    const isFood = category === "food";
    const isPOS = category === "pos";

    const menuItems = isPOS
      ? `💳 *Our Services* — "show me your services"\n` +
        `🏦 *Payment Info* — "account details"\n` +
        `🕗 *Business Hours* — "hours"\n` +
        `👤 *Talk to us* — "speak to agent"\n`
      : isService
        ? `📋 *Our Services* — "show me your services"\n` +
          `📅 *Book Appointment* — visit our store to book\n` +
          `💰 *Check Balance* — "my balance"\n` +
          `🏦 *Payment Info* — "account details"\n` +
          `🕗 *Business Hours* — "hours"\n` +
          `👤 *Talk to us* — "speak to agent"\n`
        : isFood
          ? `🍽️ *View Menu* — "show me your menu"\n` +
            `🛒 *Place Order* — visit our store to order\n` +
            `💰 *Check Balance* — "my balance"\n` +
            `🏦 *Payment Info* — "account details"\n` +
            `🕗 *Business Hours* — "hours"\n` +
            `👤 *Talk to us* — "speak to agent"\n`
          : `🛍️ *Search Products* — "do you have [item name]?"\n` +
            `🏪 *Browse Store* — "view store"\n` +
            `💰 *Check Balance* — "my balance"\n` +
            `📦 *Track Order* — "my order"\n` +
            `🏦 *Payment Info* — "account details"\n` +
            `🕗 *Business Hours* — "hours"\n` +
            `👤 *Talk to us* — "speak to agent"\n`;

    // Build examples based on category
    const exampleText = "";

    return (
      `Hello! 👋 Welcome to *${bizName}*!\n\n` +
      `How can I help you today?\n\n` +
      menuItems +
      exampleText +
      `\n\n` +
      (storeName
        ? `🔗 *Our store:* ${storeUrl}\n\n`
        : "") +
      `_${bizName}_`
    );
  }

  return null; // Not handled by commerce — fall through to standard auto-reply
};
//  Store closed by the owner → short notice instead of the shop bot (once every 6 hours per chat)
const closedNotice = async (userId, phone) => {
  const User = (await import("../models/User.js")).default;
  const { storeClosedInfo, hoursClosedInfo, reopenText } = await import("../utils/storeStatus.js");
  const owner = await User.findById(userId).select(
    "businessName storeClosed storeClosedReason storeClosedMessage storeReopenAt businessHours alwaysOpen",
  );
  const manual = storeClosedInfo(owner);
  const byHours = manual ? null : hoursClosedInfo(owner);
  if (!manual && !byHours) return { closed: false };

  const mem = getMemory(userId, phone) || {};
  if (mem.handedOff) return { closed: true, reply: null };
  if (mem.closedNoticeAt && Date.now() - mem.closedNoticeAt < 6 * 3600 * 1000) {
    return { closed: true, reply: null };
  }
  setMemory(userId, phone, { closedNoticeAt: Date.now() });

  const bizName = owner.businessName || "Trackeet";
  const details = manual
    ? `${manual.emoji} *${manual.title}*\n\n` +
      (manual.message ? `${manual.message}\n\n` : "") +
      (manual.reopenAt ? `We'll be back on *${reopenText(manual.reopenAt)}*.` : `We'll be back soon.`)
    : `🕗 *We're closed right now*\n\nWe open *${byHours.opens}*.`;

  return {
    closed: true,
    reply: `Hello! 👋 ${details}\n\nYou can still leave a message and we'll reply when we're back. 🙏\n\n_${bizName}_`,
  };
};

//  Standard auto-reply (existing)
const handleStandardAutoReply = async (msg, userId) => {
  const User = (await import("../models/User.js")).default;
  const owner = await User.findById(userId).select(
    "businessName bankName bankAccountNumber bankAccountName businessHours alwaysOpen",
  );
  const bizName = owner?.businessName || "Trackeet";
  const bankName = owner?.bankName || "Contact us for bank details";
  const bankAccNum = owner?.bankAccountNumber || "—";
  const bankAccName = owner?.bankAccountName || bizName;

  const body = msg.body.toLowerCase().trim();
  let reply = null;

  if (body.match(/\b(invoice|receipt|billing|bill)\b/)) {
    reply = `Hello! 👋 Thank you for reaching out about your invoice.\n\nYour invoice has been sent to you. If you haven't received it, please let us know and we'll resend it immediately.\n\n📧 You can also request your invoice by providing your name or phone number.\n\n_${bizName}_`;
  } else if (body.match(/\b(payment|pay|paid|transfer|send money|bank)\b/)) {
    reply = `Hello! 👋 Thank you for your payment enquiry.\n\n💳 We accept the following payment methods:\n• Bank Transfer\n• Cash\n• POS\n• Crypto (Bitcoin, USDT)\n\nOnce payment is made, please send your proof of payment and we'll confirm immediately.\n\n_${bizName}_`;
  } else if (
    body.match(
      /\b(account|bank account|account number|account details|account info|pay to)\b/,
    )
  ) {
    reply = `Hello! 👋 Here are our payment account details:\n\n🏦 *Bank:* ${bankName}\n👤 *Account Name:* ${bankAccName}\n🔢 *Account Number:* ${bankAccNum}\n\nPlease use your name or invoice number as payment reference.\n\nAfter payment, kindly notify us on this WhatsApp. ✅\n\n_${bizName}_`;
  } else if (
    body.match(
      /\b(hours|open|closed|available|when|time|working hours|office hours)\b/,
    )
  ) {
    const { hoursText } = await import("../utils/storeStatus.js");
    reply = `Hello! 👋 Here are our business hours:\n\n${hoursText(owner)}\n\n_${bizName}_`;  
  } else if (
    body.match(
      /\b(contact|call|phone|number|address|location|where|find you)\b/,
    )
  ) {
    reply = `Hello! 👋 Here's how to reach us:\n\n📞 *Phone:* Available on this WhatsApp\n🌐 *Website:* gettrackeet.com\n\nWe're happy to help! Feel free to send us a message anytime.\n\n_${bizName}_`;
  } else if (
    body.match(
      /\b(problem|issue|wrong|complaint|bad|error|mistake|not working|failed)\b/,
    )
  ) {
    reply = `Hello! 👋 We're sorry to hear you're experiencing an issue.\n\n🙏 We take all complaints seriously and will resolve this as quickly as possible.\n\nPlease describe the problem in detail and we'll get back to you within 24 hours.\n\n_${bizName}_`;
  } else if (
    body.match(
      /\b(thank|thanks|thank you|appreciated|great|awesome|excellent)\b/,
    )
  ) {
    reply = `You're welcome! 😊🙏\n\nWe truly appreciate your business and kind words.\n\nFeel free to reach out anytime — we're always here to help!\n\n_${bizName}_`;
  } else if (
    body.match(/\b(bye|goodbye|see you|later|take care|ok thanks|noted)\b/)
  ) {
    reply = `Goodbye! 👋😊\n\nThank you for reaching out. Have a wonderful day!\n\nWe look forward to serving you again.\n\n_${bizName}_`;
  }

  return reply;
};

//  Incoming message helpers (Baileys)
const getMessageText = (m) => {
  const message = m.message;
  if (!message) return "";
  const inner =
    message.ephemeralMessage?.message ||
    message.viewOnceMessage?.message ||
    message.viewOnceMessageV2?.message ||
    message;
  return (
    inner.conversation ||
    inner.extendedTextMessage?.text ||
    inner.imageMessage?.caption ||
    inner.videoMessage?.caption ||
    inner.buttonsResponseMessage?.selectedDisplayText ||
    inner.listResponseMessage?.title ||
    ""
  );
};

const jidToDigits = (jid = "") => jid.split("@")[0].split(":")[0];

// Gets the customer's real phone number, even when WhatsApp hides it behind a "@lid" id
const resolveSenderPhone = async (sock, m) => {
  const jid = m.key.remoteJid;
  if (isPnUser(jid)) return jidToDigits(jid);

  const alt = m.key.remoteJidAlt;
  if (alt && isPnUser(alt)) return jidToDigits(alt);

  if (isLidUser(jid)) {
    try {
      const pn = await sock.signalRepository?.lidMapping?.getPNForLID(jid);
      if (pn) return jidToDigits(pn);
    } catch {}
  }
  return jidToDigits(jid);
};

const handleIncomingMessage = async (sock, userId, m) => {
  try {
    const remoteJid = m.key?.remoteJid || "";

    // Ignore own messages, groups, status updates, channels and broadcasts
    if (m.key?.fromMe) return;
    if (
      !remoteJid ||
      remoteJid.endsWith("@g.us") ||
      remoteJid.endsWith("@broadcast") ||
      remoteJid.endsWith("@newsletter")
    )
      return;

    const body = getMessageText(m);
    if (!body) return; // stickers, voice notes etc. — nothing to auto-reply to

    const settings = await WhatsAppSettings.findOne({ user: userId });
    if (!settings?.connected) return;

    const phone = await resolveSenderPhone(sock, m);

        // STOP / START for campaign messages (works even when auto-reply is off)
    const word = body.trim().toLowerCase();
    if (["stop", "unsubscribe", "start"].includes(word)) {
      const Customer = (await import("../models/Customer.js")).default;
      const optOut = word !== "start";
      // Match the last 10 digits, however the number was saved
      const pattern = phone.slice(-10).split("").join("\\D*") + "$";
      const result = await Customer.updateMany(
        { user: userId, phone: { $regex: pattern }, marketingOptOut: { $ne: optOut } },
        { $set: { marketingOptOut: optOut } },
      );
      if (result.modifiedCount) {
        await sock.sendMessage(remoteJid, {
          text: optOut
            ? "You won't receive our promotional messages again. Reply START to get them back."
            : "You're subscribed again. 👍",
        });
        return;
      }
    }

    // Same shape the reply handlers used with whatsapp-web.js
    const msg = {
      body,
      from: `${phone}@c.us`,
      getContact: async () => ({ id: { user: phone }, number: phone }),
      reply: (text) => sock.sendMessage(remoteJid, { text }, { quoted: m }),
    };

    let reply = null;

    // Skip auto-reply for storefront order messages
    const isStorefrontOrder =
      msg.body?.includes("I'd like to order") ||
      msg.body?.includes("I'd like to book") ||
      msg.body?.includes("confirm availability");

    let storeIsClosed = false;
    if (!isStorefrontOrder && settings.autoReply) {
      const notice = await closedNotice(userId, phone);
      storeIsClosed = notice.closed;
      if (notice.closed) reply = notice.reply;
      else reply = await handleCommerceMessage(msg, userId, settings);
    }

    // If storefront order — notify owner via socket + database notification
    if (isStorefrontOrder) {
      try {
        const { emitToUser } = await import("../config/socket.js");
        emitToUser(userId.toString(), "new_order", {
          from: msg.from,
          body: msg.body,
          time: new Date(),
        });
      } catch {}

      // Save to notifications database
      try {
        const { createNotification } =
          await import("../utils/createNotification.js");
        const preview = msg.body?.slice(0, 80) || "New order received";
        await createNotification({
          userId,
          type: "whatsapp",
          title: "🛍️ New Store Order",
          message: `New order from +${phone}: ${preview}...`,
          link: "/dashboard/whatsapp",
          meta: { phone, body: msg.body, time: new Date() },
        });
      } catch (e) {
        console.error("Order notification failed:", e.message);
      }
      // Send confirmation to customer
      const User = (await import("../models/User.js")).default;
      const { storeClosedInfo, hoursClosedInfo } = await import("../utils/storeStatus.js");
      const owner = await User.findById(userId).select(
        "businessName storeClosed storeClosedReason storeClosedMessage storeReopenAt businessHours alwaysOpen",
      );
      const bizName = owner?.businessName || "Trackeet";
      const manual = storeClosedInfo(owner);
      const byHours = hoursClosedInfo(owner);
      reply =
        manual || byHours
          ? `Hello! 👋 Thanks for your order message. We're closed right now and will confirm it when we're back.` +
            (!manual && byHours ? `\n\n🕗 We open *${byHours.opens}*.` : "") +
            `\n\n_${bizName}_`
          : `Hello! 👋 Thank you for your order!\n\n✅ We have received your order and will confirm availability shortly.\n\nWe'll get back to you as soon as possible.\n\n_${bizName}_`;
    }

    //  Standard auto-reply fallback
    if (!reply && settings.autoReply && !storeIsClosed) {
      reply = await handleStandardAutoReply(msg, userId);
    }

    if (reply) {
      await msg.reply(reply);
      console.log(`✅ Auto-replied to ${msg.from}`);
    }

    //  Emit incoming message to dashboard
    try {
      const { emitToUser } = await import("../config/socket.js");
      emitToUser(userId.toString(), "whatsapp_message", {
        from: msg.from,
        body: msg.body,
        time: new Date(),
        replied: !!reply,
      });
    } catch {}
  } catch (err) {
    console.error("Auto-reply error:", err.message);
  }
};

//  Socket lifecycle
const startSocket = async (userId) => {
  const { state, saveCreds } = await useMongoAuthState(userId);

  let version;
  try {
    ({ version } = await fetchLatestBaileysVersion());
  } catch {
    // Fall back to the version bundled with Baileys
  }

  const sock = makeWASocket({
    ...(version && { version }),
    auth: {
      creds: state.creds,
      keys: makeCacheableSignalKeyStore(state.keys, logger),
    },
    logger,
    browser: Browsers.ubuntu("Chrome"),
    markOnlineOnConnect: false,
    syncFullHistory: false,
    generateHighQualityLinkPreview: false,
  });

  clients.set(userId, sock);

  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("connection.update", async (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      qrCodes.set(userId, qr);
      console.log(`QR ready for user ${userId}`);
    }

    if (connection === "open") {
      console.log(`WhatsApp ready for user ${userId}`);
      openSockets.add(userId);
      qrCodes.delete(userId);
      retryCounts.delete(userId);
      const phoneNumber = jidToDigits(sock.user?.id || "");
      try {
        await WhatsAppSettings.findOneAndUpdate(
          { user: userId },
          { connected: true, ...(phoneNumber && { phoneNumber }) },
          { upsert: true },
        );
      } catch (e) {
        console.error("Settings update error:", e.message);
      }
    }

    if (connection === "close") {
      openSockets.delete(userId);
      if (clients.get(userId) === sock) clients.delete(userId);

      // Owner clicked "Disconnect" — handled in disconnectWhatsApp
      if (manualStops.has(userId)) {
        manualStops.delete(userId);
        return;
      }

      const code = lastDisconnect?.error?.output?.statusCode;
      console.log(`WhatsApp closed for ${userId} (code ${code})`);

      // Logged out from the phone — wipe session, don't reconnect
      if (code === DisconnectReason.loggedOut) {
        qrCodes.delete(userId);
        retryCounts.delete(userId);
        await clearMongoAuthState(userId).catch(() => {});
        await WhatsAppSettings.findOneAndUpdate(
          { user: userId },
          { connected: false },
        ).catch(() => {});
        console.log(`User ${userId} logged out — not auto-reconnecting`);
        return;
      }

      // Same WhatsApp session opened on another server (e.g. old droplet still running)
      if (code === DisconnectReason.connectionReplaced) {
        console.log(
          `WhatsApp session for ${userId} was opened elsewhere — not reconnecting`,
        );
        return;
      }

      // QR shown but never scanned — stop until the owner asks for a new QR
      if (!state.creds.me) {
        qrCodes.delete(userId);
        retryCounts.delete(userId);
        console.log(`QR not scanned for ${userId} — stopped`);
        return;
      }

      // Any other drop: reconnect with backoff (restartRequired is normal right after scanning)
      const attempt = (retryCounts.get(userId) || 0) + 1;
      retryCounts.set(userId, attempt);
      const delay =
        code === DisconnectReason.restartRequired
          ? 1000
          : Math.min(60000, 3000 * attempt);
      console.log(`Reconnecting WhatsApp for ${userId} in ${delay / 1000}s...`);
      setTimeout(() => {
        initWhatsAppClient(userId).catch((e) =>
          console.error("WhatsApp reconnect error:", e.message),
        );
      }, delay);
    }
  });

  sock.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type !== "notify") return;
    for (const m of messages) {
      await handleIncomingMessage(sock, userId, m);
    }
  });

  return sock;
};

export const initWhatsAppClient = async (userId) => {
  userId = userId.toString();
  if (clients.has(userId)) return clients.get(userId);
  if (starting.has(userId)) return starting.get(userId);

  const pending = startSocket(userId)
    .catch((err) => {
      console.error("WhatsApp init error:", err.message);
      return null;
    })
    .finally(() => starting.delete(userId));

  starting.set(userId, pending);
  return pending;
};

// Waits until the business's WhatsApp is connected, starting it if needed
const getReadySocket = async (userId) => {
  userId = userId.toString();

  if (!clients.has(userId)) {
    const settings = await WhatsAppSettings.findOne({ user: userId });
    if (!settings?.connected) throw new Error("WhatsApp not connected");
    await initWhatsAppClient(userId);
  }

  for (let i = 0; i < 30; i++) {
    if (openSockets.has(userId) && clients.has(userId)) {
      return clients.get(userId);
    }
    await sleep(500);
  }
  throw new Error("WhatsApp client not ready");
};

export const getWhatsAppStatus = async (userId) => {
  const settings = await WhatsAppSettings.findOne({ user: userId });
  return {
    connected: settings?.connected || false,
    phoneNumber: settings?.phoneNumber,
  };
};

export const restoreWhatsAppSessions = async () => {
  try {
    const settings = await WhatsAppSettings.find({ connected: true });
    console.log(`Restoring ${settings.length} WhatsApp session(s)...`);

    for (const s of settings) {
      try {
        // Skip (and tidy up) accounts that never finished linking WhatsApp
        if (!(await hasLinkedSession(s.user))) {
          await clearMongoAuthState(s.user);
          await WhatsAppSettings.updateOne({ _id: s._id }, { $set: { connected: false } });
          console.log(`Cleared unlinked WhatsApp session for ${s.user}`);
          continue;
        }
        await initWhatsAppClient(s.user.toString());
        // Small delay between multiple sessions
        await sleep(2000);
      } catch (e) {
        console.error(`Failed to restore session for ${s.user}:`, e.message);
      }
    }
  } catch (err) {
    console.error("Failed to restore WhatsApp sessions:", err.message);
  }
};

export const getWhatsAppQR = async (userId) => {
  userId = userId.toString();
  if (openSockets.has(userId)) return null; // already connected

  if (!clients.has(userId)) await initWhatsAppClient(userId);

  for (let i = 0; i < 30; i++) {
    if (qrCodes.has(userId)) {
      const QRCode = (await import("qrcode")).default;
      return await QRCode.toDataURL(qrCodes.get(userId));
    }
    if (openSockets.has(userId)) return null;
    await sleep(500);
  }
  return null;
};

// Link with phone number instead of QR (for owners who only have one phone).
// Returns an 8-character code the owner types in WhatsApp → Linked devices.
export const getWhatsAppPairingCode = async (userId, phone) => {
  userId = userId.toString();
  if (openSockets.has(userId)) return { connected: true };

  const number = normalizePhone(String(phone || ""));
  if (!/^\d{10,15}$/.test(number)) {
    throw new Error("Enter your WhatsApp number, e.g. 08012345678");
  }

  // Already linked and just reconnecting — no code needed
  const current = clients.get(userId);
  if (current?.authState?.creds?.registered) {
    throw new Error("This WhatsApp is already linked. Please wait a moment and refresh.");
  }

  if (!current) await initWhatsAppClient(userId);

  // Wait until the connection to WhatsApp is ready (the first QR shows it is)
  for (let i = 0; i < 30; i++) {
    if (openSockets.has(userId)) return { connected: true };
    if (qrCodes.has(userId) && clients.has(userId)) break;
    await sleep(500);
  }
  const sock = clients.get(userId);
  if (!sock || !qrCodes.has(userId)) {
    throw new Error("Couldn't reach WhatsApp right now. Please try again.");
  }

  const raw = await sock.requestPairingCode(number);
  const code = String(raw || "").replace(/[^A-Z0-9]/gi, "").toUpperCase();
  if (code.length < 8) throw new Error("Couldn't get a code. Please try again.");
  console.log(`Pairing code created for user ${userId}`);
  return { code: `${code.slice(0, 4)}-${code.slice(4, 8)}` };
};

export const sendRawWhatsAppMessage = async (userId, phone, message) => {
  const sock = await getReadySocket(userId);
  await sock.sendMessage(getWaId(phone), { text: message });
};

//  Human Handoff — owner takes over
export const takeOverConversation = (userId, phone) => {
  setMemory(userId, phone, { handedOff: true });
  console.log(`Owner took over conversation with ${phone}`);
};

export const releaseConversation = (userId, phone) => {
  setMemory(userId, phone, { handedOff: false });
  console.log(`Bot restored for conversation with ${phone}`);
};

export const disconnectWhatsApp = async (userId) => {
  userId = userId.toString();
  const sock = clients.get(userId);
  clients.delete(userId);
  qrCodes.delete(userId);
  openSockets.delete(userId);
  retryCounts.delete(userId);

  if (sock) {
    manualStops.add(userId);
    try {
      await sock.logout(); // unlinks this device from the owner's WhatsApp
    } catch (e) {
      console.log("Logout error ignored:", e.message);
      try {
        await sock.end(undefined);
      } catch {}
    }
  }

  await clearMongoAuthState(userId).catch(() => {});
  await WhatsAppSettings.findOneAndUpdate(
    { user: userId },
    { connected: false },
  );
};

// NEW: shared invoice details for every message
export const buildInvoiceDetails = (
  invoice,
  { payment = true, delivery = true, notes = true } = {},
) => {
  const day = (d) => dayjs(d).format("D MMM YYYY");
  const d = invoice.delivery;

  const items = (invoice.items || [])
    .map(
      (item) =>
        `  • ${item.name} x${item.quantity} — ${fmtN(item.total || item.quantity * item.unitPrice)}` +
        (item.description ? `\n    _${item.description}_` : ""),
    )
    .join("\n");

  let text =
    `📅 *Date:* ${day(invoice.invoiceDate || invoice.createdAt)}\n` +
    (invoice.dueDate ? `⏰ *Due Date:* ${day(invoice.dueDate)}\n` : "") +
    (items ? `\n*Items:*\n${items}\n` : "") +
    `\n🧾 *Subtotal:* ${fmtN(invoice.subtotal)}\n` +
    (invoice.discountPercent > 0
      ? `🏷️ *Discount (${invoice.discountPercent}%):* -${fmtN(invoice.discountAmount)}\n`
      : "") +
    `💰 *Total:* ${fmtN(invoice.totalAmount)}\n`;

  if (payment) {
    text +=
      (invoice.amountPaid > 0 ? `✅ *Paid:* ${fmtN(invoice.amountPaid)}\n` : "") +
      (invoice.balance > 0
        ? `⚠️ *Balance Due:* ${fmtN(invoice.balance)}\n`
        : `✅ *Fully Paid*\n`);
  }

    if (payment && invoice.amountPaid > 0) {
    if (invoice.paymentMethod) {
      const method = invoice.paymentMethod
        .replace(/_/g, " ")
        .replace(/\b\w/g, (l) => l.toUpperCase());
      text += `💳 *Payment Method:* ${method}\n`;
    }
    if (invoice.paymentDate)
      text += `🗓️ *Payment Date:* ${day(invoice.paymentDate)}\n`;
  }

  if (notes && invoice.notes) text += `\n📋 *Notes:* ${invoice.notes}\n`;

  if (delivery && d?.enabled) {
    const status =
      { shipped: "Shipped", delivered: "Delivered" }[d.status] ||
      "Order created & being prepared";

    let feeLine = "";
    if (d.feeType === "fixed" && d.fee > 0)
      feeLine = `💰 *Delivery Fee:* ${fmtN(d.fee)}\n`;
    else if (d.feeType === "free") feeLine = `🎉 *Delivery:* FREE\n`;
    else if (d.feeType === "pay_on_delivery")
      feeLine =
        d.fee > 0
          ? `🚗 *Delivery Fee:* ${fmtN(d.fee)} — pay the rider directly\n`
          : `🚗 *Delivery Fee:* Pay rider on delivery\n`;

    text +=
      `\n🚚 *Delivery:* ${status}\n` +
      feeLine +      
      (d.method === "park" && d.parkName ? `🚌 *Park pickup:* ${d.parkName}\n` : "") +
      (d.address ? `📍 *Address:* ${d.address}\n` : "") +
      (d.estimatedDate ? `📅 *Est. Delivery:* ${day(d.estimatedDate)}\n` : "") +
      (d.notes ? `📝 *Delivery Notes:* ${d.notes}\n` : "");
  }

  return text;
};

export const sendWhatsAppMessage = async ({
  userId,
  invoice,
  type = "invoice",
  businessName = "Trackeet",
  refundAmount, // NEW
}) => {
  const settings = await WhatsAppSettings.findOne({ user: userId });
  if (!settings?.connected) throw new Error("WhatsApp not connected");

  const sock = await getReadySocket(userId);
  const customer = invoice.customer;
  const invNo = noLink(invoice.invoiceNumber);
  const hello = `Hello ${customer.name} 👋\n\n`;
  const sign = `_${businessName} · gettrackeet.com_`;

  let msg = "";

  if (type === "invoice") {
    msg =
      hello +
      `Here is your invoice from *${businessName}*:\n\n` +
      `📄 *Invoice:* ${invNo}\n` +
      buildInvoiceDetails(invoice) +
      `\nThank you for your business! 🙏\n_Powered by ${businessName} · gettrackeet.com_`;
  } else if (type === "reminder") {
    msg =
      hello +
      `⏰ This is a friendly reminder that invoice *${invNo}* from *${businessName}* is due soon.\n\n` +
      buildInvoiceDetails(invoice) +
      `\nPlease arrange payment at your earliest convenience.\n\n${sign}`;
  } else if (type === "overdue") {
    msg =
      hello +
      `⚠️ Your invoice *${invNo}* from *${businessName}* is *OVERDUE*.\n\n` +
      buildInvoiceDetails(invoice) +
      `\nPlease make payment as soon as possible to avoid any issues.\n\n${sign}`;
  } else if (type === "receipt") {
    msg =
      hello +
      `Payment received! ✅\n\n` +
      `Invoice *${invNo}* has been marked as *${invoice.balance > 0 ? "PARTLY PAID" : "PAID"}*.\n\n` +
      buildInvoiceDetails(invoice) +
      `\nThank you for your business! 🙏\n\n${sign}`;
  } else if (type === "refund") {
    msg =
      hello +
      `↩️ Invoice *${invNo}* has been *REFUNDED*.\n\n` +
      buildInvoiceDetails(invoice, { payment: false, delivery: false, notes: false }) +
      `\n💸 *Refund Amount:* ${fmtN(refundAmount ?? invoice.totalAmount)}\n` +
      `📅 *Refund Date:* ${dayjs().format("D MMM YYYY")}\n` +
      (invoice.refundReason ? `📋 *Reason:* ${invoice.refundReason}\n` : "") +
      `\nYour refund will be processed shortly. Please contact us if you have any questions.\n\n${sign}`;
  }

  await sock.sendMessage(getWaId(customer.phone), { text: msg });

  await WhatsAppLog.create({
    user: userId,
    customer: customer._id,
    invoice: invoice._id,
    type,
    message: msg,
    status: "sent",
  });
};

export const sendWhatsAppImage = async (userId, phone, imageUrl, caption) => {
  const sock = await getReadySocket(userId);
  const waPhone = getWaId(phone);

  try {
    await sock.sendMessage(waPhone, { image: { url: imageUrl }, caption });
    console.log(`✅ Image sent to ${phone}`);
  } catch (err) {
    console.error("Image send failed:", err.message);
    // Fallback: send the caption with the photo link
    await sock.sendMessage(waPhone, {
      text: `${caption}\n\n📷 View photo: ${imageUrl}`,
    });
  }
};

// Invoice photos after the invoice text, with helpful captions (max 4)
export const sendInvoicePhotos = async (userId, phone, invoice) => {
  const photos = (invoice.productPhotos || []).filter(Boolean).slice(0, 4);
  if (!photos.length) return;

  const items = invoice.items || [];
  const invNo = noLink(invoice.invoiceNumber || "");

  for (let i = 0; i < photos.length; i++) {
    let caption;
    if (items.length === 1) {
      // One item: every photo is that item
      const it = items[0];
      caption =
        i === 0
          ? `🛍️ *${it.name}* ×${it.quantity} — ${fmtN(it.total || it.quantity * it.unitPrice)}`
          : `📷 *${it.name}* (${i + 1}/${photos.length})`;
    } else {
      caption = `📷 Photo ${i + 1} of ${photos.length} · Invoice ${invNo}`;
    }
    await sendWhatsAppImage(userId, phone, photos[i], caption);
    await sleep(400); // keep them in order
  }
};
