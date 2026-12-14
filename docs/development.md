# Development guide

## Status (2026-10-19)

**Shipped (on `main`):**

- **One inbox per person.** Sign-up goes through `App\Services\Users\PersonalSignUpService`
  (form and Google share one path), which calls `App\Services\Yona\YonaInboxes::ensureFor()`:
  `App\Services\Users\PersonalAccounts` creates a personal account (the user is its admin)
  and `YonaInboxes` creates a Yona-channel inbox in that account. Existing users without
  an account get one when they open `/app`.
- **Users can only open their own inbox:** `App\Http\Middleware\SetCurrentAccount` only
  allows accounts the user administers; old membership rows in other people's accounts
  stay in the DB but cannot be opened.
- **`@username` is required:** chosen at `/chat/welcome` (middleware `EnsureUsername`)
  before entering `/app`; profile at `/chat/profile`.
- **Yona channel** (`Channel::Yona`, model `App\Models\Channel\Yona`, table `channel_yona`):
  users message each other right inside the inbox. A message sent from inbox A arrives
  as an incoming message in inbox B; quoted replies, reactions, unsend, stickers and
  images/files reuse existing inbox features. Messaging someone new: a button in the
  conversation list searches by username, then calls
  `POST /api/v1/accounts/{account}/yona/conversations`.
- **External channels unchanged:** personal Zalo (bridge in `services/zalo-bridge`),
  Gmail/email and the inbox's other channels.
- **Inbox features unchanged:** labels, private notes, canned responses, contacts,
  filters, search, VietQR transfer cards, browser push notifications (Web Push),
  PWA install, sticker library, Super Admin console.
- **B2B features hidden from the menu** (`HIDDEN_TEAM_ITEMS` in
  `resources/js/dashboard/components-next/sidebar/menuItems.ts`): agents, teams,
  reports, campaigns, automation, Help Center… Code and routes remain; nothing new is
  built on them.

**Not yet:** group chats between Yona users, message requests and blocking for
strangers on the Yona channel, voice/video calls, plans/billing, native iOS/Android apps.

## Tech stack

| Layer | Technology |
|---|---|
| Backend | PHP 8.4 (minimum 8.3), Laravel 13 |
| Frontend | Inertia + React 19 (TypeScript), Tailwind, Vite |
| Database | PostgreSQL (`pg_trgm` extension) |
| Cache / queue / session | Redis |
| Realtime | Laravel Reverb (WebSocket) |
| Stickers | Node renderer in `services/sticker-renderer` |
| Personal Zalo | Node bridge in `services/zalo-bridge` (zca-js, QR login) |

---

## Run locally

Requirements: PHP 8.4, PostgreSQL, Redis, Node 22, `corepack pnpm`.

```bash
make setup     # deps + .env + key + DB yona_rw/yona_rw_test + migrate + seed + build
make up        # serve + queue worker + reverb in the background
make status    # check each service
make down      # stop everything
```

Ports come from **a single source**, `.env`: app `8610` (`SERVER_PORT`), Reverb
`8611` (`REVERB_SERVER_PORT`), Zalo bridge `8612`. Do not pass `--port` anywhere else.

Open `http://localhost:8610/` (landing page) and sign in; `/app` redirects to the
personal inbox (`/app/accounts/{id}/dashboard`), and `/chat` also redirects to `/app`.

**The sticker library** also needs the renderer and a queue worker: install once with
`corepack pnpm --dir services/sticker-renderer install`, and keep a worker running
(`make up` or `make worker`). Without a worker, uploaded stickers stay in `processing`
forever. macOS has no `prlimit`: set `STICKER_RENDERER_MEMORY_LIMITER=none` in `.env`
(the `STICKER_RENDERER_*` variables are in `.env.example`).

Seed account: `john@acme.inc` / `Password1!` (you are asked to pick a username on first sign-in).

> **Local sign-up gets stuck at email verification.** `MAIL_MAILER=log`, so the
> verification email only lands in `storage/logs`. Create a pre-verified test user instead:
>
> ```bash
> php artisan tinker --execute="app(App\\Services\\Users\\PersonalSignUpService::class)->signUp(email:'an@ban.test', password:'Password1!', name:'An', emailVerified:true);"
> ```
>
> Create two such users, pick usernames for both, then message one from the other's
> inbox: the message shows up in the recipient's inbox on the Yona channel.
> Google sign-in locally needs `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` in `.env`.

Super admin console (`/admin`):

```bash
php artisan super-admin:create you@yona.vn --name="Name" --password='<password>'
```

`make help` lists every target.

---

## Quality gates

```bash
make check     # pint + i18n-check + tsc + vite build
```

Individually: `make format` (Pint) · `make i18n-check` · `make build` (tsc + vite).
The repo has no automated tests; changes are verified by using the real UI (desktop
and 375px), with before/after screenshots as evidence.

**i18n has a single source:** `lang/{locale}/*.php`. After changing strings, run
`make i18n` and commit `resources/js/i18n/generated/*`, otherwise deployment stops at
the bundle check. Exception: the landing page copy lives in
`resources/js/landing/copy.ts`.

The landing page is prerendered from the React component itself during `pnpm build`.
`scripts/prerender-landing.mjs` produces `public/build/landing-prerender.json` for
Vietnamese/English, guests and signed-in users. Laravel fills in URLs, logo, year and
configured labels at request time; React hydrates the same content. When deploying,
ship the whole `public/build` directory, including this JSON file. Do not edit the
prerendered output by hand. With the Vite dev server, or without the artifact, the page
falls back to client rendering.

---

## Repo layout

```text
app/
├── Http/              Controllers, Middleware, Requests, Resources: the entry boundary
├── Models/            Eloquent; Models/Channel/* are inbox channels (Yona, Zalo, Email…)
├── Channels/          Channel contracts: capabilities (CapabilitySet), connection, platform
├── Services/          Business logic by feature; Services/Yona/ is the Yona channel, Services/Users/ is sign-up and personal inboxes
├── Messaging/         Shared intake for incoming messages and events from every channel
├── Notifications/     Notifications (Web Push)
├── Jobs/ Listeners/   Background work by queue tier
└── Console/Commands/  super-admin:create, i18n:generate, …

routes/                web.php · web_api.php · api.php · api_public.php · channels.php · console.php
resources/js/          dashboard (inbox) · chat (username, profile) · landing · v3 (sign-in/sign-up) · superadmin · shared
lang/{en,vi}/          The single i18n source
services/              sticker-renderer · zalo-bridge
```

B2B code (`resources/js/widget`, `portal`, `survey`, `sdk`, reports, campaigns,
automation…) is still in the repo but hidden from the menu; do not build new features
on it.

**Architecture convention:** modules are split by **feature**. The three route fronts
(`web` / `web_api` / `api`) call the same core, so every feature can be exposed through
the API without rewriting it.

---

## Task tracking

The dash.yona.vn task board (kanban) is the **only** tracker; GitHub Issues are not used.
Labels: priority `P0`/`P1`/`P2` · type `type:fix|feat|docs|chore`, `ops` infrastructure,
`legal`, `gtm` launch · area `module:*`.

## Deploy

```bash
cd /www/wwwroot/yona.vn
DEPLOY_DRY_RUN=1 ./deploy.sh   # preview
./deploy.sh                    # deploy for real
```

Server setup, Supervisor, Nginx, cron and rebuilding the database from scratch:
[deployment.md](deployment.md).
