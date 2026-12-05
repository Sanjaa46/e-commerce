# 01 · Project plan — ТАЛ, the Voicollo test storefront

| | |
| --- | --- |
| Status | Planning |
| Repository | `Sanjaa46/e-commerce` (this repo only; nothing is added to `Sanjaa46/ChatBridge`) |
| Tested product | Voicollo (ChatBridge) v0.1.43 and later |
| Languages | Mongolian (default, formal «та»), English |
| Last updated | 2026-12-05 |

## 1. Summary

ТАЛ is a mock online shop — a Mongolian cashmere & felt house — whose purpose is to exercise every customer-facing
Voicollo feature end to end on a website that looks and behaves like a real, professional Mongolian store. It covers
the web widget and proactive messages, a logged-in customer's identity, product import through every path Voicollo
offers, ordering in chat, order look-ups through HTTP tools, bookings, the knowledge-base crawl, webhooks, the SMS
integration and broadcasts.

The site is honest about being a test: payments, accounts and stock are mock, data is seeded and resettable, and a
test console (`/lab`) makes the Voicollo side of every integration visible — what Voicollo fetched, what it sent,
whether signatures matched.

## 2. Goals and success criteria

**Goals**

1. One place to test every storefront-facing Voicollo feature against realistic data, repeatably.
2. Look like a shop people would trust with a 900,000₮ coat, so demos and screenshots are credible.
3. Make every integration observable from the site: requests in, requests out, signatures, timings.

**Success criteria** (all measurable)

