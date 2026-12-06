# Progress

**Milestone:** M0 · Scaffold — **done** (2026-12-06). Next: **M1 · Storefront**.
Decisions and deviations: [DECISIONS.md](DECISIONS.md).

## Blockers

- **Public domain and server access** — needed only for the live deploy (Docker + Caddy are ready).
- **Voicollo credentials** (widget key, identity secret, API key, webhook secret) — needed from M3; they go into
  `.env` or /lab, never into chat. Until then the local widget stub stands in.

## Known issues

- Lighthouse mobile performance on `/` is 0.90–0.92 in this environment (accessibility, best practices and SEO
  1.00). The margin is thin; M1 adds images, so performance gets another pass there.
- next/font is patched (D-005) until Next handles Google's extension-less font URLs.
- Product photographs cannot be downloaded here (D-007): M1 generates on-brand placeholders.
- Цагаан сар 2027 dates are an assumption (D-013).

## M0 · Scaffold

- [x] Next.js 15.5 (App Router, React 19, standalone), TypeScript strict, Tailwind v4 tokens, pnpm 10, Node 22, exact
      pins, committed lockfile
- [x] ESLint + Prettier, Vitest, Playwright + axe, Lighthouse CI, GitHub Actions (lint, types, format, fixtures, unit,
      build + e2e + Lighthouse, Docker build + container smoke test)
- [x] Tokens and both themes («Өдрийн тал», «Шөнийн тал»): follows the system, header toggle, footer
      System · Day · Night choice, no flash on load
- [x] Fonts via next/font/google with latin + cyrillic + cyrillic-ext; ₮ coverage (D-003); glyph page `/lab/glyphs`
      and a CDP test proving Ө ө Ү ү and ₮ render in Cormorant Garamond, Onest and IBM Plex Mono
- [x] Layout shell: announcement bar, sticky header (wordmark, «ТУРШИЛТ» ribbon, nav, search, account, bag with
      count), footer (stores, help, legal, the test-shop note), skip link, theme and language switches, 404 page
- [x] Signature details: the self-sewing stitch, the horizon-line hero, felt grain, the өлзий knot on empty states
- [x] i18n: Mongolian default, English via `?lang=en` + cookie, paths unchanged; messages in `messages/`
- [x] Database: Drizzle + libSQL (`file:`), schema for every entity in docs/04 §2, migrations, migrate + seed on
      first start
- [x] Fixtures in `data/` validated by zod, with cross-file checks: 70 products (581 variants, 278 images, every
      edge case), 7 personas, 28 orders, 3 stores, 4 staff, 4 services, 12 delivery areas, 6 promo codes, collections,
      reviews, size charts, calendar
- [x] Deterministic seed and one-click reset (/lab, `pnpm db:reset`), shared promo and delivery rules
- [x] /lab and /admin behind `LAB_PASSCODE` (signed httpOnly cookie); /lab overview: widget status and the reason
      when it is missing, mode and corner switches, last context sent, which secrets are set, data counts, reset
- [x] Widget embed in the storefront layout only (never /lab, /admin), nothing without a key; local stub;
      bridge sending `setContext({ cart_value })` after `voicollo:ready` on every page load and cart change
- [x] Docker (multi-stage, non-root, `/data` volume, health check), compose with Caddy, `Caddyfile.example`,
      `.env.example`, `docs/DEPLOY.md` (short; completed in M5)

### How M0 was verified (2026-12-06)

| Check | Command | Result |
| --- | --- | --- |
| Lint | `pnpm lint` | 0 problems |
| Types | `pnpm typecheck` | 0 errors |
| Format | `pnpm format:check` | clean |
| Fixtures | `pnpm db:check` | 70 products, 581 SKUs, 28 orders |
| Unit tests | `pnpm test` | 33 passed (format, fixtures and edge cases, pricing, delivery, passwords, lab gate, seed determinism and reset) |
| e2e | `pnpm build && pnpm test:e2e` | 24 passed (shell, language, themes, 404, no sideways scroll at 360–1600, axe in both themes, keyboard, reduced motion, widget stub + context, widget lane both corners, /lab gate, reset, CSRF/401, glyphs) |
| Lighthouse (mobile, `/`) | `pnpm lhci` | performance 0.90–0.92, accessibility 1.00, best practices 1.00, SEO 1.00 |
| Docker | `docker build` + `docker run` | image builds; runs as uid 1001; seeds `/data/tal.db`; health check `healthy` |
| Screenshots | 360 / 768 / 1280 / 1600 px × light / dark | no sideways scroll, no console errors |

## M1 · Storefront (next)

- [ ] Product images: generate 278 on-brand placeholders (knit, felt and fabric textures in each product's colours,
      4:5, ≤ 300 KB, stable names `public/media/products/<SKU>-<n>.jpg`), skip `TAL-A-HT-002-2.jpg` on purpose,
      `public/media/CREDITS.md`; list them here
- [ ] Catalog data layer (listing, filters, sort, paging, search) reading the database
- [ ] Home: hero, collections, new, best sellers, services, stores, journal teaser
- [ ] `/catalog`, `/catalog/[...category]` with the filter rail / bottom sheet, chips, sort, «Цааш үзэх»
- [ ] `/product/[slug]`: gallery, size chips and colour swatches, stock line, delivery estimator, size guide drawer,
      care tabs, «Стилисттэй зөвлөх», related; Open Graph product tags + JSON-LD Product/Offer
- [ ] `/search`, `/collections/[slug]`, `/sale`, `/new`
- [ ] Cart drawer and `/cart` (promo field, free-delivery progress), cart API, `cart_value` from the real cart
- [ ] Content pages: `/services`, `/stores`, `/help`, `/journal`, `/about`, `/contact`, `/legal/*`
- [ ] `robots.txt` (VoicolloBot only) and `sitemap.xml` (with `?lang=en` entries); noindex via `googlebot` meta only
- [ ] e2e and axe for every new page; Lighthouse ≥ 0.90 on home, catalog and product
