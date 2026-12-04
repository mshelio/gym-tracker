// Motion layer. app.js rebuilds #app on every state change, so nothing here is tied to a
// render call: this module watches what was replaced and animates only what actually
// changed (a new screen, a sheet opening, a set being ticked). It never blocks input,
// holds no app state, and does nothing when the user asks for reduced motion.
import { intlLocale, isRTL } from "./i18n.js";
const app=document.getElementById('app');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const off=()=>reduced.matches||typeof Element.prototype.animate!=='function';
const cssSpring=getComputedStyle(document.documentElement).getPropertyValue('--ease-spring').trim();
const EASE={
 out:'cubic-bezier(.22,1,.36,1)',   // slow out: things arriving
 in:'cubic-bezier(.5,0,.75,0)',     // slow in: things leaving
 inOut:'cubic-bezier(.65,0,.35,1)',
 spring:cssSpring||'cubic-bezier(.3,1.12,.6,1)'
};
// Timing follows frequency of use: what happens every set is shortest, what happens once a workout is longest.
const T={quick:200,tab:240,move:320,enter:420,land:560,peak:900};
const STAGGER=45,STAGGER_TAB=22,STAGGER_MAX=6;
const TAB_ORDER=['home','plan','progress'];
// Fixed-position pieces: an animated ancestor would re-anchor them, so they are never part of a stagger.
const FIXED='.rest-bar,.bottom-actions,.resume-bar',ARRIVING='.rest-bar,.bottom-actions';
const CONTAINERS='.today-dashboard,.session-summary,.session-review,.workout-layout,.analytics-dashboard,.data-grid,.history-list,.template-grid,.home-metrics';
const wide=()=>matchMedia('(min-width:720px)').matches;
const play=(el,frames,options)=>{try{return el.animate(frames,options);}catch{return null;}};
// Browsers refuse vibration before a real tap and log an error, so ask only once there has been one.
const buzz=pattern=>{try{if(navigator.userActivation?.hasBeenActive)navigator.vibrate?.(pattern);}catch{}};

/* ---------- where the last tap happened ---------- */
let origin=null;
addEventListener('pointerdown',e=>{origin={x:e.clientX,y:e.clientY,t:performance.now()};},true);
const recentOrigin=()=>origin&&performance.now()-origin.t<900?origin:null;

/* ---------- what is on screen ---------- */
const setKey=b=>`${b.dataset.g}|${b.dataset.i}|${b.dataset.j}`;
function snapshot(){
 const view=app.querySelector(':scope > .view');
 return {
  view:view?[...view.classList].find(c=>c.startsWith('view-'))?.slice(5)||null:null,
  sheet:!!app.querySelector('.sheet'),
  overlay:!!app.querySelector('[data-rest-overlay]'),
  restBar:!!app.querySelector('.rest-bar'),
  resume:!!app.querySelector('.resume-bar'),
  done:new Set([...app.querySelectorAll('.set-complete[aria-pressed="true"]')].map(setKey)),
  exercisesDone:new Set([...app.querySelectorAll('.focused-exercise.is-done')].map(e=>e.dataset.exerciseId)),
  logged:Number(app.querySelector('#loggedSets')?.textContent)||0
 };
}
let previous=null;
new MutationObserver(records=>{
 const removed=records.flatMap(r=>[...r.removedNodes]).filter(n=>n.nodeType===1);
 const before=previous,now=snapshot();
 previous=now;
 if(off()||!now.view)return;
 const first=!before||!before.view,sameView=!first&&before.view===now.view;
 if(!sameView)enterView(first?null:before.view,now.view);
 else{
  if(now.done.size===before.done.size+1)for(const key of now.done)if(!before.done.has(key))celebrateSet(key);
  for(const id of now.exercisesDone)if(!before.exercisesDone.has(id))landDoneBadge(id);
  if(now.logged!==before.logged)tickCounter(before.logged,now.logged);
  if(now.restBar&&!before.restBar)enterFloating('.rest-bar');
 }
 if(now.resume&&!(before&&before.resume))enterFloating('.resume-bar');
 if(now.sheet&&!(before&&before.sheet))enterSheet();
 if(before?.sheet&&!now.sheet)exitSheet(removed.find(n=>n.matches('.sheet-layer')));
 if(now.overlay&&!(before&&before.overlay))enterOverlay();
 if(before?.overlay&&!now.overlay)exitOverlay(removed.find(n=>n.matches('[data-rest-overlay]')));
}).observe(app,{childList:true});

