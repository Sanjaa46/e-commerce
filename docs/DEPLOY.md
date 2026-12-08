# Deploying ТАЛ

One Docker image — the Next.js standalone server with SQLite on a volume — behind Caddy for HTTPS. Voicollo
must reach the site from the internet: feeds, the WooCommerce API, the tools, the crawl and webhooks all come
from Voicollo's servers, which refuse private addresses, and the tools and the WooCommerce source need
`https://` (docs/03 §0). So the site runs on a server with a public HTTPS domain, or
[on your own computer](#on-your-own-computer-cloudflare-quick-tunnel) behind a free Cloudflare quick tunnel.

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

1. Open `https://<your domain>/lab` (or the tunnel's address) and log in with `LAB_PASSCODE`.
2. `/lab/setup` shows every value to enter in Voicollo, with your domain already in each address (the same as
   `docs/VOICOLLO-SETUP.md`). Work through it top to bottom in a dedicated test workspace.
3. Paste what Voicollo gives back into the site: the widget key and identity secret and the API key in
   `/lab/voicollo`, the webhook secret in `/lab/webhooks`; make the tools token in `/lab/tool-calls`, the
   WooCommerce keys in `/lab/woo`, the SMS key in `/lab/outbox`.
4. `/lab/voicollo` → the pre-flight check: address, widget, origin, identity secret, API key and webhook secret all
   green. The origin light turns green once a shop page has loaded the live widget.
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
| `VOICOLLO_API_URL`, `VOICOLLO_WIDGET_KEY`, `VOICOLLO_IDENTITY_SECRET`, `VOICOLLO_API_KEY`, `VOICOLLO_WEBHOOK_SECRET` | for Voicollo | Or paste them into `/lab/voicollo` and `/lab/webhooks`. The API address works with or without `/public-api/v1` |
| `VOICOLLO_WIDGET_URL` | no | The widget script; defaults to `https://api.voicollo.com/widget.js`. Or set it in `/lab/voicollo` (D-070) |
| `WOO_CONSUMER_KEY`, `WOO_CONSUMER_SECRET`, `WOO_WEBHOOK_URL`, `WOO_WEBHOOK_SECRET` | for the Woo path | Or make and paste them in `/lab/woo` |
| `TOOLS_TOKEN`, `FEED_TOKEN`, `SMS_KEY` | for tools, the private feed, SMS | Or make them in `/lab` (shown once) |
| `VOICOLLO_USE_STUB` | no | `1` loads the local widget stub instead of Voicollo's |

## Operations

- **Update:** `git pull && docker compose up -d --build`. The database and receipts live in the volume and survive.
- **Reset the data:** `/lab/reset` restores the fixtures (and, with the API set up, pushes the catalog to Voicollo
  again). Console settings and keys stay.
- **Logs:** `docker compose logs -f app`. Every request to and from Voicollo is also in `/lab` (webhooks, tool
  calls, feeds, WooCommerce, the crawler, outgoing calls), with secrets masked.
- **Backup** (both compose files name the volume `tal-data`):

```bash
docker run --rm -v tal-data:/data -v "$PWD:/backup" alpine tar czf /backup/tal-data.tgz -C /data .
```

## Security notes

- Keep Caddy the only way in: the app listens on port 3000 inside the compose network only. The login and order
  tracker limits count misses per client address taken from the last `X-Forwarded-For` entry, which Caddy writes
  (D-063). A client that reaches the app directly could send that header itself and dodge the per-address limit;
  the per-account limit still holds (D-069). Behind the quick tunnel, cloudflared is the way in: Cloudflare writes
  that entry, and `compose.tunnel.yaml` publishes the app on `127.0.0.1` only. `/lab` shows the address the site
  sees.
- The container runs as an unprivileged user (uid 1001). Keep `HOSTNAME=0.0.0.0` (set in the image and compose;
  D-016).
- Never commit `.env` or the real `Caddyfile`; both are ignored by git.

## On your own computer (Cloudflare quick tunnel)

No server and no domain: the site runs on your computer, and a Cloudflare quick tunnel gives it a public
`https://<random words>.trycloudflare.com` address that Voicollo can reach. It is free and needs no Cloudflare
account. What that costs:

- **The address changes every time cloudflared starts:** a restart, a reboot, or an `up` that recreates the tunnel's
  container. The site follows it by itself — links, feeds, the sitemap and `/lab/setup` (D-065) — but Voicollo does
  not: its allowed origin, sources, tool and webhook addresses must then be entered again from `/lab/setup`. Keep
  the tunnel running for the whole test.
- **The computer must stay on, awake and online** while Voicollo tests: crawls, webhooks and tool calls come from
  Voicollo's servers at any time. Turn sleep off for the test.
- **No uptime guarantee:** cloudflared says so when it starts. Quick tunnels are for testing.
- **The address is public.** Anyone who finds it reaches the shop; `/lab` and `/admin` are kept out only by
  `LAB_PASSCODE`, so make it long and random.

### With Docker (Windows, macOS or Linux)

Needs Docker Desktop (or Docker Engine with the compose plugin) and git. cloudflared runs in its own container
(`cloudflare/cloudflared:2026.12.0`, for x86 and ARM); Caddy is not used, because Cloudflare serves the HTTPS.

```bash
git clone https://github.com/Sanjaa46/e-commerce.git tal
```

```bash
cd tal
```

```bash
cp .env.example .env
```

Edit `.env`: set `LAB_PASSCODE` and `SESSION_SECRET`, both long and random. This prints one, in any terminal where
Docker runs:

```bash
docker run --rm alpine sh -c "head -c 48 /dev/urandom | base64"
```

Leave `SITE_URL` as it is: the tunnel's address replaces it. Start both containers. The first build takes a few
minutes, because it draws the product pictures and the knowledge documents:

```bash
docker compose -f compose.tunnel.yaml up -d --build
```

Find the address cloudflared got, in the box that starts "Your quick Tunnel has been created!":

```bash
docker compose -f compose.tunnel.yaml logs tunnel
```

Then check it from any browser:

1. `https://<address>/api/health` answers `{"ok":true,…}`. Give it a minute after the box appears.
2. `https://<address>/lab`, logged in with `LAB_PASSCODE`: the first light says **Address from the quick tunnel**,
   and "Your address, as the site sees it" shows your public IP address, not "unknown"; the login and tracker
   limits count by it (D-063).
3. Go on with [First run](#first-run): `/lab/setup` already has the tunnel's address in every value.

Day to day:

- **Updating keeps the address:** `git pull` and then `docker compose -f compose.tunnel.yaml up -d --build` rebuild
  and restart only the app; the tunnel keeps its address unless its own settings changed.
- **After a restart or a reboot** (Docker starts both containers again by itself) the address is new: read it from
  `logs tunnel` or `/lab`, then update Voicollo from `/lab/setup`. The app logs `quick tunnel: links now use …`
  whenever it changes.
- **Stop:** `docker compose -f compose.tunnel.yaml stop`. The address dies with it.
- **On this computer** the site is also at `http://localhost:3000`, without the tunnel.
- **Logs:** `docker compose -f compose.tunnel.yaml logs -f app`.
- **Data** lives in the `tal-data` volume; `/lab/reset` restores the fixtures, and the backup command above works.

### Without Docker (Linux, macOS or WSL)

Needs Node 22, pnpm 10 and cloudflared (`brew install cloudflared` on macOS; Linux packages are on cloudflared's
GitHub releases page). Tried on Linux only; on Windows, use Docker Desktop, or this inside WSL.

```bash
pnpm install
```

```bash
cp .env.example .env
```

In `.env`, set `LAB_PASSCODE`, `SESSION_SECRET` and `TUNNEL_METRICS_URL=http://127.0.0.1:20241`. Then build:

```bash
pnpm build
```

In one terminal, the tunnel:

```bash
cloudflared tunnel --no-autoupdate --metrics 127.0.0.1:20241 --url http://localhost:3000
```

In another, the site. `pnpm serve` reads `.env`, keeps the database in `.data/local/` (a build does not touch it) and
follows the tunnel's address:

```bash
pnpm serve
```

The same checks apply. `pnpm serve` listens on every network interface (D-016): on a shared network, others can open
`http://<this computer's address>:3000` directly, outside Cloudflare, unless the firewall stops them.

### Later, with a domain

A domain on Cloudflare (the free plan is enough) lets a named tunnel keep one address, so Voicollo is set up once.
Not tried here. In Cloudflare's dashboard, create a Cloudflare Tunnel (under Zero Trust → Networks), copy its token,
and give it a public hostname whose service is `http://app:3000`. In `.env`, set `SITE_URL=https://<that hostname>`
and `TUNNEL_TOKEN=<the token>`, then:

```bash
docker compose -f compose.tunnel.yaml -f compose.named-tunnel.yaml up -d --build
```

On your own domain, look at the Cloudflare settings that change pages or turn robots away: Email Address Obfuscation
rewrites the shop's e-mail address inside the HTML, which React can report as a hydration error, and bot blocking
can refuse Voicollo's crawler. `/lab/analytics` shows what the crawler got.

## Other hosts

Not tried here — notes for when the server is not available (docs/01 §11). Both run the same image; both need
exactly one instance (SQLite and the in-memory rate limits live in one process) and a persistent disk at `/data`.

- **Fly.io:** `fly launch` with the Dockerfile, internal port 3000, a volume mounted at `/data`, the secrets from the
  table above with `fly secrets set`, and one machine. Fly's proxy terminates TLS instead of Caddy.
- **Render:** a Docker web service on port 3000 with a persistent disk at `/data` and the environment variables
  above; one instance.

On either, check that the client's address arrives as the last `X-Forwarded-For` entry before relying on the
per-address limits.
