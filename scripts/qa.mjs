#!/usr/bin/env node
/**
 * Shared QA checker for the portfolio.
 *
 * Zero dependencies. Checks the built site when one exists (dist/ or out/),
 * otherwise the static HTML at the project root:
 *   - missing / duplicate ids
 *   - <img> without alt
 *   - broken internal links and #anchors
 *   - missing <title>, meta description or canonical
 *
 * Usage: node scripts/qa.mjs   (exit code 1 on errors)
 */
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const candidates = ['dist', 'out', '.'];
const baseDir = candidates.map((d) => path.join(root, d)).find((d) => fs.existsSync(path.join(d, 'index.html'))) ?? root;

const htmlFiles = [];
(function walk(dir, depth = 0) {
  if (depth > 6 || htmlFiles.length > 800) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git' || entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, depth + 1);
    else if (entry.name.endsWith('.html')) htmlFiles.push(full);
  }
})(baseDir);

const errors = [];
const warnings = [];
const idsByFile = new Map();

for (const file of htmlFiles) {
  const html = fs.readFileSync(file, 'utf8');
  const rel = path.relative(baseDir, file).replace(/\\/g, '/');

  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  const dupes = ids.filter((id, i) => ids.indexOf(id) !== i);
  if (dupes.length) errors.push(`${rel}: duplicate id(s): ${[...new Set(dupes)].join(', ')}`);
  idsByFile.set(file, new Set(ids));

  for (const img of html.matchAll(/<img\b[^>]*>/gi)) {
    if (!/\balt\s*=/.test(img[0])) errors.push(`${rel}: <img> without alt: ${img[0].slice(0, 90)}`);
  }

  if (!/<title>[^<]+<\/title>/i.test(html)) errors.push(`${rel}: missing <title>`);
  if (!/<meta\s[^>]*name="description"/i.test(html)) warnings.push(`${rel}: missing meta description`);
  if (!/<link\s[^>]*rel="canonical"/i.test(html)) warnings.push(`${rel}: missing canonical`);

  const baseMatch = html.match(/<base\s[^>]*href="([^"]+)"/i);
  const pageBase = baseMatch ? baseMatch[1] : null;

  for (const hrefRaw of [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1])) {
    const href = hrefRaw.replace(/&amp;/g, '&');
    if (/^(https?:|mailto:|tel:|javascript:|data:)/i.test(href) || href === '') continue;

    const [target, hash] = href.split('#');
    if (target === '') {
      if (hash && !idsByFile.get(file)?.has(hash)) errors.push(`${rel}: missing anchor #${hash}`);
      continue;
    }
    const rootBased = target.startsWith('/') || (pageBase !== null && pageBase.startsWith('/'));
    if (rootBased) {
      const resolved = path.join(baseDir, target.split('?')[0].replace(/^\//, ''));
      const exists = fs.existsSync(resolved) || fs.existsSync(path.join(resolved, 'index.html')) || fs.existsSync(resolved + '.html');
      if (!exists) warnings.push(`${rel}: root link not found: ${href}`);
      continue;
    }
    const resolved = path.resolve(path.dirname(file), target.split('?')[0]);
    const exists = fs.existsSync(resolved) || fs.existsSync(path.join(resolved, 'index.html')) || fs.existsSync(resolved + '.html');
    if (!exists) errors.push(`${rel}: broken link: ${href}`);
    else if (hash && resolved.endsWith('.html') && !idsByFile.get(resolved)?.has(hash)) {
      const targetHtml = fs.readFileSync(resolved, 'utf8');
      if (!new RegExp(`\\sid="${hash.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`).test(targetHtml)) errors.push(`${rel}: missing anchor ${href}`);
    }
  }
}

console.log(`QA: ${htmlFiles.length} HTML file(s) checked in ${path.relative(root, baseDir) || '.'}/`);
for (const w of warnings.slice(0, 40)) console.log(`  warn  ${w}`);
for (const e of errors.slice(0, 40)) console.log(`  ERROR ${e}`);
if (warnings.length > 40) console.log(`  ... ${warnings.length - 40} more warnings`);
if (errors.length > 40) console.log(`  ... ${errors.length - 40} more errors`);
console.log(`\n${errors.length} error(s), ${warnings.length} warning(s)`);
process.exit(errors.length ? 1 : 0);
