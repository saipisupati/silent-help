/// <reference lib="webworker" />
// The app's background script (service worker). It keeps a copy of the app so it opens without a connection.
// Milestone 4b will add the code here that shows a notification when a push arrives.
import { cleanupOutdatedCaches, precacheAndRoute } from "workbox-precaching";

declare const self: ServiceWorkerGlobalScope;

cleanupOutdatedCaches();
// The build fills in the list of files. Anything after "?" in an address is ignored when looking one up.
precacheAndRoute(self.__WB_MANIFEST, { ignoreURLParametersMatching: [/.*/] });

// A new version takes over right away.
self.addEventListener("install", () => void self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
