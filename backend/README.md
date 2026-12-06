# JalDrishti backend

Python, FastAPI, PostgreSQL with PostGIS. Two packages:

- `jaldrishti_api` — the platform API the web app talks to: accounts, farms, borewells, readings, alerts, reports, prediction history, administration.
- `jaldrishti_ml` — the prediction engine (scikit-learn). The platform API runs it and stores every request.

> **DEMONSTRATION ONLY.** The prediction models are trained on synthetic data made for testing the software. They are not scientifically validated and their outputs do not describe real conditions. See [docs/MODEL_CARD.md](docs/MODEL_CARD.md) and [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md).

## Set up

From the `backend` folder (Windows PowerShell):

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt

# 1. A database. Either of:
.\scripts\dev_database.ps1 setup      # no Docker or admin rights needed; see below
#   or:  docker compose up -d db       # see docker-compose.yml

# 2. Settings. dev_database.ps1 writes backend\.env for you. Otherwise copy
#    .env.example to .env and fill in DATABASE_URL and JWT_SECRET.

# 3. Create the tables
.\.venv\Scripts\python.exe -m alembic upgrade head

# 4. Train the models (about two minutes; writes to backend\artifacts)
.\.venv\Scripts\python.exe -m jaldrishti_ml.training.train

# 5. Start the API
.\.venv\Scripts\python.exe -m uvicorn jaldrishti_api.main:app --port 8000

