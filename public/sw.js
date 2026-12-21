self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);
self.addEventListener("fetch", (event) => {
  if (
    event.request.mode === "navigate" &&
    new URL(event.request.url).origin === location.origin
  )
    event.respondWith(
      fetch(event.request).catch(
        () =>
          new Response(
            '<html lang="fa" dir="rtl"><meta charset="utf-8">برای باز کردن هم‌خوان به اینترنت وصل شو و صفحه را تازه کن.</html>',
            { headers: { "content-type": "text/html;charset=utf-8" } },
          ),
      ),
    );
});
