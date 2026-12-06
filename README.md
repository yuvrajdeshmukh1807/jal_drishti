# JalDrishti

Smart groundwater intelligence for every farmer.

JalDrishti helps farmers predict groundwater availability before drilling, estimate a suitable drilling depth, and monitor existing borewells for signs of failure.

## Status

- Phase 1 — foundation: design system, reusable components, layouts, routing.
- Phase 2 — public landing page.
- Phase 3 — farmer dashboard.
- Phase 4 — interactive groundwater map and a location analysis page.
- Phase 5 — prediction engine (Python, FastAPI, scikit-learn). Trained on synthetic data: demonstration only, not validated.
- Phase 6 — borewell monitoring and early warning. Sensors, email and SMS are designed for but not connected. See `docs/MONITORING_ARCHITECTURE.md`.
- Phase 7 — backend and database: accounts, farms, borewells, readings, alerts, reports, prediction history and administration on FastAPI and PostgreSQL with PostGIS. The web app now reads and writes everything through this API. See `backend/README.md`.
- Phase 8 — quality pass: every page tested at phone, tablet and desktop sizes; security review; faster first load; failure-risk estimate for a borewell; success messages and confirmations.

What is real and what is not:

- Accounts and everything a farmer records (farm, borewells, readings, alerts) are stored in the database, private to that account.
- Warnings come from fixed rules run on the server over measured readings.
- **Predictions are demonstration only.** The models are trained on synthetic data. The app shows the engine's answer with that label, or its refusal ("Insufficient data for a reliable prediction.") with the reasons.
- The map has no groundwater potential layer and no geology until an administrator loads a dataset. Nothing is drawn that is not in the database.
- The landing page's map preview is an illustration and is labelled as one.

## Run

Two processes: the API and the web app.

```powershell
# 1. Backend: database, tables, models, API on port 8000. Full steps in backend\README.md.
cd backend
.\scripts\dev_database.ps1 start
.\.venv\Scripts\python.exe -m uvicorn jaldrishti_api.main:app --port 8000

# 2. Web app (from the project root). /api is forwarded to port 8000.
npm install
npm run dev      # http://localhost:5173
```

```bash
npm run build    # type-check + production build
npm run preview  # serve the production build
npm run lint
npm test         # unit tests for the statistics shown on charts
```

In production, serve the built web app and the API from the same origin (the API under `/api`), or set `VITE_API_BASE_URL` to the API's address and add the web app's origin to the API's `CORS_ORIGINS`.

## Routes

| Path | Purpose |
| --- | --- |
| `/` | Public landing page (sections: `#how-it-works`, `#features`, `#preview`, `#technology`, `#about`) |
| `/login` | Sign in; `/login?mode=register` creates an account |
| `/design-system` | Living reference for tokens and components |
| `/app` | Dashboard overview (requires an account) |
| `/app/map` | Full-screen map: search, locate, place a marker, layers, legend. `?lat=..&lng=..` selects a point |
| `/app/analyze` | Groundwater analysis for `?lat=..&lng=..`: runs the prediction engine and shows its answer |
| `/app/borewells` | Registered borewells, each linking to its monitoring page |
| `/app/borewells/new` | Register an existing borewell |
| `/app/borewells/:id` | Monitoring dashboard for one borewell: warnings, history, monthly and seasonal views, failure-risk estimate, readings |
| `/app/monitoring` | Latest level and warnings for every borewell |
| `/app/alerts` | Alert centre: current and cleared alerts, what to do, how you are notified |
| `/app/reports` | Printable borewell risk report |
| `/app/settings` | Name, language, alert notification choices, password, sign out |
| `/app/admin` | Administration (admin role only): users, borewell records, prediction history, model performance, data sources, regional analytics, audit log |

## Structure

