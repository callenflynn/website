// Service worker: persists the mosaic images (and other same-origin images)
// in Cache Storage so they load instantly on repeat visits, even offline.
//
// Bump CACHE_VERSION whenever the image set changes so stale files get
// purged and re-fetched.

const CACHE_NAME = "callen-images-v2";
const IMAGE_EXTENSIONS = /\.(webp|jpg|jpeg|png|gif|svg|ico|avif)(\?.*)?$/i;

self.addEventListener("install", () => {
    self.skipWaiting();
});

self.addEventListener("activate", (event) => {
    event.waitUntil(
        caches
            .keys()
            .then((keys) =>
                Promise.all(
                    keys
                        .filter((key) => key !== CACHE_NAME)
                        .map((key) => caches.delete(key))
                )
            )
            .then(() => self.clients.claim())
    );
});

self.addEventListener("fetch", (event) => {
    const request = event.request;
    if (request.method !== "GET") return;

    const url = new URL(request.url);
    // Only cache our own origin's images; leave cross-origin requests
    // (Lanyard, Discord CDN, fonts, etc.) and everything else untouched.
    if (url.origin !== self.location.origin) return;

    // Pages, CSS and JS were once served "immutable, max-age=1y", so browsers
    // that visited back then would never ask for updates. Force a revalidation
    // (cheap 304 via ETag when unchanged) so they always get the latest deploy.
    if (!IMAGE_EXTENSIONS.test(url.pathname)) {
        if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/_vercel/")) return;
        event.respondWith(fetch(new Request(request, { cache: "no-cache" })));
        return;
    }

    // Cache-first: serve from disk when available, otherwise fetch and store.
    event.respondWith(
        caches.match(request).then((cached) => {
            if (cached) return cached;

            return fetch(request).then((response) => {
                if (response && response.ok) {
                    const copy = response.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
                }
                return response;
            });
        })
    );
});
