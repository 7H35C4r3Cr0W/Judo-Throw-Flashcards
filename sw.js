/* Service worker — precaches the whole app (shell + all animations and
   technique photos) so it works fully offline after the first visit.
   Bump CACHE_VERSION whenever any precached file changes. */

var CACHE_VERSION = "judo-v3.2.0";

var APP_SHELL = [
  "./",
  "index.html",
  "css/style.css",
  "js/data.js",
  "js/core.js",
  "js/app.js",
  "js/judo-game.js",
  "manifest.webmanifest",
  "icons/icon.svg",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-512-maskable.png",
  "kano_jigoro.jpg"
];

var GIFS = [
  "images/technique/deashibarai.gif",
  "images/technique/hizaguruma.gif",
  "images/technique/sasaetsu.gif",
  "images/technique/uki_goshi.gif",
  "images/technique/osoto_gari.gif",
  "images/technique/ogoshi.gif",
  "images/technique/ouchi_gari.gif",
  "images/technique/seoi-nage.gif",
  "images/technique/kosotogari.gif",
  "images/technique/kouchigari.gif",
  "images/technique/koshiguruma.gif",
  "images/technique/tsurikomi_goshi.gif",
  "images/technique/okuriash_Haraii.gif",
  "images/technique/tai_otoshi.gif",
  "images/technique/hara_igoshi.gif",
  "images/technique/uchi_mata.gif",
  "images/technique/kosotogake.gif",
  "images/technique/tsuri_goshi.gif",
  "images/technique/yoko_otoshi.gif",
  "images/technique/ashiguruma.gif",
  "images/technique/hanegoshi.gif",
  "images/technique/haraitsurikomiashi.gif",
  "images/technique/tomoe_nage.gif",
  "images/technique/sumi_gaesh.gif",
  "images/technique/tani_otoshi.gif",
  "images/technique/hanemakikomi.gif",
  "images/technique/sukui_nage.gif",
  "images/technique/utsuri_goshi.gif",
  "images/technique/oguruma.gif",
  "images/technique/soto_makikomi.gif",
  "images/technique/uki_otoshi.gif",
  "images/technique/osoto_guruma.gif",
  "images/technique/uki_waza.gif",
  "images/technique/yoko_wakare.gif",
  "images/technique/yoko_guruma.gif",
  "images/technique/ushiro_goshi.gif",
  "images/technique/ura_nage.gif",
  "images/technique/sumi_otoshi.gif",
  "images/technique/yoko_gake2.gif",
  "images/technique/obi_otoshi.gif",
  "images/technique/seoio_toshi.gif",
  "images/technique/yama_arashi.gif",
  "images/technique/osoto_otoshi.gif",
  "images/technique/dakiwakare.gif",
  "images/technique/hikikomigaeshi.gif",
  "images/technique/tawara_gaeshi.gif",
  "images/technique/uchi_makikomi.gif",
  "images/technique/kata_guruma.gif",
  "images/technique/morote_gari.gif",
  "images/technique/kibisu_gaeshi.gif",
  "images/technique/harai_makikomi.gif",
  "images/technique/sode_tsurikomi_goshi.gif",
  "images/technique/ippon_seoi_nage.gif"
];

/* still photos for the chokes, arm locks and breakfalls — list every file
   named in data.js WAZA[].photos here (tests/core.test.mjs checks it) */
