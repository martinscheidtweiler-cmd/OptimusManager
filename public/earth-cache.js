const CACHE='optimus-earth-tiles-v1';
const MAX=1200, AGE=30*24*60*60*1000;
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
const inflight=new Map();
async function tile(request){
 const cache=await caches.open(CACHE);
 const old=await cache.match(request);
 if(old && Date.now()-Number(old.headers.get('x-earth-cached-at')||0)<AGE)return old;
 try{
  const fresh=await fetch(request);
  if(!fresh.ok || !(fresh.headers.get('content-type')||'').startsWith('image/'))return old||fresh;
  const headers=new Headers(fresh.headers);headers.set('x-earth-cached-at',String(Date.now()));
  const saved=new Response(await fresh.arrayBuffer(),{status:200,headers});
  await cache.put(request,saved.clone());
  const keys=await cache.keys();if(keys.length>MAX)await Promise.all(keys.slice(0,keys.length-MAX).map(k=>cache.delete(k)));
  return saved;
 }catch(e){if(old)return old;throw e}
}
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);
 if(e.request.method!=='GET'||u.origin!==self.location.origin||u.pathname!=='/api/earth-tile')return;
 let p=inflight.get(u.href);
 if(!p){p=tile(e.request).finally(()=>inflight.delete(u.href));inflight.set(u.href,p)}
 e.respondWith(p.then(r=>r.clone()));
});