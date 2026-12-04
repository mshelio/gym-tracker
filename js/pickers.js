// The app's own dropdown, date picker and suggestion list. The device versions look different on
// every phone and browser, so selects, date fields and datalist fields are intercepted and shown
// with the same panel everywhere. The real <select> and <input> stay in the page and keep the
// value: choosing something sets it and fires the usual input and change events, so nothing else
// in the app needs to know these exist.
import { t, intlLocale, monthName, weekdayName, isRTL } from "./i18n.js";
const doc=document;
const reduce=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const compact=()=>matchMedia('(max-width: 640px)').matches;
const el=(tag,cls,attrs={})=>{const n=doc.createElement(tag);if(cls)n.className=cls;for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n;};
const pad=n=>String(n).padStart(2,'0');
const iso=(y,m,d)=>y+'-'+pad(m+1)+'-'+pad(d);
const parseIso=s=>{const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(s||'');return m?{y:+m[1],m:+m[2]-1,d:+m[3]}:null;};
const todayIso=()=>{const n=new Date();return iso(n.getFullYear(),n.getMonth(),n.getDate());};
// Month and weekday names are read per use, so a language switch shows up without a reload.
// Weekdays start on Monday (index 0), matching the grid's lead-day maths below.
const monthsShort=()=>Array.from({length:12},(_,i)=>monthName(i,'short'));
const weekdaysNarrow=()=>Array.from({length:7},(_,i)=>weekdayName(i,'narrow'));
const monthYear=(m,y)=>monthName(m)+' '+y;
const CHEVRON_L='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>';
const CHEVRON_R='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
const CHECK='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';

let current=null;
function closeCurrent(restore=true){if(current){const c=current;current=null;c.close(restore);}}

// Shared shell: an anchored panel on wide screens, a bottom sheet on narrow ones.
function openPanel({anchor,panel,onClose,label}){
  closeCurrent(false);
  const sheet=compact();
  const backdrop=el('div','pk-backdrop'+(sheet?' is-sheet':''));
  panel.classList.add('pk-panel');panel.classList.toggle('is-sheet',sheet);
  panel.setAttribute('aria-label',label||'');
  doc.body.append(backdrop,panel);
  let closing=false;
  const place=()=>{
   if(sheet)return;
   const a=anchor.getBoundingClientRect(),vw=innerWidth,vh=innerHeight;
   panel.style.minWidth=Math.max(a.width,panel.classList.contains('pk-calendar')?300:160)+'px';
   const w=panel.offsetWidth,h=panel.offsetHeight;
   const below=vh-a.bottom-12,above=a.top-12,up=h>below&&above>below;
   const left=Math.min(Math.max(8,a.left),vw-w-8);
   const room=Math.max(120,up?above:below);
   panel.style.maxHeight=room+'px';
   const top=up?Math.max(8,a.top-Math.min(h,room)-6):a.bottom+6;
   panel.style.left=left+'px';panel.style.top=top+'px';panel.dataset.origin=up?'bottom':'top';
  };
  place();
  if(!reduce()){
   if(sheet){panel.animate([{transform:'translateY(100%)'},{transform:'none'}],{duration:320,easing:'cubic-bezier(.2,.9,.25,1)'});backdrop.animate([{opacity:0},{opacity:1}],{duration:200});}
   else{const up=panel.dataset.origin==='bottom';panel.animate([{opacity:0,transform:'translateY('+(up?6:-6)+'px) scale(.97)'},{opacity:1,transform:'none'}],{duration:180,easing:'cubic-bezier(.2,.9,.25,1)'});}
  }
  const close=(restore=true)=>{
   if(closing)return;closing=true;
   if(current&&current.panel===panel)current=null;
   const done=()=>{panel.remove();backdrop.remove();onClose?.();if(restore&&anchor.isConnected)anchor.focus({preventScroll:true});};
   if(reduce())return done();
   const out=sheet?[{transform:'none'},{transform:'translateY(100%)'}]:[{opacity:1},{opacity:0}];
   const ms=sheet?220:110;
   panel.animate(out,{duration:ms,easing:'ease-in',fill:'forwards'});
   setTimeout(done,ms+30);
   backdrop.animate([{opacity:1},{opacity:0}],{duration:sheet?220:110});
  };
  backdrop.addEventListener('pointerdown',e=>{e.preventDefault();close();});
  const onScroll=e=>{if(!panel.contains(e.target)&&!sheet)close(false);};
  const onResize=()=>{if(!sheet)close(false);};
  addEventListener('scroll',onScroll,true);addEventListener('resize',onResize);
  const base=close;
  current={panel,close:(r)=>{removeEventListener('scroll',onScroll,true);removeEventListener('resize',onResize);base(r);}};
  const handle=current.close;
  panel.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();handle(true);}});
  return handle;
}

