// Visual preference is deliberately separate from workout storage and backup v4.
const KEY='gt-color-theme';
const MODES=new Set(['system','light','dark']);
export const normalizeTheme=value=>MODES.has(value)?value:'system';
export function themePreference(){
 try{return normalizeTheme(localStorage.getItem(KEY));}catch{return 'system';}
}
export function applyTheme(mode=themePreference()){
 const choice=normalizeTheme(mode);
 const dark=choice==='dark'||(choice==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);
 document.documentElement.dataset.theme=dark?'dark':'light';
 document.documentElement.dataset.themePreference=choice;
 document.documentElement.style.colorScheme=dark?'dark':'light';
 const meta=document.querySelector('meta[name="theme-color"]');
 meta?.setAttribute('content',dark?'#101316':'#eef0ec');
 return choice;
}
export function setTheme(mode){
 const choice=normalizeTheme(mode);
 try{localStorage.setItem(KEY,choice);}catch{/* Private mode remains usable. */}
 return applyTheme(choice);
}
export function initTheme(){
 applyTheme();
 const query=matchMedia('(prefers-color-scheme: dark)');
 const update=()=>{if(themePreference()==='system')applyTheme('system');};
 query.addEventListener?.('change',update);
 document.addEventListener('change',event=>{
  if(event.target.id==='theme-preference')event.target.value=setTheme(event.target.value);
 });
 return ()=>query.removeEventListener?.('change',update);
}
initTheme();
// Focus rings are for keyboard users. Browsers also draw them on fields and on elements the app
// focuses itself after a tap, so the page remembers how the person last interacted and the
// styles only draw the ring after a key press.
const modality=value=>{if(document.documentElement.dataset.input!==value)document.documentElement.dataset.input=value;};
document.addEventListener('pointerdown',()=>modality('pointer'),true);
document.addEventListener('keydown',event=>{if(!event.metaKey&&!event.ctrlKey&&!event.altKey&&event.key!=='Shift')modality('keyboard');},true);
// iOS Safari ignores user-scalable=no, so pinch-zoom is stopped here as well.
for(const type of ['gesturestart','gesturechange'])document.addEventListener(type,event=>event.preventDefault());