var PHOTOS = [
  "images/technique/reference/hadaka-jime.jpg",
  "images/technique/reference/kataha-jime.jpg",
  "images/technique/reference/kata-juji-jime.png",
  "images/technique/reference/ude-garami.jpg",
  "images/technique/reference/ude-gatame.jpg",
  "images/technique/reference/ude-juji-gatame.jpg",
  "images/technique/reference/koho-ukemi.png",
  "images/technique/reference/yoko-ukemi.png",
  "images/technique/reference/mae-ukemi.png",
  "images/technique/reference/zenpo-kaiten.png",
  "images/technique/photos/hadaka-jime-1.jpg",
  "images/technique/photos/hadaka-jime-2.jpg",
  "images/technique/photos/okuri-eri-jime-1.jpg",
  "images/technique/photos/okuri-eri-jime-2.jpg",
  "images/technique/photos/kataha-jime-1.jpg",
  "images/technique/photos/kataha-jime-2.jpg",
  "images/technique/photos/nami-juji-jime-1.jpg",
  "images/technique/photos/nami-juji-jime-2.jpg",
  "images/technique/photos/kata-juji-jime-1.jpg",
  "images/technique/photos/kata-juji-jime-2.jpg",
  "images/technique/photos/gyaku-juji-jime-1.jpg",
  "images/technique/photos/gyaku-juji-jime-2.jpg",
  "images/technique/photos/ryote-jime-1.jpg",
  "images/technique/photos/ryote-jime-2.jpg",
  "images/technique/photos/sankaku-jime-1.jpg",
  "images/technique/photos/sankaku-jime-2.jpg",
  "images/technique/photos/ude-garami-1.jpg",
  "images/technique/photos/ude-garami-2.jpg",
  "images/technique/photos/ude-gatame-1.jpg",
  "images/technique/photos/ude-gatame-2.jpg",
  "images/technique/photos/ude-juji-gatame-1.jpg",
  "images/technique/photos/ude-juji-gatame-2.jpg",
  "images/technique/photos/ude-hiza-gatame-1.jpg",
  "images/technique/photos/ude-hiza-gatame-2.jpg",
  "images/technique/photos/ude-sankaku-gatame-1.jpg",
  "images/technique/photos/ude-sankaku-gatame-2.jpg",
  "images/technique/photos/koho-ukemi-1.jpg",
  "images/technique/photos/yoko-ukemi-1.jpg",
  "images/technique/photos/mae-ukemi-1.jpg",
  "images/technique/photos/zenpo-kaiten-1.jpg",
  "images/technique/photos/zenpo-kaiten-2.jpg"
];

/* "no-cache" forces revalidation against the server so a version bump can
   never precache files the browser HTTP cache is still holding stale. */
function freshRequest(url) {
  return new Request(url, { cache: "no-cache" });
}

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE_VERSION).then(function (cache) {
      // the app shell is atomic: fail the install if any piece is missing…
      return cache.addAll(APP_SHELL.map(freshRequest)).then(function () {
        // …but pictures are best-effort — one bad file must not brick every
        // future update (missing ones self-heal via runtime caching)
        return Promise.all(GIFS.concat(PHOTOS).map(function (u) {
          return cache.add(freshRequest(u)).catch(function () {});
        }));
      });
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        // Cache Storage is origin-wide — on *.github.io the origin is shared
        // with every other project site, so only touch our own "judo-" caches
        if (key.indexOf("judo-") === 0 && key !== CACHE_VERSION) return caches.delete(key);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== location.origin) return;

  // navigations are network-first so a new deploy is picked up promptly;
  // offline falls back to the precached shell
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).catch(function () { return caches.match("index.html"); })
    );
    return;
  }

  // cache queries under the bare URL so cache-busting params (?r=) can't
  // pile up duplicate entries — reads already ignoreSearch
  var bareUrl = url.origin + url.pathname;

  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (cached) {
      var revalidate = fetch(freshRequest(bareUrl)).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE_VERSION)
            .then(function (cache) { return cache.put(bareUrl, copy); })
            .catch(function () {}); // storage pressure — serving still works
        }
        return res;
      });
      if (cached) {
        // stale-while-revalidate: even if a CACHE_VERSION bump is forgotten,
        // clients converge on fresh assets one load later
        event.waitUntil(revalidate.catch(function () {}));
        return cached;
      }
      return revalidate.catch(function () { return Response.error(); });
    })
  );
});
