# Deploying to the Ubuntu server

Everything below is copy-paste. Run the steps in order from an SSH session on the
server. Total time on a decent connection: a few minutes for the build, more if
`npm ci` has to fetch every package again.

The stack that comes up is:

```text
Internet
   │
   ▼
 nginx  ── /                       → compiled React app
   │      ├─ /api, /admin, /static → Django on gunicorn
   │      └─                      (never published to the host)
   ▼
 backend :8000            (Docker network only)
   │
   ▼
 db :5432                 (Docker network only, volume pgdata)
```

Only nginx publishes ports. Nothing needs to be installed on the host except
Docker.

---

## Step 0 — check Docker

```bash
docker --version
docker compose version     # must print "Docker Compose version", not "docker-compose"
```

If `docker compose` is missing, install the Compose plugin:

```bash
sudo apt-get update
sudo apt-get install -y docker-compose-plugin
```

---

## Step 1 — let a normal user run Docker

Running `docker` as root is avoidable; putting your user in the `docker` group is
equivalent to giving that user root, so only do it for accounts you trust.

```bash
sudo usermod -aG docker "$USER"
newgrp docker                 # or log out and back in
docker ps                     # should work without sudo now
```

---

## Step 2 — clone the repository

```bash
sudo mkdir -p /opt/caar && sudo chown "$USER":"$USER" /opt/caar
git clone git@github.com:ayahezam/CAAR-ITSupportSystem.git /opt/caar/app
cd /opt/caar/app/caar-project
```

With HTTPS instead of SSH:

```bash
git clone https://github.com/ayahezam/CAAR-ITSupportSystem.git /opt/caar/app
```

Deploy from a branch that is actually finished. `main` is still behind —
`backend` is the branch with the working code right now:

```bash
git checkout backend
git pull origin backend
```

---

## Step 3 — create `.env`

```bash
cp .env.example .env
```

Now edit it. `nano .env` and change at least these:

```bash
# Generate a real one — never reuse the placeholder.
openssl rand -base64 50
```

The output is one long line of 64 characters, e.g.
`Zx8Kq2mNpL7vRtY1sWc9bF3gH5jD0aE6uI4oP8nQ2rT7vX1yB3cM5kF9gH2jL6nP4`. Paste it
straight after `SECRET_KEY=` — no quotes, no spaces. The alphabet contains `/`,
`+` and `=`, all of which are fine here.

`config/settings/prod.py` refuses to start if this key is missing or still the
placeholder, so a forgotten one is a failed boot with a clear message rather than
a server quietly running on a secret published in this repository.

After editing `.env`, always recreate the container rather than restarting it:

```bash
dprod up -d backend
```

`docker compose restart` reuses the existing container and keeps the old
environment, so the new key (or new database password, or new mail settings)
would be silently ignored.

| Variable | Production value |
|---|---|
| `DEBUG` | `0` — anything else runs Django's dev server instead of gunicorn and skips static collection |
| `SECRET_KEY` | the output of the command above |
| `DJANGO_SETTINGS_MODULE` | `config.settings.prod` |
| `ALLOWED_HOSTS` | see below |
| `POSTGRES_DB` / `POSTGRES_USER` | e.g. `caar_db` / `caar_user` |
| `POSTGRES_PASSWORD` | a strong password, **different from** the dev one |
| `ALLOWED_EMAIL_DOMAINS` | `caar.dz` |
| `SECURE_SSL_REDIRECT` | `0` for now, `1` after HTTPS is live (Step 8) |
| `SECURE_HSTS_SECONDS` | `0` for now, `31536000` after HTTPS is live |
| `EMAIL_STRICT` | `0` for now, `1` once mail credentials exist (Step 9) |

### `ALLOWED_HOSTS`

Django checks the `Host` header of every request against this list, and nginx
forwards the browser's `Host` through untouched. So the rule is simple: **list
every hostname people might actually type.**

Start with this while DNS is still being sorted out:

```bash
ALLOWED_HOSTS=localhost,127.0.0.1,192.168.1.10
```

- `192.168.1.10` — the server's **internal** address. From inside the office you
  reach it at this address, not the public one (the public IP only works from
  outside, and only if the router is set up for port forwarding).
- `localhost,127.0.0.1` — keep these permanently. The verification commands in
  Step 6 run on the server itself and send `Host: localhost`; any future
  monitoring or health check on the box will too. They cost nothing.

Once the domain resolves, add it:

```bash
ALLOWED_HOSTS=localhost,127.0.0.1,192.168.1.10,caar.dz
```

The **public IP is not needed** once the domain works — nobody types it, and the
domain is what reaches Django in the `Host` header. Add it anyway if you expect
someone to browse by IP from outside; it is harmless.

Two details that catch people:

- Write `.caar.dz` **with the leading dot** rather than `caar.dz` if the site may
  be reached at several subdomains (`helpdesk.caar.dz`, `support.caar.dz`). A
  leading dot matches the domain and everything under it; without it, only the
  exact name matches.
