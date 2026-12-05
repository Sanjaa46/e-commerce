# ТАЛ · test storefront for Voicollo

**ТАЛ** (*tal*, "steppe") is a mock online shop — a Mongolian cashmere & felt house — built for one job: to test
every customer-facing feature of [Voicollo](https://github.com/Sanjaa46/ChatBridge) on a realistic, professional
website with mock data.

It exercises the web widget and its proactive messages, a logged-in customer's identity, product import (files,
feeds, a WooCommerce-compatible API and Voicollo's public API), ordering in chat, order look-ups through HTTP tools,
bookings, the knowledge-base crawl, webhooks and the SMS integration. Nothing is really sold: accounts, payments and
stock are mock, the data is seeded and can be reset in one click.

> **Status: planning.** This repository holds the plan; the site is built from it milestone by milestone.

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

## Building the site

1. Start a new session with this repository attached.
2. Open [docs/BUILD-PROMPT.md](docs/BUILD-PROMPT.md), fill in its `<project_settings>` block (the shop's domain and
   Voicollo's API address can be "decide later"), and paste the whole file as the first message.
3. The session reads the plan, builds M0 → M5 and keeps `docs/PROGRESS.md` current. To continue in a later
   session, say: "Continue building ТАЛ from docs/PROGRESS.md."

Secrets (widget key, identity secret, API key, webhook secret) never go into the chat: they go into `.env` or the
site's `/lab` page.

## At a glance

- **Pages:** home, catalog and categories, product, search, collections and sale, cart, checkout, mock payment
  (QPay, card, bank transfer, cash on delivery), order tracking, login, signup, password reset, account, services
  (bookings), stores, help centre and journal.
- **For testing:** a test console at `/lab` (Voicollo settings, scenarios, webhook inspector, tool-call log, SMS and
  mail outbox, one-click reset) and a mock back office at `/admin` (products and stock, orders, Voicollo orders
  mirrored from webhooks, catalog push).
- **Stack:** Next.js (App Router, TypeScript), Tailwind CSS with design tokens, Motion, next-intl (Mongolian first,
  English), SQLite/libSQL with Drizzle, Playwright and Vitest; one Docker image behind HTTPS on a public domain.