/* ---------- screens ---------- */
function blocks(root,depth=0,out=[]){
 for(const el of root.children){
  if(el.hidden||el.matches(FIXED+',.sheet-layer,.rest-overlay'))continue;
  if(depth<3&&(el.querySelector(FIXED)||el.matches(CONTAINERS)))blocks(el,depth+1,out);
  else out.push(el);
 }
 return out;
}
function enterView(from,to){
 const view=app.querySelector(':scope > .view');
 if(!view)return;
 if(to==='summary'){celebrateSummary(view);return;}
 const limit=innerHeight*1.15;
 const items=blocks(view).map(el=>({el,box:el.getBoundingClientRect()})).filter(x=>x.box.top<limit&&x.box.bottom>0);
 const a=TAB_ORDER.indexOf(from),b=TAB_ORDER.indexOf(to),tap=recentOrigin();
 items.forEach(({el,box},i)=>{
  let x=0,y=14,scale=1;
  if(a>=0&&b>=0){x=(b>a?24:-24)*(isRTL()?-1:1);y=0;}          // tab to tab: content comes from the side the tab is on
  else if(tap){                               // anything else opened by a tap grows out of that tap
   const dx=tap.x-(box.left+box.width/2),dy=tap.y-(box.top+box.height/2),reach=Math.hypot(dx,dy)||1,pull=Math.min(40,reach*.14);
   x=dx/reach*pull;y=dy/reach*pull; // position only: scaling would shrink tap targets while they settle
  }
  // Tabs are switched all day, so they get the short version; opening a screen gets the full one.
  const tabs=a>=0&&b>=0;
  play(el,[{opacity:0,translate:`${x}px ${y}px`,scale},{opacity:1,translate:'0px 0px',scale:1}],
   {duration:tabs?T.tab:T.enter,delay:Math.min(i,STAGGER_MAX)*(tabs?STAGGER_TAB:STAGGER),easing:EASE.out,fill:'backwards'});
 });
 // The resume bar is left out: it stays put across screens and only animates when it first appears.
 for(const el of view.querySelectorAll(ARRIVING))
  play(el,[{translate:'0 110%'},{translate:'0 0'}],{duration:T.move,easing:EASE.out});
}

