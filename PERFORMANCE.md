# Performance Notes

Measured on the local production-like server (`node server.js`, port 3210) in
Chromium on Windows, Node v24.15.0. Numbers are from the browser's Navigation
Timing and Resource Timing APIs after a cold reload, not estimates.

## Home page (`/`)

| Metric | Value |
|---|---:|
| Time to first byte | **9 ms** |
| DOMContentLoaded | **143 ms** |
| Load | **259 ms** |
| Requests | **10** |
| Transferred | **151 KB** |
| Decoded | **224 KB** |
| Cumulative Layout Shift | **0** |

Largest assets are the two self-hosted variable fonts (90 KB Archivo,
36 KB Spline Sans Mono), which is why they are the only preloaded resource.
The two stylesheets arrive gzipped at 6.4 KB and 8.5 KB; the three JavaScript
modules on the home page total roughly 4 KB transferred.

## Techniques used

1. **No framework, no build step.** Pages are semantic HTML with small ES
   modules loaded with `type="module"`. There is no hydration, no client router
   and no bundle to parse before first paint.
2. **Gzip + ETag + revalidation.** Static text assets are compressed on demand
   (cached in memory) and served with strong ETags, so repeat visits get `304`
   responses instead of a full body. Verified: `core.css` 25,939 bytes raw ->
   6,069 bytes gzipped, second request `304`.
3. **Variable fonts, self-hosted.** One Archivo file covers widths 62-125% and
   weights 100-900; one Spline Sans Mono file covers 400-700. Only the primary
   face is preloaded, with `font-display: swap`.
4. **No above-the-fold images.** The identity is type and CSS. The Open Graph
   cover is never loaded by the page itself.
5. **Cheap live updates.** SSE events update one table row and one feed item.
   The dashboard keeps 400 records in memory and renders only the visible page.
6. **Motion on compositor-friendly properties.** Transitions use color,
   background, transform and opacity only; `prefers-reduced-motion` removes
   non-essential animation.
7. **Layout stability.** Tables, panels and the coverage plot reserve their
   space; the plot uses a fixed aspect ratio. Measured CLS is 0.
8. **Strict CSP, no inline styles or scripts.** All styling lives in
   stylesheets; dynamic coordinates are set through the CSSOM.

## Lighthouse (accessibility, best practices, SEO)

Audited with the in-app Chromium Lighthouse integration on every page:

| Page | Accessibility | Best practices | SEO |
|---|---:|---:|---:|
| `/` | 100 | 100 | 100 |
| `/dashboard` | 100 | 100 | 100 |
| `/explorer` | 100 | 100 | 100 |
| `/map` | 100 | 100 | 100 |
| `/stream` | 100 | 100 | 100 |
| `/docs` | 100 | 100 | 100 |
| `/playground` | 100 | 100 | 100 |
| `/status` | 100 | 100 | 100 |

The first pass scored accessibility 96 on the home page (a 4.47:1 warm badge and
a dim index number) and 96 on docs (22.7 px table-of-contents targets). Both were
fixed: the warm status tone was darkened, the dim index number moved to the
muted tone, and TOC links now have a 26 px minimum target.

## Responsive verification

Every page was loaded at 390, 768, 1024 and 1440 px (all 12 pages at 390 and
1440; home, dashboard, docs and coverage also at 768/1024). `scrollWidth` never
exceeded the viewport; wide tables scroll inside their own bordered containers
instead of pushing the page.

## Reproduce

```bash
node server.js
# then open http://localhost:3000 and run Lighthouse in the browser devtools
npm test
```
