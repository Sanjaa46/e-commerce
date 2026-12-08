# ТАЛ · test storefront for Voicollo

**ТАЛ** (*tal*, "steppe") is a mock online shop — a Mongolian cashmere & felt house — built for one job: to test
every customer-facing feature of [Voicollo](https://github.com/Sanjaa46/ChatBridge) on a realistic, professional
website with mock data.

It exercises the web widget and its proactive messages, a logged-in customer's identity, product import (files,
feeds, a WooCommerce-compatible API and Voicollo's public API), ordering in chat, order look-ups through HTTP tools,
bookings, the knowledge-base crawl, webhooks and the SMS integration. Nothing is really sold: accounts, payments and
stock are mock, the data is seeded and can be reset in one click.

> **Status:** built (M0–M4 done, M5 in progress) and verified against local stand-ins; the run against a live
> Voicollo waits on a public domain and a Voicollo test workspace. Progress: [docs/PROGRESS.md](docs/PROGRESS.md).

## The plan

| Document | What it covers |
| --- | --- |
| [01 · Project plan](docs/01-plan.md) | Goals, scope, architecture, site map, tech stack, milestones, quality bar, hosting, risks, decisions needed |
| [02 · Design direction](docs/02-design-direction.md) | The brand, the visual concept, colour, type, layout, motion, components and wireframes of every page |
| [03 · Voicollo integration](docs/03-voicollo-integration.md) | Exact contracts: widget, identity, proactive rules, feeds, WooCommerce mock, tools API, webhooks, SMS; what to set up in Voicollo |
| [04 · Mock data](docs/04-mock-data.md) | The data model, the seeded catalog, customers, orders, stores, services, delivery areas and deliberate edge cases |
| [05 · Test playbook](docs/05-test-playbook.md) | Feature-by-feature scenarios with steps and expected results, and how to run a full pass |
| [Style tile](design/style-tile.html) | A one-page visual reference: palette, type, buttons, product card, the stitch (open it in a browser) |
| [Build prompt](docs/BUILD-PROMPT.md) | The prompt that builds the site from this plan, milestone by milestone |
| [Progress](docs/PROGRESS.md) · [Decisions](docs/DECISIONS.md) | What is done, how it was verified, known issues; every deviation from the plan and why |
| [Voicollo setup sheets](docs/VOICOLLO-SETUP.md) | Every value to enter in Voicollo, generated from the data (`/lab/setup` shows them with the live address) |
| [Deploying](docs/DEPLOY.md) | Docker + Caddy on a server; or your own computer behind a free Cloudflare quick tunnel; the first-run checklist, other hosts |
| [Playbook runs](docs/runs/) | Each pass of docs/05: the local run, and the live run once Voicollo is connected |

## Building the site

1. Start a new session with this repository attached.
2. Open [docs/BUILD-PROMPT.md](docs/BUILD-PROMPT.md), fill in its `<project_settings>` block (the shop's domain and
   Voicollo's API address can be "decide later"), and paste the whole file as the first message.
3. The session reads the plan, builds M0 → M5 and keeps `docs/PROGRESS.md` current. To continue in a later
   session, say: "Continue building ТАЛ from docs/PROGRESS.md."

Secrets (widget key, identity secret, API key, webhook secret) never go into the chat: they go into `.env` or the
site's `/lab` page.

## Running it

Node 22 and pnpm 10.

```bash
pnpm install
```

```bash
pnpm dev
```

`pnpm dev` generates the pictures and knowledge documents, then serves `http://localhost:3000` with a fresh SQLite
database in `.data/` (seeded on first start). Set `VOICOLLO_USE_STUB=1` to load the local widget stub; `/lab` needs
`LAB_PASSCODE`. Checks, as CI runs them:

```bash
pnpm lint && pnpm typecheck && pnpm format:check && pnpm test
```

```bash
pnpm build && pnpm test:e2e
```

`pnpm test:e2e` starts the built server on port 3200 with a fresh database and the widget stub. Also:
`pnpm shots <label>` (screenshots at 360/768/1280/1600 in both themes, checking sideways scroll, the widget's corner
and console errors; `--corner=left` for the other corner), `pnpm lhci` (Lighthouse mobile on Home, Catalog and
Product), `pnpm setup-sheet` and `pnpm run-sheet` (regenerate `docs/VOICOLLO-SETUP.md` and the local playbook run
after changing `data/`), `pnpm db:reset` (restore the fixtures). To deploy, see [docs/DEPLOY.md](docs/DEPLOY.md);
with no server or domain, it runs on your own computer behind a free Cloudflare quick tunnel
(`docker compose -f compose.tunnel.yaml up -d --build`, or `pnpm serve` without Docker).

## At a glance

- **Pages:** home, catalog and categories, product, search, collections and sale, cart, checkout, mock payment
  (QPay, card, bank transfer, cash on delivery), order tracking, login, signup, password reset, account, services
  (bookings), stores, help centre and journal.
- **For testing:** a test console at `/lab` (Voicollo settings, scenarios, webhook inspector, tool-call log, SMS and
  mail outbox, one-click reset) and a mock back office at `/admin` (products and stock, orders, Voicollo orders
  mirrored from webhooks, catalog push).
- **Stack:** Next.js (App Router, TypeScript), Tailwind CSS with design tokens, Motion, next-intl (Mongolian first,
  English), SQLite/libSQL with Drizzle, Playwright and Vitest; one Docker image behind HTTPS on a public domain.