- Never write a port. Django strips it before comparing, so `caar.dz:443` would
  never match — and `caar.dz` on port 443 is covered already.


Leave `CSRF_TRUSTED_ORIGINS` and `CORS_ALLOWED_ORIGINS` empty: nginx serves the
API on the same origin as the app, so neither is needed. Leave `GOOGLE_*` and
`GROQ_API_KEY` blank — those features switch themselves off.

`.env` holds the database password and the Django secret key, so:

```bash
chmod 600 .env
```

---

## Step 4 — build and start

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

The `-f` flags matter. Passing any `-f` makes Compose stop loading
`docker-compose.override.yml`, which is where the development-only bits live
(the published `8000`/`5432` ports and the source bind mount). Without them the
database would be reachable from outside the machine.

First build takes a while: Python wheels for the backend, then `npm ci` and a
Vite build for the frontend. Subsequent builds reuse the Docker layer cache.

Save yourself typing it:

```bash
echo "alias dprod='docker compose -f docker-compose.yml -f docker-compose.prod.yml'" >> ~/.bashrc
source ~/.bashrc
```

Then check it came up:

```bash
dprod ps
dprod logs backend | tail -20
```

Look for migrations applying, `static files copied`, then `Starting gunicorn`.
You will also see a `RuntimeWarning` about the console email backend — that is
expected until Step 9.

---

## Step 5 — create the admin account

```bash
dprod exec backend python manage.py createsuperuser
```

It asks for:

- `email_entreprise` — **must be `@caar.dz`**, anything else is rejected by the
  domain check that also guards the login endpoints
- `matricule` — max 7 characters, this is the primary key
- `nom`, `prenom`
- `password`

---

## Step 6 — verify before opening it up

```bash
curl -s -o /dev/null -w "app   %{http_code}\n" http://localhost/
curl -s -o /dev/null -w "admin %{http_code}\n" http://localhost/admin/login/
curl -s -o /dev/null -w "api   %{http_code}\n" -X POST http://localhost/api/auth/login/ \
     -H 'Content-Type: application/json' -d '{"email_entreprise":"a@caar.dz","password":"b"}'
```

Expected: `app 200`, `admin 200`, `api 401` (401 is correct — it means the API is
reachable and rejecting bad credentials rather than 404-ing).

Then from your laptop: `http://<server-ip>/`. Log in at `/login` with the
superuser, and check `/admin/` renders styled rather than as raw HTML — that
confirms `collectstatic` and WhiteNoise did their job.

---

## Step 7 — firewall

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
sudo ufw status
```

If the server is behind the office router, also forward 80 and 443 to it. Do not
forward 5432 or 8000 — they are not published by Compose, so there is nothing
listening on the host to forward anyway.

---

## Step 8 — HTTPS (once the domain points here)

Do this after the DNS A record for the company domain resolves to the server's
public IP and the ports are forwarded. Until then the site stays on plain HTTP,
which is fine for a first pass on an internal network.

1. Create the TLS config with the real domain in it:

   ```bash
   cp nginx/conf.d/tls.conf.example nginx/conf.d/tls.conf
   sed -i 's/YOUR_DOMAIN/caar.dz/g' nginx/conf.d/tls.conf
   dprod up -d --build nginx
   ```

2. Get the certificate:

   ```bash
   dprod --profile tls run --rm certbot certonly \
       --webroot -w /var/www/certbot \
       -d caar.dz \
       --email you@caar.dz --agree-tos --no-eff-email
   ```

3. Restart nginx so it picks up the issued certificate:

   ```bash
   dprod restart nginx
   ```

4. Make Django stop serving plain HTTP as well — in `.env`:

   ```bash
   SECURE_SSL_REDIRECT=1
   SECURE_HSTS_SECONDS=31536000
   ```

   ```bash
   dprod up -d backend
   ```

5. Confirm: `curl -I https://caar.dz/` answers 200 and `http://caar.dz/` answers
   301. Renewals afterwards are automatic — the `certbot` service wakes every 12
   hours.

Do not set HSTS before step 4 succeeds. HSTS is hard to back out of: a browser
that has seen it once will refuse plain HTTP to that host for a year.

---

## Step 9 — real email notifications

Until this is done, new tickets print their notification email into
`dprod logs backend` instead of mailing anyone.

Get an app password from the IT desk for a `@caar.dz` mailbox, then in `.env`:

```bash
EMAIL_BACKEND=django.core.mail.backends.smtp.EmailBackend
EMAIL_HOST=smtp.gmail.com            # or smtp.office365.com
EMAIL_PORT=587
EMAIL_USE_TLS=1
EMAIL_HOST_USER=it-desk@caar.dz
EMAIL_HOST_PASSWORD=<app password>
DEFAULT_FROM_EMAIL=it-desk@caar.dz   # must be the same mailbox
TICKET_NOTIFICATION_EMAILS=itadmin@caar.dz
FRONTEND_BASE_URL=https://caar.dz
EMAIL_STRICT=1
```

