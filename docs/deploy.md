# Deploying the server (phase 2)

The release APK talks to a real HTTPS server, so the offline beat works on mobile data with Wi-Fi off and no laptop (SPEC.md → Architecture). Deploys and DNS are done by humans (AGENTS.md C6).

**Shape:** Vultr VM → Caddy (HTTPS, the `.tech` domain) → `npm start` on `127.0.0.1:3000` → Tiger Cloud Postgres. Files: `deploy/Caddyfile`, `deploy/off-the-grid.service`.

## Who does what
| Who | Does |
|---|---|
| Caden | Creates the Vultr VM, points the domain's DNS A record at it, adds the deployer's SSH key |
| The Demo owner (Haris) | Everything on the VM below, and every redeploy |
| Rand | Adds `GEMINI_API_KEY` and `GROQ_API_KEY` to the VM's `.env` herself |

## Before the first deploy: `/secure`
Run `/secure` on `main` and fix or record what it finds. Never deploy a red report.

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

## Point the release APK at it
Build the release APK (#61) with `EXPO_PUBLIC_SERVER_URL=https://<your-domain>.tech` and `EXPO_PUBLIC_APP_SECRET` set to the same value as the VM's `APP_SHARED_SECRET` (both in `mobile/.env`, see `mobile/.env.example`). The phase-2 demo then runs on mobile data with Wi-Fi off.

## If something is off
- `sudo journalctl -u off-the-grid -n 50`: the server's log. "Refusing to start: DEMO_MODE …" means `DEMO_MODE` is in the `.env`; remove it.
- Certificate not issued: the DNS record isn't pointing at the VM yet, or ports 80/443 are closed (`sudo journalctl -u caddy`).
- 502 from Caddy: the service isn't running (`sudo systemctl status off-the-grid`).
- Database error: the VM's IP isn't allowed in Tiger Cloud, or `npm run db:migrate` wasn't run after a pull.
