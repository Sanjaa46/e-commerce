# Deploying ТАЛ

One Docker image (the Next.js standalone server, SQLite on a volume) behind Caddy for HTTPS. This page is the
short version; M5 completes it with Fly.io and Render notes and the Voicollo checklist.

## On your own server (default)

Needs Docker with the compose plugin, ports 80 and 443 open, and a DNS record for the shop's domain pointing at
the server.

```bash
git clone https://github.com/Sanjaa46/e-commerce.git tal && cd tal
```

```bash
cp .env.example .env
```

Edit `.env`: set `SITE_URL` to `https://<your domain>`, and set `LAB_PASSCODE` and `SESSION_SECRET`. Make the
session secret long and random:

```bash
openssl rand -base64 48
```

Leave the Voicollo values empty until you have them; you can also paste them into `/lab` later.

```bash
cp Caddyfile.example Caddyfile
```

Replace `shop-test.example.mn` in `Caddyfile` with your domain, then start everything:

```bash
docker compose up -d --build
```

The first start creates and seeds the database in the `tal-data` volume. Caddy fetches the HTTPS certificate on
its own. Check the health endpoint:

```bash
curl -fsS https://<your domain>/api/health
```

Then open `https://<your domain>/lab` and log in with `LAB_PASSCODE`.

### Updating

```bash
git pull && docker compose up -d --build
```

The database survives updates (it lives in the volume). `/lab` → «Өгөгдлийг сэргээх» restores the fixtures.

### Notes

- The container runs as an unprivileged user (uid 1001) and listens on port 3000 inside the compose network only.
- Keep `HOSTNAME=0.0.0.0` (set in the image and compose): see DECISIONS.md D-016.
- Never commit `.env` or the real `Caddyfile`; both are ignored by git.
