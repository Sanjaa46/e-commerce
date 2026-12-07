# Deploying ТАЛ

One Docker image — the Next.js standalone server with SQLite on a volume — behind Caddy for HTTPS. Voicollo
must reach the site from the internet: feeds, the WooCommerce API, the tools, the crawl and webhooks all come
from Voicollo's servers, which refuse private addresses, and the tools and the WooCommerce source need
`https://` (docs/03 §0). So the site runs on a public HTTPS domain, or locally through a tunnel.

## On your own server (the default)

Needs Docker with the compose plugin, ports 80 and 443 open, and a DNS record for the shop's domain pointing at
the server.

```bash
git clone https://github.com/Sanjaa46/e-commerce.git tal && cd tal
```

```bash
cp .env.example .env
```

Edit `.env`: set `SITE_URL` to `https://<your domain>`, and set `LAB_PASSCODE` and `SESSION_SECRET`. Make both
long and random:

```bash
openssl rand -base64 48
```

Leave the Voicollo values empty until you have them; they can also be pasted into `/lab` later (secrets are shown
there only once, by their last characters afterwards).

```bash
cp Caddyfile.example Caddyfile
```

Replace `shop-test.example.mn` in `Caddyfile` with your domain. Check it before starting — the receipt-upload rule
(6 MB on `/api/pay/*/receipt`, 2 MB for the rest of `/api`) has not been run through Caddy yet:

```bash
docker run --rm -v "$PWD/Caddyfile:/etc/caddy/Caddyfile:ro" caddy:2.10-alpine caddy validate --config /etc/caddy/Caddyfile
```

Start everything:

```bash
docker compose up -d --build
```

The image build generates the product pictures and the knowledge documents (no system fonts needed). The first
start creates and seeds the database in the `tal-data` volume. Caddy fetches the HTTPS certificate by itself.

```bash
curl -fsS https://<your domain>/api/health
```

## First run

1. Open `https://<your domain>/lab` and log in with `LAB_PASSCODE`.
2. `/lab/setup` shows every value to enter in Voicollo, with your domain already in each address (the same as
   `docs/VOICOLLO-SETUP.md`). Work through it top to bottom in a dedicated test workspace.
3. Paste what Voicollo gives back into the site: the widget key and identity secret and the API key in
   `/lab/voicollo`, the webhook secret in `/lab/webhooks`; make the tools token in `/lab/tool-calls`, the
   WooCommerce keys in `/lab/woo`, the SMS key in `/lab/outbox`.
4. `/lab/voicollo` → the pre-flight check: widget, origin, identity secret, API key and webhook secret all green.
   The origin light turns green once a shop page has loaded the live widget.
5. Run docs/05 from `/lab/scenarios`, which has each row's starting state one click away, and record the pass in
   `docs/runs/` beside the local run.

## Configuration

Environment variables (`.env.example` lists them all) with overrides saved from `/lab` in the database:

| Variable | Needed | Notes |
| --- | --- | --- |
| `SITE_URL` | yes | The public `https://` origin: absolute links, feeds, Open Graph, sitemap |
| `LAB_PASSCODE`, `SESSION_SECRET` | yes | `/lab` and `/admin` access; signed session cookies |
| `DATABASE_URL` | set in the image | `file:/data/tal.db` on the `tal-data` volume |
| `UPLOADS_DIR` | no | Payment receipts; defaults to `uploads/` beside the database |
| `VOICOLLO_API_URL`, `VOICOLLO_WIDGET_KEY`, `VOICOLLO_IDENTITY_SECRET`, `VOICOLLO_API_KEY`, `VOICOLLO_WEBHOOK_SECRET` | for Voicollo | Or paste them into `/lab/voicollo` and `/lab/webhooks` |
| `WOO_CONSUMER_KEY`, `WOO_CONSUMER_SECRET`, `WOO_WEBHOOK_URL`, `WOO_WEBHOOK_SECRET` | for the Woo path | Or make and paste them in `/lab/woo` |
| `TOOLS_TOKEN`, `FEED_TOKEN`, `SMS_KEY` | for tools, the private feed, SMS | Or make them in `/lab` (shown once) |
| `VOICOLLO_USE_STUB` | no | `1` loads the local widget stub instead of Voicollo's |

## Operations

- **Update:** `git pull && docker compose up -d --build`. The database and receipts live in the volume and survive.
- **Reset the data:** `/lab/reset` restores the fixtures (and, with the API set up, pushes the catalog to Voicollo
  again). Console settings and keys stay.
- **Logs:** `docker compose logs -f app`. Every request to and from Voicollo is also in `/lab` (webhooks, tool
  calls, feeds, WooCommerce, the crawler, outgoing calls), with secrets masked.
- **Backup:**

```bash
docker run --rm -v tal-data:/data -v "$PWD:/backup" alpine tar czf /backup/tal-data.tgz -C /data .
```

## Security notes

- Keep Caddy the only way in: the app listens on port 3000 inside the compose network only. The login and order
  tracker limits count misses per client address taken from the `X-Forwarded-For` entry Caddy writes (D-063); a
  directly exposed app would see no trustworthy address and limit per account only.
- The container runs as an unprivileged user (uid 1001). Keep `HOSTNAME=0.0.0.0` (set in the image and compose;
  D-016).
- Never commit `.env` or the real `Caddyfile`; both are ignored by git.

## Testing from a laptop: a tunnel

Before the server exists, Voicollo can reach a local build through a Cloudflare Tunnel (docs/01 §11):

```bash
pnpm build && HOSTNAME=0.0.0.0 PORT=3000 SITE_URL=https://<tunnel name> LAB_PASSCODE=<passcode> SESSION_SECRET=<secret> pnpm start
```

```bash
cloudflared tunnel --url http://localhost:3000
```

The quick tunnel's name changes each time it starts, and Voicollo's settings (allowed origin, sources, tool and
webhook addresses) change with it; a named tunnel keeps one address. `SITE_URL` must be the tunnel's address.

## Other hosts

Not tried here — notes for when the server is not available (docs/01 §11). Both run the same image; both need
exactly one instance (SQLite and the in-memory rate limits live in one process) and a persistent disk at `/data`.

- **Fly.io:** `fly launch` with the Dockerfile, internal port 3000, a volume mounted at `/data`, the secrets from the
  table above with `fly secrets set`, and one machine. Fly's proxy terminates TLS instead of Caddy.
- **Render:** a Docker web service on port 3000 with a persistent disk at `/data` and the environment variables
  above; one instance.

On either, check that the client's address arrives as the last `X-Forwarded-For` entry before relying on the
per-address limits.