# 6. Create the first administrator. The password is asked for, or read from
#    the JALDRISHTI_ADMIN_PASSWORD environment variable. It is never printed.
.\.venv\Scripts\python.exe -m jaldrishti_api.cli create-admin --email you@example.org --name "Your Name"
```

Interactive API documentation: http://127.0.0.1:8000/docs

Then start the web app from the project root (`npm run dev`). Its dev server forwards `/api` to port 8000.

### The development database

`scripts\dev_database.ps1` (`setup`, `start`, `stop`, `status`) runs a **separate** PostgreSQL instance on port **5433**, with its data in your user profile. It uses the PostgreSQL 18 programs already installed on the machine and the official PostGIS bundle (downloaded once, checksum verified). It does not change the PostgreSQL service on port 5432 or anything in it. After a restart of the computer, run `.\scripts\dev_database.ps1 start`.

### Tests

```powershell
.\.venv\Scripts\python.exe -m pytest
```

The API tests run against the real database named in `TEST_DATABASE_URL` (PostGIS included) and wipe it. Never point that setting at a database you care about.

### Housekeeping commands

```powershell
.\.venv\Scripts\python.exe -m jaldrishti_api.cli evaluate-alerts   # re-run the warning rules for every user; schedule daily
.\.venv\Scripts\python.exe -m jaldrishti_api.cli purge-sessions    # delete expired and revoked sessions
```

`evaluate-alerts` is what makes "monitoring data outdated" appear for someone who has not opened the app. It is not scheduled automatically.

## API

Every route except `/health`, registration, login and refresh needs a signed-in user. A user only ever receives their own records: asking for someone else's returns 404.

| Area | Routes |
|---|---|
| Accounts | `POST /api/auth/register`, `login`, `refresh`, `logout`, `change-password`; `GET /api/auth/me` |
| Profile | `GET /api/me/dashboard` (everything the dashboard shows, in one request); `GET`, `PATCH /api/me`; `PUT /api/me/notifications`; `GET /api/me/notifications/channels` |
| Farms | `GET`, `POST /api/farms`; `PATCH`, `DELETE /api/farms/{id}`; `POST /api/farms/{id}/primary` |
| Borewells | `GET`, `POST /api/borewells`; `GET`, `PATCH`, `DELETE /api/borewells/{id}` |
| Readings | `GET`, `POST /api/borewells/{id}/readings`; `DELETE /api/borewells/{id}/readings/{reading_id}` |
| Alerts | `GET /api/alerts?state=active` or `resolved`; `GET /api/alerts/summary`; `POST /api/alerts/read-all`; `POST /api/alerts/{id}/read` |
| Reports | `GET /api/reports/borewell-risk` |
| Map data | `GET /api/geo/point?lat&lng`; `GET /api/geo/geology?bbox=w,s,e,n` |
| Predictions | `POST /api/predict/groundwater`, `depth`, `failure-risk`; `POST /api/borewells/{id}/failure-risk` (built from that borewell's own measured record); `GET /api/predictions`, `/api/predictions/{id}`; `GET /api/model/status` |
| Administration (admin role) | `GET /api/admin/summary`, `users`, `borewells`, `predictions`, `models`, `data-sources`, `analytics/regions`, `audit-logs`; `PATCH /api/admin/users/{id}`; `DELETE /api/admin/borewells/{id}`; `POST /api/admin/geological-records/import`; `DELETE /api/admin/geological-records?source=` |

**Lists** return `{"items": [...], "page": {"page", "page_size", "total", "pages"}}` and take `?page=` and `?page_size=` (at most 100).

**Errors** always look like `{"error": {"code", "message", "details": [{"field", "message"}]}}`.

## Database

Migrations are in `migrations/versions`. Tables: `users`, `user_sessions`, `farmer_profiles`, `farm_locations`, `borewells`, `monitoring_records`, `alerts`, `groundwater_predictions`, `geological_records`, `prediction_models`, `audit_logs`.

Positions are PostGIS columns (SRID 4326) with spatial indexes: farm, borewell and prediction locations are geography points; geological records are geometries. Spatial queries answer "which geological unit covers this point", "what is in this map view" and "which of my borewells are within 3 km".

## Security

| Concern | What is done |
|---|---|
| Passwords | Hashed with Argon2id. Never stored or logged in plain text. Common and trivially simple passwords are refused. |
| Sessions | Short-lived access token (JWT, 20 minutes) held in browser memory only. The refresh token is a random value in an HttpOnly, SameSite=Strict cookie; only its hash is stored, and it is replaced on every use (the one it replaced is honoured for 30 seconds, then never again). Signing out, changing the password or deactivating an account ends sessions at once. |
| Access control | Every query is filtered by the signed-in user. The role is read from the database on each request, not trusted from the token. Admin routes require the admin role. |
| Input | Every request body is validated; unknown fields are rejected. SQL always uses bound parameters. |
| CORS | Only the origins listed in `CORS_ORIGINS`. Wildcards are refused at start-up. |
| Rate limiting | Per client address: `RATE_LIMIT_AUTH` on login, registration and password change; `RATE_LIMIT_REFRESH` on session refresh; `RATE_LIMIT_DEFAULT` elsewhere. |
| Password guessing | Besides the per-address limit, `LOGIN_MAX_FAILURES` wrong passwords for one email within `LOGIN_FAILURE_WINDOW_MINUTES` (8 in 15 by default) block further attempts for that email until the window passes, whichever address they come from. |
| Upload size | Requests over 256 KB are refused (12 MB for the geological import), whether or not the size was declared. |
| Requests at the same moment | A page sends several requests together. Changes to one user's alerts and borewells are serialised in the database, and two tabs refreshing a session together both stay signed in. |
| Secrets | Read from the environment or `backend/.env`, which is git-ignored. In production the app refuses to start without `COOKIE_SECURE=true` and HTTPS origins. |
| Private data in aggregate | Regional analytics merge districts with fewer than three farmers, so no individual can be picked out. |
| Audit | Sign-ins, failed sign-ins, password changes and every admin action are written to `audit_logs`, including an admin viewing borewell records. |

Rate limits are counted in the memory of one server process. Running several processes needs a shared store (for example Redis) configured in `deps.py`.

### Before going live

These depend on where the service is hosted, so they are not set in code:

- **HTTPS everywhere.** Set `ENVIRONMENT=production`, `COOKIE_SECURE=true` and https origins; the service refuses to start otherwise, and then also sends `Strict-Transport-Security`.
- **Behind a reverse proxy**, start uvicorn with `--proxy-headers --forwarded-allow-ips=<the proxy's address>`. Without it every user appears to come from the proxy and shares one rate limit.
- **Serve the web app with a Content-Security-Policy.** A starting point, to be adjusted to the tile and place-search providers in use:
  `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://*.tile.openstreetmap.org https://*.tile.opentopomap.org; connect-src 'self' https://nominatim.openstreetmap.org; font-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`
  Also send `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin` with the web app's files.
- **Database:** a dedicated role with rights on this database only, a strong password from a secret store, and backups. The account data is private farmer information.
- **Schedule** `evaluate-alerts` daily and `purge-sessions` weekly.
- **Not built yet:** password reset and email verification (they need an email provider). Until then an administrator cannot reset a farmer's password; plan for this before inviting real users.

## Geological data

