// Interface language. Like the colour theme, the choice lives in its own localStorage key so it
// applies before the workout store opens and never enters backups.
// Keys are the English text itself: t("Save") returns "Save" in English and the French or Arabic
// entry when one exists. Placeholders are {name}. An entry may be an object of plural forms
// ({one, other, …} as named by Intl.PluralRules), picked by the {n} value.
const KEY='gt-language';
const PREFS=['auto','en','fr','ar'];
const SUPPORTED=['en','fr','ar'];
// English needs a table only for words that change with a count.
const TABLES={en:{
 // "Back" alone is the muscle group, so the button that goes back a step has its own key.
 "Back a step":"Back",
 // "1RM" is gym shorthand a beginner can't read; English says it in words.
 "Estimated 1RM":"Estimated one-rep max",
 "estimated 1RM":"estimated one-rep max",
 "Estimated 1RM vs previous":"Estimated one-rep max vs previous",
 "{unit} estimated 1RM":"{unit}, estimated one-rep max",
 "Your previous best was {weight} × {reps} (estimated 1RM {e1rm} {unit}).":"Your previous best was {weight} × {reps} (estimated one-rep max {e1rm} {unit}).",
 "Calculated for the selected exercise in matching sessions. Warm-up sets are excluded; drop sets contribute to volume. Ties share the record; estimated 1RM is calculated, not measured.":"Calculated for the selected exercise in matching sessions. Warm-up sets are excluded; drop sets contribute to volume. Ties share the record; the estimated one-rep max is calculated, not measured.",
 "<b>{n}</b> sessions, Monday to Sunday":{"one":"<b>{n}</b> session, Monday to Sunday","other":"<b>{n}</b> sessions, Monday to Sunday"},
 "about {n} days":{"one":"about {n} day","other":"about {n} days"},
 "about {n} hours":{"one":"about {n} hour","other":"about {n} hours"},
 "{n} sessions":{"one":"{n} session","other":"{n} sessions"},
 "{n} custom workouts":{"one":"{n} custom workout","other":"{n} custom workouts"},
 "{n} saved workouts":{"one":"{n} saved workout","other":"{n} saved workouts"},
 "+{n} reps on your top set":{"one":"+{n} rep on your top set","other":"+{n} reps on your top set"},
 "{n} fewer reps on your top set":{"one":"Top set one rep short of last time","other":"Top set {n} reps short of last time"},
 "+{n} reps at the same weight":{"one":"+{n} rep at the same weight","other":"+{n} reps at the same weight"},
 "{n} fewer reps than last time":{"one":"{n} fewer rep than last time","other":"{n} fewer reps than last time"},
 "{n} body entries":{"one":"{n} body entry","other":"{n} body entries"},
 "{n} sets":{"one":"{n} set","other":"{n} sets"},
 "sets":{"one":"set","other":"sets"},
 "sets logged":{"one":"set logged","other":"sets logged"},
 "exercises":{"one":"exercise","other":"exercises"},
 "{n} hard sets":{"one":"{n} hard set","other":"{n} hard sets"},
 "{n} empty sets":{"one":"{n} empty set","other":"{n} empty sets"},
 "{n} unticked sets":{"one":"{n} unticked set","other":"{n} unticked sets"},
 "{n} sets have reps but aren't ticked.":{"one":"{n} set has reps but isn't ticked.","other":"{n} sets have reps but aren't ticked."},
 "{n} PRs":{"one":"{n} PR","other":"{n} PRs"},
 "+ {n} drop sets":{"one":"+ Drop set","other":"+ {n} drop sets"},
 "Trend chart: {unit} with {n} points, from {from} to {to}":{"one":"Trend chart: {unit} with {n} point, from {from} to {to}","other":"Trend chart: {unit} with {n} points, from {from} to {to}"},
 "Your last session was {n} days ago":{"one":"Your last session was {n} day ago","other":"Your last session was {n} days ago"},
 "You had trained {n} weeks in a row before that.":{"one":"You had trained {n} week in a row before that.","other":"You had trained {n} weeks in a row before that."},
 "{n} weeks in a row":{"one":"{n} week in a row","other":"{n} weeks in a row"},
 "{muscles} get the least work":{"one":"{muscles} gets the least work","other":"{muscles} get the least work"},
 "{counts} hard sets a week over the last four weeks, against {top} for {muscle}.":{"one":"{counts} hard set a week over the last four weeks, against {top} for {muscle}.","other":"{counts} hard sets a week over the last four weeks, against {top} for {muscle}."},
 "Estimated one-rep max went from {from} to {to} {unit} in {n} weeks.":{"one":"Estimated one-rep max went from {from} to {to} {unit} in {n} week.","other":"Estimated one-rep max went from {from} to {to} {unit} in {n} weeks."},
 "{n} sets logged.":{"one":"{n} set logged.","other":"{n} sets logged."},
 "{n} sessions a week":{"one":"{n} session a week","other":"{n} sessions a week"},
 "Weekly volume for {n} weeks; latest week {volume} {unit}":{"one":"Weekly volume for {n} week; latest week {volume} {unit}","other":"Weekly volume for {n} weeks; latest week {volume} {unit}"},
 "A superset can hold up to {n} exercises.":{"one":"A superset can hold up to {n} exercise.","other":"A superset can hold up to {n} exercises."},
 "Pick up to {n} muscles.":{"one":"Pick up to {n} muscle.","other":"Pick up to {n} muscles."},
 "{weight} {unit} added to {n} sets":{"one":"{weight} {unit} added to {n} set","other":"{weight} {unit} added to {n} sets"},
 "{n} drop sets added. Adjust the weights and enter actual reps.":{"one":"{n} drop set added. Adjust the weights and enter actual reps.","other":"{n} drop sets added. Adjust the weights and enter actual reps."},
 "Copied {n} sets from last time":{"one":"Copied {n} set from last time","other":"Copied {n} sets from last time"},
 "{n} in-progress workouts couldn't be included.":{"one":"{n} in-progress workout couldn't be included.","other":"{n} in-progress workouts couldn't be included."}
}};
let current='en';
const listeners=new Set();