/* ---------- peak and end: the finished workout ---------- */
function celebrateSummary(view){
 const mark=view.querySelector('.summary-mark'),bar=view.querySelector('.summary-burst');
 buzz([14,50,22]);
 // The plates slide onto the bar (CSS); chips fly once the last pair is on, for a milestone only.
 if(bar&&(view.matches?.('.session-summary.is-big')||view.querySelector('.session-summary.is-big')))burst(bar,18,950,1);
 if(mark){
  // Anticipation, then exaggeration: the mark winds back before it springs up past its size and settles.
  play(mark,[
   {opacity:0,scale:'.5 .5',rotate:'0deg',easing:EASE.inOut},
   {opacity:1,scale:'.42 .42',rotate:'-16deg',offset:.22,easing:EASE.out},
   {scale:'1.24 1.12',rotate:'7deg',offset:.55,easing:EASE.inOut},
   {scale:'.94 1.05',rotate:'-2deg',offset:.75,easing:EASE.inOut},
   {scale:'1 1',rotate:'0deg'}
  ],{duration:T.peak,fill:'backwards'});
  draw(mark.querySelector('path'),T.move,T.peak*.42);
  burst(mark,18,T.peak*.4,1);
 }
 const items=blocks(view).filter(el=>el!==mark&&el!==bar);
 items.forEach((el,i)=>play(el,[{opacity:0,translate:'0 22px'},{opacity:1,translate:'0 0'}],
  {duration:T.land,delay:260+Math.min(i,STAGGER_MAX)*70,easing:EASE.out,fill:'backwards'}));
 for(const number of view.querySelectorAll('.summary-stats b'))countUp(number,T.peak,360);
 const records=view.querySelector('.pr-list');
 if(records){
  const tag=records.querySelector('.tag-pr'),start=260+items.indexOf(records)*70+220;
  if(tag){
   tag.style.position='relative';
   play(tag,[{scale:0,rotate:'-12deg'},{scale:1.35,rotate:'5deg',offset:.55},{scale:1,rotate:'0deg'}],{duration:T.land,delay:start,easing:EASE.out,fill:'backwards'});
   burst(tag,10,start+120,.6);
  }
  [...records.querySelectorAll('.pr-row')].forEach((row,i)=>play(row,[{opacity:0,translate:'-18px 0'},{opacity:1,translate:'0 0'}],
   {duration:T.enter,delay:start+90+i*80,easing:EASE.spring,fill:'backwards'}));
 }
 // The way out is on screen from the first frame: the celebration never makes anyone wait.
 for(const el of view.querySelectorAll(ARRIVING))play(el,[{translate:'0 110%'},{translate:'0 0'}],{duration:T.move,easing:EASE.out});
}
// Each chip travels sideways at a steady pace while rising and falling on its own curve, which gives a thrown arc.
function burst(anchor,count,delay,power){
 const holder=document.createElement('span');
 holder.className='motion-burst';holder.setAttribute('aria-hidden','true');
 for(let i=0;i<count;i++){
  const chip=document.createElement('i'),side=i%2?1:-1;
  const reach=side*(30+Math.random()*130)*power,peak=(60+Math.random()*110)*power,drop=(50+Math.random()*90)*power,spin=side*(180+Math.random()*360);
  const timing={duration:T.peak+Math.random()*300,delay,fill:'both'};
  play(chip,[{translate:'0 0'},{translate:`${reach}px 0`}],{...timing,easing:'cubic-bezier(.2,.6,.4,1)'});
  play(chip,[{transform:'translateY(0) rotate(0deg)',easing:'cubic-bezier(.2,.7,.4,1)'},{transform:`translateY(${-peak}px) rotate(${spin/2}deg)`,offset:.42,easing:'cubic-bezier(.6,0,.9,.6)'},{transform:`translateY(${drop}px) rotate(${spin}deg)`}],timing);
  play(chip,[{opacity:0},{opacity:1,offset:.04},{opacity:1,offset:.7},{opacity:0}],timing);
  holder.append(chip);
 }
 anchor.append(holder);
 setTimeout(()=>holder.remove(),delay+T.peak+400);
}
function countUp(el,duration,delay){
 const text=el.textContent.trim();
 // Group separators: "," in English, a (narrow) no-break space in French.
 if(!/^\d[\d,  ]*$/.test(text))return;
 // Where the comma is the decimal mark (French), "91,1" is not a whole number to count up to.
 if(text.includes(',')&&(1.5).toLocaleString(intlLocale()).includes(','))return;
 const target=Number(text.replace(/\D/g,''));
 if(!target)return;
 const grouped=/\D/.test(text),start=performance.now()+delay;
 el.textContent='0';
 const frame=now=>{
  if(!el.isConnected)return;
  const p=Math.min(1,Math.max(0,(now-start)/duration)),value=Math.round(target*(1-Math.pow(1-p,3)));
  el.textContent=p===1?text:grouped?value.toLocaleString(intlLocale()||'en-US'):String(value);
  if(p<1)requestAnimationFrame(frame);
 };
 requestAnimationFrame(frame);
}
function draw(path,duration,delay=0){
 if(!path?.getTotalLength)return;
 const length=path.getTotalLength();
 play(path,[{strokeDasharray:length,strokeDashoffset:length},{strokeDasharray:length,strokeDashoffset:0}],{duration,delay,easing:EASE.out,fill:'backwards'});
}