// ---------- select ----------
function openSelect(select){
  if(select.disabled)return;
  const items=[];
  const list=el('div','pk-list',{role:'listbox'});
  const addOption=opt=>{
   const b=el('button','pk-option',{type:'button',role:'option','aria-selected':String(opt.selected),tabindex:'-1'});
   if(opt.disabled)b.disabled=true;
   b.dataset.value=opt.value;
   b.innerHTML='<span></span>'+CHECK;b.firstChild.textContent=opt.textContent.trim();
   list.append(b);items.push(b);
  };
  for(const child of select.children){
   if(child.tagName==='OPTGROUP'){const g=el('div','pk-group',{role:'presentation'});g.textContent=child.label;list.append(g);for(const o of child.children)addOption(o);}
   else if(child.tagName==='OPTION')addOption(child);
  }
  const panel=el('div','pk-select');
  const name=select.getAttribute('aria-label')||select.closest('label')?.firstChild?.textContent?.trim()||select.labels?.[0]?.textContent?.trim()||t("Choose an option");
  list.setAttribute('aria-label',name);
  if(compact()){const h=el('div','pk-title');h.textContent=name;panel.append(h);}
  panel.append(list);
  select.setAttribute('aria-expanded','true');
  const close=openPanel({anchor:select,panel,label:name,onClose:()=>select.setAttribute('aria-expanded','false')});
  const enabled=()=>items.filter(b=>!b.disabled);
  let active=items.find(b=>b.getAttribute('aria-selected')==='true')||enabled()[0];
  const focusItem=b=>{if(!b)return;active=b;b.focus({preventScroll:true});b.scrollIntoView({block:'nearest'});};
  const choose=b=>{
   if(select.value!==b.dataset.value){select.value=b.dataset.value;select.dispatchEvent(new Event('input',{bubbles:true}));select.dispatchEvent(new Event('change',{bubbles:true}));}
   close(true);
  };
  list.addEventListener('click',e=>{const b=e.target.closest('.pk-option');if(b&&!b.disabled)choose(b);});
  let typed='',timer=0;
  list.addEventListener('keydown',e=>{
   const on=enabled(),i=on.indexOf(active);
   if(e.key==='ArrowDown'){e.preventDefault();focusItem(on[Math.min(on.length-1,i+1)]);}
   else if(e.key==='ArrowUp'){e.preventDefault();focusItem(on[Math.max(0,i-1)]);}
   else if(e.key==='Home'){e.preventDefault();focusItem(on[0]);}
   else if(e.key==='End'){e.preventDefault();focusItem(on.at(-1));}
   else if(e.key==='Enter'||e.key===' '){e.preventDefault();if(active)choose(active);}
   else if(e.key==='Tab'){close(false);}
   else if(e.key.length===1&&!e.ctrlKey&&!e.metaKey){
    typed+=e.key.toLowerCase();clearTimeout(timer);timer=setTimeout(()=>typed='',700);
    focusItem(on.find(b=>b.textContent.toLowerCase().startsWith(typed))||on.find(b=>b.textContent.toLowerCase().includes(typed)));
   }
  });
  requestAnimationFrame(()=>focusItem(active));
}

