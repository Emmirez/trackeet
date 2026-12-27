// Starter help guides. Added automatically the first time the help centre is opened
// (only if there are no guides yet). Edit them any time in Admin → Help & Support.

export const HELP_SEED = [
  // ── Getting started ──
  {
    title: "Getting started with Trackeet",
    slug: "getting-started",
    category: "getting-started",
    summary: "Set up your business, store and WhatsApp in a few minutes.",
    pages: ["dashboard"],
    link: "/dashboard/settings",
    keywords: "start begin setup new account first",
    order: 1,
    body: `Welcome to Trackeet! Here's the quickest way to get selling.

1. Go to **Settings → Store Info** and add your business name, logo, address and phone number.
2. Go to **Products** and add your first products with photos and prices.
3. Go to **WhatsApp** and scan the QR code to link your business WhatsApp.
4. Copy your store link from the **Products** page and share it on your WhatsApp status, Instagram and Facebook.

Tip: customers can order on WhatsApp or pay online, so set up **Orders → Delivery & Payments** too.`,
  },
  {
    title: "Share your store link",
    slug: "share-store-link",
    category: "getting-started",
    summary: "Find your store link and QR code and share them with customers.",
    pages: ["products", "dashboard"],
    link: "/dashboard/products",
    keywords: "link url share qr code status instagram",
    order: 2,
    body: `Your store has its own link, like gettrackeet.com/store/yourname.

1. Open **Products**. Your link is shown at the top under **Your Storefront**.
2. Tap the **copy** button to copy it, or the **QR** button to download a QR code you can print.
3. Tap **View Store** to see it the way customers do.

Share it on your WhatsApp status, Instagram bio, Facebook page and flyers. When shared on WhatsApp or Facebook, the link shows your store's name and picture.`,
  },

  // ── Store & products ──
  {
    title: "Add a product",
    slug: "add-product",
    category: "store",
    summary: "Add photos, price, stock and details for a product.",
    pages: ["products"],
    link: "/dashboard/products",
    keywords: "new product item upload photo price",
    order: 10,
    body: `1. Open **Products** and tap **Add Product** (the button name depends on your business type).
2. Add up to **5 photos**. They're compressed automatically so your store loads fast.
3. Enter the **name**, a short **description** and the **price**. Prices are in whole naira.
4. To show a discount, enter the old price in **Original Price**.
5. Enter a **Stock Count**, or leave it empty for unlimited.
6. Choose visibility options like **Featured** or **New Arrival**, then save.

Your product appears on your store straight away.`,
  },
  {
    title: "Add sizes, colours and other options",
    slug: "product-variants",
    category: "store",
    summary: "Let customers choose size, colour, storage and more.",
    pages: ["products"],
    link: "/dashboard/products",
    keywords: "variant size colour color option storage material",
    order: 11,
    body: `When adding or editing a product, scroll to **Variants**.

1. Tap a ready-made option such as **Size** or **Color** (the options depend on your business type).
2. Tap the suggestions to add them, like **S, M, L, XL**, or type your own. You can type several at once separated by commas, e.g. *Black, Navy Blue, Brown*.
3. Save the product.

Customers must choose each option before ordering, and their choice shows on the order.`,
  },
  {
    title: "Stock and low-stock alerts",
    slug: "low-stock-alerts",
    category: "store",
    summary: "Get a dashboard and WhatsApp alert before a product runs out.",
    pages: ["products", "sales"],
    link: "/dashboard/products",
    keywords: "stock inventory low out of stock alert quantity",
    order: 12,
    body: `Trackeet can warn you when a product is running low.

1. Give your products a **Stock Count**.
2. Open **Products → Analytics** and set **Alert me when stock is at or below** (3 by default).
3. To use a different level for one product, edit it and fill in **Low-stock alert at**.

Stock goes down automatically when an online order is paid, or when you record a **Quick Sale** using the **📦 Products** button. You'll get one alert per product on your dashboard and WhatsApp. It alerts again after you restock it.`,
  },
  {
    title: "Coupons and discounts",
    slug: "coupons",
    category: "store",
    summary: "Create discount codes customers can use on your store.",
    pages: ["coupons"],
    link: "/dashboard/coupons",
    keywords: "coupon discount code promo offer percent",
    order: 13,
    body: `1. Open **Coupons** and create a new coupon.
2. Choose a **percentage** or **fixed amount** discount.
3. Optionally set a minimum order, a usage limit and an expiry date.
4. Share the code with your customers.

Customers enter the code in their cart. It works for both WhatsApp orders and online payment.`,
  },
  {
    title: "Store banners and announcements",
    slug: "store-banners",
    category: "store",
    summary: "Show a promotion banner at the top of your store.",
    pages: ["banners"],
    link: "/dashboard/banners",
    keywords: "banner announcement promotion sale message top",
    order: 14,
    body: `1. Open **Banners** and create a banner.
2. Add a title and message, e.g. *20% off all sneakers this week*.
3. Turn it on. It shows at the top of your store until you turn it off.`,
  },

  // ── Orders & payments ──
  {
    title: "Accept online payments on your store",
    slug: "online-payments",
    category: "orders",
    summary: "Let customers pay by card, transfer or USSD with Paystack.",
    pages: ["orders"],
    link: "/dashboard/orders",
    keywords: "paystack payment pay online card transfer ussd bank payout",
    order: 20,
    body: `1. Open **Orders → Delivery & Payments**.
2. Under **Payout account**, choose your bank and enter your 10-digit account number. Check that the name shown is yours, then save.
3. Set your **store location**, **pickup** address and **delivery** fees, then tap **Save delivery settings**.

When the top card says **Online payment is live**, customers see **Buy now / Pay online** on your store. Money goes straight to your bank account. Customers pay Paystack's small fee, and Trackeet keeps a small commission per sale (lower on paid plans).`,
  },
  {
    title: "Set delivery fees and pickup",
    slug: "delivery-fees",
    category: "orders",
    summary: "Charge by city, state or other states, or offer free pickup.",
    pages: ["orders"],
    link: "/dashboard/orders",
    keywords: "delivery fee shipping pickup state city free delivery",
    order: 21,
    body: `In **Orders → Delivery & Payments**:

- **Pickup (free):** turn it on and add the address customers collect from.
- **Within your city** and **Other cities in your state:** set a fee for each.
- **Other states:** set one default fee, then add custom prices for specific states if you like.
- **Free delivery on orders above:** leave empty to always charge delivery.

Customers see the right fee at checkout based on the state they choose.`,
  },
  {
    title: "Manage your online orders",
    slug: "manage-orders",
    category: "orders",
    summary: "Move orders from new to delivered and keep customers updated.",
    pages: ["orders"],
    link: "/dashboard/orders",
    keywords: "order status processing shipped delivered ready cancel refund",
    order: 22,
    body: `Paid online orders appear in **Orders**. You also get a WhatsApp message for each one.

1. Tap **Start processing** when you begin preparing it.
2. Tap **Ready for pickup** or **Mark as shipped**.
3. Tap **Mark as collected** or **Mark as delivered** when it's done.

Each step sends the customer a WhatsApp update with a link to track their order. If you **cancel** a paid order, contact Trackeet support to refund the customer.`,
  },
  {
    title: "How customers track their orders",
    slug: "order-tracking",
    category: "orders",
    summary: "Customers follow their order with a link or their order number.",
    pages: ["orders"],
    link: "/dashboard/orders",
    keywords: "track tracking order number progress customer",
    order: 23,
    body: `After paying, customers get a WhatsApp receipt with a **Track your order** link. It shows each step and when it happened.

They can also tap **Track** on your store and enter their order number (it starts with **ORD-**, or **INV-** for invoices).`,
  },
  {
    title: "Unpaid checkout reminders",
    slug: "unpaid-reminders",
    category: "orders",
    summary: "Customers who don't finish paying get one WhatsApp reminder.",
    pages: ["orders"],
    link: "/dashboard/orders",
    keywords: "abandoned cart reminder unpaid checkout nudge",
    order: 24,
    body: `If a customer starts checkout but doesn't pay, Trackeet sends them **one** WhatsApp reminder after about an hour, with a link to complete payment.

Unpaid checkouts expire after 48 hours. You can turn reminders off in **Orders → Delivery & Payments**. Reminders are sent from your linked WhatsApp, so keep it connected.`,
  },
  {
    title: "Record an in-store sale (Quick Sales)",
    slug: "quick-sales",
    category: "orders",
    summary: "Record sales made in person or on WhatsApp.",
    pages: ["sales"],
    link: "/dashboard/sales",
    keywords: "quick sale record walk in cash pos sale",
    order: 25,
    body: `1. Open **Quick Sales** and start a new sale.
2. Tap **📦 Products** to pick a product (this fills in the price and updates your stock), or type an item name.
3. Add the quantity, payment method and customer if you like, then save.

Tip: when you confirm a WhatsApp order, record it here so your stock and reports stay correct.`,
  },

  // ── Invoices ──
  {
    title: "Create and send an invoice",
    slug: "create-invoice",
    category: "invoices",
    summary: "Make a professional invoice and send it on WhatsApp.",
    pages: ["invoices"],
    link: "/dashboard/invoices/new",
    keywords: "invoice bill receipt send customer pdf",
    order: 30,
    body: `1. Open **Invoices** and tap **New Invoice**.
2. Choose or add the customer, then add your items and prices.
3. Add a discount, tax or delivery fee if needed, and a due date.
4. Save, then send it to the customer on WhatsApp or download the PDF.

Customers can pay online from the invoice, and it's marked paid automatically.`,
  },
  {
    title: "Recurring invoices",
    slug: "recurring-invoices",
    category: "invoices",
    summary: "Bill regular customers automatically every week or month.",
    pages: ["recurring"],
    link: "/dashboard/recurring",
    keywords: "recurring repeat monthly weekly subscription invoice automatic",
    order: 31,
    body: `1. Open **Recurring** and create a recurring invoice.
2. Choose the customer, items and how often (e.g. monthly).
3. Trackeet creates and sends the invoice automatically on schedule.`,
  },

  // ── WhatsApp ──
  {
    title: "Connect your WhatsApp",
    slug: "connect-whatsapp",
    category: "whatsapp",
    summary: "Link your business WhatsApp by scanning a QR code.",
    pages: ["whatsapp"],
    link: "/dashboard/whatsapp",
    keywords: "whatsapp connect qr scan link phone",
    order: 40,
    body: `1. Open **WhatsApp** in your dashboard.
2. On your phone, open WhatsApp → **Linked devices** → **Link a device**.
3. Scan the QR code shown in Trackeet.

Once connected, your store's WhatsApp order button uses this number, and Trackeet can send receipts, order updates and auto-replies from it. Keep your phone online now and then so the link stays active.`,
  },
  {
    title: "WhatsApp auto-replies",
    slug: "whatsapp-auto-replies",
    category: "whatsapp",
    summary: "Answer common customer messages automatically.",
    pages: ["whatsapp"],
    link: "/dashboard/whatsapp",
    keywords: "auto reply bot automatic message whatsapp answer",
    order: 41,
    body: `In **WhatsApp**, set up automatic replies for messages like greetings, prices or opening hours.

Customers get an instant answer even when you're busy, and you can reply personally any time.`,
  },

  // ── Domain ──
  {
    title: "Use your own domain",
    slug: "custom-domain",
    category: "domain",
    summary: "Open your store on yourbrand.com (Business and Enterprise).",
    pages: ["domain", "settings"],
    link: "/dashboard/domain",
    keywords: "domain custom website dns cname a record namecheap",
    order: 50,
    body: `Available on the **Business** and **Enterprise** plans.

1. Buy a domain from any registrar (Namecheap, Whogohost, GoDaddy...).
2. Open **Domain** in your dashboard and enter it, e.g. *trendova.com* or *shop.trendova.com*.
3. Trackeet shows the record(s) to add. In your registrar's DNS settings, add them as **new** records. Your other records stay the same.
4. Tap **Check now**. It usually goes **Live** within minutes, though it can take a few hours. SSL (https) is added for you.`,
  },

  // ── Subscription & billing ──
  {
    title: "Plans and upgrading",
    slug: "plans",
    category: "billing",
    summary: "Compare plans and upgrade or renew your subscription.",
    pages: ["subscription"],
    link: "/dashboard/subscription",
    keywords: "plan upgrade price subscription starter business enterprise renew",
    order: 60,
    body: `Open **Subscription** to see the plans and upgrade.

- **Free:** get started with a store and the basics.
- **Starter:** more products and invoices, Meta Pixel, and a lower online sale fee.
- **Business:** unlimited products, your own domain, team members and more.
- **Enterprise:** everything, for larger businesses.

Pay monthly or yearly (yearly saves 20%).`,
  },
  {
    title: "Track your Facebook & Instagram ads (Meta Pixel)",
    slug: "meta-pixel",
    category: "billing",
    summary: "See which ads bring sales (Starter plan and above).",
    pages: ["settings"],
    link: "/dashboard/settings",
    keywords: "facebook instagram ads pixel meta tracking marketing",
    order: 61,
    body: `1. In Facebook **Events Manager**, create a Meta Pixel and copy its **Pixel ID**.
2. In Trackeet, go to **Settings → Store Info** and paste it under **Meta Pixel**.

Trackeet reports store visits, product views, add to cart, checkouts, online purchases and WhatsApp order taps, so Facebook can show which ads lead to sales.`,
  },
];