`EMAIL_STRICT=1` turns the "EMAIL_BACKEND is the console backend" message from a
warning into a refusal to start, so the server can no longer come up quietly
without mail.

```bash
dprod up -d backend
dprod logs backend | tail -20      # the warning must be gone
```

Test by filing a ticket from the app and watching for it in the recipient's
inbox.

---

## Step 10 — Google sign-in (optional)

Only after an OAuth client ID exists. Note this value is **baked into the
frontend image at build time**, unlike everything else — changing it needs a
rebuild of nginx, not just a restart.

1. At <https://console.cloud.google.com/apis/credentials>, create an OAuth
   client, type "Web application", and add authorized JavaScript origins for
   `https://caar.dz` and `http://localhost:5173`.
2. Put the client ID in `.env`:

   ```bash
   VITE_GOOGLE_CLIENT_ID=<...>.apps.googleusercontent.com
   ```

3. Rebuild nginx so the bundle picks it up:

   ```bash
   dprod up -d --build nginx
   ```

The "Sign in with Google" button appears on the login page. Anyone signing in
still has to match an existing `Employe` record by email, and still has to be on
an allowed domain.

---

## Step 11 — deploying updates

```bash
cd /opt/caar/app/caar-project
git pull origin backend
dprod up -d --build
```

Migrations run automatically on the next backend start (the entrypoint runs
`migrate` before gunicorn). If a migration is not reversible, take a backup
first — see Step 12.

---

## Step 12 — backups

The database lives in the `pgdata` Docker volume. `docker compose down -v`
deletes it, so take real backups:

```bash
mkdir -p /opt/caar/backups
docker compose -f docker-compose.yml -f docker-compose.prod.yml exec -T db \
  pg_dump -U caar_user -d caar_db -Fc > /opt/caar/backups/caar-$(date +%F).dump
```

Replace `caar_user` / `caar_db` with the values from your `.env`. Confirm the file
is not empty (`ls -lh /opt/caar/backups/`), then automate it nightly:

```bash
crontab -e
```

```cron
15 2 * * * cd /opt/caar/app/caar-project && docker compose -f docker-compose.yml -f docker-compose.prod.yml exec -T db pg_dump -U caar_user -d caar_db -Fc > /opt/caar/backups/caar-$(date +\%F).dump && find /opt/caar/backups -name '*.dump' -mtime +30 -delete
```

Restore onto a fresh database:

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml exec -T db \
  pg_restore -U caar_user -d caar_db --clean --if-exists < /opt/caar/backups/caar-2026-01-01.dump
```

---

## Day-to-day commands

```bash
dprod ps                    # what is running
dprod logs -f backend       # backend logs, live
dprod logs -f nginx         # web server logs, live
dprod restart backend       # restart one service
dprod restart nginx
dprod exec backend python manage.py createsuperuser
dprod exec backend python manage.py makemigrations
dprod stop                  # stop, keep data
dprod up -d                 # start again
```

---

## Troubleshooting

**`/admin/` loads as unstyled HTML** — `collectstatic` did not run. Check
`dprod logs backend` for `static files copied`. It only runs when `DEBUG != 1`,
so confirm `.env` has `DEBUG=0`.

**Django shows "Bad Request (400)"** — the browser's hostname is missing from
`ALLOWED_HOSTS` in `.env`. Add it, then `dprod up -d backend`.

**The app is up but every API call fails** — the frontend bundle is still
pointing at `localhost:8000`. That means the image predates the fix; rebuild
nginx (`dprod up -d --build nginx`). A correct bundle contains `"/api"` and no
`localhost:8000`:

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml exec nginx \
  grep -c localhost:8000 /usr/share/nginx/html/assets/*.js
```

**Backend restart-loops** — read the last error, it is almost always one of:
`ImproperlyConfigured` for an unset `SECRET_KEY`, `ImproperlyConfigured` for the
console email backend with `EMAIL_STRICT=1` (set `EMAIL_STRICT=0` until
credentials exist), or the database password in `.env` not matching what the
`pgdata` volume was initialised with. Note that `POSTGRES_PASSWORD` is only read
the *first* time the volume is created; changing it later does nothing to the
existing database, and you must change the role's password inside the container
instead:

```bash
dprod exec db psql -U caar_user -d caar_db -c "ALTER USER caar_user WITH PASSWORD 'new-password';"
```

**A `.env` change seems to have had no effect** — you restarted instead of
recreating. `dprod restart` reuses the container and its old environment;
`dprod up -d backend` picks the new values up.

**Port 80 already in use** on the server — something else is listening. Find it
with `sudo ss -ltnp | grep :80` and stop that service, or map nginx elsewhere and
redirect the real port.

**Rebuild changed nothing** — Docker cached the layer. Force it with
`dprod build --no-cache`, and remember to `dprod up -d` again afterwards.