/* ---------- ticking a set: the most frequent action, so the shortest and most physical ---------- */
function celebrateSet(key){
 const [g,i,j]=key.split('|');
 const button=[...app.querySelectorAll('.set-complete[aria-pressed="true"]')].find(b=>b.dataset.g===g&&b.dataset.i===i&&b.dataset.j===j);
 if(!button)return;
 buzz(10);
 // Squash and stretch: the tick lands flat, rebounds tall, then settles to size.
 play(button,[{scale:'.86 .86'},{scale:'1.2 .84',offset:.3},{scale:'.92 1.12',offset:.55},{scale:'1.04 .98',offset:.78},{scale:'1 1'}],{duration:T.land,easing:EASE.out});
 draw(button.querySelector('path'),T.quick+60,60);
 const ring=document.createElement('span');
 ring.className='motion-ring';ring.setAttribute('aria-hidden','true');button.append(ring);
 const fade=play(ring,[{opacity:.9,scale:1},{opacity:0,scale:1.7}],{duration:T.enter,easing:EASE.out,fill:'forwards'});
 if(fade)fade.finished.then(()=>ring.remove(),()=>ring.remove());else ring.remove();
 // Secondary action: the row and its numbers react to the tick without competing with it.
 const row=button.closest('.setrow');
 if(!row)return;
 play(row,[{backgroundColor:'transparent'},{}],{duration:T.move,easing:EASE.out});
 for(const input of row.querySelectorAll('input'))play(input,[{scale:1.1},{scale:1}],{duration:T.enter,easing:EASE.out});
}
function landDoneBadge(id){
 const badge=[...app.querySelectorAll('.focused-exercise.is-done')].find(e=>e.dataset.exerciseId===id)?.querySelector('.done-badge');
 if(badge)play(badge,[{scale:0,rotate:'-40deg'},{scale:1,rotate:'0deg'}],{duration:T.land,easing:EASE.spring});
}
let meterRun=0;
function tickCounter(from,to){
 const count=app.querySelector('#loggedSets'),meter=app.querySelector('[data-session-meter]');
 if(count)play(count,[{opacity:0,translate:`0 ${to>from?9:-9}px`},{opacity:1,translate:'0 0'}],{duration:T.move,easing:EASE.spring});
 if(!meter)return;
 const run=++meterRun,start=performance.now();
 meter.value=from;
 const frame=now=>{
  if(run!==meterRun||!meter.isConnected)return;
  const p=Math.min(1,(now-start)/T.enter);
  meter.value=p===1?to:from+(to-from)*(1-Math.pow(1-p,3));
  if(p<1)requestAnimationFrame(frame);
 };
 requestAnimationFrame(frame);
}
// Floating bars rise from the edge they sit on and overshoot once: follow-through.
// The resume bar sits just above the tab bar, so it grows in place instead of crossing it.
function enterFloating(selector){
 const bar=app.querySelector(selector);
 if(!bar)return;
 if(selector==='.resume-bar'){play(bar,[{opacity:0},{opacity:1}],{duration:T.move,easing:EASE.out});return;}
 play(bar,[{opacity:0,translate:'0 120%'},{opacity:1,translate:'0 0'}],{duration:T.land,easing:EASE.spring});
}

