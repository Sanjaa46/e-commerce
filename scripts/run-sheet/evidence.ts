/*
 * The local run of docs/05 (M5): for each playbook row, the tests that prove the site's
 * side of it against the local stand-ins (the widget stub, local servers for webhooks,
 * the public API and Woo deliveries), and what only a live Voicollo run can show. A test
 * reference is "<spec or unit file> › <words from the test's title>"; a unit test checks
 * that every one still names an existing test.
 */

export type Evidence = { site: string[]; live: string | null };

const e = (file: string, title: string) => `e2e/${file}.spec.ts › ${title}`;
const u = (file: string, title: string) => `tests/unit/${file}.test.ts › ${title}`;
const live = (what: string) => what;

export const EVIDENCE: Record<string, Evidence> = {
  // A. Widget basics
  "W-01": {
    site: [
      e("shell", "loads from the layout and receives cart_value 0"),
      e("lab", "never embeds the widget"),
      e("lab-console", "shows the lights"),
    ],
    live: live("the real launcher appears bottom-right; /lab shows «widget ready»; no console errors"),
  },
  "W-02": { site: [], live: live("Voicollo's start screen, quick questions and the «Хүнтэй ярих» card") },
  "W-03": {
    site: [e("storefront", "help centre: topics and 40 FAQ answers"), u("content-facts", "every area's fee")],
    live: live("the bot answers from the FAQ or the crawled delivery page"),
  },
  "W-04": {
    site: [
      e("storefront", "carries Open Graph product tags"),
      e("shell", "puts metadata in <head> for every user agent"),
    ],
    live: live("the widget shows «Энэ бараа» with the product's name"),
  },
  "W-05": { site: [e("chat-buttons", "calls Voicollo.open()")], live: live("the real widget opens") },
  "W-06": { site: [e("shell", "theme follows the system")], live: live("the widget's theme auto follows the site") },
  "W-07": {
    site: [
      e("storefront", "the phone's sticky add bar stays out of the widget lane"),
      e("shell", "site UI stays out of the 96 × 96 lane"),
    ],
    live: live("the widget goes full screen above the keyboard"),
  },
  "W-08": { site: [], live: live("a paused channel shows nothing") },
  "W-09": {
    site: [u("lab-console", "a timeout blames it")],
    live: live("a disallowed origin: no widget; /lab's origin light turns red"),
  },
  "W-10": { site: [], live: live("Voicollo's message limits") },
  // B. Identity
  "I-01": {
    site: [
      e("voicollo", "logged in, the customer's claims are signed"),
      u("identity", "carries sub, name, email, phone, iat and exp"),
    ],
    live: live("the inbox shows «Батболд Ганбаатар» with e-mail"),
  },
  "I-02": { site: [e("voicollo", "logged out there is no token")], live: live("an anonymous visitor again") },
  "I-03": {
    site: [
      e("voicollo", "lab switches break the token on purpose"),
      e("lab-console", "a row's shortcut sets its starting state"),
    ],
    live: live("the widget still works; the visitor is anonymous"),
  },
  "I-04": { site: [u("identity", "expired an hour ago")], live: live("anonymous; no error shown") },
  "I-05": {
    site: [u("identity", "a phone-only customer's token has no e-mail claim")],
    live: live("the customer has a phone, no e-mail"),
  },
  "I-06": { site: [], live: live("Voicollo suggests merging the widget and Telegram customers") },
  "I-07": {
    site: [e("public-api", "signup also creates the customer"), u("public-api", "POST /customers with the site's id")],
    live: live("the customer exists in Voicollo before the first chat"),
  },
  // C. Proactive messages (rules live in Voicollo; the site supplies pages and cart_value)
  "P-01": { site: [], live: live("R1 after 30 s on a product page, once a visit") },
  "P-02": {
    site: [
      e("lab-console", "on the right side of R2's 150,000₮"),
      u("lab-console", "on the correct side of the playbook thresholds"),
    ],
    live: live("R2's bubble at 160,000₮, none at 140,000₮"),
  },
  "P-03": {
    site: [e("storefront", "keep cart_value in step"), e("lab", "records the context the storefront sent")],
    live: live("Voicollo's visitor context follows the cart"),
  },
  "P-04": { site: [], live: live("R3 on leaving /checkout; never on a phone") },
  "P-05": {
    site: [e("lab-console", "then become a new visitor")],
    live: live("R4's welcome in a fresh window, R5 next time"),
  },
  "P-06": {
    site: [e("storefront", "sale, new and collections are curated listings")],
    live: live("R6 past 60% scroll"),
  },
  "P-07": { site: [e("chat-buttons", "/services")], live: live("R7 after 15 s on /services") },
  "P-08": { site: [], live: live("a bubble starts the conversation with the rule's words") },
  "P-09": { site: [], live: live("× hides the bubble for the visit") },
  "P-10": { site: [], live: live("the rules' counters move") },
  // D. Product import
  "C-01": {
    site: [e("admin", "the export files download behind the passcode"), u("feeds", "Excel: the same header and rows")],
    live: live("Voicollo imports tal-catalog.xlsx"),
  },
  "C-02": {
    site: [u("admin", "the with-errors file carries the four deliberate mistakes")],
    live: live("the preview flags each row"),
  },
  "C-03": { site: [u("admin", "the stock-only file")], live: live("only stock changes") },
  "C-04": {
    site: [u("feeds", "lists all 70 products"), e("feeds", "answer over HTTP with their content types")],
    live: live("the test finds 70; the log counts created and updated"),
  },
  "C-05": { site: [u("feeds", "RSS: the documented item")], live: live("sale prices become prices with old prices") },
  "C-06": {
    site: [u("feeds", "private: 401 without"), e("feeds", "/lab/feeds makes a private-feed token")],
    live: live("fails with a clear reason, then succeeds"),
  },
  "C-07": {
    site: [u("feeds", "an HTML page, an empty list"), e("lab-console", "break the feed and fix it")],
    live: live("a failed read or nothing hidden; the log explains"),
  },
  "C-08": {
    site: [u("admin", "a save changes price, old price, status and stock")],
    live: live("the hidden product disappears from Voicollo"),
  },
  "C-09": {
    site: [u("woo", "pages as the connector asks"), e("woo", "/lab/woo makes read-only keys")],
    live: live("Voicollo's WooCommerce source reads 70"),
  },
  "C-10": {
    site: [u("admin", "Voicollo hears product.updated"), u("woo", "carry the topic, the source")],
    live: live("the new price shows in Voicollo"),
  },
  "C-11": { site: [e("woo", "with a wrong secret the signature fails")], live: live("Voicollo refuses the delivery") },
  "C-12": {
    site: [u("public-api", "sends the whole catalog with a Bearer key")],
    live: live("per-row results from Voicollo in /admin/sync"),
  },
  "C-13": { site: [u("admin", "the with-errors file")], live: live("the private picture address is refused") },
  "C-14": {
    site: [u("feeds", "drafts and hidden ones are listed as such")],
    live: live("the bot never offers «Нууц бүтээгдэхүүн»"),
  },
  // E. Catalog in chat
  "K-01": { site: [], live: live("cards of matching felt slippers only") },
  "K-02": { site: [], live: live("name, price, variants with stock, link") },
  "K-03": {
    site: [e("lab-console", "counts a visit from a chat link")],
    live: live("«Үзэх» opens the product with utm_source=chatbridge"),
  },
  "K-04": {
    site: [e("storefront", "the sold-out coat cannot be added"), u("feeds", "RSS: a sold-out product is out_of_stock")],
    live: live("shown as «Дууссан»"),
  },
  "K-05": { site: [], live: live("the bot asks which «Classic»") },
  "K-06": { site: [e("storefront", "hidden and draft products answer 404")], live: live("«not in our list»") },
  // F. Ordering in chat
  "O-01": { site: [], live: live("Захиалах on a card with sizes") },
  "O-02": {
    site: [u("tools", "get_delivery_quote: names and aliases")],
    live: live("the bot quotes Баянзүрх from the delivery areas"),
  },
  "O-03": { site: [], live: live("Voicollo's checkout link") },
  "O-04": { site: [], live: live("transfer and screenshot in Voicollo's checkout") },
  "O-05": {
    site: [u("webhooks", "order.paid and order.status_changed update the same mirrored order")],
    live: live("the paid order reaches /admin/voicollo-orders"),
  },
  "O-06": {
    site: [
      e("admin", "a chat order from a webhook appears"),
      u("public-api", "PATCH /orders/{id} with the new status"),
    ],
    live: live("the customer is told in the chat"),
  },
  "O-07": { site: [], live: live("the 15-minute hold expires") },
  "O-08": { site: [], live: live("a handoff with reason high_order_value") },
  "O-09": { site: [], live: live("the bot answers from Voicollo's own order") },
  "O-10": {
    site: [e("webhooks", "texts land in the outbox")],
    live: live("Voicollo sends status texts through the gateway"),
  },
  // G. Tools
  "T-01": {
    site: [
      u("tools", "answers exactly as documented for TAL-10023"),
      e("tools", "every call shows in /lab/tool-calls"),
    ],
    live: live("the bot answers from get_site_order_status"),
  },
  "T-02": { site: [u("tools", "get_store_stock")], live: live("per-store stock in the answer") },
  "T-03": { site: [u("tools", "get_size_advice")], live: live("the size the playbook expects") },
  "T-04": { site: [u("tools", "get_delivery_quote")], live: live("fee and days for Darkhan") },
  "T-05": { site: [u("tools", "check_promo_code")], live: live("the discount and its conditions") },
  "T-06": { site: [u("tools", "request_callback")], live: live("a callback request in /lab/tool-calls") },
  "T-07": { site: [u("tools", "TAL-0000 404")], live: live("a graceful «not found»") },
  "T-08": {
    site: [u("tools", "TAL-SLOW has not answered after a second")],
    live: live("Voicollo's 5 s time-out handled"),
  },
  "T-09": { site: [u("tools", "TAL-HUGE over 32 KB")], live: live("a sensible answer after the 32 KB cut") },
  "T-10": {
    site: [u("tools", "TAL-ERROR 500, TAL-MOVED 302")],
    live: live("graceful answers; /lab shows 500 and 302"),
  },
  "T-11": { site: [u("tools", "401 until a token exists")], live: live("the tool fails with 401 after a rotation") },
  // H. Knowledge base
  "N-01": {
    site: [
      e("storefront", "robots.txt lets only VoicolloBot in"),
      e("storefront", "the sitemap lists content"),
      e("lab-console", "robots.txt, the sitemap and pages are logged"),
    ],
    live: live("Voicollo reads the sitemap; /lab shows no closed path read"),
  },
  "N-02": {
    site: [u("content-facts", "14 days, refunds in 3 working days")],
    live: live("«14 хоног» from the returns page"),
  },
  "N-03": {
    site: [
      e("lab-console", "edit the return policy"),
      u("lab-console", "only the edited page's <lastmod> carries the edit time"),
    ],
    live: live("«1 өөрчлөгдсөн»; the bot uses the new text"),
  },
  "N-04": {
    site: [e("lab-console", "retire a help page: 410"), u("lab-console", "the middleware answers 410")],
    live: live("the page leaves Voicollo's knowledge after a complete read"),
  },
  "N-05": {
    site: [
      u("knowledge", "is a two-page A4 PDF"),
      u("knowledge", "is a Word document"),
      e("knowledge", "is served as"),
    ],
    live: live("answers cite the documents"),
  },
  "N-06": {
    site: [u("knowledge", "size charts carry every size's measurements")],
    live: live("the right chart is sent by its tags"),
  },
  "N-07": {
    site: [e("storefront", "content pages render in both languages")],
    live: live("English answers from the ?lang=en pages"),
  },
  // I. Bookings
  "B-01": { site: [e("chat-buttons", "/services")], live: live("free times from staff hours only") },
  "B-02": {
    site: [u("webhooks", "booking.created fills the bookings mirror")],
    live: live("BK-… in the chat and /admin/bookings"),
  },
  "B-03": { site: [], live: live("the second booking is refused") },
  "B-04": {
    site: [u("setup-sheet", "every delivery area, service, staff member and closed day")],
    live: live("2026-12-29 refused"),
  },
  "B-05": { site: [], live: live("the booking is cancelled") },
  "B-06": { site: [], live: live("reminders arrive") },
  // J. Handoff, hours, satisfaction, broadcasts
  "H-01": {
    site: [e("webhooks", "handoffs and ratings show")],
    live: live("a person is asked for; /lab shows the banner"),
  },
  "H-02": { site: [], live: live("«Ажлын цаг бус» on Sunday evening") },
  "H-03": { site: [e("webhooks", "handoffs and ratings show")], live: live("the rating lands in /lab/webhooks") },
  "H-04": {
    site: [e("accounts", "signup checks each field")],
    live: live("only consenting customers get the broadcast"),
  },
  // K. Webhook robustness
  "X-01": {
    site: [u("webhooks", "valid, tampered, wrong secret, stale both ways")],
    live: live("every live event verifies"),
  },
  "X-02": {
    site: [u("webhooks", "/lab failure injection"), e("lab-console", "webhook failure injection from X-02")],
    live: live("Voicollo retries on its schedule"),
  },
  "X-03": {
    site: [u("webhooks", "a repeated event id is acknowledged and ignored")],
    live: live("a resent event is not processed twice"),
  },
  "X-04": { site: [], live: live("Voicollo switches the webhook off after a day of failures (staging only)") },
  // L. Storefront (no Voicollo): the site alone
  "S-01": { site: [e("payments", "a guest's QPay paid from /lab/payments")], live: null },
  "S-02": {
    site: [
      e("payments", "a declined card recovers with 4242"),
      e("payments", "asks for 3-D Secure"),
      e("payments", "a card the bank holds stays pending"),
    ],
    live: null,
  },
  "S-03": { site: [e("payments", "a guest's bank transfer")], live: null },
  "S-04": { site: [e("checkout", "cash on delivery is offered only for Ulaanbaatar's districts")], live: null },
  "S-05": {
    site: [u("pricing", "WELCOME10"), e("checkout", "WELCOME10 is refused for a returning customer")],
    live: null,
  },
  "S-06": { site: [e("accounts", "a password reset goes through the outbox")], live: null },
  "S-07": {
    site: [e("accounts", "the account area shows the customer's own orders"), e("accounts", "the address book")],
    live: null,
  },
  "S-08": { site: [e("payments", "number and phone find an order on any device")], live: null },
  "S-09": {
    site: [
      e("a11y-sweep", "every storefront template is accessible"),
      e("shell", "is accessible in both themes"),
      e("payments", "paying by card works from the keyboard alone"),
    ],
    live: null,
  },
  "S-10": {
    site: ["pnpm lhci › performance ≥ 0.90 on Home, Catalog and Product (medians 0.92, 0.93, 0.92)"],
    live: null,
  },
};
