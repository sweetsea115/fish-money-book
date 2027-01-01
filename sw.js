/* Fish Money Book service worker — 離線可用
   策略：網路優先、離線用快取。有網路重新整理永遠是新版；
   沒網路時用快取的程式檔案打開，資料存本機、連上網路再同步。
   Google Drive／登入／匯率 API 不攔截、不進快取。
   改版時把 CACHE 版本號 +1，舊快取會在 activate 時清掉。 */
"use strict";
const CACHE = "fish-money-book-v13";
const PRECACHE = [
  "./",
  "index.html",
  "assets/css/app.css",
  "assets/three.min.js",
  "assets/js/01-core.js",
  "assets/js/02-loans.js",
  "assets/js/03-investment.js",
  "assets/js/04-ui.js",
  "assets/js/05-house.js",
  "assets/js/06-house3d.js",
  "assets/js/07-views.js",
  "assets/js/08-editors.js",
  "assets/js/09-import-export.js",
  "assets/js/10-drive.js",
  "assets/js/11-events.js",
  "assets/manifest.webmanifest",
  "assets/icon.svg",
  "assets/icon-maskable.svg",
  "assets/prices.json",
  "assets/stock-symbols.json"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => Promise.allSettled(PRECACHE.map((url) => cache.add(url))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  /* 只攔截自己網站的檔案與字型；Drive／登入／匯率等 API 直接放行 */
  const sameOrigin = url.origin === self.location.origin;
  const isFont = url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com";
  if (!sameOrigin && !isFont) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      try {
        const fresh = await Promise.race([
          fetch(req),
          new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 4000))
        ]);
        if (fresh && (fresh.ok || fresh.type === "opaque")) {
          cache.put(req, fresh.clone()).catch(() => {});
        }
        return fresh;
      } catch (err) {
        const cached = await cache.match(req, { ignoreSearch: true });
        if (cached) {
          /* 慢網路逾時先用快取，背景繼續更新 */
          fetch(req).then((fresh) => {
            if (fresh && (fresh.ok || fresh.type === "opaque")) cache.put(req, fresh.clone()).catch(() => {});
          }).catch(() => {});
          return cached;
        }
        if (req.mode === "navigate") {
          const index = await cache.match("index.html");
          if (index) return index;
        }
        throw err;
      }
    })()
  );
});
