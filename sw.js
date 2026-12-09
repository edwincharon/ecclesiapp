// EcclesiApp · funciona sin conexión y recibe avisos push.
const CACHE='ecclesiapp-v6';
const FILES=['./','./index.html','./firebase-config.js','./manifest.webmanifest','./icon-192.png','./icon-512.png','./favicon.svg','./escudo-arecibo.jpg'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==CACHE).map(x=>caches.delete(x)))));self.clients.claim()});
self.addEventListener('fetch',e=>{
  const url=new URL(e.request.url);
  // Solo se guardan los archivos propios de la app; Firebase y Google van siempre por internet.
  if(e.request.method!=='GET'||url.origin!==location.origin)return;
  e.respondWith(fetch(e.request).then(res=>{const copy=res.clone();caches.open(CACHE).then(c=>c.put(e.request,copy));return res})
    .catch(()=>caches.match(e.request).then(r=>r||caches.match('./index.html'))));
});

// Avisos push (Firebase Cloud Messaging)
try{
  importScripts('firebase-config.js');
  if(self.FIREBASE_CONFIG){
    importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js','https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');
    firebase.initializeApp(self.FIREBASE_CONFIG);
    firebase.messaging(); // muestra solo los avisos que llegan con la app cerrada
  }
}catch(e){}
self.addEventListener('notificationclick',e=>{
  e.notification.close();
  e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>{
    for(const c of list){if('focus' in c)return c.focus()}
    return clients.openWindow('./');
  }));
});