```
backend/        FastAPI platform API, database migrations, prediction engine (see backend/README.md)
src/
  app/          router, navigation config, lazy route pages
  components/
    ui/         primitives: button, input, field, card, badge, tabs, sheet, dialog, dropdown-menu, tooltip, toast, skeleton
    layout/     public layout (site header + footer); dashboard layout (sidebar, top bar, phone tab bar); page header
    landing/    landing page sections
    dashboard/  dashboard sections: welcome, location, account summary, quick actions, borewell list, alerts, trend
    data/       charts and small maps: stat card, water-level chart, trend chart, depth profile, potential scale, zone map
    monitoring/ borewell monitoring: history chart, seasonal chart, warnings, readings table, monitoring methods
    map/        the groundwater map: map and layers, search, layer control, legend, controls, location panel, bottom sheet
    admin/      administration tabs, data table, confirmation dialog
    feedback/   loading, empty and error states, route error boundary
    brand/      logo, contour pattern
    motion/     reveal animation
  pages/        route-level screens (pages/app = dashboard)
  lib/
    api/        the API client (tokens, refresh, errors), response mappers, map and prediction calls, fetch hooks
    account/    the signed-in account and its records: provider, context, types
    monitoring/ types, labels, and the statistics behind the charts; sensor contract; forecast availability
    geo/        base map config, place search (geocoder), geometry helpers
    i18n/       interface text: English, plus preview Hindi and Marathi for menus and headings
  hooks/        shared hooks
  styles/       globals.css — design tokens (Tailwind v4 @theme)
  types/        shared domain types
```

## How the web app talks to the API

- `src/lib/api/client.ts` is the only place that calls `fetch`. The access token is kept in memory, never in browser storage. The session survives a reload through an HttpOnly cookie the page cannot read. A request that comes back "not signed in" refreshes the session once and retries.
- `src/lib/account/account-provider.tsx` loads the signed-in user's records in one request (`/api/me/dashboard`) and exposes the actions (`registerBorewell`, `addReading`, `setFarm`, …). After any change it fetches again, because the server re-runs the warning rules.
- Pages get data from `useAccount()`, or from `useFetch()` / `usePaged()` for lists that are not part of the account (reports, administration).
- Hiding a page is not what protects it: the server checks the user and role on every request.

## The groundwater map

- **Base maps** are configured in `src/lib/geo/base-layers.ts`. Standard is OpenStreetMap; Terrain is OpenTopoMap. Satellite stays disabled until an imagery provider is configured — copy `.env.example` to `.env.local` and set `VITE_SATELLITE_TILE_URL` and `VITE_SATELLITE_ATTRIBUTION`.
- **Place search and place names** use a Nominatim-compatible service (`src/lib/geo/geocoder.ts`). The default is OpenStreetMap's public service, which is for development and light use only; set `VITE_GEOCODER_URL` to your own instance or provider before launch.
- **Data layers come from the server.** Geology is whatever an administrator has loaded (`/api/geo/geology`); a dataset marked demonstration is drawn dashed and labelled "demo". The user's own borewells and farm come from their account. Nobody else's borewells are ever shown.
- Groundwater potential colours (green / yellow / red) are the `--color-potential-*` tokens in `src/styles/globals.css`.

## Still to do before real use

- Real, licensed data for the prediction models and the map (see `backend/docs/DATA_SOURCES.md`). Until then predictions stay labelled demonstration only.
- Review of the warning thresholds by a hydrogeologist (`backend/jaldrishti_api/monitoring/config.py`).
- Email and SMS providers, and sensor ingestion (`docs/MONITORING_ARCHITECTURE.md`).
- A scheduled daily run of `evaluate-alerts`.
- Password reset and email verification (they need the email provider).
- Hindi and Marathi text in `src/lib/i18n/dictionaries.ts` is a first pass and needs review by native speakers.
- `src/lib/site.ts` holds contact details for the footer; they are empty until real ones are provided.

Design tokens live in `src/styles/globals.css`. Import from `@/…` (alias for `src/`).
