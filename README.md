# Football pitch booking API

Express + TypeScript + MongoDB API for a single football pitch. All timestamps and slot boundaries use UTC. The pitch has 14 one-hour slots per day, starting at 10:00 UTC and ending at 24:00 UTC (last start: 23:00 UTC).

## Requirements

- Node.js 20+
- MongoDB

## Run locally

```bash
npm install
cp .env.example .env
```

Set `MONGODB_URI` and `JWT_SECRET` in `.env`, then run:

```bash
npm run dev
```

Check the TypeScript project with `npm run build`, then start the server directly from the `.ts` source with `npm start`. Never commit `.env`.

## Environment variables

| Name | Description |
| --- | --- |
| `PORT` | HTTP port (default `3001`) |
| `MONGODB_URI` | MongoDB connection string |
| `JWT_SECRET` | Long, random signing secret for JWTs |
| `JWT_EXPIRES_IN` | Token lifetime (default `7d`) |
| `CLIENT_ORIGIN` | Allowed frontend origin, or comma-separated origins; `*` allows any origin |
| `GOOGLE_CLIENT_ID` | Web client ID shared with the frontend. Google login returns 503 when unset. |

## API

JSON errors have the form `{ "message": "..." }`. Send `Authorization: Bearer <token>` to every route except `/health`, `/auth/register`, `/auth/google` and `/auth/login`.

- `GET /health` — public health check
- `POST /auth/register` — `{ "name": "Sam", "email": "sam@example.com", "password": "at-least-8-chars" }`
- `POST /auth/login` — `{ "email": "sam@example.com", "password": "at-least-8-chars" }`; returns a JWT and public user data
- `GET /slots?date=2026-12-28` — returns 14 slots with status `available`, `booked`, or `mine`
- `POST /bookings` — `{ "date": "2026-12-28", "hour": 18 }`
- `DELETE /bookings/:id` — cancels your booking when at least two hours remain
- `GET /stats` — MongoDB aggregation for the busiest booked start hour in the preceding seven days

A booking slot is uniquely indexed by date and hour, so simultaneous requests cannot reserve the same slot. The API returns `409` for an occupied slot or a user already at the two-upcoming-booking limit. Past or started slots are rejected. The `date` is an ISO calendar date and `hour` is an integer from 10 through 23.

Example authenticated request:

```bash
curl -H 'Authorization: Bearer YOUR_TOKEN' \
  'http://localhost:3001/slots?date=2026-12-28'
```

## Google and admin access

Set GOOGLE_CLIENT_ID on each server, including existing Render services. Register the frontend origin under Authorized JavaScript origins for the same web client in Google Cloud.

- POST /auth/google accepts the Google Identity Services JSON payload `{"credential":"<ID token>"}`. Login and signup return `{token,user:{id,name,email,role}}`. The verified Google subject identifies the account. A conflicting email returns 409.
- GET /auth/me returns `{user:{id,name,email,role}}`.
- GET /admin lists current booking records, including past slots, ordered by descending start time. Optional query parameters are date (YYYY-MM-DD, UTC, ascending by hour), page (default 1) and limit (default 25, maximum 100). Cancelled bookings are deleted. See [frontend notes](FRONTEND.md).
- GET /slots includes bookingId for the caller's own bookings.

Run `npm run create-admin` once per deployment database from a trusted workstation. It creates a password account with a random password and writes .admin-credentials in the project directory with mode 0600. Existing accounts and credential files are never overwritten. Transfer the password to a password manager and remove the local copy. Never send the credentials to the frontend.

Run `npm test` for isolated API tests. With the credential file present, `TEST_ADMIN_DB=1 npm test` checks login and read access against the configured database and rejects an invalid Google token.

## Account settings

See [frontend integration](FRONTEND.md) for payloads and status codes. Password changes and global logout invalidate all previous sessions. Existing tokens are treated as version zero.

Use a MongoDB replica set or sharded cluster supporting transactions for reservations and account deletion. Deletion preserves historical booking times and user IDs without the deleted user profile. To run lifecycle tests, set LOCAL_TEST_URI to a disposable local replica set URI starting with mongodb://127.0.0.1: and run npm test. A randomly named test database is created and removed. Google authentication is mocked.
