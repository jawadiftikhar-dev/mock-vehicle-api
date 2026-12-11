# Design Direction - Fleet Live / Mock Vehicle API

## Brief

For developers and fleet-curious visitors who need believable vehicle data, a live
telemetry stream, and a place to poke at an API, Fleet Live is a zero-dependency
mock fleet platform that serves 400 vehicles over REST and Server-Sent Events and
lets you watch, filter, map, and dispatch them. The site must drive one action:
open the dashboard (or the docs, for integrators). The register is technical,
civic, and quietly playful - like a well-printed field manual for a fake
department of transportation. Proof available: a real running API, real generated
data, real stream events. Constraints: no frameworks, no CDN, Node standard
library only, accessible and fast on a mid-tier phone.

## Chosen direction

**Name:** Field Manual
**Concept:** A cool-paper operations manual for a mock fleet, set in a variable
grotesque with condensed display cuts, ruled tables, plate-style tags and a
highlighter accent.
**Why this one:** The audience is developers and ops people who will read docs and
tables more than they will admire a hero. A manual is honest about what the
product is, scales naturally from marketing to API reference, and looks nothing
like the existing workspace projects - especially the dark dispatch console in
`vehicleTracker-webApp`, which owns the "control room" look for this subject.

## Three directions considered

### 1. Field Manual (chosen)

- **Lineage:** municipal fleet handbooks, vehicle registration forms, highway
  maintenance manuals, letterpress rule work.
- **Type:** Archivo variable (width axis for condensed display, normal width for
  text) + Spline Sans Mono for data and labels.
- **Palette:** cool paper, ink, hairline rules, one highlighter yellow, semantic
  status hues kept small.
- **Grid:** 12 columns, asymmetric 7/5 splits, numbered section margins.
- **Navigation:** a numbered index bar (00-10) in mono, like a table of contents.
- **Hero:** a large CSS license plate as the focal object plus a live dispatch
  tape, not a dashboard mockup.
- **Motion:** highlighter sweep on the active index item; row flashes on live
  updates; ticker drift. All removed under reduced motion.
- **Risk:** could read as "documentation only" and feel dry. Mitigation: the
  plate object, live data ticker and strong condensed display sizes carry
  personality.

### 2. Sign Shop

- **Lineage:** US interstate signage, reflective sheeting, route shields.
- **Type:** heavy condensed sans + a stencil mono.
- **Palette:** interstate green, sign white, route red/blue.
- **Grid:** full-bleed sign panels stacked like a highway gantry.
- **Navigation:** shield-shaped tabs.
- **Hero:** a giant exit sign reading "FLEET LIVE / NEXT EXIT".
- **Motion:** reflective sheen sweeps.
- **Risk:** the metaphor fights dense tables and API docs, and green-on-white is
  already common in the workspace.

### 3. Counter Form

- **Lineage:** DMV paperwork, carbon-copy forms, rubber stamps.
- **Type:** all-caps mono + a typewriter grotesque.
- **Palette:** white form, black rules, red stamp ink, manila.
- **Grid:** strict form fields with checkbox squares.
- **Navigation:** a form index with field numbers.
- **Hero:** a filled-out "Application for Fleet Access" with a stamp.
- **Motion:** stamp thunks and checkbox ticks.
- **Risk:** charming for five minutes, hostile for a live dashboard; too much
  costume for real data work.

## Identity

- **Display type:** Archivo, `font-stretch: 78%`, weight 750-850, tight tracking.
- **Text type:** Archivo, weight 400/500, normal width.
- **Data type:** Spline Sans Mono, weight 400/500/600.
- **Palette (OKLCH):**
  - `--paper: oklch(97.2% 0.006 95)` - page canvas
  - `--surface: oklch(99.5% 0.003 95)` - panels
  - `--ink: oklch(18% 0.012 110)` - text and rules
  - `--muted: oklch(48% 0.012 110)` - secondary text
  - `--line: oklch(88% 0.008 100)` - hairlines
  - `--accent: oklch(92% 0.19 108)` - highlighter yellow (fill only, ink text on top)
  - `--ok: oklch(52% 0.14 155)` - active
  - `--warn: oklch(65% 0.15 70)` - idle
  - `--bad: oklch(52% 0.19 27)` - offline
  - `--info: oklch(48% 0.12 250)` - maintenance
- **Surfaces:** flat paper; 1px ink or line borders; no glass, no blur.
- **Grid / max width:** 1280px content, 24px gutters, 12 columns.
- **Radii / borders / shadows:** 2-4px radii; 1px rules; hard 4px offset shadow
  only on plate objects and pressed buttons.
- **Motion durations + easings:** 140ms micro, 240ms transitions,
  `cubic-bezier(.2,.8,.2,1)`; nothing above 400ms.

## Navigation

A numbered index bar: `01 Dashboard`, `02 Explorer`, ... in mono uppercase, with
the current page marked by a highlighter underline and `aria-current="page"`.
The wordmark is a small plate. On mobile, an "Index" disclosure button expands the
same list. Status, About, Changelog and FAQ live in the footer index.

## Hero

- **Desktop:** 7/5 split. Left: condensed two-line statement ("A fleet you can
  call."), one paragraph, one primary action and one quiet text link. Right: a
  large license plate (CSS-drawn, "FL 400 EV", state line "MOCK VEHICLE API"),
  slightly rotated, with a live dispatch tape of real vehicles below it.
- **Mobile:** plate scales down and sits under the copy; the ticker becomes two
  lines; the primary action stays above the fold at 390x844.

## Section order and job of each section

1. **Hero** - what it is, one action.
2. **Live register** - real fleet counters and a ticker; proves the API is alive.
3. **What you get** - six capabilities as a ruled register, not icon cards.
4. **Endpoint index** - a manual-style table of real routes with methods.
5. **Quick start** - copyable commands, honest one-command setup.
6. **Page index** - every page of the site, as a contents list.
7. **Footer** - full sitemap, API links, license, "mock data only" note.

## Signature detail

The license plate: used as the wordmark, the hero object, section tags, and empty
states. It is the subject's own artifact, so it carries the identity without
illustration.

## Anti-patterns for this project

- No eyebrow pill above the hero, no gradient word in the headline, no two-CTA
  hero.
- No centered hero, no blurred blobs, no dot-grid backdrop, no bento grid.
- No warm cream + rust palette, no dark + lime palette, no serif display type.
- No fake browser chrome or fake dashboard screenshot.
- No rounded icon-square feature cards.
- No dark/light toggle - one designed mode.
- No emoji as UI icons.

## Open questions

- None blocking. The canonical origin is configurable via `SITE_URL`; the pages
  currently point at the existing Netlify deployment origin.
