# Borewell monitoring and early warning: architecture

How monitoring works today, and where sensors, email, SMS and forecasting connect later.

## What is live, and what is not

| Capability | State |
|---|---|
| Register a borewell, enter readings by hand | Working |
| Monitoring dashboard, rule-based warnings, recommendations | Working |
| In-app alerts | Working |
| Water-level sensors (IoT) | **Not connected.** Contract and data path defined. |
| Email notifications | **Not connected.** Channel defined; records "not sent". |
| SMS notifications | **Not connected.** Channel defined; records "not sent". |
| Machine learning forecast | **Not built.** Interface defined; the app says no forecast is available. |

Borewells, readings and alerts are stored in the database, and the warning rules run on the server (`backend/jaldrishti_api/monitoring/`). The browser only draws what the server returns, plus the statistics behind its charts.

Rules run whenever a user's records are read or changed. For alerts to appear for someone who has not opened the app, `python -m jaldrishti_api.cli evaluate-alerts` must be scheduled to run daily; that is not set up yet.

## The data path

Every reading, however it arrives, follows one path:

```
manual entry ─┐
              ├─► Reading { date, depth, source, kind } ─► borewell.readings
sensor (later)┘                                              │
                                                             ▼
                                              rule engine (measured readings only)
                                                             │
                                                             ▼
                                        warnings ─► alert records ─► notification channels
                                                             │
                                                             ▼
                                                     recommendations
```

Two fields on every reading keep the record honest:

- `source`: `manual` or `sensor` — who recorded it.
- `kind`: `measured` or `estimated` — whether it was actually measured.

Warnings, changes, seasonal figures and the trend are computed from **measured** readings only. Estimated values appear on charts as hollow dots that are never joined to the measured line, and carry an "Estimated" label wherever they are shown. The straight-line trend is itself an estimate and is labelled as one.

## Code map

**Server** — `backend/jaldrishti_api/monitoring/`. The single source of truth for warnings.

| File | Responsibility |
|---|---|
| `config.py` | Every threshold used by the rules |
| `stats.py` | Level a year ago (read between readings), seasonal levels |
| `rules.py` | The warning engine and the one-word condition of a borewell |
| `recommendations.py` | Advice attached to each warning |
| `alerts.py` | Keeps stored alerts in step with the rules (`sync_user_alerts`): raises, updates, resolves |
| `notifications.py` | The three channels and whether each is really connected |

Readings are rows in `monitoring_records`; alerts are rows in `alerts`, at most one open alert per borewell and rule.

**Browser** — `src/lib/monitoring/`. Display only.

| File | Responsibility |
|---|---|
| `types.ts`, `labels.ts` | Shapes and wording |
| `stats.ts` | Figures for charts and tiles: changes, monthly averages, seasonal levels, trend |
| `config.ts` | The two year-comparison settings, mirroring the server's |
| `sensors.ts` | Sensor payload contract and gateway status |
| `forecast.ts` | Forecaster interface and availability check |

## Warning rules

Pure functions of `(borewell, readings, today, config)` in `rules.py`. Thresholds are in `config.py` and are starting points to be reviewed with a hydrogeologist.

| Rule | Fires when | Severity |
|---|---|---|
| Water level declining | Measured level is 2 m or more deeper than the level exactly a year earlier. That level is read off the line between the measured readings either side of the date (no more than 62 days apart), or taken from a single reading within 16 days of it. With neither, the rule does not fire. | Warning; "rapidly" and serious at 4 m |
| Critical level | Latest measured level is within 10% (minimum 3 m) of the critical depth the farmer set | Warning; serious once reached |
| Unusual seasonal decline | After the monsoon: recovery is 2 m or more short of, and at most 75% of, the usual. In the dry season: the fall since the monsoon is 2 m or more beyond, and at least 1.4 times, the usual. Needs two earlier years. | Warning |
| Monitoring data outdated | No measured reading for more than 60 days | Notice; warning beyond 120 days |
| No readings / only estimates | Nothing measured on record | Notice |

The rules describe what has been observed. They never state that a borewell will fail and never give a date. The wording includes: "This is a warning sign to act on, not a prediction that the borewell will fail."

## Connecting sensors

A sensor is another source of measured readings; nothing downstream changes.

**Planned server endpoint**

```
POST /api/sensors/readings
Authorization: Bearer <device key>

{
  "device_id": "wl-0042",
  "borewell_id": "BW-003",
  "recorded_at": "2026-12-01T06:30:00Z",
  "depth_m": 45.6,
  "battery_percent": 81
}
```

The server authenticates the device, checks it is registered to that borewell, validates the value, stores the reading with `source: "sensor"`, runs the rule engine and dispatches any new alerts.

**Already in the code**

- `monitoring_records.source` already accepts `sensor`, and every rule treats a sensor reading like any other measured reading.
- `SensorReadingPayload` and `normalizeSensorReading` in `src/lib/monitoring/sensors.ts` describe the payload shape and the validation (identified device, readable time, plausible depth) and produce a normal `Reading`.
- `Borewell.monitoringMethod` distinguishes `manual` from `sensor`.
- `HealthStatus` reserves `offline` for a sensor that stops reporting.
- `sensorGateway.status()` is what the interface asks before offering sensor features. It returns "not available", and the monitoring screens show "Automatic sensor: Not connected".

**Still needed:** a device registry, device keys, the endpoint itself, a decision on how often a device reports (daily is ample for groundwater), and handling of drift and bad readings.

## Connecting email and SMS

Both need a provider account; neither is connected.

- `notifications.py` lists the channels. Email and SMS report `connected: false` with the reason. When a user has asked for one, each new alert records a delivery of `not_sent` with that reason, and the alert centre shows "Email (not sent: not connected)". Nothing claims to have been sent.
- User choices (on or off, address, phone number) are stored in `farmer_profiles` and edited in Settings.

**To connect a channel:** implement its send in `notifications.py` using the chosen provider (credentials from environment variables), return `delivered` or the failure, and report `connected: true`. Send once when an alert is first raised or becomes more serious, which is where `sync_user_alerts` already records deliveries.

**Still needed:** choosing providers; for SMS in India, sender registration and approved message templates; verifying an address or number before sending to it; consent records and an unsubscribe route.

## Forecasting

`forecast.ts` defines `WaterLevelForecaster` and `forecastAvailability`. `getForecaster()` returns nothing today, and the borewell page says "Forecasting is not available yet".

A forecast should be added only when:

1. a borewell has at least three years of regular measured readings (the availability check already tests this), and
2. a model has been trained and validated on real borewell histories.

A forecast must return a range, not a single line, and must never be presented as a failure date.

## Tests

```powershell
cd backend
..venvScriptspython.exe -m pytest tests/api/test_monitoring_rules.py tests/api/test_borewells_and_alerts.py
npm test
```

The server tests cover each rule and its thresholds, the no-failure-date wording, that estimates are excluded, the alert lifecycle (raised, marked read, resolved when the condition clears) and notification honesty, against the real database. The browser tests cover date handling, the chart statistics, sensor payload validation and forecast availability.
