# Mock Vehicle API - Reference

Base URL: `http://localhost:3000` · Auth: none · Rate limit: none (local mock)
OpenAPI 3.1: [`/api/openapi.json`](/api/openapi.json) · Interactive docs: [`/docs`](/docs)

All `/api/*` responses use a `{ "data": ... }` envelope; collections add `meta`.
Timestamps are ISO 8601 UTC. Status values: `active`, `idle`, `offline`, `maintenance`.

## Vehicles

### `GET /api/vehicles`

| Param | Type | Default | Notes |
|---|---|---|---|
| `status` | enum | all | `all`, `active`, `idle`, `offline`, `maintenance` |
| `q` | string | - | id, plate, driver, status, city, state, VIN, type, make, model |
| `sort` | enum | `id` | id, plate, driver, status, lat, lng, speed, heading, city, state, odometer, fuel, lastSeen |
| `order` | enum | `asc` | `asc`, `desc` |
| `page` | int | `1` | 1-based |
| `limit` | int | `25` | 1-400 |

```json
{
  "data": [{ "id": 48, "plate": "AC-1108-YZ", "driver": "Robert Torres", "status": "active", "lat": 44.700245, "lng": -93.407846, "city": "Minneapolis", "state": "MN", "speed": 23 }],
  "meta": { "total": 195, "dataset": 400, "page": 1, "limit": 2, "pages": 98, "sort": "id", "order": "asc", "status": "active", "q": null }
}
```

Invalid enum values return `400` with `{ "error": "Invalid query", "details": [...] }`.

### `GET /api/vehicles/:id`

`200` with `{ "data": Vehicle }`, or `404` with `{ "error": "Vehicle 99999 not found" }`.

### `PATCH /api/vehicles/:id`

Mutable: `status`, `speed`, `heading`, `lat`, `lng`, `fuel`, `odometer`, `driver`.
Unknown fields are ignored. No valid fields -> `400`.

```http
PATCH /api/vehicles/7
Content-Type: application/json

{ "status": "maintenance", "fuel": 18 }
```

## System

### `GET /api/stats`

```json
{ "data": { "total": 400, "byStatus": { "active": 195, "idle": 121, "offline": 44, "maintenance": 40 }, "avgSpeed": 38.6, "moving": 211, "cities": 25, "states": 21, "totalMiles": 37621901, "updatedAt": "..." }, "statuses": ["active", "idle", "offline", "maintenance"] }
```

### `GET /api/health`

Returns `status`, `service`, `version`, `timestamp`, `uptimeSeconds`,
`dataset`, `stream` and `node`.

## Live stream

### `GET /api/positions`

`text/event-stream`. Sends `retry: 3000`, a connected comment, then:

```
id: 353
event: position
data: {"id":42,"plate":"XY-9876-ZW","driver":"Mary Johnson","status":"active","lat":38.124789,"lng":-97.653012,"speed":41,"heading":182,"city":"Dallas","state":"TX","timestamp":"...","sequence":353}
```

Occasional `status` events and `: ping` heartbeats every 15 s. Default position
interval: 5 s (`SSE_INTERVAL_MS`).

### `POST /api/stream/emit`

Moves one vehicle and broadcasts the event. `202` with `{ ok, delivered, event }`.

## Actions

`GET /api/actions` -> `{ data: [...], total }` (newest first)
`POST /api/actions` -> `202 { ok, action }` for any JSON object (max 64 KB)
`DELETE /api/actions` -> `{ ok, removed }`

The log is in memory, capped at 200 entries.

## Errors

| Status | Body |
|---|---|
| 400 | `{ "error": "Invalid query", "details": ["..."] }` or `{ "error": "Invalid JSON body" }` |
| 404 | `{ "error": "Vehicle 42 not found" }` / `{ "error": "Not found" }` |
| 405 | `{ "error": "Method not allowed" }` with `Allow` header |
| 413 | `{ "error": "Payload too large" }` |
| 500 | `{ "error": "Internal server error" }` |

## Legacy aliases

| Route | Shape |
|---|---|
| `GET /vehicles` | Bare array; supports `_page`, `_limit`, `_sort`, `_order`, `q`, `status`; sends `X-Total-Count` |
| `GET /vehicles/:id` | `{ data }` envelope |
| `GET /positions` | Same stream |
| `GET/POST/DELETE /actions` | Same action log |