/* ---------- sheets ---------- */
function enterSheet(){
 const layer=app.querySelector('.sheet-layer'),panel=layer?.querySelector('.sheet'),backdrop=layer?.querySelector('.sheet-backdrop');
 if(!panel)return;
 if(backdrop)play(backdrop,[{opacity:0},{opacity:1}],{duration:T.quick,easing:'linear'});
 if(wide()){
  // A floating card on wide screens: it grows out of the control that opened it.
  const box=panel.getBoundingClientRect(),tap=recentOrigin();
  panel.style.transformOrigin=tap?`${tap.x-box.left}px ${tap.y-box.top}px`:'50% 100%';
  play(panel,[{opacity:0,scale:.9},{opacity:1,scale:1}],{duration:T.enter,easing:EASE.out});
  return;
 }
 play(panel,[{translate:'0 100%'},{translate:'0 0'}],{duration:T.enter,easing:EASE.out});
 // Follow-through: the content trails the panel by a beat and settles after it.
 [...panel.children].filter(el=>!el.matches('.sheet-grabber')).forEach((el,i)=>
  play(el,[{opacity:0,translate:'0 26px'},{opacity:1,translate:'0 0'}],{duration:T.land,delay:70+Math.min(i,5)*35,easing:EASE.spring,fill:'backwards'}));
}
// A removed sheet is shown once more to play its exit. It sits in a closed shadow root with a copy
// of the app styles, so it looks identical but is invisible to assistive tech and to selectors.
let ghostStyles;
function stylesForGhost(){
 if(ghostStyles!==undefined)return ghostStyles;
 try{
  const sheet=new CSSStyleSheet();
  sheet.replaceSync([...document.styleSheets].filter(s=>s.href&&new URL(s.href).origin===location.origin).map(s=>[...s.cssRules].map(r=>r.cssText).join('\n')).join('\n'));
  ghostStyles=sheet;
 }catch{ghostStyles=null;}
 return ghostStyles;
}
function ghost(node,animate){
 const styles=stylesForGhost();
 if(!node||!styles||!document.body.attachShadow)return;
 const host=document.createElement('div');
 host.className='motion-ghost';host.setAttribute('aria-hidden','true');host.inert=true;
 const root=host.attachShadow({mode:'closed'});
 root.adoptedStyleSheets=[styles];root.append(node);document.body.append(host);
 const running=animate(node).filter(Boolean);
 const clear=()=>host.remove();
 Promise.allSettled(running.map(a=>a.finished)).then(clear);
 setTimeout(clear,T.land);
}
function exitSheet(layer){
 const from=drag.exit;drag.exit=null;
 ghost(layer,node=>{
  const panel=node.querySelector('.sheet'),backdrop=node.querySelector('.sheet-backdrop');
  if(!panel)return [];
  const fade=backdrop&&play(backdrop,[{opacity:from?from.dim:1},{opacity:0}],{duration:T.quick,easing:'linear',fill:'forwards'});
  if(wide()&&!from)return [fade,play(panel,[{opacity:1,scale:1},{opacity:0,scale:.94}],{duration:T.quick,easing:EASE.in,fill:'forwards'})];
  // A sheet that was thrown keeps its momentum; one closed by a button accelerates away.
  return [fade,play(panel,[{translate:`0 ${from?from.y:0}px`},{translate:'0 110%'}],{duration:T.quick+60,easing:from?EASE.out:EASE.in,fill:'forwards'})];
 });
}
function enterOverlay(){
 const overlay=app.querySelector('[data-rest-overlay]'),card=overlay?.querySelector('.rest-overlay__card');
 if(!overlay)return;
 play(overlay,[{opacity:0},{opacity:1}],{duration:T.quick,easing:'linear'});
 if(card)play(card,[{scale:.86,translate:'0 30px'},{scale:1,translate:'0 0'}],{duration:T.land,easing:EASE.spring});
}
function exitOverlay(overlay){
 ghost(overlay,node=>[play(node,[{opacity:1},{opacity:0}],{duration:T.quick,easing:'linear',fill:'forwards'}),
  play(node.querySelector('.rest-overlay__card')||node,[{scale:1},{scale:.94}],{duration:T.quick,easing:EASE.in,fill:'forwards'})]);
}

