# Yona

Unified personal inbox: all your messaging channels in one place. Every sign-up gets a private inbox and an `@username`. Runs in the browser and installs on phones as an app (PWA).

**Stack:** Laravel 13 · React 19 + Inertia · PostgreSQL · Redis · Reverb

## Run locally

Requires PHP 8.4, PostgreSQL, Redis and Node 22.

```bash
make setup     # install, create DB, migrate, seed, build
make up        # start app, queue and websocket
```

Open http://localhost:8610 and sign in with `john@acme.inc` / `Password1!`.

Before committing: `make check`.

## Documentation

- [Development guide](docs/development.md) (Vietnamese): feature status, local setup, i18n, repo layout, deployment
- [Architecture](docs/system-architecture.md) · [UX decisions](docs/ux-decisions.md) · [Positioning](docs/brand-positioning.md) · [Deployment](docs/deployment.md)
