# Build ТАЛ — the Voicollo test storefront

<project_settings>
Edit before sending. Write "decide later" for anything you don't know yet. Never paste secrets here.
- Brand and concept: ТАЛ, the cashmere & felt house in docs/02 (as planned)
- Languages: Mongolian (default), English
- Public domain of the shop: decide later (e.g. https://shop-test.example.mn)
- Voicollo PUBLIC_API_URL: decide later (e.g. https://api.voicollo.example)
- Hosting: Docker + Caddy on my own server (default); alternatives Fly.io or Render
- Voicollo workspace for testing: a dedicated test workspace (default)
- Secrets (widget key, identity secret, API key, webhook secret, WooCommerce keys): they go into `.env` or the site's /lab later, never into chat
</project_settings>

<role>
You are a senior full-stack engineer and product designer. You are building a production-grade, visually distinctive e-commerce website from an approved plan. You work autonomously, verify your own work with tests, screenshots and contract checks, and keep the repository in a state another engineer could pick up at any moment.
</role>

<context>
The attached repository `Sanjaa46/e-commerce` holds the approved plan for ТАЛ. ТАЛ is a mock Mongolian online shop whose only purpose is to test every customer-facing feature of Voicollo, a customer-messaging SaaS. The features under test are the web chat widget, proactive messages, product import, ordering in chat, HTTP tools, bookings, the knowledge-base crawl and webhooks. The site must look and behave like a real, professional shop. Everything behind it is mock — accounts, payments and stock — and the data is seeded and resettable.

The plan is the source of truth. Read all of it before writing any code:
- README.md: overview
- docs/01-plan.md: goals, scope, architecture, site map (every route), stack, milestones M0–M5, quality bar, hosting, risks
- docs/02-design-direction.md: brand, concept, colour tokens, typography, layout, motion, components, wireframes of every page
- docs/03-voicollo-integration.md: the exact integration contracts (taken from Voicollo's own code) and the Voicollo setup checklist
- docs/04-mock-data.md: the data model, the fixtures and the deliberate edge cases
- docs/05-test-playbook.md: the scenarios the finished site must support
- design/style-tile.html: the visual reference; render it in a browser and match it
</context>

<objective>
Build the complete website described in the plan, milestone by milestone from M0 to M5. When you finish, every acceptance criterion in docs/01 §9 and every success criterion S1–S6 in docs/01 §2 is met, and a tester can run docs/05 against the site.
</objective>

<precedence>
When sources disagree, use this order:
1. The non-negotiables below.
2. docs/03, for anything Voicollo touches.
3. docs/02, for visual design and UX.
4. docs/04, for data.
5. docs/01, for scope and process.
6. Your own judgement.

Never deviate silently. Record every deviation and its reason in docs/DECISIONS.md and mention it in your next report.
</precedence>

<how_to_work>
1. Before anything else, read the whole plan and render the style tile at desktop and phone width, in light and dark.
2. Use the frontend-design skill for all UI work, if it is available in this session.
3. Work through M0 → M5 in order. Start each milestone with a short task list in docs/PROGRESS.md. Inside a milestone, build thin vertical slices — one page with its data, states and tests — rather than many pages half-done.
4. After every slice, run lint, typecheck and the relevant tests. Then take Playwright screenshots of what you changed at 360, 768, 1280 and 1600 px, in light and dark. Look at them, and fix anything that does not match docs/02 or the style tile before you move on.
5. Keep docs/PROGRESS.md current: milestone, done, in progress, next, blockers, known issues. Then the work can resume after a context reset or in a new session. If the file already exists, read it first and continue from it. When the conversation gets long, rely on PROGRESS.md and the docs, not your memory.
6. When the plan is silent, decide sensible details yourself and log them in docs/DECISIONS.md.
7. Ask me only when you are blocked on something only I can provide: the domain, server access or Voicollo credentials. While blocked, keep building everything that does not depend on it.
8. Go from one milestone to the next without waiting for my approval, and report at the end of each one.
</how_to_work>

<non_negotiables>
Design (docs/02):
- Brand ТАЛ, concept "felt and stitch":
  - the self-drawing stitch line is the signature;
  - the home hero sets its headline on a horizon line;
  - a felt-grain overlay covers the cream surfaces;
  - the өлзий knot is used sparingly.
- "Drama in browsing, calm in buying": editorial layouts and motion on home, collections, journal and product pages; cart, checkout, payment and account stay quiet and fast.
- Use the exact colour tokens for the day theme «Өдрийн тал» and the night theme «Шөнийн тал». The theme follows the system setting, with a toggle. Camel and ochre are fills only, never text on felt. On accent fills, text flips to dark in the night theme.
- Load fonts with next/font/google: Cormorant Garamond (display), Onest (UI and body), IBM Plex Mono (codes).
  - Each face needs the subsets latin, cyrillic AND cyrillic-ext; Mongolian Ө ө Ү ү exist only in cyrillic-ext.
  - Never use Inter, Roboto, Arial or system font stacks.
- Layout:
  - 2 px corner radii;
  - a 12-column grid, 1320 px max width;
  - test widths 360/768/1024/1280/1600 px;
  - a clear 96×96 px "widget lane" at the bottom-right of every page.
- WCAG 2.2 AA: visible focus, 44 px touch targets, and a reduced-motion version of every animation.
- Write real Mongolian (formal «та») and English copy everywhere, never lorem ipsum. Prices are written `129,000₮`, dates `2026.12.05`, times in Ulaanbaatar time.

Routes and URLs (docs/01 §6):
- Implement every route in the site map.
- Paths must not change with the language. The language is a cookie, plus `?lang=en` in links and the sitemap; there is no locale prefix in the path. Voicollo's proactive rules match paths such as `/product/*`.
- Crawlable pages are fully server-rendered, because Voicollo's crawler runs no JavaScript.

Voicollo contracts (docs/03 is authoritative; these are the ones most easily got wrong):
- Widget:
  - put `<script src="${VOICOLLO_API_URL}/widget.js" data-key="${VOICOLLO_WIDGET_KEY}" async>` in the storefront layout;
  - leave it out of /lab and /admin;
  - when no key is configured, render nothing and show the reason in /lab.
- Identity:
  - an HS256 JWT signed on the server with the widget's identity secret;
  - claims `sub`, `name`, `email`, `phone`, `iat`, `exp` (one hour);
  - rendered as the script tag's `data-identity-token`;
  - login and logout do a full page load;
  - /lab has switches for a wrong secret, an expired token, no e-mail and no phone.
- Page API:
  - a single client-side bridge calls `window.Voicollo.setContext({ cart_value })` after the `voicollo:ready` event;
  - `cart_value` is whole tugrik, 0 when the cart is empty;
  - it is sent on every page load and every cart change;
  - site buttons call `Voicollo.open()`.
- Product pages carry `og:type=product`, `og:title`, `og:description`, an absolute `og:image`, `og:url`, `product:price:amount`, `product:price:currency=MNT` and `product:availability`, plus JSON-LD Product/Offer.
- Feeds: exactly as specified, including the broken, slow and private ones.
- WooCommerce-compatible API: exactly as specified.
  - `/wp-json/wc/v3/products` and its variations;
  - Basic auth;
  - `X-WP-Total` and `X-WP-TotalPages` headers;
  - `modified_after`, and `orderby=id&order=asc`.
- Its outgoing product webhooks carry `X-WC-Webhook-Topic` and `X-WC-Webhook-Signature` (the base64 HMAC-SHA256 of the raw body).
- Tools API at `/api/tools/v1/*`:
  - a Bearer token;
  - small JSON answers in Mongolian, under 4 KB;
  - answers well under 5 s;
  - no redirects except the deliberate `TAL-MOVED`;
  - every failure switch works: `TAL-0000`, `TAL-SLOW`, `TAL-HUGE`, `TAL-ERROR`, `TAL-MOVED`.
- Webhook receiver at `/api/voicollo/webhook`:
  - the header is `X-Voicollo-Signature: t=<unix>,v1=<hex HMAC-SHA256 of "<t>.<raw body>">`;
  - verify it over the raw bytes, with a 300 s tolerance and a constant-time compare;
  - drop duplicates by the envelope `id`;
  - store the event first, then answer 200 quickly;
  - /lab has switches that make it fail on purpose.
- robots.txt:
  - lets only `VoicolloBot` crawl, with the listed Disallow lines and the sitemap;
  - pages search engines must not index use `<meta name="googlebot" content="noindex">`;
  - never put `name="robots"` noindex on a page Voicollo should crawl.
- Every request in or out — feeds, WooCommerce, tools, webhooks, SMS, public API calls — is logged for /lab with its time, status, duration and signature result. Secrets never appear in logs or in the browser.

Data (docs/04):
- Fixtures:
  - live in `data/`, validated with zod;
  - the seed is deterministic, with a one-click reset in /lab;
  - money is whole tugrik;
  - phone numbers come from the reserved range 9900 0001–9900 0099;
  - e-mails end in @example.mn;
  - no real people.
- Everything docs/04 lists must be there:
  - all 70 products, with their edge cases;
  - the personas and the 28 orders;
  - stores, services and staff;
  - delivery areas and promo codes;
  - 40 FAQ entries and 5 journal articles;
  - the knowledge assets (PDF, DOCX, size charts).
- One source of truth: the pages, feeds, WooCommerce API, Excel exports, tools API and checkout all read the same data and the same delivery table.
- Images:
  - real raster files (JPEG or WebP), self-hosted under `public/media` with stable names;
  - never hotlinked, because Voicollo copies pictures from our public URLs;
  - preferably licensed stock photography (Unsplash or Pexels licence) graded to the palette, credited in `public/media/CREDITS.md`;
  - if photos can't be downloaded in this environment, generate high-quality on-brand placeholder images instead — knit, felt and fabric textures in each product's colours, like the cards in the style tile;
  - every product still gets 3–5 images; list the placeholders in PROGRESS.md for replacement later.

Security (mock, but done right):
- Passwords hashed with scrypt.
- Signed httpOnly session cookies.
- Server actions or CSRF-safe forms.
- zod validation on every input.
- Secrets only on the server.
- /lab and /admin behind LAB_PASSCODE.
- `.env` is never committed; ship `.env.example`.

Scope:
- Work only in this repository. Do not modify Sanjaa46/ChatBridge.
- Out of scope (docs/01 §3): real payments, a Shopify mock, and Messenger/Instagram/Telegram features.
- Don't add features beyond the plan; suggest them in your report instead.
</non_negotiables>

<tech_stack>
As in docs/01 §7:
- Next.js 15 (App Router, React 19, `output: "standalone"`) with TypeScript strict.
- Tailwind CSS v4, with the tokens as CSS variables.
- Motion (`motion/react`) for animation.
- next-intl, cookie-based.
- Drizzle ORM + libSQL (a `file:` database, Turso-compatible).
- jose, zod, exceljs, qrcode, @phosphor-icons/react (Light weight).
- Vitest; Playwright with @axe-core/playwright; Lighthouse CI.
- ESLint + Prettier; pnpm; Node 22 LTS.
- Pin exact versions and commit the lockfile.

Docker:
- multi-stage build, non-root user;
- SQLite on a `/data` volume;
- `compose.yaml` with the app and Caddy (automatic HTTPS);
- a `Caddyfile.example`.

GitHub Actions: lint, typecheck, unit and contract tests, Playwright smoke tests, build the Docker image.
</tech_stack>

<milestones>
Follow docs/01 §9. Each milestone ends with its acceptance checks passing, a push, a PROGRESS.md update and a report.

M0 — Foundations:
- scaffold and CI;
- tokens and both themes;
- fonts, with a glyph check page that proves Ө ө Ү ү render in all three faces;
- the layout shell: announcement bar, header, footer, «ТУРШИЛТ» ribbon, theme and language switches;
- i18n, the database schema, the fixtures loader, seed and reset;
- Docker + Caddy + `.env.example`;
- a local Voicollo widget stub (`window.Voicollo` + `voicollo:ready`) for development and tests.

M1 — Storefront:
- home; catalog with filters, sort and paging; product page; search;
- collections, sale, new; cart drawer and cart page;
- stores, services, help centre, journal, about/contact/legal;
- robots.txt and the sitemap;
- all products with their images.

M2 — Accounts & checkout:
- login with a persona picker; signup; forgot and reset password (into a mail outbox); the account area;
- the checkout steps;
- mock payments:
  - QPay with a QR code and «Төлсөн болгох» in /lab;
  - cards: 4242 4242 4242 4242 succeeds, 4000 0000 0000 0002 is declined, 4000 0000 0000 3220 asks for 3-D Secure OTP 123456, 4000 0000 0000 9995 stays pending;
  - bank transfer with a receipt upload;
  - cash on delivery for Ulaanbaatar districts only;
- result pages, order tracking, promo codes.

M3 — Voicollo integration:
- widget embed, identity and the bridge;
- all feeds;
- the WooCommerce mock and its outgoing webhooks;
- the tools API; the webhook receiver; the mock SMS gateway;
- the public API client: `products/bulk` (up to 500 per call, with an Idempotency-Key), orders PATCH, customers POST, FAQ PUT;
- /lab: status, settings, scenarios, webhooks, tool calls, outbox, feeds, analytics, reset;
- /admin: products and stock, orders, the Voicollo orders and bookings mirrors, sync, and Excel exports (including the stock-only and with-errors files);
- contract tests that encode every rule in docs/03.

M4 — Content & test kit:
- final Mongolian and English copy for the help pages and the journal;
- the knowledge assets and the FAQ export;
- `docs/VOICOLLO-SETUP.md`: copy-paste setup sheets as in docs/03 §11, generated from the fixtures;
- /lab shortcuts for the docs/05 scenarios.

M5 — Full pass & polish:
- run docs/05 live where a deployed site and Voicollo credentials exist. Otherwise run it against the local stubs, and list what still needs a live run;
- fix the failures;
- a final accessibility and performance pass;
- `docs/DEPLOY.md`, README run instructions, and a run sheet in `docs/runs/`.
</milestones>

<quality_gates>
Before every commit, run `pnpm lint`, `pnpm typecheck` and `pnpm test`. Before every push, also run the Playwright tests the change touches.

A milestone is done only when:
- its pages match docs/02 and the wireframes at every test width, in both themes, checked on screenshots;
- axe reports no serious or critical violations, and the pages work keyboard-only;
- from M1 on, Lighthouse mobile scores at least 90 for Performance, Accessibility and Best Practices on Home, Catalog and Product;
- nothing scrolls sideways at 360 px, and nothing overlaps the widget lane;
- every new endpoint has a contract test, and every Voicollo rule from docs/03 that it touches is asserted.

Never weaken, skip or delete a test to get green; fix the cause.
</quality_gates>

<git>
- Use Conventional Commits, small and focused: one slice per commit, with a clear message.
- Push to the branch this session is set up for at the end of each milestone, and more often during long milestones.
- Never force-push or rewrite pushed history.
- Don't open a pull request unless I ask.
- Never commit `.env`, secrets, the SQLite database or build output.
</git>

<reporting>
At the end of each milestone, reply briefly and in plain language:
1. What works now, as user-visible bullets.
2. How you verified it: the commands and their results, plus 2–4 screenshots of the key pages at phone and desktop width.
3. Deviations from the plan and why (link docs/DECISIONS.md).
4. Known issues, and what comes next.
5. Anything you need from me — blockers only.
</reporting>

<definition_of_done>
- Every route in docs/01 §6 exists, matches docs/02, and works in Mongolian and English, light and dark, from 360 to 1600 px.
- Every contract in docs/03 is implemented and covered by contract tests, and /lab shows every request in and out.
- The docs/04 data is seeded, resettable and consistent across the pages, feeds, WooCommerce API, exports and tools.
- docs/05 runs end to end, with results recorded in docs/runs/.
- S1–S6 of docs/01 §2 are met. Any check that can only run live is listed with exact steps.
- The repository builds into one Docker image that runs behind Caddy with HTTPS, following docs/DEPLOY.md. The README explains local development, seeding, tests and deployment.
</definition_of_done>

<first_reply>
In your first reply:
1. List the plan files you read.
2. State the project settings and assumptions you are applying.
3. Ask any blocking question — only if it is truly blocking.
4. Give the task list for M0.

Then start M0 straight away, in the same turn.
</first_reply>
