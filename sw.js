// Eerst het net, anders de bewaarde kopie. Toont ook de meldingen.
const C='jijbent-1',own=['./','manifest.webmanifest','icon.png'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>c.addAll(own)))});
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);
  if(e.request.method!=='GET'||!(u.origin===location.origin||/^fonts\./.test(u.hostname)))return;
  e.respondWith(fetch(e.request).then(r=>{const k=r.clone();if(r.ok||r.type==='opaque')e.waitUntil(caches.open(C).then(c=>c.put(e.request,k)));return r}).catch(async()=>(await (await caches.open(C)).match(e.request,{ignoreSearch:true}))||Response.error()))});
self.addEventListener('push',e=>{let d={};try{d=e.data.json()}catch{}
  e.waitUntil(Promise.all([self.registration.showNotification(d.title||'Jij Bent',{body:d.body||'Er is gespeeld.',icon:'icon.png',tag:d.id||'jijbent',renotify:true,data:d.id}),
    self.clients.matchAll({type:'window'}).then(a=>a.forEach(c=>c.postMessage('nieuw')))]))});
self.addEventListener('notificationclick',e=>{e.notification.close();const url=new URL(e.notification.data?'./#g/'+e.notification.data:'./',self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({type:'window'}).then(async a=>{const c=a[0];if(c){try{await c.navigate(url);return await c.focus()}catch{}}return self.clients.openWindow(url)}))});
