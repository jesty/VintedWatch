// Enables installed PWA integration. Do not cache authenticated pages or private feeds.
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
