/* Docs: highlight the current section in the table of contents. */
const links = [...document.querySelectorAll('.docs-toc a')];
const targets = links
  .map(link => ({ link, section: document.querySelector(link.getAttribute('href')) }))
  .filter(entry => entry.section);

if ('IntersectionObserver' in window && targets.length > 0) {
  const visible = new Map();
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) visible.set(entry.target, entry.isIntersecting);
    const current = targets.find(({ section }) => visible.get(section));
    links.forEach(link => link.removeAttribute('aria-current'));
    if (current) current.link.setAttribute('aria-current', 'true');
  }, { rootMargin: '-12% 0px -70% 0px', threshold: [0, 1] });

  targets.forEach(({ section }) => observer.observe(section));
}
