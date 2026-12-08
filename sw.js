// Versioned app shell only. Never cache IndexedDB, API mutations or user backups.
const VERSION='gt-shell-f805689e';
const SHELL=['./js/exercise-images.js','./js/exercise-db.js','./js/plans.js','./','./index.html','./manifest.webmanifest','./css/styles.css','./ppl-default-workouts.json',
 './js/app.js','./js/i18n.js','./js/locales/fr.js','./js/locales/ar.js','./js/theme.js','./js/motion.js','./js/pickers.js','./js/pwa.js','./js/config.js','./js/state.js','./js/workouts.js','./js/render.js',
 './js/schedules.js','./js/storage.js','./js/timers.js','./js/exercise-settings.js',
 './js/muscle-map-data.js','./js/anatomy-paths.js','./js/muscle-map-view.js','./css/muscle-map.css',
 './js/progression.js','./js/exercise-catalog.js','./js/records.js','./js/analytics.js','./js/muscle-analytics.js','./js/calendar.js',
 './assets/icons/icon.svg','./assets/icons/icon-192.png','./assets/icons/icon-512.png','./assets/icons/icon-maskable-512.png'];
// Exercise photos and their instructions live in their own cache, kept across releases: 63 MB is too
// much to download on install. A photo is stored the first time it is shown, and the app asks for
// the photos of the workouts in your plan ahead of time so the gym works offline.
const PHOTOS='gt-photos-v1';
const scope=new URL(self.registration.scope);
const photoBase=new URL('./assets/exercise-photos/',scope).href;
async function photo(request){
 const cache=await caches.open(PHOTOS);
 const cached=await cache.match(request,{ignoreSearch:true});
 if(cached)return cached;
 const response=await fetch(request);
 if(response.ok)await cache.put(request,response.clone());
 return response;
}
async function keepPhotos(list){
 const cache=await caches.open(PHOTOS);
 const wanted=list.filter(url=>typeof url==='string').map(url=>new URL(url,scope).href).filter(url=>url.startsWith(photoBase)).slice(0,600);
 for(let i=0;i<wanted.length;i+=6)await Promise.all(wanted.slice(i,i+6).map(async url=>{
  if(await cache.match(url))return;
  try{const response=await fetch(url);if(response.ok)await cache.put(url,response);}catch{}
 }));
}
const urls=SHELL.map(p=>new URL(p,scope).href);
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(VERSION);
 // Atomic precache: incomplete deployments should not activate.
 // cache:'reload' skips the HTTP cache: GitHub Pages lets browsers keep files for
 // ten minutes, and Safari would otherwise store the previous release's files here.
 try{await cache.addAll(urls.map(url=>new Request(url,{cache:'reload'})));}catch(error){await caches.delete(VERSION);throw error;}
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 const keys=await caches.keys();
 await Promise.all(keys.filter(k=>k.startsWith('gt-shell-')&&k!==VERSION).map(k=>caches.delete(k)));
 await self.clients.claim();
})()));
self.addEventListener('message',event=>{
 if(event.data?.type==='SKIP_WAITING')self.skipWaiting();
 if(event.data?.type==='KEEP_PHOTOS'&&Array.isArray(event.data.urls))event.waitUntil(keepPhotos(event.data.urls));
});
// Workout-day reminders. The app keeps ./reminder.json in its own cache: the hour, the planned days of the next
// two weeks with what to say, and the days already logged. The browser wakes this worker now and then.
async function remind(){
 const cache=await caches.open('gt-reminder'),url=new URL('./reminder.json',scope).href,res=await cache.match(url);if(!res)return;
 const r=await res.json();if(!r.on)return;
 const now=new Date(),d=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0');
 if(now.getHours()<r.hour||!r.days?.[d]||(r.done||[]).includes(d)||r.sent===d)return;
 const open=await self.clients.matchAll({type:'window'});if(open.some(c=>c.visibilityState==='visible'))return;
 await self.registration.showNotification(r.days[d].title,{body:r.days[d].body,tag:'gt-reminder',icon:new URL('./assets/icons/icon-192.png',scope).href});
 r.sent=d;await cache.put(url,new Response(JSON.stringify(r),{headers:{'content-type':'application/json'}}));
}
self.addEventListener('periodicsync',event=>{if(event.tag==='gt-reminder')event.waitUntil(remind());});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil((async()=>{const list=await self.clients.matchAll({type:'window',includeUncontrolled:true});if(list[0]){await list[0].focus();return;}await self.clients.openWindow(new URL('./#start',scope).href);})());
});
self.addEventListener('fetch',event=>{
 const request=event.request;
 if(request.method!=='GET')return;
 const url=new URL(request.url);
 if(url.origin!==scope.origin||!url.href.startsWith(scope.href))return;
 if(url.href.startsWith(photoBase)){event.respondWith(photo(request));return;}
 if(!urls.includes(url.href))return;
 event.respondWith((async()=>{
  const cache=await caches.open(VERSION);
  // Use complete, version-matched shell even during transient network failures.
  const cached=await cache.match(request,{ignoreSearch:true});
  if(cached)return cached;
  try{return await fetch(request);}catch(error){
   if(request.mode==='navigate'){
    const home=await cache.match(new URL('./',scope).href);
    if(home)return home;
   }
   throw error;
  }
 })());
});
