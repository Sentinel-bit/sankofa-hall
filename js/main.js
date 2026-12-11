// Puts the gallery together and runs it. Each subject lives in its own module; this file connects them.
const $ = id => document.getElementById(id);
const fail = msg => { clearTimeout(window.hallTimer); window.hallFail(msg); };
if (location.protocol !== 'file:') {
  try { await (await import('./app.js')).start(); }
  catch (e) { console.error(e); fail('The gallery could not start: ' + e.message); }
  if ('serviceWorker' in navigator && !new URLSearchParams(location.search).has('draft')) navigator.serviceWorker.register('sw.js').catch(() => {});
}