No geological dataset is included. An administrator can load a GeoJSON FeatureCollection (Administration → Data sources) under a named source, marked either:

- **Demonstration** — drawn dashed and labelled "demo" wherever it appears; never used by a prediction.
- **Verified** — shown as fact, and used to fill in rock type and formation for predictions at points it covers (feature properties `lithology` and `geological_formation`, using the engine's values).

Mark a dataset verified only if it comes from an authoritative source whose licence permits this use. [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md) records what was found about each candidate source; none has been cleared yet.

# Prediction engine

The engine can also be run on its own, without accounts or a database: `uvicorn jaldrishti_ml.api.main:app`. Its four routes are the three `POST /api/predict/...` routes and `GET /api/model/status` above. Try it with `.\docs\example_requests.ps1`.

Only `latitude` and `longitude` are required in a request. Send what is known and leave out the rest; do not send guesses. The failure-risk request takes the same site fields plus a `borewell` object.

### Response

Every prediction returns the same envelope:

| Field | Meaning |
|---|---|
| `status` | `ok` or `insufficient_data` |
| `message` | `"Insufficient data for a reliable prediction."` when declined |
| `summary` | The result in plain language |
| `prediction` | The class and class probabilities, or the depth and its range. `null` when declined |
| `confidence` | Calibrated probability or range level, with a plain explanation |
| `contributing_factors` | The inputs that most affected the result, each with a sentence |
| `reasons`, `what_would_help` | Why it declined, and what information would allow a prediction |
| `data_sources` | Which kinds of input were supplied, what the model was trained on, and which external sources are connected |
| `model` | Name, version, training time, whether validated |
| `data_freshness` | Date of the training data and of the supplied readings |
| `limitations` | What this result cannot tell you |
| `demonstration_only`, `label`, `notice` | Set whenever the model was trained on synthetic data |

### When it declines

The engine refuses rather than guesses. It returns `insufficient_data` when:

- the location is more than 10 km from any training record, or has fewer than 5 within 15 km;
- geology or rainfall information is missing;
- there is no local observation (no water-level readings and fewer than 3 nearby borewell records);
- fewer than half of the model's inputs were supplied;
- two or more values are far outside the training range;
- the most likely class has under a 50% calibrated probability;
- the depth range is wider than 80 m, or wider than the estimate itself.

For failure risk, the borewell's depth, at least one water-level reading, and something about its use are required.

These thresholds are in `jaldrishti_ml/config.py`.

### Layout

```
jaldrishti_ml/
  config.py            thresholds and standard wording
  features/schema.py   features, evidence groups, which model uses what
  data/
    synthetic.py       synthetic data generator (testing only)
    datasets.py        one interface for training data; refuses real data without provenance
    sources.py         registry of data sources and what was found about each
  models/
    preprocess.py      shared input handling
    classifiers.py     calibrated random forest (potential, failure risk)
    depth.py           quantile regression with a conformal range
  training/
    train.py           split, cross-validate, fit, evaluate, save
    evaluate.py        metrics
  registry.py          versioned model storage
  explain.py           plain-language contributing factors
  predict.py           the gates, the predictions, the response
  api/                 FastAPI app and request/response shapes
tests/                 18 tests covering data, training and the API
docs/                  model card, data sources, example requests
```

### Using real data later

1. Prepare two CSV files with the columns listed in `features/schema.py`: one row per site (with `potential_class` and `depth_to_water_zone_m`), one row per borewell (with `failure_risk_class`).
2. Write a provenance JSON with `sources`, `licence`, `coverage`, `data_as_of` and `collected_by`. Training refuses real data without it.
3. Train:
   ```powershell
   .\.venv\Scripts\python.exe -m jaldrishti_ml.training.train --sites sites.csv --borewells borewells.csv --provenance provenance.json
   ```

The resulting model is versioned `-real` and no longer carries the demonstration label, but stays `validated: false`. Marking a model validated is a human decision; see the model card for what it requires.

To change an algorithm, edit the builder in `models/`. Nothing else depends on which estimator is used, as long as classifiers offer `predict_proba` and the depth model offers `predict_interval`.

### Settings

| Variable | Default | Purpose |
|---|---|---|
| `JALDRISHTI_ARTIFACTS_DIR` | `backend/artifacts` | Where models are stored |
| `JALDRISHTI_CORS_ORIGINS` | `http://localhost:5173,http://localhost:5180` | Web origins allowed to call the API |