const nav=()=>globalThis.navigator||{};
const navLanguage=()=>String(nav().language||'en');
const base=tag=>String(tag||'').slice(0,2).toLowerCase();

export function registerLanguage(code,table){TABLES[code]=Object.assign(TABLES[code]||{},table);}
// Built-in exercise names, keyed by the English catalog name. They live apart from the interface text,
// so an exercise never collides with a label spelled the same. Only the display changes: the stored
// name stays English, so sessions, backups, photos and search keep matching.
const EXERCISE_NAMES={};
export function registerExerciseNames(code,table){EXERCISE_NAMES[code]=Object.assign(EXERCISE_NAMES[code]||{},table);}
export function exerciseNameIn(name,code=current){const table=EXERCISE_NAMES[code];return table&&Object.hasOwn(table,name)?table[name]:name;}
export function languagePreference(){
 try{const value=globalThis.localStorage?.getItem(KEY);return PREFS.includes(value)?value:'auto';}catch{return 'auto';}
}
export function resolveLanguage(pref=languagePreference()){
 if(pref!=='auto'&&SUPPORTED.includes(pref))return pref;
 const b=base(navLanguage());
 return SUPPORTED.includes(b)?b:'en';
}
export const lang=()=>current;
export const isRTL=()=>current==='ar';
// The separator between list items: Arabic writes "،".
const AR_UNITS={kg:"كغ",lb:"رطل"};
export const unitWord=u=>current==='ar'&&AR_UNITS[u]?AR_UNITS[u]:u;
// Arabic writes kg and lb in Arabic wherever a screen prints them, so every view agrees. Selects keep
// their text, since an option without a value submits its text.
const UNIT_RE=/\b(kg|lb)\b/g;
const arabicUnits=root=>{if(current!=='ar'||!root)return;const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,{acceptNode:n=>n.parentElement?.closest('select,script,style,textarea')?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT});
 for(let n=w.nextNode();n;n=w.nextNode()){UNIT_RE.lastIndex=0;if(UNIT_RE.test(n.data))n.data=n.data.replace(UNIT_RE,m=>AR_UNITS[m]);}};
