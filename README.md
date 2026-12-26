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

## API

JSON errors have the form `{ "message": "..." }`. Send `Authorization: Bearer <token>` to every route except `/auth/register` and `/auth/login`.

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
