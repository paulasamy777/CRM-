/**
 * Opens the trip-day app without signal (OFF-10). It keeps the page and its code, and nothing else:
 * the travellers are in IndexedDB, and no answer of the API is ever kept here.
 */
const CACHE = "tripit-field-1";
const PAGE = "/field";

const isCode = (url) => url.origin === self.location.origin && (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/field/") || url.pathname.startsWith("/images/"));

/** The page, and every script, style and font it needs, so the first visit is enough. */
async function keepPage() {
  const response = await fetch(PAGE, { credentials: "same-origin", cache: "no-store" });
  // After a sign-out this is the sign-in page.
  if (!response.ok || response.redirected) return;
  const cache = await caches.open(CACHE);
  const html = await response.clone().text();
  const files = new Set([...html.matchAll(/\/_next\/static\/[^"'\\\s)<>]+/g)].map((match) => match[0]));
  await Promise.all(
    [...files].map(async (file) => {
      if (await cache.match(file)) return;
      const answer = await fetch(file);
      if (!answer.ok) return;
      await cache.put(file, answer.clone());
      if (!file.includes(".css")) return;
      const fonts = [...(await answer.text()).matchAll(/url\(["']?([^"')]+)["']?\)/g)].map((match) => new URL(match[1], new URL(file, self.location.origin)).href).filter((href) => href.startsWith(self.location.origin));
      await Promise.all(fonts.map((font) => cache.add(font).catch(() => {})));
    }),
  );
  // Last, so the page is never kept without its code.
  await cache.put(PAGE, response);
}

self.addEventListener("install", (event) => {
  event.waitUntil(keepPage().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => name.startsWith("tripit-field-") && name !== CACHE).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

/** Weak signal is worse than none: after a few seconds the kept page opens. */
const withLimit = (promise) => Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error("slow")), 5000))]);

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET") return;
  if (event.request.mode === "navigate" && url.pathname === PAGE) {
    event.respondWith(
      withLimit(fetch(event.request)).then(
        (response) => {
          if (response.ok && !response.redirected) event.waitUntil(keepPage().catch(() => {}));
          return response;
        },
        async () => (await caches.match(PAGE)) ?? Response.error(),
      ),
    );
  } else if (isCode(url)) {
    event.respondWith(caches.match(event.request).then((kept) => kept ?? fetch(event.request)));
  }
});
