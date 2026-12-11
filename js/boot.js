// Plain script, so problems are reported even when the modules never load.
window.hallFail = function (msg) {
  var w = document.getElementById('wText'), l = document.getElementById('load'), v = document.getElementById('veil');
  v.hidden = false; v.classList.remove('gone'); if (l) l.hidden = true; document.getElementById('wBtns').hidden = true; w.textContent = msg;
};
if (location.protocol === 'file:') window.hallFail('Please start the gallery with the included server: double-click start.bat (Windows) or start.command (Mac), or run "python3 serve.py --open". Browsers do not allow a page opened straight from disk to load its files.');
else window.hallTimer = setTimeout(function () { window.hallFail('The gallery is taking too long to load. Reload the page, and check the server window for errors.'); }, 90000);