if(typeof MutationObserver!=='undefined'&&typeof document!=='undefined')new MutationObserver(list=>{if(current!=='ar')return;
 for(const m of list){if(m.type==='characterData')arabicUnits(m.target.parentNode);else m.addedNodes.forEach(n=>arabicUnits(n.nodeType===1?n:n.parentNode));}
}).observe(document.documentElement,{subtree:true,childList:true,characterData:true});
export const listComma=()=>current==='ar'?'، ':', ';
// The locale passed to Intl. English keeps the browser's own default so dates read as before;
// Arabic pins Latin digits and the Gregorian calendar, which inputs and charts rely on.
export function intlLocale(){
 const own=navLanguage().split('-u-')[0];
 if(current==='en')return base(own)==='en'?undefined:'en-US';
 if(current==='fr')return base(own)==='fr'?own:'fr-FR';
 return (base(own)==='ar'?own:'ar')+'-u-nu-latn-ca-gregory';
}
let pluralRules=null;
function pluralCategory(n){
 try{if(!pluralRules||pluralRules.lang!==current){pluralRules=new Intl.PluralRules(current==='en'?'en':intlLocale());pluralRules.lang=current;}return pluralRules.select(Number(n));}catch{return Number(n)===1?'one':'other';}
}
// Display-only number formatting. Never use the result in an input value, data attribute or SVG
// coordinate: French groups and separates decimals differently.
export function fmtNum(value,options){
 const n=Number(value);
 if(!Number.isFinite(n))return String(value??'');
 try{return n.toLocaleString(intlLocale(),options);}catch{return String(n);}
}
const fmtVar=v=>typeof v==='number'?fmtNum(v,{maximumFractionDigits:2}):String(v??'');
export function t(key,vars){
 let entry=(current!=='en'?TABLES[current]?.[key]:undefined)??TABLES.en[key]??key;
 if(entry&&typeof entry==='object'){const n=vars?.n;entry=entry[pluralCategory(n)]??entry.other??key;}
 if(!vars)return entry;
 if(current==='ar'&&AR_UNITS[vars.unit])vars={...vars,unit:AR_UNITS[vars.unit]};
 return String(entry).replace(/\{(\w+)\}/g,(match,name)=>Object.hasOwn(vars,name)?fmtVar(vars[name]):match);
}
// Weekday names with Monday first (index 0), in the interface language.
export function weekdayName(index,style='long'){
 try{return new Date(2024,0,1+index).toLocaleDateString(intlLocale(),{weekday:style});}catch{return ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'][index];}
}
export function monthName(index,style='long'){
 try{return new Date(2025,index,1).toLocaleDateString(intlLocale(),{month:style});}catch{return String(index+1);}
}
export function applyLanguage(pref=languagePreference()){
 current=resolveLanguage(pref);
 pluralRules=null;
 const root=globalThis.document?.documentElement;
 if(root){root.lang=current;root.dir=current==='ar'?'rtl':'ltr';root.dataset.languagePreference=pref;}
 return current;
}
export function setLanguage(pref){
 const choice=PREFS.includes(pref)?pref:'auto';
 try{globalThis.localStorage?.setItem(KEY,choice);}catch{/* Private mode remains usable. */}
 applyLanguage(choice);
 for(const fn of listeners){try{fn(current);}catch(error){console.error(error);}}
 return choice;
}
export function onLanguageChange(fn){listeners.add(fn);return ()=>listeners.delete(fn);}
applyLanguage();
