const C="fn-v18";
const CORE=["./","./index.html","./manifest.webmanifest","./footnotes-192.png","./footnotes-512.png","./apple-touch-icon.png","./journey/journey.css","./journey/scrapbook.js","./journey/share.js","./journey/film.js","./journey/sound.js","./journey/export.js","./journey/timeline.js","./journey/journey.js","./journey/mp4-muxer.js","./journey/map.json","./journey/towns.json","./journey/worker.js","./journey/extract.js"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(CORE.map(u=>new Request(u,{cache:"reload"})))));self.skipWaiting()});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith("fn-")&&k!==C).map(k=>caches.delete(k)))));self.clients.claim()});
self.addEventListener("fetch",e=>{
  if(e.request.method!=="GET")return;
  e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(hit=>{
    const net=fetch(e.request).then(res=>{if(res&&(res.ok||res.type==="opaque")){const cp=res.clone();caches.open(C).then(c=>c.put(e.request,cp))}return res}).catch(()=>hit);
    return hit||net;
  }));
});