| # | Criterion | How it is checked |
| --- | --- | --- |
| S1 | Every feature in the [test playbook](05-test-playbook.md) has a scenario that passes on the deployed site | Playbook run sheet, all green |
| S2 | A tester can reset to a known state and run the full playbook in under 60 minutes | Timed dry run |
| S3 | Lighthouse (mobile) ≥ 90 for Performance, Accessibility and Best Practices on Home, Catalog and Product | Lighthouse CI on each deploy |
| S4 | WCAG 2.2 AA; Mongolian Ө ө Ү ү render in every typeface | axe in Playwright; glyph check page |
| S5 | Feeds and the WooCommerce mock pass contract tests written from Voicollo's own parsers | Vitest contract suite in CI |
| S6 | Each Voicollo setup step (delivery areas, services, tools, proactive rules) is a copy-paste from a setup sheet | [03 · §11](03-voicollo-integration.md#11-setup-checklist-in-voicollo) |

## 3. Scope

**In scope**

- Storefront: home, catalog and categories, product page, search, collections, sale, cart (drawer and page),
  checkout, mock payment (QPay, card, bank transfer, cash on delivery), result pages, order tracking.
- Accounts (mock): login, signup, forgot and reset password, account area (orders, addresses, profile, wishlist).
- Services and bookings entry points, stores, help centre (FAQ, shipping, returns, payment, sizing, care), journal,
  about, contact, legal pages — server-rendered so Voicollo's crawler can read them.
- Test infrastructure: `/lab` (test console), `/admin` (mock back office), product feeds, a WooCommerce-compatible
  API, an HTTP tools API, a Voicollo webhook receiver, a mock SMS gateway and a client for Voicollo's public API.

**Out of scope (non-goals)**

- Real payments or anything PCI-related; real security hardening of accounts (mock auth — but passwords are still
  hashed and sessions signed).
- Real inventory, ERP or delivery-partner integrations.
- Public SEO: search engines are kept out (`robots.txt`), only `VoicolloBot` may crawl.
- Voicollo's **Shopify** source: it only accepts a `*.myshopify.com` store, which cannot be mocked on our domain.
- Messenger, Instagram and Telegram features (comment → message, moderation, Telegram links): they need those
  platforms' apps, not a website.

> Interpretation: "card" in the brief is read as the **cart** (сагс); product cards are covered too.

## 4. Who uses it

| Who | What they do |
| --- | --- |
| Tester (you) | Runs scenarios, sets up Voicollo from the setup sheets, watches `/lab` |
| Mock customers | Seeded personas with accounts and order history ([04 · §5](04-mock-data.md#5-customers-and-accounts)) |
| Voicollo (a machine client) | Loads the widget, reads feeds, the WooCommerce API, pages and tools; posts webhooks |

## 5. Architecture

```mermaid
flowchart LR
  subgraph Browser
    S[ТАЛ storefront pages]
    W[Voicollo widget.js<br/>in a Shadow DOM]
  end
  subgraph TAL["ТАЛ (Next.js, one Docker image)"]
    P[Pages: RSC + SSG/ISR]
    API[Route handlers]
    DB[(SQLite / libSQL)]
    LAB[/lab and /admin/]
  end
  subgraph V["Voicollo"]
    VA[Voicollo API]
    VW[Worker: imports, crawl,<br/>webhooks, tools]
  end
  S <--> P
  S -- "Voicollo.setContext, open()" --> W
  W <--> VA
  P --- DB
  API --- DB
  VW -- "GET feeds, /wp-json/wc/v3, pages, /api/tools/v1" --> API
  VW -- "POST /api/voicollo/webhook (signed)" --> API
  VW -- "GET /api/mock-sms" --> API
  API -- "WooCommerce product webhooks (signed)" --> VA
  API -- "Public API: products/bulk, orders, customers" --> VA
  LAB --- DB
```

Everything Voicollo calls must be on the **public internet over HTTPS** — Voicollo refuses addresses inside private
networks, and its WooCommerce source and tools accept only `https://` (§11).

## 6. Site map

`Crawl` = readable by `VoicolloBot` and listed in the sitemap. Paths do **not** change with the language (the
language is a cookie, with `?lang=en` for links and the sitemap), so one proactive rule like `/product/*` covers
both languages.

| Route | Purpose | Rendering | Crawl | Voicollo features exercised |
| --- | --- | --- | --- | --- |
| `/` | Home: hero, collections, new, best sellers, services, stores, journal | SSG + ISR | ✓ | proactive (new/returning visitor) |
| `/catalog`, `/catalog/[...category]` | Product listing with filters, sort, paging | SSR | ✓ | proactive (time on page), widget |
| `/product/[slug]` | Product page, variants, stock, size guide, delivery estimate | SSG + ISR | ✓ | «Энэ бараа» card, proactive, `Voicollo.open()`, product cards' «Үзэх» links |
| `/search` | Search results | SSR | — | — |
| `/collections/[slug]`, `/sale`, `/new` | Curated listings | SSG + ISR | ✓ | proactive (scroll depth on `/sale`) |
| `/cart` | Cart page (a drawer opens from everywhere too) | client | — (noindex) | `setContext({ cart_value })`, cart-value rules |
| `/checkout` | Contact → delivery → payment → review | SSR + client | — | exit-intent rule |
| `/checkout/pay/[number]` | Mock gateway: QPay QR, card + 3-D Secure, bank transfer, cash | SSR + client | — | — |
| `/checkout/result/[number]` | Paid, pending, failed | SSR | — | — |
| `/order/track` | Track by order number + phone | SSR | — | mirrors the order-status tool |
| `/login`, `/signup`, `/forgot-password`, `/reset-password/[token]` | Mock auth | SSR | — | identity token after login |
| `/account`, `/account/orders[/number]`, `/account/addresses`, `/account/profile`, `/account/wishlist` | Account area | SSR | — | identified widget visitor |
| `/services`, `/services/[slug]` | Bookable services | SSG | ✓ | bookings in chat, `Voicollo.open()` |
| `/stores`, `/stores/[slug]` | Stores, hours, pickup | SSG | ✓ | knowledge, working hours |
| `/help`, `/help/[topic]` | FAQ, shipping, returns, payment, sizing, care, gift cards, loyalty | SSG | ✓ | knowledge crawl, change detection |
| `/journal`, `/journal/[slug]` | Editorial articles | SSG | ✓ | knowledge crawl |
| `/about`, `/contact`, `/legal/terms`, `/legal/privacy` | Company pages | SSG | ✓ | knowledge crawl |
| `/lab/*` | Test console (passcode) | SSR | — | everything, observed |
| `/admin/*` | Mock back office (admin login) | SSR | — | catalog changes, order mirror, public API |
| `/feeds/*`, `/wp-json/wc/v3/*`, `/api/tools/v1/*`, `/api/voicollo/webhook`, `/api/mock-sms` | Machine endpoints | route handlers | — | product import, tools, webhooks, SMS |
| `/robots.txt`, `/sitemap.xml` | Crawl control | generated | — | knowledge crawl |

## 7. Tech stack

| Concern | Choice | Why |
| --- | --- | --- |
| Framework | **Next.js 15**, App Router, TypeScript (strict) | Server-rendered HTML for the crawler, route handlers for every mock API, one deployable |
| Styling | **Tailwind CSS v4** over CSS custom properties (the design tokens) | Tokens drive light/dark themes; utility speed with a strict token set |
| Motion | **Motion** (`motion/react`) for orchestrated sequences, CSS for micro-interactions | Staggered reveals and FLIP add-to-cart; `prefers-reduced-motion` honoured |
| i18n | **next-intl**, cookie-based, no path prefix | Stable paths for proactive rules; `?lang=en` for links and the sitemap |
| Data | **SQLite / libSQL** + **Drizzle ORM**, JSON fixtures, seed and reset scripts | Deterministic state; a file in Docker, Turso if hosted serverless |
| Auth (mock) | Signed cookie session (`jose`), scrypt password hashes | Realistic flows without real security work |
| Validation | **zod** | One schema for forms, APIs and fixtures |
| JWT for Voicollo | `jose` (HS256) | The widget identity token |
| Files | `exceljs` (Voicollo template .xlsx), `qrcode` (mock QPay QR) | Exports and payment mock |
| Icons | Phosphor Icons, Light weight | Fine 1.5px strokes that match the serif |
| Tests | **Vitest** (units, contracts), **Playwright** (e2e, axe), Lighthouse CI | S3–S5 |
| Quality | ESLint, Prettier, `tsc --noEmit`, GitHub Actions | Every push |
| Runtime | One **Docker** image (Next.js standalone) + Caddy for HTTPS | Public HTTPS on our own server, next to Voicollo |

## 8. Repository layout (target)

```
e-commerce/
├─ app/
│  ├─ (store)/          home, catalog, product, collections, sale, search, services, stores, help, journal…
│  ├─ (checkout)/       cart, checkout, pay, result, order tracking
│  ├─ (account)/        login, signup, password reset, account area
│  ├─ lab/              test console
│  ├─ admin/            mock back office
│  ├─ api/              tools/v1, voicollo/webhook, mock-sms, cart, session…
│  ├─ feeds/            products.json, merchant.xml, products.atom, products.csv, products.xlsx, stock.json…
│  ├─ wp-json/wc/v3/    WooCommerce-compatible products API
│  ├─ robots.ts  sitemap.ts
├─ components/          ui/, layout/, product/, cart/, checkout/, account/, voicollo/, lab/
├─ lib/                 db/, auth/, cart/, pricing/, delivery/, i18n/, voicollo/ (widget, identity, webhooks,
│                       public-api), feeds/, woo/, tools/
├─ data/                fixtures: products, categories, customers, orders, stores, services, delivery-areas,
│                       promos, reviews, faq, articles (mn + en)
├─ messages/            mn.json, en.json
├─ public/media/        products/, editorial/, stores/, docs/ (PDF, DOCX), knowledge/ (size charts), CREDITS.md
├─ e2e/  tests/         Playwright specs, Vitest units and contracts
├─ docs/  design/       this plan, the style tile
├─ Dockerfile  compose.yaml  Caddyfile.example  .env.example
```

## 9. Delivery plan

Estimates are for one developer; each milestone ends deployed and demoable.

| Milestone | Goal | Deliverables | Acceptance | Est. |
| --- | --- | --- | --- | --- |
| **M0 · Foundations** | A skeleton that deploys | Scaffold, CI, design tokens, fonts (with `cyrillic-ext`), layout shell (header, footer, test ribbon), i18n, DB schema, seed and reset, Docker + Caddy, `.env.example` | Deployed at the public HTTPS domain; CI green; glyph check page shows Ө ө Ү ү in all faces | 1.5 d |
| **M1 · Storefront** | Browse like a real shop | Home, catalog + filters, product page (variants, stock, size guide, delivery estimate, OG + JSON-LD), search, collections, sale, cart drawer + page, content pages, robots + sitemap, all 70 products with images | Lighthouse ≥ 90 on Home/Catalog/Product; axe clean; 360 → 1600 px layouts match the wireframes | 4 d |
| **M2 · Accounts & checkout** | Buy (mock) end to end | Login, signup, password reset (mail outbox), account area, checkout steps, payment mocks with success / decline / 3-D Secure / pending, result pages, order tracking, order emails | Playwright: guest and logged-in purchase with each payment method; declined card recovers | 3 d |
| **M3 · Voicollo integration** | Every integration works against a real Voicollo | Widget + identity + `VoicolloBridge`, feeds, WooCommerce mock + outgoing webhooks, tools API, webhook receiver, SMS mock, public API client, `/lab` and `/admin` | Contract suite green; in Voicollo: widget connects, identified visitor shows by name, feed and Woo imports succeed, tools answer, webhooks verified | 5 d |
| **M4 · Content & test kit** | Ready for a tester | Help centre and journal copy (mn + en), PDF/DOCX/size-chart assets, FAQ export, Voicollo setup sheets, scenario shortcuts in `/lab` | A tester sets up Voicollo from the sheets alone, without asking | 2 d |
| **M5 · Full pass & polish** | Proven | Run the whole playbook against Voicollo, fix what fails, record results, final accessibility and performance pass | S1–S6 met; run sheet committed to `docs/runs/` | 2 d |

Total ≈ **17.5 working days**. M1 and M2 can overlap with M3's machine endpoints (feeds, tools), which depend only on
the data layer.

## 10. Quality bar

- **Performance:** product images as responsive WebP/JPEG via `next/image` on pages (feeds expose the plain
  static URLs); fonts self-hosted through `next/font` with `display: swap`; no client JavaScript on content pages
  beyond the widget and the header; LCP < 2.5 s on a mid-range phone.
- **Accessibility:** WCAG 2.2 AA (measured contrast in [02 · §3](02-design-direction.md#3-colour)), visible focus,
  44 px touch targets, labelled forms with inline errors, `aria-live` for cart updates, skip link, reduced motion.
- **Internationalisation:** every string in `messages/mn.json` and `messages/en.json`; prices `129,000₮`; dates
  `2026.12.05`; phone numbers 8 digits; Ulaanbaatar time.
- **Tests:** unit (pricing, delivery fees, promo codes, signatures), contract (feeds, WooCommerce, tools, webhook
  verification — fixtures derived from Voicollo's parsers), e2e (purchase flows, auth, widget bridge with a stub
  widget, lab), axe on every page template, Lighthouse CI.
- **Data hygiene:** no real people, phones or addresses; personas use 8-digit numbers from a reserved range
  (9900 0001 – 9900 0099); every mock e-mail is `@example.mn`.

## 11. Hosting and environments

Voicollo must be able to reach the site: feeds, the WooCommerce API, tools, pages and webhooks are fetched from
Voicollo's servers, which refuse private addresses; tools and the WooCommerce source require `https://`.

| Environment | Where | Purpose |
| --- | --- | --- |
| Local | `pnpm dev` on `localhost:3000` | Building UI; Voicollo pieces stubbed |
| Local + tunnel | Cloudflare Tunnel to a public `https://` name | Testing integrations against Voicollo before deploying |
| Test (main) | Docker + Caddy on a public server (e.g. `https://shop-test.<your-domain>`), SQLite on a volume | The environment the playbook runs against |
| Option | Fly.io / Render with a volume, or Vercel + Turso | If the server is not available |

Configuration is environment variables plus overrides saved from `/lab` (§ table in
[03 · §10](03-voicollo-integration.md#10-configuration)). Secrets never reach the browser except the widget's
public key.

## 12. Risks and mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| The site is not publicly reachable over HTTPS | Feeds, tools, crawl and webhooks all fail | M0 deploys to the public domain first; tunnel for local work |
| Widget's allowed origins don't list the site's origin | Widget silently does nothing | `/lab/voicollo` health check shows the origin to add |
| Image licensing | Can't publish screenshots | Licensed stock only (Unsplash/Pexels licence), credits file |
| Missing Mongolian glyphs (Ө, Ү) | Broken typography | Load `cyrillic-ext`; glyph check page in CI |
| Clock skew breaks webhook signature checks | Valid webhooks rejected | 300 s tolerance; server time via NTP; lab shows the skew |
| Site data and Voicollo data drift apart | Confusing test results | One source of truth (fixtures); `/lab` reset re-seeds the site and re-pushes the catalog |
| A Voicollo change alters a contract | Tests pass here but fail live | Contract fixtures note the Voicollo version; re-check on each Voicollo release |

## 13. Decisions needed

1. **Brand concept** — ТАЛ, a cashmere & felt house (rich variants, services for bookings, care questions for the
   knowledge base). Keep it, or prefer another category (cosmetics, electronics, home)?
2. **Hosting** — the same server as Voicollo under a subdomain (recommended), or Fly.io/Render?
3. **Which Voicollo workspace** — a dedicated test workspace (recommended, so test orders and customers never mix
   with real ones) and its plan's features (catalog, commerce, bookings, web widget, public API, webhooks).
4. **Languages** — Mongolian default with English: confirm.

## 14. Glossary

| Term | Meaning |
| --- | --- |
| PDP / PLP | Product detail page / product listing page |
| Proactive rule | A Voicollo widget rule that shows a bubble before the visitor opens the chat |
| Identity token | A JWT the site signs so the widget knows a logged-in customer |
| Feed | A product file at a URL that Voicollo reads on a schedule |
| Tool | An HTTPS address on the site that Voicollo's bot calls mid-conversation |
| Lab | The site's test console at `/lab` |