// ---------- date ----------
function openDate(input){
  if(input.disabled||input.readOnly)return;
  const min=parseIso(input.min),max=parseIso(input.max);
  const cmp=(a,b)=>a.y-b.y||a.m-b.m||a.d-b.d;
  const inRange=p=>!(min&&cmp(p,min)<0)&&!(max&&cmp(p,max)>0);
  const now=parseIso(todayIso());
  const value=parseIso(input.value);
  let cursor=value||now,view={y:cursor.y,m:cursor.m},mode='days';
  const panel=el('div','pk-calendar',{role:'dialog'});
  const name=input.labels?.[0]?.firstChild?.textContent?.trim()||input.getAttribute('aria-label')||t("Choose a date");
  const close=openPanel({anchor:input,panel,label:name});
  const pick=p=>{
   const v=iso(p.y,p.m,p.d);
   if(input.value!==v){input.value=v;input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));}
   close(true);
  };
  const shift=(dm)=>{const total=view.y*12+view.m+dm;view={y:Math.floor(total/12),m:((total%12)+12)%12};};
  const draw=(focusDay)=>{
   panel.replaceChildren();
   const head=el('div','pk-cal-head');
   const prev=el('button','pk-nav',{type:'button','aria-label':mode==='days'?t("Previous month"):t("Previous year")});prev.innerHTML=CHEVRON_L;
   const next=el('button','pk-nav',{type:'button','aria-label':mode==='days'?t("Next month"):t("Next year")});next.innerHTML=CHEVRON_R;
   const title=el('button','pk-cal-title',{type:'button','aria-live':'polite','aria-label':mode==='days'?t("Choose month and year"):t("Back to days")});
   title.textContent=mode==='days'?monthYear(view.m,view.y):String(view.y);
   prev.onclick=()=>{mode==='days'?shift(-1):view.y--;draw();prev.isConnected&&panel.querySelector('.pk-nav')?.focus();};
   next.onclick=()=>{mode==='days'?shift(1):view.y++;draw();panel.querySelectorAll('.pk-nav')[1]?.focus();};
   title.onclick=()=>{mode=mode==='days'?'months':'days';draw();};
   head.append(prev,title,next);panel.append(head);
   if(mode==='months'){
    const grid=el('div','pk-months');
    monthsShort().forEach((label,i)=>{
     const b=el('button','pk-month',{type:'button','aria-pressed':String(i===view.m&&view.y===(value?.y??-1)&&i===value?.m)});b.textContent=label;
     if(i===now.m&&view.y===now.y)b.classList.add('is-today');
     b.onclick=()=>{view.m=i;mode='days';draw(true);};grid.append(b);
    });
    panel.append(grid);return;
   }
   const wk=el('div','pk-weekdays',{'aria-hidden':'true'});weekdaysNarrow().forEach(d=>{const s=el('span');s.textContent=d;wk.append(s);});panel.append(wk);
   const grid=el('div','pk-days',{role:'grid','aria-label':monthYear(view.m,view.y)});
   const first=new Date(view.y,view.m,1),lead=(first.getDay()+6)%7;
   const start=new Date(view.y,view.m,1-lead);
   for(let i=0;i<42;i++){
    const d=new Date(start.getFullYear(),start.getMonth(),start.getDate()+i);
    const p={y:d.getFullYear(),m:d.getMonth(),d:d.getDate()};
    if(i>=35&&p.m!==view.m&&i%7===0)break;
    const b=el('button','pk-day',{type:'button',tabindex:'-1'});
    b.textContent=p.d;b.dataset.date=iso(p.y,p.m,p.d);
    b.setAttribute('aria-label',d.toLocaleDateString(intlLocale(),{weekday:'long',day:'numeric',month:'long',year:'numeric'}));
    if(p.m!==view.m)b.classList.add('is-outside');
    if(cmp(p,now)===0)b.classList.add('is-today');
    if(value&&cmp(p,value)===0){b.classList.add('is-selected');b.setAttribute('aria-pressed','true');}
    if(!inRange(p))b.disabled=true;
    if(cmp(p,cursor)===0)b.tabIndex=0;
    b.onclick=()=>pick(p);grid.append(b);
   }
   panel.append(grid);
   const foot=el('div','pk-cal-foot');
   const todayBtn=el('button','pk-today',{type:'button'});todayBtn.textContent=t("Today");todayBtn.disabled=!inRange(now);todayBtn.onclick=()=>pick(now);foot.append(todayBtn);
   panel.append(foot);
   if(focusDay){(panel.querySelector('.pk-day[tabindex="0"]')||panel.querySelector('.pk-day:not(:disabled)'))?.focus({preventScroll:true});}
  };
  draw(true);
  panel.addEventListener('keydown',e=>{
   if(mode!=='days'||!e.target.classList?.contains('pk-day'))return;
   const side=isRTL()?-1:1,step={ArrowLeft:-side,ArrowRight:side,ArrowUp:-7,ArrowDown:7}[e.key];
   let target=null;
   const from=parseIso(e.target.dataset.date);
   if(step){target=new Date(from.y,from.m,from.d+step);}
   else if(e.key==='PageUp'||e.key==='PageDown'){target=new Date(from.y,from.m+(e.key==='PageUp'?-1:1),from.d);}
   else if(e.key==='Home'){target=new Date(from.y,from.m,from.d-((new Date(from.y,from.m,from.d).getDay()+6)%7));}
   else if(e.key==='End'){target=new Date(from.y,from.m,from.d+6-((new Date(from.y,from.m,from.d).getDay()+6)%7));}
   if(!target)return;
   e.preventDefault();
   cursor={y:target.getFullYear(),m:target.getMonth(),d:target.getDate()};
   view={y:cursor.y,m:cursor.m};draw(true);
  });
}

