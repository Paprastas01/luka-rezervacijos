// Service worker: keeps the app shell offline and shows notifications.
// Pushes arrive empty; the worker asks the server what happened (op 'inbox').
var SHELL = 'luka-shell-v14'; // the number is versija.txt (node build.js checks)
var FILES = ['./', 'index.html', 'app.css', 'app.js', 'config.js', 'manifest.webmanifest',
  'ikonos/ikona-180.png', 'ikonos/ikona-192.png', 'ikonos/ikona-512.png'];
var CONFIG_URL = new URL('luka-config', self.registration.scope).href;
var INBOX_WAIT = 10000; // ms; after that the phone shows a short notice instead of waiting on
// Shown when the server can't be asked; in the language the phone's app is set to.
var FALLBACK = {
  lt: { title: 'Rezervacijos', body: 'Yra naujienų. Atsidarykite programėlę.' },
  es: { title: 'Reservas', body: 'Hay novedades. Abra la aplicación.' },
  ru: { title: 'Брони', body: 'Есть новости. Откройте приложение.' }
};

self.addEventListener('install', function (e) {
  // 'reload': take the files from the server, not from the browser's own copy of the old ones.
  e.waitUntil(caches.open(SHELL).then(function (c) {
    return c.addAll(FILES.map(function (f) { return new Request(f, { cache: 'reload' }); }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== SHELL && k !== 'luka-config'; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

// Shell files: answer from cache at once, refresh the cache in the background.
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(caches.open(SHELL).then(function (c) {
    return c.match(req, { ignoreSearch: true }).then(function (hit) {
      var fresh = fetch(req).then(function (res) {
        // One copy per file: links from notifications (?date=…) must not pile up new copies.
        if (res.ok) c.put(req.url.split('?')[0], res.clone());
        return res;
      });
      if (hit) { e.waitUntil(fresh.catch(function () {})); return hit; }
      return fresh;
    });
  }));
});

function readConfig() {
  return caches.open('luka-config').then(function (c) { return c.match(CONFIG_URL); })
    .then(function (r) { return r ? r.json() : {}; });
}
function saveSince(since) {
  return readConfig().then(function (cfg) {
    cfg.since = since;
    return caches.open('luka-config').then(function (c) {
      return c.put(CONFIG_URL, new Response(JSON.stringify(cfg), { headers: { 'Content-Type': 'application/json' } }));
    });
  });
}

function tellApp(msg) {
  return self.clients.matchAll({ type: 'window' }).then(function (list) {
    list.forEach(function (c) { c.postMessage(msg); });
  });
}

// The server's answer, or an error once INBOX_WAIT has passed.
function askInbox(cfg, lang) {
  var stop = typeof AbortController === 'function' ? new AbortController() : null;
  var timer;
  var late = new Promise(function (resolve, reject) {
    timer = setTimeout(function () {
      if (stop) stop.abort();
      reject(new Error('no answer in ' + INBOX_WAIT + ' ms'));
    }, INBOX_WAIT);
  });
  var answer = fetch(cfg.api, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ op: 'inbox', k: cfg.key, since: cfg.since || 0, lang: lang }),
    signal: stop ? stop.signal : undefined
  }).then(function (r) { return r.json(); });
  return Promise.race([answer, late]).then(function (res) {
    clearTimeout(timer);
    if (!res || !res.ok || !Array.isArray(res.events)) throw new Error('inbox: ' + (res && res.reason));
    return res;
  }, function (err) {
    clearTimeout(timer);
    throw err;
  });
}

function show(ev, quiet) {
  return self.registration.showNotification(ev.title, {
    body: ev.body,
    tag: ev.seq ? 'luka-' + ev.seq : 'luka',
    silent: !!quiet,
    icon: 'ikonos/ikona-192.png',
    data: { view: ev.view || '', date: ev.date || '', r: ev.r || '' }
  });
}

// Real news is on screen now: the short "open the app" notice is not needed any more.
function closeNotice() {
  if (!self.registration.getNotifications) return Promise.resolve();
  return self.registration.getNotifications({ tag: 'luka' }).then(function (list) {
    list.forEach(function (n) { n.close(); });
  });
}

// A push must always show something, otherwise the phone may stop delivering them.
function handlePush() {
  return readConfig().catch(function () { return {}; }).then(function (cfg) {
    var lang = Object.prototype.hasOwnProperty.call(FALLBACK, cfg.lang) ? cfg.lang : 'lt';
    if (!cfg.api || !cfg.key) return show(FALLBACK[lang]);
    return askInbox(cfg, lang).then(function (res) {
      var events = res.events.slice(-3);
      if (events.length) {
        return saveSince(res.events[res.events.length - 1].seq).then(function () {
          return Promise.all(events.map(function (ev) { return show(ev); }));
        }).then(closeNotice);
      }
      // Nothing new (this news was shown by an earlier push): show the latest again, without a sound.
      if (res.last) return show(res.last, true);
      return show(FALLBACK[lang]);
    }).catch(function (err) {
      console.error('Pranešimo turinys:', err);
      return show(FALLBACK[lang]);
    });
  }).then(function () { return tellApp({ type: 'changed' }); });
}

// One push at a time: two pushes arriving together would both read the same "since"
// and show the same booking twice.
var pushQueue = Promise.resolve();
self.addEventListener('push', function (e) {
  pushQueue = pushQueue.then(handlePush).catch(function (err) { console.error('Pranešimas:', err); });
  e.waitUntil(pushQueue);
});

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var d = e.notification.data || {};
  var q = d.view ? '?view=' + encodeURIComponent(d.view) : d.date ? '?date=' + encodeURIComponent(d.date) : '';
  if (d.r) q += (q ? '&' : '?') + 'r=' + encodeURIComponent(d.r);
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    if (list.length) {
      list[0].postMessage({ type: 'open', view: d.view, date: d.date, r: d.r });
      return list[0].focus();
    }
    return self.clients.openWindow(new URL(q || './', self.registration.scope).href);
  }));
});
