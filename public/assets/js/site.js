/* Global site behaviour: index disclosure, copy buttons, clock, footer year. */
import { STATIC_DEMO } from './api-client.js';

const REPO_URL = 'https://github.com/jawadiftikhar-dev/mock-vehicle-api';

const navToggle = document.querySelector('[data-nav-toggle]');
const nav = document.getElementById('site-nav');

if (navToggle && nav) {
  navToggle.addEventListener('click', () => {
    const open = nav.classList.toggle('is-open');
    navToggle.setAttribute('aria-expanded', String(open));
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && nav.classList.contains('is-open')) {
      nav.classList.remove('is-open');
      navToggle.setAttribute('aria-expanded', 'false');
      navToggle.focus();
    }
  });
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    area.remove();
    return ok;
  }
}

document.addEventListener('click', async event => {
  const button = event.target.closest('[data-copy]');
  if (!button) return;
  const selector = button.dataset.copy;
  const source = selector ? document.querySelector(selector) : null;
  const text = source ? (source.dataset.copyText || source.textContent) : button.dataset.copyText || '';
  if (!text) return;
  const original = button.textContent;
  const ok = await copyText(text.trim());
  button.textContent = ok ? 'Copied' : 'Press Ctrl+C';
  button.setAttribute('aria-live', 'polite');
  setTimeout(() => { button.textContent = original; }, 1600);
});

const yearEl = document.querySelector('[data-year]');
if (yearEl) yearEl.textContent = String(new Date().getFullYear());

/* On GitHub Pages the Node API is not running: say so, and route API links
   somewhere useful instead of into a 404. */
if (STATIC_DEMO) {
  const main = document.querySelector('main');
  if (main) {
    const banner = document.createElement('div');
    banner.className = 'demo-banner';
    banner.innerHTML = `<div class="wrap demo-banner-inner">
      <span class="badge badge--idle"><span class="dot" aria-hidden="true"></span>Static preview</span>
      <p>This is the GitHub Pages preview. The live API runs locally with <code>node server.js</code>; data views use a bundled fleet snapshot.</p>
      <a class="text-link" href="${REPO_URL}" target="_blank" rel="noopener">Get the source</a>
    </div>`;
    main.prepend(banner);
  }
  document.querySelectorAll('a[href]').forEach(link => {
    const href = link.getAttribute('href');
    if (!href || !href.startsWith('/')) return;
    if (href.startsWith('/api/openapi.json')) link.setAttribute('href', 'demo/openapi.json');
    else if (/^\/(api|vehicles|positions|actions)/.test(href)) link.setAttribute('href', 'docs.html');
  });
}

const clockEl = document.querySelector('[data-clock]');
if (clockEl) {
  const tick = () => {
    clockEl.textContent = new Date().toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit' });
  };
  tick();
  setInterval(tick, 30000);
}