// ---------- suggestions for text fields that name a list ----------
const lists=new WeakMap();
function suggestionSource(input){
  let id=input.getAttribute('list')||input.dataset.pkList;
  if(!id)return null;
  if(input.hasAttribute('list')){input.dataset.pkList=id;input.removeAttribute('list');}
  const dl=doc.getElementById(id);
  // An option's label is what the person reads (a translated exercise name); its value is what is typed in.
  return dl?[...dl.options].filter(o=>o.value).map(o=>({value:o.value,label:o.getAttribute('label')||o.value})):null;
}
function showSuggestions(input){
  const all=suggestionSource(input);if(!all)return;
  const q=input.value.trim().toLowerCase();
  const matches=(q?all.filter(o=>(o.value.toLowerCase().includes(q)||o.label.toLowerCase().includes(q))&&o.value.toLowerCase()!==q&&o.label.toLowerCase()!==q):all).slice(0,8);
  let box=lists.get(input);
  if(!matches.length){box?.remove();lists.delete(input);return;}
  if(!box){
   box=el('div','pk-panel pk-suggest',{role:'listbox'});lists.set(input,box);doc.body.append(box);
   const off=e=>{if(e.target!==input&&!box.contains(e.target)){hide();}};
   const hide=()=>{box.remove();lists.delete(input);doc.removeEventListener('pointerdown',off,true);input.removeEventListener('blur',hide);removeEventListener('scroll',hide,true);};
   doc.addEventListener('pointerdown',off,true);input.addEventListener('blur',hide);addEventListener('scroll',hide,true);
   box.hide=hide;
  }
  box.replaceChildren(...matches.map(({value:v,label})=>{const b=el('button','pk-option',{type:'button',role:'option',tabindex:'-1'});b.innerHTML='<span></span>';b.firstChild.textContent=label;b.addEventListener('mousedown',e=>e.preventDefault());b.addEventListener('click',()=>{input.value=v;input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));box.hide();});return b;}));
  const a=input.getBoundingClientRect();
  box.style.minWidth=a.width+'px';box.style.left=Math.max(8,Math.min(a.left,innerWidth-a.width-8))+'px';
  const below=innerHeight-a.bottom-12;
  box.style.maxHeight=Math.max(120,below)+'px';box.style.top=(a.bottom+6)+'px';
  box.dataset.index='-1';
}
doc.addEventListener('focusin',e=>{if(e.target.matches?.('input[list],input[data-pk-list]'))showSuggestions(e.target);});
doc.addEventListener('input',e=>{if(e.target.matches?.('input[list],input[data-pk-list]'))showSuggestions(e.target);});
doc.addEventListener('keydown',e=>{
  const input=e.target;
  if(input.matches?.('input[data-pk-list]')){
   const box=lists.get(input);
   if(box&&(e.key==='ArrowDown'||e.key==='ArrowUp')){
    e.preventDefault();const opts=[...box.querySelectorAll('.pk-option')];
    let i=Number(box.dataset.index);i=e.key==='ArrowDown'?Math.min(opts.length-1,i+1):Math.max(0,i-1);box.dataset.index=i;
    opts.forEach((o,k)=>o.classList.toggle('is-active',k===i));opts[i]?.scrollIntoView({block:'nearest'});
   }else if(box&&e.key==='Enter'&&Number(box.dataset.index)>=0){e.preventDefault();box.querySelectorAll('.pk-option')[Number(box.dataset.index)].click();}
   else if(box&&e.key==='Escape'){e.stopPropagation();box.hide();}
  }
},true);
doc.addEventListener('focusin',e=>{if(e.target.matches?.('input[list]'))suggestionSource(e.target);},true);

// ---------- wiring ----------
const isSelect=t=>t instanceof Element&&t.matches('select:not([multiple]):not([size])');
const isDate=t=>t instanceof Element&&t.matches('input[type=date]');
const own=t=>t instanceof Element&&t.closest('.pk-panel');
let touch=null;
doc.addEventListener('touchstart',e=>{const t=e.target;if((isSelect(t)||isDate(t))&&e.touches.length===1)touch={t,x:e.touches[0].clientX,y:e.touches[0].clientY};else touch=null;},{passive:true,capture:true});
doc.addEventListener('touchend',e=>{
  if(!touch)return;const {t,x,y}=touch;touch=null;
  const p=e.changedTouches[0];if(!p||Math.hypot(p.clientX-x,p.clientY-y)>10)return;
  e.preventDefault();
  isSelect(t)?openSelect(t):openDate(t);
},{passive:false,capture:true});
doc.addEventListener('mousedown',e=>{if(isSelect(e.target))e.preventDefault();},true);
doc.addEventListener('click',e=>{
  const t=e.target;
  if(own(t))return;
  if(isSelect(t)){e.preventDefault();openSelect(t);}
  else if(isDate(t)){e.preventDefault();openDate(t);}
},true);
doc.addEventListener('keydown',e=>{
  const t=e.target;
  if(own(t))return;
  if(isSelect(t)&&(e.key==='ArrowDown'||e.key==='ArrowUp'||e.key==='Enter'||e.key===' ')){e.preventDefault();openSelect(t);}
  else if(isDate(t)&&e.altKey&&e.key==='ArrowDown'){e.preventDefault();openDate(t);}
},true);
// Keep the page's own Escape handlers (sheets, session) from closing while a panel is open.
doc.addEventListener('keydown',e=>{if(e.key==='Escape'&&current&&!own(e.target)){e.preventDefault();e.stopPropagation();current.close(true);}},true);