/* ---------- dragging a sheet: 1:1 downward, rubber-banded upward, and it can be caught mid-entrance ---------- */
const drag={live:null,exit:null};
const rubber=(distance,limit=70)=>(1-1/(distance*.55/limit+1))*limit;
app.addEventListener('pointerdown',e=>{
 const grabber=e.target.closest?.('.sheet-grabber');
 if(!grabber||off()||e.button>0)return;
 const panel=grabber.closest('.sheet'),backdrop=panel.parentElement.querySelector('.sheet-backdrop');
 for(const animation of panel.getAnimations({subtree:true}))animation.finish();
 drag.live={panel,backdrop,grabber,id:e.pointerId,startY:e.clientY,y:0,lastY:0,lastT:performance.now(),velocity:0,height:panel.offsetHeight};
 try{grabber.setPointerCapture(e.pointerId);}catch{}
 panel.classList.add('is-dragging');
 e.preventDefault();
});
app.addEventListener('pointermove',e=>{
 const d=drag.live;
 if(!d||e.pointerId!==d.id)return;
 const raw=e.clientY-d.startY,now=performance.now();
 d.y=Math.max(0,raw);
 if(now>d.lastT){d.velocity=(d.y-d.lastY)/(now-d.lastT);d.lastY=d.y;d.lastT=now;}
 if(raw>=0){d.panel.style.translate=`0 ${d.y}px`;d.panel.style.scale='';}
 else{
  // Pulling past the top stretches the sheet from its base instead of lifting it off the screen edge.
  d.panel.style.translate='';d.panel.style.transformOrigin='50% 100%';d.panel.style.scale=`1 ${1+rubber(-raw)/d.height}`;
 }
 if(d.backdrop)d.backdrop.style.opacity=String(1-Math.min(1,d.y/d.height)*.8);
});
function release(e){
 const d=drag.live;
 if(!d||e.pointerId!==d.id)return;
 drag.live=null;
 d.panel.classList.remove('is-dragging');
 const stretched=d.panel.style.scale,dim=d.backdrop?Number(d.backdrop.style.opacity||1):1;
 // A flick only counts if the finger was still moving when it let go.
 const flick=performance.now()-d.lastT<90?d.velocity:0;
 if(e.type==='pointerup'&&(d.y>Math.min(140,d.height*.3)||flick>.55)){
  drag.exit={y:d.y,dim};
  document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
  // If the app kept the sheet open, let it fall back into place.
  if(d.panel.isConnected)drag.exit=null;else return;
 }
 d.panel.style.translate='';d.panel.style.scale='';
 if(d.backdrop){d.backdrop.style.opacity='';play(d.backdrop,[{opacity:dim},{opacity:1}],{duration:T.quick,easing:'linear'});}
 if(stretched)play(d.panel,[{scale:stretched},{scale:'1 1'}],{duration:T.land,easing:EASE.spring});
 else if(d.y)play(d.panel,[{translate:`0 ${d.y}px`},{translate:'0 0'}],{duration:T.enter,easing:EASE.out});
}
app.addEventListener('pointerup',release);
app.addEventListener('pointercancel',release);

/* ---------- expanding a card the user opened ---------- */
let opened=null;
const noteSummary=e=>{const summary=e.target.closest?.('summary');if(summary)opened={details:summary.parentElement,t:performance.now()};};
app.addEventListener('pointerdown',noteSummary,true);
app.addEventListener('keydown',noteSummary,true);
document.addEventListener('toggle',e=>{
 const details=e.target;
 if(off()||!details.open||!opened||opened.details!==details||performance.now()-opened.t>900)return;
 opened=null;
 const summary=details.querySelector(':scope > summary');
 if(!summary)return;
 const full=details.offsetHeight,closed=full-[...details.children].filter(c=>c!==summary).reduce((sum,c)=>sum+c.offsetHeight,0);
 if(full-closed>8){
  details.style.overflow='clip';
  const grow=play(details,[{height:Math.max(closed,summary.offsetHeight)+'px'},{height:full+'px'}],{duration:T.move,easing:EASE.out});
  const restore=()=>{details.style.overflow='';};
  if(grow)grow.finished.then(restore,restore);else restore();
 }
 let parts=[...details.children].filter(c=>c!==summary);
 if(parts.length===1&&parts[0].children.length>1)parts=[...parts[0].children];
 parts.slice(0,10).forEach((el,i)=>play(el,[{opacity:0,translate:'0 -8px'},{opacity:1,translate:'0 0'}],{duration:T.move,delay:40+i*28,easing:EASE.out,fill:'backwards'}));
},true);
