'use strict';
// Bookmarks to the old home keep both their query string and anchor.
if (location.hash) {
  let id = '';
  try { id = decodeURIComponent(location.hash.slice(1)); } catch {}
  if (id && !document.getElementById(id)) {
    const destination = new URL('plataforma.html', location.href);
    destination.search = location.search;
    destination.hash = location.hash;
    location.replace(destination.href);
  }
}

// The scene is decorative; all content and the still image work without JS.
const skyToggle = document.querySelector('.inst-sky-toggle');
if (skyToggle) {
  const body = document.body;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = false;
  const enter = () => {
    if (reduced.matches || paused) return;
    body.classList.remove('sky-enter');
    // Schedule a new entrance when restoring this page from browser history.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!reduced.matches && !paused) body.classList.add('sky-enter');
    }));
  };
  const syncMotion = () => {
    body.classList.toggle('sky-ready', !reduced.matches);
    body.classList.toggle('sky-paused', paused || document.hidden);
    if (reduced.matches) body.classList.remove('sky-enter');
    skyToggle.hidden = reduced.matches;
    skyToggle.classList.toggle('is-paused', paused);
    skyToggle.querySelector('.inst-sky-toggle-label').textContent = paused ? 'Retomar animação do céu' : 'Pausar animação do céu';
  };
  if (!reduced.matches) body.classList.add('sky-enter');
  syncMotion();
  skyToggle.addEventListener('click', () => {
    paused = !paused;
    if (paused) body.classList.remove('sky-enter');
    syncMotion();
  });
  reduced.addEventListener('change', syncMotion);
  document.addEventListener('visibilitychange', syncMotion);
  window.addEventListener('pageshow', event => { if (event.persisted) enter(); });
}
