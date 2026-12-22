/// <reference lib="webworker" />
// The app's background script (service worker). It keeps a copy of the app so it opens without a connection.
// It also shows the lock-screen notification when a push arrives.
import { cleanupOutdatedCaches, precacheAndRoute } from "workbox-precaching";

declare const self: ServiceWorkerGlobalScope;

cleanupOutdatedCaches();
// The build fills in the list of files. Anything after "?" in an address is ignored when looking one up.
precacheAndRoute(self.__WB_MANIFEST, { ignoreURLParametersMatching: [/.*/] });

// A new version takes over right away.
self.addEventListener("install", () => void self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

// iPhone requires every push to show a notification.
self.addEventListener("push", (e) => {
  let data: { alertId?: string; alias?: string } = {};
  try { data = e.data?.json() ?? {}; } catch { /* still show something */ }
  e.waitUntil(
    self.registration.showNotification(`${data.alias || "A child"} needs help`, {
      tag: data.alertId ?? "help",
      icon: "/icon-192.png",
    }),
  );
});

// Tapping it brings the app forward.
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((open) =>
      open[0] ? open[0].focus() : self.clients.openWindow("/"),
    ),
  );
});
