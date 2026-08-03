# radar-dash

A self-hosted ADS-B flight tracking dashboard. It reads from a local
[tar1090](https://github.com/wiedehopf/tar1090) / `readsb` / ultrafeeder receiver
and presents a richer view than tar1090 alone: an "above me" panel with route and
photo, live stats and historical records, flight-path and path-heat maps, route
enrichment, and a configurable interesting-aircraft watchlist.

> Node.js / Express + SQLite. Published Docker images support linux/amd64 and
> linux/arm64.

![radar-dash dashboard](assets/dashboard.png)

## Docker quick start

```bash
git clone https://github.com/tempeduck/contrail.git radar-dash
cd radar-dash
cp .env.example .env       # set ADSB_HOST and station coordinates
cp docker-compose.yml.example docker-compose.yml
mkdir -p data
docker compose up -d
```

Open `http://localhost:3010`. The container runs as a non-root user, stores all
persistent state in `./data`, includes local/remote feeder inspection clients,
and exposes a health check. See [Running in Docker](#running-in-docker) for host
UID/GID, Docker socket, SSH key, TLS, and update details.

## Source-install requirements

- Node.js 18+ (developed on v24)
- A reachable ADS-B receiver exposing the tar1090 JSON API (`/data/aircraft.json`)

## Source-install quick start

```bash
git clone <your-fork-url> radar-dash
cd radar-dash
npm install
cp .env.example .env       # then edit .env — at minimum set ADSB_HOST + station lat/lon
npm start                  # serves on http://localhost:3010
```

Open `http://localhost:3010`.

## Flight Wall display

Open `/wall` for a full-screen, across-the-room view of nearby aircraft. It uses
the same local receiver and route cache as the main dashboard—no additional API
or subscription is required.

The wall view displays up to five aircraft per page and can automatically rotate
through additional flights. Its settings drawer is the entry point for all Wall
configuration: it selects saved display profiles and aircraft presets, identifies
each preset's circle or polygon area, and links directly to the authenticated
area/preset/profile editor and shared Wall defaults. The drawer also provides
temporary controls for distance and altitude filters, aircraft-category filters,
route/ground filters, US or metric units, optional photos, fullscreen mode, and
rotation timing. Applied display/preset selections are preserved in the Wall URL.

Dedicated displays can override saved preferences with URL parameters:

```text
/wall?count=3&radius=20&minAlt=1000&maxAlt=30000&rotate=10&units=us
```

Supported parameters are `count` (1–5), `radius` (nautical miles), `minAlt` and
`maxAlt` (feet), `rotate` (`0`, `5`, `10`, or `15` seconds), and `units` (`us` or
`metric`). The display shows a clock while no aircraft match and reports stale or
unavailable receiver data without discarding its last successfully received view.

### Saved areas, aircraft presets, and display profiles

Open `/admin/settings#areas` through the normal admin authentication to create
receiver-centered circles, custom circles, and polygons. The unified settings
page also contains Dashboard, Flight Wall, Notifications, Watchlist, Feeders,
and System sections. The legacy `/admin/wall` URL redirects to the Areas section.
Each named aircraft preset selects flights using an area, altitude,
aircraft-category, route, ground, and arrival/departure airport rules. Display
profiles independently control how those selected flights are presented, so one
aircraft preset can be reused on screens with different shapes and densities.
This editor is linked directly from the `/wall` settings drawer.
Presets can additionally filter by speed, airline/callsign prefix, callsign
pattern, registration, ICAO aircraft type, squawk, emergency state, and
watchlist category/tag, and followed-flight state. Ranking policies include
nearest, altitude, speed, arrival/departure, watchlist, followed-first, priority
category, route completeness, and custom weighted scoring.

Run one saved preset with:

```text
/wall?preset=ord-arrivals
```

Rotate between presets every 30 seconds—with empty presets skipped—by supplying a
comma-separated list:

```text
/wall?presets=ord-arrivals,military,overhead
```

Open a saved display profile with:

```text
/wall?display=living-room
```

A display profile assigns one or more aircraft presets and controls the Default,
Technical, Compact, Hero, Arrivals, or Text-only layout; one-to-five-card count;
visible fields; type scale; dark, midnight, or high-contrast theme; accent color;
units; photos; empty-state clock; page rotation; and preset rotation. Explicit
`preset` or `presets` query parameters replace the profile's preset assignment,
and existing presentation query parameters such as `count` and `rotate` continue
to override it. Layouts use viewport and card-container sizing rather than device
names, covering phone portrait through ultrawide and 4K screens.

Display profiles also control card stability. A minimum slot time prevents small
ranking changes from constantly reshuffling cards, a score threshold permits a
substantially higher-priority aircraft to appear immediately, and an optional
maximum slot time can force turnover. Stability state is local to each open Wall
browser and resets when its display, preset, or filters change.

### Display schedules and night presentation

Each display profile can use weekly active-hour windows in an IANA timezone,
including overnight windows such as Friday 22:00–02:00. Outside active hours the
Wall can remain normal, dim to a configured brightness, show a clock-only view,
or render a true-black blank screen. An independent night window can select a
dark, midnight, or high-contrast theme and reduce presentation brightness even
while the display remains active.

Clock and blank modes continue polling so the display resumes immediately.
Page and preset rotations pause without losing their position. Priority
takeovers remain suppressed outside active hours unless that display explicitly
allows them; an allowed takeover temporarily wakes the presentation and then
returns it to the scheduled inactive state. Settings remain reachable from
clock and blank modes and open at normal brightness. Add `schedule=off` to a
Wall URL for a temporary troubleshooting bypass without changing saved settings.

### Visual protection and local flight context

Display profiles can opt into two screen-protection behaviors: a deterministic
nine-position pixel shift and periodic safe card-alignment/spacing changes. The
configured maximum shift is reserved inside the viewport, so movement does not
introduce overflow. Both behaviors pause in blank mode and while settings are
open. A browser `prefers-reduced-motion` preference always disables movement.
Visual protection does not change aircraft selection, fields, ranking, or card
stability and remains disabled for migrated displays until explicitly enabled.

Three optional display fields add locally derived context:

- **Route relationship** reports arriving, departing, or passing relative to a
  preset's configured airport anchors. It is not an operational flight phase.
- **Approx. remaining** and **Approx. arrival** use the current destination
  distance and current ground speed. They are omitted below 60 knots or when
  the required route/position data is unavailable; they are never scheduled or
  official flight times.
- **Current area** shows a nearby populated place only when one is within 40 km.

Nearest-place lookup uses the bundled GeoNames `cities15000` index under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). No aircraft position
is sent to a geocoding service. Full source, license, and warranty attribution is
recorded in `src/data/WALL_PLACES_ATTRIBUTION.md`. To rebuild the index from an
approved GeoNames export:

```bash
node scripts/build-wall-places.js cities15000.txt admin1CodesASCII.txt
```

### Reconnect, session recovery, and diagnostics

The Wall uses one single-flight poll scheduler. Healthy requests run every 12
seconds; consecutive failures retry after 2, 4, 8, 15, 30, and 60 seconds, with
60 seconds as the ceiling. Returning to a visible tab or bringing the browser
online requests one immediate poll without starting a duplicate request.

Display profiles can keep a sanitized last-known response in `sessionStorage`.
It is restored only for the same display and preset, only within ten minutes,
and is clearly marked cached until live data returns. The envelope is limited to
512 KiB and excludes coordinates, private area geometry, match rules, watchlist
tags, credentials, internal addresses, and stale takeover candidates.

Automatic reload is disabled by default. When enabled, it waits for the saved
consecutive-failure threshold, requires the browser to be online, and allows at
most two attempts in 30 minutes per browser session. After that, the Wall stays
on its last-known display and continues bounded reconnect attempts.

Add `debug=1` to a Wall URL for a redacted diagnostic overlay. It reports the
display/preset IDs, presentation state, poll/backoff state, cache age, takeover
state, viewport/layout information, reduced-motion status, and app/configuration
versions. It never reports aircraft coordinates, credentials, private filters,
internal endpoints, or area geometry.

On constrained screens, three-to-five-card pages automatically reduce secondary
context, and four-to-five-card pages use an identity-and-distance summary. This
keeps every aircraft recognizable without changing the saved card count; fuller
details remain available on less dense pages and larger displays.

### Followed flights and priority takeovers

The Areas & Presets editor can save up to five flight identifiers matched by
callsign/flight number, registration, or six-character ICAO hex. Callsign rules
may use `*` and `?` patterns. Following is local-receiver only: an absent flight
is shown as **Awaiting local coverage**, without implying global status or an
ETA. Presets can show only followed aircraft, exclude them, rank them first, or
use followed state in weighted ranking.

Each display profile can optionally interrupt normal page and preset rotation
for a followed aircraft, watchlist match, emergency squawk, nearby/low aircraft,
or military/government/police category. Rules have independent priority,
duration, and cooldown settings. The display can resume its interrupted page or
restart the current preset afterward, and may borrow another display profile's
presentation for the temporary view. Takeover rules are disabled by default,
run independently in each open Wall browser, and never send notifications.

Area, preset, followed-flight, and display-profile configuration is stored atomically in
`data/wall-settings.json` (gitignored). Public APIs expose only the preset
metadata required by the Wall client; followed match values, detailed watchlist
filters, circle centers, and polygon coordinates remain server-side. All
aircraft data continues to come from the local receiver and existing enrichment
caches.

Dashboard Above Me and the Wall's non-preset mode share the distance, altitude,
category, ground-aircraft, and route defaults configured under Dashboard. Wall
layout, rotation, units, photos, and empty-state clock remain Wall-specific.

The Notifications section gives Discord, Telegram, Home Assistant, ntfy, and
Pushover separate configuration cards with a colocated **Send test** action after
each provider is enabled and its required configuration is saved. Tests use a
synthetic payload and do not depend on the normal aircraft category, altitude, or
distance filters. Home Assistant tests preflight API authentication so rejected
tokens, connection failures, and timeouts receive actionable status messages.

## Running in Docker

You can run `radar-dash` using the versioned, multi-architecture Docker image
`tempeduck/radar-dash:1.11.1`.

### 1. Set up the compose file
Copy the example compose file:
```bash
cp docker-compose.yml.example docker-compose.yml
```

### 2. Configure environment
Copy `.env.example` to `.env` and configure it:
```bash
cp .env.example .env
```
At a minimum, set `ADSB_HOST` (e.g., your receiver's IP) and `ADSB_STATION_LAT/LON`.
Set `PUID` and `PGID` to the numeric owner of `./data` when your host user is not
UID/GID 1000. Values containing `$` should be enclosed in single quotes in `.env`
so Docker Compose does not interpolate them.

### 3. Start the container
```bash
docker compose up -d
```
The dashboard will be available on `http://localhost:3010`.

#### Optional: Local Feeder Detection
If you run the dashboard on the **same** machine as your ADS-B receiver/feeders,
mount the host Docker socket and add its numeric group GID so the non-root
container can read it:
```yaml
    volumes:
      - ./data:/app/data
      - /var/run/docker.sock:/var/run/docker.sock
    group_add:
      - "${DOCKER_GID}"
```
Set `DOCKER_GID=$(getent group docker | cut -d: -f3)` in `.env`, then set
**Feeder Detection Mode** to `local`. The image already contains the Docker CLI;
the socket is powerful host access, so mount it only when local detection is needed.

## PWA / installing the app

The dashboard is a **Progressive Web App** — it can be installed to a phone/desktop
home screen and runs full-screen with an offline app shell (live flight data still
needs a connection; only the shell is cached). Nothing to enable in the app.

The one catch is a browser rule: **install + service workers only work from a
"secure context"** — that means **HTTPS**, *or* the special-cased **`http://localhost`**.
A plain `http://<LAN-IP>:3010` origin is *not* secure, so on that URL the app runs as
a normal website and the install option simply doesn't appear. You don't need a public
domain to fix this — you just need to terminate TLS somewhere. Pick whichever fits:

| You want… | Do this | Cert hassle |
|-----------|---------|-------------|
| Install on the **host machine** | Open `http://localhost:3010` — already a secure context | none |
| Install on **phones, no domain** *(recommended)* | Put the container on a [Tailscale](https://tailscale.com) tailnet and run `tailscale serve --bg 3010` — gives a real, auto-renewing `https://<machine>.<tailnet>.ts.net` | none |
| **Share a public link** quickly | `cloudflared tunnel --url http://localhost:3010` — instant `https://….trycloudflare.com` (URL changes each run) | none |
| **LAN-only HTTPS** by IP/hostname | Generate a trusted cert with [`mkcert`](https://github.com/FiloSottile/mkcert), mount it, set `HTTPS_CERT`/`HTTPS_KEY` (see below) | install mkcert's CA on each device |

> ⚠️ A **bare self-signed cert is not enough.** If the browser shows a certificate
> warning, the origin is still treated as insecure and the service worker stays
> blocked. The cert must chain to a CA your device trusts — which is exactly what
> Tailscale, Let's Encrypt, and mkcert (after installing its local CA) give you.

### Built-in HTTPS listener (the mkcert / mounted-cert path)

Set these and the server adds a TLS listener **alongside** the normal HTTP port:

```bash
HTTPS_CERT=/app/certs/cert.pem
HTTPS_KEY=/app/certs/key.pem
HTTPS_PORT=3443            # optional, default 3443
```

In Docker, mount the cert and publish the port (both are commented stubs in
`docker-compose.yml.example`):

```yaml
ports:
  - "3010:3010"
  - "3443:3443"
volumes:
  - ./certs:/app/certs:ro
```

Then visit `https://<host>:3443` and install. Example with mkcert for a LAN box:

```bash
mkcert -install                                   # trust the local CA (per device)
mkcert -cert-file certs/cert.pem -key-file certs/key.pem 10.0.0.5 radar.local
```

(`tailscale serve` and `cloudflared` sit *in front* of the app and need none of
this — the plain HTTP listener stays up for them and for loopback health checks.)

## Configuration

All configuration is via environment variables, loaded from a project-local `.env`
(see `.env.example` for the full annotated list). The essentials:

| Variable | Purpose |
|----------|---------|
| `ADSB_HOST` / `ADSB_PORT` | Your tar1090/readsb receiver (default `127.0.0.1:8080`) |
| `ADSB_UAT_PORT` | Optional SkyAware 978 web port (default `8088`) |
| `ADSB_STATION_LAT/LON/ALT_FT` | Antenna location, for overhead/distance math |
| `RADAR_DASH_PORT` | HTTP port (default `3010`) |
| `BRAND_NAME` / `BRAND_DOMAIN` | Header branding (purely cosmetic) |
| `HOME_COUNTRY_ISO` | Domestic vs international breakdowns (default `US`) |
| `ADMIN_TOKEN` | Protects `/admin/*` — see Security below |

### Feeder detection

The Feeders page (`/feeder/`) shows which aggregators (FR24, PiAware, ADSBexchange,
PlaneFinder, …) are installed and healthy. The feeder list lives in one catalog
(`src/data/feeders.json`); `installed`/health are **detected at runtime, with no
per-feeder configuration**. The dashboard only reads state — it never edits your stack.

Local RF inputs appear separately as **Receiver Sources**. A PiAware/dump978 setup
adds 1090 MHz Mode S/ADS-B and 978 MHz UAT health, current UAT counts, and a
relative `/uat978/` map link without presenting dump978 as an outbound provider.

Detection is fully automatic:

- **FR24 / PiAware** — probed over HTTP on their stats ports (works in any mode).
- **Container feeders** (PlaneFinder, RadarBox, RadarVirtuel, …) — found via read-only
  `docker inspect`.
- **Ultrafeeder aggregators** (ADSBexchange, adsb.fi, adsb.lol, airplanes.live, …) —
  detected by parsing ultrafeeder's own `ULTRAFEEDER_CONFIG`, so whatever you feed shows
  up automatically.

Pick a detection mode at **`/admin/settings` → Feeder detection** (the env vars only seed
the first-run default):

| Mode | What it does |
|------|--------------|
| `local` | Inspects the Docker daemon on **this** box — for installs where the dashboard and feeders run on one host. |
| `remote` | Runs `docker inspect` over SSH on the receiver. Default when `ADSB_SSH_HOST` is set. |
| `off` | No detection; feeders come only from the `FEEDER_ENABLED_KEYS` override. Default otherwise. |

`FEEDER_ENABLED_KEYS` is an **optional override** — a comma-separated list to force a
feeder "installed" when it can't be auto-detected (e.g. in `off` mode, or an aggregator
we can't probe). Normally left blank.

#### Remote (SSH) auth

In `remote` mode, set the host/user at `/admin/settings` and choose an auth method:

- **Key (recommended).** Only the **container path** to your private key is stored.
  Mount the host key read-only, for example
  `/host/path/id_ed25519:/home/node/.ssh/id_ed25519:ro`, and set
  `ADSB_SSH_KEY=/home/node/.ssh/id_ed25519`. The key is never copied into the image
  or application data. No encryption is needed.
- **Password.** For hosts where you can't use a key:
  1. The published image already includes `sshpass`; source installs must provide
     it separately. It is only used for password authentication.
  2. (Recommended) Set a master encryption key so the password is encrypted with a key
     you control rather than an auto-generated file:
     ```bash
     # add to your .env (or ~/projects secrets file)
     RADAR_SECRET_KEY=$(openssl rand -base64 32)
     ```
     If you skip this, radar-dash auto-generates `data/.master.key` (mode `0600`) on
     first use and prints a warning — back that file up; losing it means re-entering
     the password.
  3. At `/admin/settings`, set **SSH auth → password** and enter the password, then save.

  The password is encrypted at rest with **AES-256-GCM** into `data/credentials.enc`
  (mode `0600`). It is **never** written to `settings.json` and is **never** returned by
  the settings API — the field reads back as `set`/`not set` only. Leave the field blank
  on later saves to keep the stored value; clear it to remove it.

  > Security note: encryption-at-rest protects backups, git, and a casual `cat` — not an
  > attacker who already has the box and the key. Key auth avoids storing a reusable
  > secret at all, so prefer it when you can.

## Running as a service (systemd)

Copy `radar-dash.service.example` to `/etc/systemd/system/radar-dash.service`, edit the
`User`, paths, and `node` binary for your system, then:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now radar-dash
journalctl -u radar-dash -f
```

## Data & databases

SQLite files are created automatically under `data/` (gitignored): aircraft snapshots,
daily/monthly/yearly stats and records, the route/registration caches, the watchlist,
and the path-heat accumulator. Just back up the `data/` directory.

## Security

The dashboard root is read-only and safe to expose. `/admin/*` (the runtime settings
page) **fails closed**; you can unlock it in one of these ways:

- **Token (default):** set `ADMIN_TOKEN` and open `/admin/settings?token=YOUR_TOKEN`
  (or send the `X-Admin-Token` header). Works over the host's IP or a domain alike.
- **Authenticating proxy:** if a proxy like Cloudflare Access fronts `/admin`, set
  `ADMIN_TRUST_PROXY_HEADER=true` to accept its `cf-access-authenticated-user-email`
  identity header.

With neither configured, `/admin` returns 401 to everyone. For a trusted LAN or
localhost-only install where you want no auth at all, set `ADMIN_DISABLE_AUTH=true`
(the server logs a loud warning at boot — never use it on an exposed host).

> ⚠️ Only enable `ADMIN_TRUST_PROXY_HEADER` when a proxy actually sits in front and
> strips that header from outside requests — it is trivially spoofable otherwise and
> would bypass the token. If you serve `/admin` over plain HTTP (e.g. by IP with no
> TLS), the token travels in cleartext, so keep that to a trusted LAN.

## Credits & data sources

This project relies on excellent community data and services — please respect their
terms and rate limits:

- [tar1090](https://github.com/wiedehopf/tar1090) / [readsb](https://github.com/wiedehopf/readsb) — receiver software
- [adsb.im routeset](https://adsb.im) & [adsbdb](https://www.adsbdb.com) — route / registration enrichment
- [OpenSky Network](https://opensky-network.org) — historical flight lookups
- [ADSBExchange](https://www.adsbexchange.com) — wide-area track traces
- [plane-alert-db](https://github.com/sdr-enthusiasts/plane-alert-db) — interesting-aircraft watchlist
- [OurAirports](https://ourairports.com) — airport coordinates

## License

MIT — see [LICENSE](LICENSE).
