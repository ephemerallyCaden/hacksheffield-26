# Deploying the server (phase 2)

The release APK talks to a real HTTPS server, so the offline beat works on mobile data with Wi-Fi off and no laptop (SPEC.md → Architecture). Deploys and DNS are done by humans (AGENTS.md C6).

**Two ways. Use A unless it fails on the day; B is the fallback.**
- **A. Vercel (recommended, about 10 minutes, free).** Vercel builds the Next.js app and gives it HTTPS on a `*.vercel.app` address. No VM, DNS, Caddy or SSH, and nothing needed from Caden. Deployed from your own checkout with the Vercel CLI, so the repo's owner does not matter.
- **B. Vultr VM + Caddy + a `.tech` domain** (below). Needs Caden's accounts. Only worth it if we want the `.tech` domain, and Vercel can serve that domain too (Project → Settings → Domains).

## Before the first deploy: `/secure`
Run `/secure` on `main` and fix or record what it finds. Never deploy a red report.

## A. Deploy on Vercel
In the repo folder:

1. **Account:** sign up free at vercel.com with GitHub (once).
2. **Log in and link:** `npx vercel login`, then `npx vercel link` (new project, name `off-the-grid`, accept the defaults).
3. **Set the variables** (Production). Each command asks you to paste the value. Values are never typed into chat or committed:
   ```sh
   npx vercel env add DATABASE_URL production        # Tiger Cloud connection string
   npx vercel env add APP_SHARED_SECRET production   # same value as EXPO_PUBLIC_APP_SECRET in mobile/.env
   npx vercel env add SNAPSHOT_DIR production        # type /tmp/snapshots (the only writable folder on Vercel)
   ```
   `GEMINI_API_KEY` and `GROQ_API_KEY`: **Rand** adds her own in the Vercel dashboard (Project → Settings → Environment Variables → Production) or with `npx vercel env add GEMINI_API_KEY production`. **Never** add `DEMO_MODE`: Vercel sets `NODE_ENV=production`, and the server then refuses to start with it (#197).
4. **Database:** Tiger Cloud must accept connections from anywhere (password + TLS), because Vercel's addresses change. Apply migrations from your laptop: `npm run db:migrate` (needs `DATABASE_URL` in your local `.env`).
5. **Deploy:** `npx vercel deploy --prod --yes --archive=tgz` (`--archive=tgz` uploads one file; a plain upload hits Vercel's free 5000-files-a-day limit). It prints the address. Ours is live at `https://off-the-grid-xi.vercel.app`; `.vercelignore` keeps the `.sandboxes/` worktrees out of the upload.
6. **Check it** (from anywhere):
   ```sh
   curl -s https://<address>/api/ping
   curl -s -H "X-Device-Id: 00000000-0000-4000-8000-000000000000" https://<address>/api/me
   curl -s -o /dev/null -w "%{http_code}\n" -X POST https://<address>/api/finds   # must be 401: a write without X-App-Secret is refused
   ```
7. **Region:** if `/api/finds` feels slow, set the function region near the database (Project → Settings → Functions → Function Region; London if the database is in Europe) and redeploy.

**Redeploy `main` (about 2 minutes, at each demo check, not on every merge):** `git pull --ff-only && npm ci && npm run db:migrate && npx vercel deploy --prod --yes --archive=tgz`. To roll back, promote the previous deployment in the dashboard.

**Limits to know:** a request body over 4.5 MB is rejected (the app sends a small JPEG snapshot; keep it downscaled). Snapshots in `/tmp` do not outlive the request; they are only read during the find and the result is stored in the database.

## Point the release APK at it
Build the release APK (#61) with `EXPO_PUBLIC_SERVER_URL=https://<address>` and `EXPO_PUBLIC_APP_SECRET` set to the same value as `APP_SHARED_SECRET` (both in `mobile/.env`, see `mobile/.env.example`). The phase-2 demo then runs on mobile data with Wi-Fi off.

# B. Fallback: Vultr VM + Caddy

**Shape:** Vultr VM → Caddy (HTTPS, the `.tech` domain) → `npm start` on `127.0.0.1:3000` → Tiger Cloud Postgres. Files: `deploy/Caddyfile`, `deploy/off-the-grid.service`.

## Who does what
| Who | Does |
|---|---|
| Caden | Creates the Vultr VM, points the domain's DNS A record at it, adds the deployer's SSH key |
| The Demo owner (Haris) | Everything on the VM below, and every redeploy |
| Rand | Adds `GEMINI_API_KEY` and `GROQ_API_KEY` to the VM's `.env` herself |

## One-time VM setup
1. **Packages:** Node 22.13+, Caddy, git (`apt`). Create a non-root user `deploy`.
2. **Code:** `git clone <repo> /opt/off-the-grid` as `deploy`.
3. **`.env`** at `/opt/off-the-grid/.env`, mode 600 (`chmod 600 .env`). Names only here; each owner types their own values:
   - `DATABASE_URL` (Tiger Cloud)
   - `APP_SHARED_SECRET` (the same value the release APK is built with; `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`)
   - `GEMINI_API_KEY`, `GROQ_API_KEY` (Rand)
   - `SNAPSHOT_DIR=/var/lib/off-the-grid/snapshots` (create it, owned by `deploy`)
   - **Never** `DEMO_MODE`: the server refuses to start with it in production (#197).
4. **Database access:** in Tiger Cloud, allow connections only from the VM's public IP.
5. **First build and migrate:** `cd /opt/off-the-grid && npm ci && npm run build && npm run db:migrate`.
6. **Service:** copy `deploy/off-the-grid.service` to `/etc/systemd/system/`, then `sudo systemctl enable --now off-the-grid`.
7. **Caddy:** put `DOMAIN=<your-domain>.tech` in Caddy's environment (`sudo systemctl edit caddy`, add `[Service]` and `Environment=DOMAIN=<your-domain>.tech`), copy `deploy/Caddyfile` to `/etc/caddy/Caddyfile`, then `sudo systemctl reload caddy`. Open ports 80 and 443 only.

## Redeploy `main` (under 5 minutes; at each demo check, not on every merge)
```sh
cd /opt/off-the-grid
git pull --ff-only
npm ci
npm run build
npm run db:migrate
sudo systemctl restart off-the-grid
```
Then check it (from anywhere):
```sh
curl -s https://<your-domain>.tech/api/ping
curl -s -H "X-Device-Id: 00000000-0000-4000-8000-000000000000" https://<your-domain>.tech/api/me
```
Both answer over HTTPS. A write without `X-App-Secret` must return 401.

## If something is off
- `sudo journalctl -u off-the-grid -n 50`: the server's log. "Refusing to start: DEMO_MODE …" means `DEMO_MODE` is in the `.env`; remove it.
- Certificate not issued: the DNS record isn't pointing at the VM yet, or ports 80/443 are closed (`sudo journalctl -u caddy`).
- 502 from Caddy: the service isn't running (`sudo systemctl status off-the-grid`).
- Database error: the VM's IP isn't allowed in Tiger Cloud, or `npm run db:migrate` wasn't run after a pull.
