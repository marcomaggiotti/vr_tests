/* Loaded first on every scene page: shows start-up problems on the loading screen
   instead of hanging on it. */
// Show start-up problems on the loading screen instead of hanging on it.
window.oilVrError = function (msg) {
  var show = function () {
    var el = document.getElementById('loading');
    if (!el) { return; }
    el.innerHTML = '<div style="max-width:30em;padding:24px;text-align:center">' +
      '<p style="color:#ff5c5c;font-weight:700">Could not start the VR scene</p>' +
      '<p style="color:#c5cfdd;font-size:15px;word-break:break-word"></p>' +
      '<button onclick="location.reload()" style="font:600 16px system-ui;padding:12px 20px;' +
      'border:0;border-radius:999px;background:#f5a623">Reload</button></div>';
    el.querySelector('p + p').textContent = msg;
  };
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', show); } else { show(); }
};
window.addEventListener('error', function (e) {
  if (document.getElementById('loading')) { window.oilVrError((e.message || 'Script error') + (e.filename ? ' (' + e.filename.split('/').pop() + ':' + e.lineno + ')' : '')); }
});
window.addEventListener('unhandledrejection', function (e) {
  if (document.getElementById('loading')) { window.oilVrError(String(e.reason && (e.reason.stack || e.reason.message) || e.reason)); }
});
setTimeout(function () {
  if (document.getElementById('loading')) {
    window.oilVrError('Still loading after 25 seconds. Check your connection, or reload. Browser: ' + navigator.userAgent);
  }
}, 25000);
