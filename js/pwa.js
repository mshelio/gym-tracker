// Registration is additive; a failed worker never prevents local-first logging.
import { t } from "./i18n.js";
import { APP_VERSION } from "./config.js";
const banner=document.createElement('div');
banner.id='pwa-status';
banner.setAttribute('role','status');
banner.setAttribute('aria-live','polite');
banner.className='pwa-status-banner';
banner.hidden=true;
document.body.append(banner);
let hideTimer;
const message=(text,action)=>{
 clearTimeout(hideTimer);
 banner.replaceChildren(document.createTextNode(text));
 // Informational notices step aside so they never cover workout controls; update prompts stay until handled.
 if(!action)hideTimer=setTimeout(()=>{banner.hidden=true;},8000);
 if(action){const button=document.createElement('button');button.type='button';button.textContent=t("Update now");button.className='pwa-status-action';button.addEventListener('click',action);banner.append(button);}
 if(!action){const close=document.createElement('button');close.type='button';close.className='pwa-status-dismiss';close.textContent=t("Dismiss");close.setAttribute('aria-label',t("Dismiss PWA notification"));close.addEventListener('click',()=>{banner.hidden=true;});banner.append(close);}
 banner.hidden=false;
};
const connectivity=()=>{if(!navigator.onLine)message(t("You are offline. Workout logging and saved drafts remain available on this device."));else if(!banner.querySelector('button'))banner.hidden=true;};
window.addEventListener('online',connectivity);
window.addEventListener('offline',connectivity);
connectivity();
if('serviceWorker' in navigator&&(location.protocol==='https:'||location.hostname==='localhost'||location.hostname==='127.0.0.1')){
 let applying=false;
 navigator.serviceWorker.addEventListener('controllerchange',()=>{if(applying){applying=false;location.reload();}});
 navigator.serviceWorker.register('./sw.js',{scope:'./'}).then(reg=>{
  const offer=()=>{if(!reg.waiting||!navigator.serviceWorker.controller)return;
   message(t("App update ready. Finish logging and check that your draft is saved before updating."),()=>{
    // Never discard an uncommitted draft with an unsolicited reload.
    if(document.querySelector('[data-save-status][data-state="pending"],[data-save-status][data-state="error"],[data-save-status][data-state="conflict"]')){
     message(t("Save or export your current draft before updating."));return;
    }
    applying=true;
    const worker=reg.waiting;
    message(t("Updating…"));
    // iOS home-screen apps do not always fire controllerchange, so also reload
    // when the new worker activates, and after a short wait as a last resort.
    const reloadOnce=()=>{if(applying){applying=false;location.reload();}};
    worker.addEventListener('statechange',()=>{if(worker.state==='activated')reloadOnce();});
    setTimeout(reloadOnce,4000);
    worker.postMessage({type:'SKIP_WAITING'});
   });
  };
  offer();
  reg.addEventListener('updatefound',()=>reg.installing?.addEventListener('statechange',offer));
  registration=reg;offerUpdate=offer;
 }).catch(()=>{if(navigator.onLine)message(t("Offline installation unavailable; online logging still works."));});
}

// Settings: "Check for updates" asks the server for a newer app shell on demand.
let registration=null,offerUpdate=()=>{};
const updateStatus=text=>{const s=document.querySelector('[data-update-status]');if(s)s.textContent=text;};
const showVersion=async()=>{
 const v=document.querySelector('[data-app-version]');
 if(!v||v.dataset.filled)return;v.dataset.filled='1';
 let build='';try{build=((await caches.keys()).find(k=>k.startsWith('gt-shell-'))||'').slice(9);}catch{}
 v.textContent=t("Version {version}",{version:APP_VERSION.replace(/^v/,'')});
 if(build){const b=document.createElement('small');b.className='app-build';b.textContent=t("Build {build}",{build});v.append(b);}
};
new MutationObserver(showVersion).observe(document.getElementById('app')||document.body,{childList:true,subtree:true});
const waitForInstall=worker=>new Promise(resolve=>{
 if(!worker||worker.state==='installed'||worker.state==='activated')return resolve();
 const done=()=>{if(['installed','activated','redundant'].includes(worker.state)){worker.removeEventListener('statechange',done);resolve();}};
 worker.addEventListener('statechange',done);setTimeout(resolve,20000);
});
document.addEventListener('click',async event=>{
 const button=event.target.closest?.('[data-check-updates]');
 if(!button)return;
 if(!navigator.onLine){updateStatus(t("You are offline. Connect to the internet to check for updates."));return;}
 if(!registration){updateStatus(t("Updates are not available in this browser. Reload the page to get the newest version."));return;}
 button.disabled=true;updateStatus(t("Checking for updates…"));
 try{
  await registration.update();
  await waitForInstall(registration.installing);
  if(registration.waiting&&navigator.serviceWorker.controller){updateStatus(t("A new version is ready. Tap Update now in the bar at the bottom to install it."));offerUpdate();}
  else updateStatus(t("You have the latest version."));
 }catch{updateStatus(t("Could not reach the server. Try again in a moment."));}
 finally{if(button.isConnected)button.disabled=false;}
});
