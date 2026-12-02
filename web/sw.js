// Enables installed PWA integration. Do not cache authenticated pages or private feeds.
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));

self.addEventListener('push',event=>{
 let data={};try{data=event.data?.json()||{}}catch{}
 event.waitUntil(self.registration.showNotification('ownsfera',{body:typeof data.body==='string'?data.body:'New activity',icon:'/icon-192.png',badge:'/icon-192.png',data:{path:typeof data.path==='string'?data.path:'/social'}}));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil((async()=>{const u=new URL(event.notification.data?.path||'/social',self.location.origin);const target=u.origin===self.location.origin&&u.pathname.startsWith('/social')?u.href:self.location.origin+'/social';const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});const client=clients.find(c=>c.url===target);if(client)await client.focus();else await self.clients.openWindow(target)})());
});
