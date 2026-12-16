# Fleet Live - Free Open-Source Mock Vehicle API & Fleet Dashboard

[![Download the complete source](https://img.shields.io/badge/Download-Complete_Source_Code-111111?style=flat-square&logo=github)](https://github.com/jawadiftikhar-dev/mock-vehicle-api/archive/refs/heads/main.zip)
Prefer to browse the code? [Open the repository](https://github.com/jawadiftikhar-dev/mock-vehicle-api).
> **Full documentation:** [docs.jawadiftikhar.com/docs/fleet-live.html](https://docs.jawadiftikhar.com/docs/fleet-live.html) - setup, customisation, deployment and connecting real data.

![Fleet Live cover](public/assets/img/og-cover.png)

**Download a complete fleet dashboard website for free.** Fleet Live is a
zero-dependency mock fleet platform: **400 generated vehicles** served over REST, a
**live Server-Sent Events position stream**, and a multipage fleet operations
website - dashboard, explorer, coverage plot, stream console, API docs, playground,
status board and more. Clone it, customize it, or use it as the starting point for
your own dashboard.

- **Live demo (GitHub Pages):** <https://fleetlive.jawadiftikhar.com/>
- **Source & download:** <https://github.com/jawadiftikhar-dev/mock-vehicle-api>
- **Author:** [Jawad Iftikhar](https://www.jawadiftikhar.com) · MIT licensed

Everything is fictional. Nothing is connected to a real vehicle, driver or plate.

## Quick start

Requires **Node 18.17+**. There is no install step and no build step.

```bash
git clone https://github.com/jawadiftikhar-dev/mock-vehicle-api.git
cd mock-vehicle-api-platform
node server.js
# or: npm start
```

Open <http://localhost:3000>. The dataset is generated on first boot if it is missing.

```bash
npm run generate                      # regenerate the dataset (deterministic seed)
node scripts/generate-vehicles.js --count 1200 --seed 42
SSE_INTERVAL_MS=1000 node server.js    # faster live stream (PowerShell: $env:SSE_INTERVAL_MS=1000)
npm test                              # Node's built-in test runner
```

> The GitHub Pages demo is a static preview: reads work from a bundled snapshot,
> while mutations and the live stream need the local Node server.

## Pages

| Route | Page | What it does |
|---|---|---|
| `/` | Home | Product overview, live register, endpoint index, quick start, download |
| `/dashboard` | Dashboard | Live fleet table, filters, SSE feed, detail dialog, dispatch |
| `/explorer` | Explorer | Searchable register with deep-linkable record detail + raw JSON |
| `/map` | Coverage | Coordinate plot of the fleet with a city register |
| `/stream` | Stream | Raw SSE console with event filters, pause and synthetic emit |
| `/docs` | Docs | Full API reference with parameters and real examples |
| `/playground` | Playground | Build and fire real requests, inspect status, headers and body |
| `/status` | Status | Six live health checks plus runtime and dataset facts |
| `/about` | About | Architecture, principles and what the project is not |
| `/changelog` | Changelog | Honest release notes for the 1.0.0 rebuild |
| `/faq` | FAQ | Data, running and usage questions |
| anything else | 404 | A designed not-found page |

## API

The versioned surface lives under `/api`. Full documentation: `/docs` and
[`docs/API.md`](docs/API.md); the OpenAPI 3.1 contract is served at
`/api/openapi.json`.

| Method | Route | Description |
|---|---|---|
| GET | `/api` | Endpoint index |
| GET | `/api/vehicles` | Paginated list: `status`, `q`, `sort`, `order`, `page`, `limit` |
| GET | `/api/vehicles/:id` | One vehicle |
| PATCH | `/api/vehicles/:id` | Update status or telemetry |
| GET | `/api/stats` | Fleet aggregates |
| GET | `/api/health` | Uptime, dataset and stream health |
| GET | `/api/positions` | SSE stream (`position`, `status`, heartbeats) |
| GET / POST / DELETE | `/api/actions` | Dispatch action log |
| POST | `/api/stream/emit` | Broadcast one synthetic position event |

Legacy aliases from the original demo still work: `/vehicles`, `/vehicles/:id`,
`/positions`, `/actions`.

```bash
curl "http://localhost:3000/api/vehicles?status=active&limit=3&sort=plate"
curl http://localhost:3000/api/stats
curl -N http://localhost:3000/api/positions
```

## Project structure

```
mockvehicle-apiPlatform/
├── server.js                 # entry point
├── server/
│   ├── app.js                # HTTP server + routing
│   ├── api.js                # REST + SSE routes
│   ├── data.js               # in-memory store, queries, atomic persistence
│   ├── sse.js                # SSE hub + fleet simulator
│   ├── actions.js            # bounded dispatch action log
│   ├── static.js             # static site: ETag, gzip, clean URLs, 404
│   └── config.js             # environment configuration
├── scripts/
│   ├── generate-vehicles.js  # deterministic dataset generator
│   └── build-demo-data.js    # snapshot for the GitHub Pages demo
├── test/                     # generator, store and API tests
├── docs/                     # API.md + openapi.json
├── data/vehicles.json        # generated dataset (gitignored)
└── public/                   # the multipage site (HTML/CSS/ES modules)
    ├── assets/{css,js,fonts,img}
    ├── demo/                 # read-only snapshot for GitHub Pages
    └── *.html, robots.txt, sitemap.xml, site.webmanifest
```

## Configuration

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | HTTP port |
| `HOST` | `0.0.0.0` | Bind address |
| `SSE_INTERVAL_MS` | `5000` | Position event interval |
| `SSE_HEARTBEAT_MS` | `15000` | Keep-alive comment interval |
| `DATA_FILE` | `data/vehicles.json` | Dataset location |
| `SITE_URL` | deploy origin | Canonical origin for metadata |

## Design and quality

- Design direction and anti-patterns: [`DESIGN.md`](DESIGN.md)
- Performance notes: [`PERFORMANCE.md`](PERFORMANCE.md)
- Accessibility: semantic landmarks, skip links, keyboard paths, visible focus,
  native dialog focus management, text labels beside status colors, reduced motion.
- SEO: unique titles/descriptions, canonical URLs, Open Graph/Twitter cards,
  JSON-LD, sitemap, robots and a real 404 page.

## Hire the author

Built by **Jawad Iftikhar**. If you want a fully customized website with premium
design and full integrations - or want this project adapted into your own product -
I am available for hire:

- **Website / contact:** <https://www.jawadiftikhar.com#contact>
- **Email:** [hello@jawadiftikhar.com](mailto:hello@jawadiftikhar.com)
- **WhatsApp:** [+92 307 6987496](https://wa.me/923076987496)
- **All projects:** <https://www.jawadiftikhar.com/projects>

## Notes

This is a local development mock. It has no authentication, rate limiting or
multi-tenant storage - do not expose it on the public internet as-is.

## License

MIT © 2026 Fleet Live / [Jawad Iftikhar](https://www.jawadiftikhar.com). Fonts are
licensed under the SIL Open Font License (see `public/assets/fonts/`).

---

## License and asset ownership

The source code is MIT licensed - see [LICENSE](LICENSE).

All custom resources - imagery, brand marks, editorial content and other original assets - are the property of Fleet Live and are licensed by [Jawad Iftikhar](https://www.jawadiftikhar.com). They are not covered by the MIT license and may not be reused without written permission.
