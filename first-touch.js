// Remembers how this visitor arrived, for this browser tab only (sessionStorage).
// The early-access form sends it along so the lead email can say where the
// person came from. No cookies, nothing sent anywhere until they submit the form.
(function () {
  try {
    var s = window.sessionStorage;
    if (s.getItem('pulse_first_page')) return;
    var q = new URLSearchParams(location.search);
    var keep = [];
    ['utm_source', 'utm_medium', 'utm_campaign'].forEach(function (k) {
      var v = q.get(k);
      if (v) keep.push(k + '=' + v.slice(0, 80));
    });
    var page = location.pathname + (keep.length ? '?' + keep.join('&') : '');
    var from = '';
    if (document.referrer) {
      try {
        var r = new URL(document.referrer);
        if (r.hostname !== location.hostname) from = r.hostname + r.pathname;
      } catch (e) {}
    }
    if (!from && q.get('utm_source')) from = q.get('utm_source');
    s.setItem('pulse_first_page', page.slice(0, 300));
    s.setItem('pulse_came_from', from.slice(0, 300));
  } catch (e) {}
})();
