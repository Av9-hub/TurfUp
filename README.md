# TurfUp

Book consecutive hours at sports grounds in India and preview simulated rain-check refunds. This non-commercial evaluation demo never moves money. Listings labelled Demo are fictional.

[Open TurfUp](https://turfup-av9-hub.vercel.app) · [API health](https://turfup-api-av9.onrender.com/api/health) · [Public turf API](https://turfup-api-av9.onrender.com/api/turfs) · [GitHub](https://github.com/Av9-hub/TurfUp)

## Deployment check · 14 December 2026

The frontend, API and Atlas database are connected. A browser check registered a customer, searched for Lakeside Nets, booked two consecutive hours across midnight for ₹1,700 and cancelled them for a disclosed ₹850 simulated refund during a weather outage. Both hours became available again. Atlas confirmed the unique index and its partial filter.

A separate live concurrency check submitted two overlapping two-hour requests for Marina Five. The winner received HTTP 200 and the other customer received HTTP 409 SLOT_UNAVAILABLE. Exactly two hours were occupied. Cross-account lookup returned 404. Cancelling the winning group recorded ₹2,400 and freed both hours.

**Provider availability** — Open-Meteo returned HTTP 429 on Render. The hosted WeatherAPI fallback subsequently returned real hourly rain probabilities for all 57 slots checked across three venues for 15 December 2026. Geoapify resolved the public Bengaluru landmark on Render. Garden Field · Demo appeared in public search with 16 hourly slots. Local checks returned hourly probabilities from Open-Meteo.

## Run locally

Use Node.js 22.20 or compatible newer Node and npm. Run the following from the repository root in two PowerShell terminals.

**API with a temporary database**

```powershell
cd backend
npm ci
npm run demo
```

This starts Express on 127.0.0.1:5000 and a disposable single-member MongoDB replica set. The first run downloads MongoDB 7.0.24 and requires network access and disk space. The demo runner ignores configured Atlas credentials. Data disappears on shutdown.

**React**

```powershell
cd frontend
npm ci
Copy-Item .env.example .env
npm run dev
```

Open [localhost:5173](http://localhost:5173). Skip the copy if already configured. The frontend variable `VITE_API_BASE_URL` should include `/api` without a trailing slash. Run `npm run build` in frontend to generate dist.

**Persistent database alternative**

Instead of the temporary runner, use an Atlas Free cluster with a dedicated readWrite user limited to the TurfUp database. Allow only developer and current hosting egress IPs. Use a replica set, as standalone MongoDB cannot provide the required transactions.

```powershell
cd backend
npm ci
Copy-Item .env.example .env
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

Set the following in backend/.env locally, then run `npm run dev` for watch mode or `npm start` to serve. Keep environment files private. Never put credentials in the example files or Vite variables.

| Variable | Value |
| --- | --- |
| MONGODB_URI | Atlas connection string including database name and URL-encoded credentials |
| JWT_SECRET | Random value from the command above, at least 32 characters |
| GEOAPIFY_KEY | Private backend key for hosted address lookup. |
| WEATHERAPI_KEY | Optional private WeatherAPI.com key for three-day fallback forecasts. Configure only on the backend. |
| JWT_EXPIRES_IN | Defaults to 1d |
| FRONTEND_ORIGIN | Exact browser origin, locally http://localhost:5173 |
| GEOCODING_USER_AGENT | Identify the app and contact, e.g. TurfUpEvaluation/1.0 (https://github.com/Av9-hub/TurfUp) |
| PORT | Defaults to 5000. Render supplies its own port. |
| NODE_ENV | Use production on the host |

## Verification

```powershell
cd backend
npm test
```

The Node test runner and Supertest start their own disposable replica set and inject deterministic providers. They never use the application database. All 24 tests passed during development. Cases include exact thresholds, odd paise, invalid and past selections, overnight alignment, one winner under contention, group rollback, duplicate requests, cancellation races, changed terms, price snapshots, owner isolation, an edit during forecast lookup, simultaneous identical retries, login privacy, immediate rebooking, deactivation, timeout, invalid forecasts and cache separation.

For an optional **write-enabled** smoke run against your own isolated demo server, run `node smoke.js http://127.0.0.1:5000` in backend. It retains two randomly generated test identities in ignored .env.smoke, creates three labelled listings if absent, books two hours and cancels them. Repeating the run retains cancelled history. Never run against unrelated databases. It uses real public providers and requires network connectivity.

## Project structure

TurfUp is a modular MERN monolith. The React client and Express API deploy separately. The backend owns pricing, authorization, weather and reservation state.

| Folder | Responsibility |
| --- | --- |
| [backend/routes](backend/routes) | Map REST endpoints to middleware and controllers |
| [backend/middleware](backend/middleware) | Authenticate sessions, enforce owner access and limit requests |
| [backend/controllers](backend/controllers) | Handle HTTP requests for authentication, turfs, bookings and reports |
| [backend/services](backend/services) | Apply booking and refund rules, manage transactions and call providers |
| [backend/models](backend/models) | Define Mongoose schemas, validators and indexes |
| [frontend/src/pages](frontend/src/pages) | Render discovery, authentication, turf details, booking history and owner screens |
| [frontend/src/components](frontend/src/components) | Share turf cards, weather indicators and booking summaries |
| [frontend/src/hooks](frontend/src/hooks) and [services](frontend/src/services) | Manage request state and authenticated API calls |
| [frontend/src/context](frontend/src/context) and [utils](frontend/src/utils) | Share session state and format dates and currency |

## How reservations work

- React, Vite, Tailwind and React Router call the Express API with fetch. Passwords are hashed with bcrypt. Expiring JWTs are held in sessionStorage and sent as Bearer tokens. Current roles and resource ownership come from MongoDB on every protected operation.
- Mongoose uses three collections. **users** stores unique normalized emails, hashes and the owner flag. **turfs** stores owner, address, geocoded coordinates, schedule, price, active state and revision. **bookings** stores one row per hour with a shared UUID, group position, customer, original price, location snapshot, UTC dates and any cancellation evidence.
- Availability is generated from whole hours in Asia/Kolkata for today through 30 days ahead. The opening date defines overnight schedules. Equal opening and closing hours are rejected. Closing at midnight ends the day. A started hour cannot be booked.
- The server rebuilds the legal grid, checks consecutive selection and compares the current quote. A changed total or unacknowledged risk of at least 60% requires review. Weather is fetched outside transactions. A conditional turf revision write serializes edits with booking. A stale revision triggers bounded revalidation.
- Startup awaits index creation. A unique partial index on (turfId, startTime) for confirmed rows prevents double booking. All hours insert in one transaction. A collision returns 409 SLOT_UNAVAILABLE and leaves no partial group. A unique (bookingGroupId, position) index protects retries. Same-user, same-selection retries return the stored group.
- Only the listing owner can edit or deactivate. Confirmed ongoing or future bookings prevent moves. Changing price or hours preserves existing bookings. Owners see customer names and simulated gross, refunds and net for their own listings. Gross includes cancelled hours.
- Only the booking customer can cancel. The API previews each hour, then recomputes the group and rechecks ownership and status inside the write transaction. A changed amount or reason returns 409 REFUND_CHANGED with a new preview. Cancellation releases all hours together and repeats return the stored result.

| Time remaining at cancellation | Forecast for that hour | Simulated refund |
| --- | --- | --- |
| Any hour started | Any | Reject entire group |
| At least 24 hours | Unused | 100% |
| Under 24 hours | 60% or more | 100% |
| Under 24 hours | Below 60% | 50% |
| Under 24 hours | Unavailable | 50% with warning and retry |

Use the original price in integer paise, round each half with Math.round(price / 2), then sum. Three ₹1,000 hours within 24 hours with probabilities of 70%, 65% and 20% return ₹2,500. Weather never triggers automatic cancellation.

## API guide

All paths below are relative to /api. Errors include code and message. A fresh quote can appear under details.

| Area | Methods and paths |
| --- | --- |
| Readiness | GET /health |
| Session | POST /auth/register, POST /auth/login, GET /auth/me, PATCH /auth/become-owner |
| Discovery | GET /turfs?search=, GET /turfs/:id, GET /turfs/:id/slots?date=YYYY-MM-DD |
| Listings | POST /turfs, PATCH /turfs/:id, PATCH /turfs/:id/status |
| Reservations | POST /bookings, GET /bookings/my, GET /bookings/:groupId |
| Rain check | GET /bookings/:groupId/refund-preview, POST /bookings/:groupId/cancel with the preview |
| Owner | GET /owner/turfs, GET /owner/bookings and GET /owner/stats with optional turfId filter on bookings and stats |

## Hosting and upstream services

1. Create a dedicated [Atlas Free cluster](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/) with a restricted user. Free storage is 0.5 GB. Verify network access for the [Render outbound ranges](https://render.com/docs/outbound-ip-addresses).
2. Use [Render Free](https://render.com/docs/free) with backend as root, npm ci --omit=dev, npm start, and /api/health. A sample render.yaml is provided. Configure the private variables above. Free services can sleep after 15 idle minutes and share a workspace allowance of 750 hours per month. Allow time for a cold start.
3. Use [Vercel Hobby](https://vercel.com/docs/plans/hobby) with frontend as root, npm ci, npm run build and dist output. Set VITE_API_BASE_URL to the HTTPS API including /api. Set Render FRONTEND_ORIGIN to the exact HTTPS production frontend origin. vercel.json handles direct SPA routes. Redeploy after changing environment settings. These deployments were initiated manually, so a Git push alone does not guarantee a new release.
4. Verify health, direct SPA routes and the walkthrough below before sharing. No uptime pingers or paid add-ons.

Hosted geocoding is powered by [Geoapify](https://www.geoapify.com/). Without a key or on service failure, the backend uses [Nominatim](https://operations.osmfoundation.org/policies/nominatim/) on explicit venue submission, with identifying User-Agent, bounded cache, timeout and at most one request per second on the single instance. When Nominatim fails, [Photon](https://github.com/komoot/photon) provides an occasional-use OpenStreetMap fallback. A genuine no-match requires a new address. Public venue addresses only. © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

Weather data by [Open-Meteo](https://open-meteo.com/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Hourly precipitation probability is matched to the local booked hour and grouped as low (0–29%), moderate (30–59%) or high (60–100%). The [free API](https://open-meteo.com/en/pricing) is for non-commercial use and subject to quotas. If Open-Meteo is unavailable, [WeatherAPI.com](https://www.weatherapi.com/) provides up to three days of hourly chance of rain when configured. The UTC epoch of each forecast must match the slot exactly. The app requests 16 days from Open-Meteo, caches by coordinates and coverage for up to 30 minutes, and treats missing or malformed data as unavailable. Forecasts are predictions. Cache and rate limits reset on restart.

## Three-minute demo and code walkthrough

1. Sign up and choose Become a Turf Owner. Publish a turf with a recognizable public address and distinct whole-hour opening and closing times. Show the listing and its hourly price.
2. Use a different browser session as a customer. Search by location or sport, inspect availability and select adjacent future hours. Acknowledge any high rain risk and confirm. Show the reference in My Bookings.
3. Open the refund preview. Explain the 24-hour and 60% boundaries, then confirm cancellation. Return to the turf and show the released hours. Check the owner dashboard for simulated totals.
4. Show [Booking.js](backend/models/Booking.js) for the partial index, [bookings.js](backend/services/bookings.js) for atomic writes, [rules.js](backend/services/rules.js) for thresholds, [providers.js](backend/services/providers.js) for real weather and [core.test.js](backend/core.test.js) for concurrency. Run the tests to show boundary cases independent of live weather.

## Scope

No real payments, verification, password reset, Google login, OTP, automatic alerts, holds, partial cancellation, direct rescheduling or owner cancellation. One daily schedule per turf. Browser token storage is exposed to any successful same-origin script injection. Before production, review provider licensing, strengthen identity and session management, add observability, paginate long histories, and reassess single-process caching and quotas. Near me uses the browser location only on request and calculates approximate straight-line distance on the device. Denying permission leaves normal search available.
