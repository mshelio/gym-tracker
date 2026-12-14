import { exerciseThumbnail, exercisePhotoDetail, exerciseImageFor, exerciseVideoLink, setExerciseLabel, hydrateExerciseSteps, exercisePhotoUrls } from "./exercise-images.js";
import { t, exerciseNameIn, fmtNum, intlLocale, weekdayName, monthName, lang, isRTL, languagePreference, setLanguage, onLanguageChange, listComma, unitWord } from "./i18n.js";
import "./locales/fr.js";
import "./locales/ar.js";
import { PROGRAM_CACHE } from "./config.js";
import { createInitialState } from "./state.js";
import { conv, tidy, today, uid, num, fmtDate, e1rm, round1, sortSessions, sortBody, esc } from "./workouts.js";
import { icon } from "./render.js";
import { scheduleIndexFor } from "./schedules.js";
import { READY_PLANS, AVOID_AREAS, AVOID_SWAPS, FOCUS_AREAS, gentlerExercise, planWorkouts, planFit, planDays } from "./plans.js";
import { createLocalStorage } from "./storage.js";
import { recommendProgression } from "./progression.js";
import { calculateRecords, strengthHighlights } from "./records.js";
import { analyticsRange,analyticsSummary } from "./analytics.js";
import { muscleVolumeSummary,muscleRecovery } from "./muscle-analytics.js";
import { muscleMapData,MUSCLE_HEADS } from "./muscle-map-data.js";
import { renderMuscleMap,renderExerciseMusclePreview,renderMuscleFigure,headLabel } from "./muscle-map-view.js";
import { exerciseKey,hardSetCount,normalizeExerciseSetting,convertIncrement,resolveRestSeconds } from "./exercise-settings.js";
import { createTimers } from "./timers.js";
import { resolveExerciseMetadata,resolveExerciseIdentity,getExerciseCatalog,setUserExerciseMuscles,builtInExerciseMetadata,muscleLinkName,EQUIPMENT_TYPES } from "./exercise-catalog.js";
import { validateCalendarEvents,upsertCalendarEvent,removeCalendarEvent,shiftCalendarMonth,calendarPeriod,calendarDays,calendarAdherence } from "./calendar.js";

(() => {
"use strict";
const S = createInitialState();
let calendarMonth=null,calendarMode="month",calendarWeekOffset=0;
let muscleMapMetric="hardSets",muscleMapSelected="chest";
const timerTools=createTimers();
let timerTicker=null;
let timerWorkoutId=null;
let analyticsFiltersOpen=false;
let templateId=null, sessionReview=null, savedSummary=null, savedSummaryMeta=null;
let homeWeekOffset=0;
// Bottom sheets: {kind:"swap"|"weight"|"session"|"exercise"|"set", g, i, j}.
let sheet=null, sheetReturn=null;
let historyMode="list", calendarSelected=null, historyWorkout="";
const openDisclosures=new Set();
const exUnit = (e, session) => e.unit || (session && session.unit) || DEFAULT_UNIT;
let PROGRAM = [], BASE_DAY = {}, ORDER = [], DEFAULT_UNIT = "lb", PROGRAM_NOTES = [];
let programSource = "JSON file";
const TYPES = [["pull","Pull"],["push","Push"],["legs","Legs"],["other","Other"]];


function parseProgram(j){
  if (!j || !Array.isArray(j.workouts) || !j.workouts.length || !Array.isArray(j.rotation)) throw new Error("Missing workouts or rotation");
  const ids = new Set();
  const workouts = j.workouts.map(w => {
    if (!w || typeof w.id !== "string" || !/^[a-zA-Z0-9_-]+$/.test(w.id) || ids.has(w.id) || typeof w.name !== "string" || !w.name.trim() || !["pull","push","legs","other"].includes(w.type) || !Array.isArray(w.exercises) || !w.exercises.length) throw new Error("Invalid workout");
    ids.add(w.id);
    return {id:w.id, name:w.name, type:w.type, unit:j.defaultUnit === "kg" ? "kg" : "lb", ex:w.exercises.map(e => {
      if (!e || typeof e.name !== "string" || !e.name.trim() || !Number.isInteger(e.sets) || e.sets < 1 || e.sets > 30 || !Number.isInteger(e.repsMin) || !Number.isInteger(e.repsMax) || e.repsMin < 1 || e.repsMax < e.repsMin || e.repsMax > 100 || (e.alternatives != null && (!Array.isArray(e.alternatives) || e.alternatives.some(a => typeof a !== "string")))) throw new Error("Invalid exercise");
      return {n:e.name, s:e.sets, lo:e.repsMin, hi:e.repsMax, alt:e.alternatives || [],...(resolveExerciseIdentity(e.name,e.exerciseId)?{exerciseId:resolveExerciseIdentity(e.name,e.exerciseId)}:{})};
    })};
  });
  if (!j.rotation.length || j.rotation.some(id => !ids.has(id)) || new Set(j.rotation).size !== j.rotation.length || j.rotation.length !== workouts.length) throw new Error("Invalid rotation");
  return {workouts, order:j.rotation.slice(), unit:j.defaultUnit === "kg" ? "kg" : "lb", notes:Array.isArray(j.notes) ? j.notes.filter(n => typeof n === "string") : []};
}
function applyProgram(j){
  const p = parseProgram(j);
  PROGRAM = p.order.map(id => p.workouts.find(w => w.id === id)).map(w=>{const raw=w.name;return Object.defineProperty({...w},"name",{get:()=>t(raw),enumerable:true,configurable:true});});
  BASE_DAY = Object.fromEntries(PROGRAM.map(d => [d.id,d])); ORDER = p.order;
  DEFAULT_UNIT = p.unit; PROGRAM_NOTES = p.notes;
}
async function loadProgram(){
  try {
    const response = await fetch(new URL("./ppl-default-workouts.json", document.baseURI), {cache:"no-store"});
    if (!response.ok) throw new Error("Program file unavailable");
    const j = await response.json(); applyProgram(j);
    try { localStorage.setItem(PROGRAM_CACHE, JSON.stringify(j)); } catch {}
    programSource = "JSON file"; return true;
  } catch {
    try { const cached = JSON.parse(localStorage.getItem(PROGRAM_CACHE) || "null"); applyProgram(cached); programSource = "Saved program, file unavailable"; return true; } catch {}
    return false;
  }
}
function allDays(){ return [...PROGRAM, ...S.custom]; }
function getDay(id){ return BASE_DAY[id] || S.custom.find(c => c.id === id) || null; }
// Re-derive stored catalog IDs in memory only; a later save writes them back.
const withCurrentIds=list=>list.map(c=>Array.isArray(c?.ex)?{...c,ex:c.ex.map(e=>e?.exerciseId?{...e,exerciseId:resolveExerciseIdentity(e.n,e.exerciseId)}:e)}:c);
/* ---------- helpers ---------- */
const $ = s => document.querySelector(s);
let toastTimer;
function announce(msg){const el=$("#announce");if(!el)return;el.textContent="";setTimeout(()=>{el.textContent=msg;},60);}
let lastRestPhase=null,restDoneSince=null;
const REST_DONE_LINGER_MS=12000;
function toast(msg,action){
 const t=$("#toast"); t.textContent=msg; t.classList.add("show"); clearTimeout(toastTimer);
 const withAction=!!(action&&document.createElement); t.classList?.toggle?.("has-action",withAction);
 if(withAction){const b=document.createElement("button");b.type="button";b.textContent=action.label;b.addEventListener("click",()=>{t.classList.remove("show");action.run();});t.append(b);}
 try{const bar=document.querySelector(".rest-bar");t.style.setProperty("--toast-b",(bar?Math.round(bar.getBoundingClientRect().height)+12:16)+"px");
  t.classList.remove("at-top");const a=document.activeElement?.getBoundingClientRect?.(),r=t.getBoundingClientRect();if(a&&a.height&&a.bottom>r.top-8&&a.top<r.bottom+8)t.classList.add("at-top");}catch{}
 toastTimer=setTimeout(()=>t.classList.remove("show"),withAction?7000:2200);
}
/* ---------- browser storage ---------- */
const preferences = () => ({...(S.defaultUnit?{defaultUnit:S.defaultUnit}:{}),globalRestSeconds:S.globalRestSeconds||90,progressionEnabled:S.progressionEnabled!==false,bodyUnit:S.bodyUnit || "kg",selectedWorkoutId:S.dayId || null,progressExercise:S.progressEx || null,activeScheduleId:S.activeScheduleId || null,exerciseDefaults:S.exerciseDefaults||{},...(Object.keys(S.workoutColours||{}).length?{workoutColours:S.workoutColours}:{}),...(S.trainingBlock?{trainingBlock:S.trainingBlock}:{}),...(S.volumeTarget?{volumeTarget:S.volumeTarget}:{})});
const settingKey=(e,i,group="",dayId=S.dayId)=>exerciseKey(e.name,e.exerciseId||("legacy:"+dayId+":"+(group==="x"?"extra:":"planned:")+i));
function settingFor(e,i,group="",dayId=S.dayId){
 const key=settingKey(e,i,group,dayId),entries=S.exerciseDefaults||{};
 return Object.hasOwn(entries,key)?entries[key]:(entries[exerciseKey(e.name)]||{});
}
const {initialize, readLocal, writeLocal, loadDrafts, getMode, hasConflict} = createLocalStorage({state:S, preferences, toast});
let draftTimer,saveStatus="saved",saveVersion=0;
function setSaveStatus(status){
 saveStatus=status;
 const el=document.querySelector("[data-save-status]");
 if(el){el.dataset.state=status;el.textContent=({pending:t("Saving changes…"),saved:t("Draft saved on this device"),error:t("Not saved — storage failed"),conflict:t("Not saved — another tab changed data")})[status];}
 const recovery=document.querySelector("[data-save-recovery]");
 if(recovery)recovery.hidden=status!=="error"&&status!=="conflict";
}
async function flushDrafts(){
 if(!S.ready||hasConflict()){if(hasConflict())setSaveStatus("conflict");return false;}
 clearTimeout(draftTimer);
 const version=saveVersion;
 const ok=await writeLocal();
 if(!ok){setSaveStatus(hasConflict()?"conflict":"error");toast(hasConflict()?t("Another tab changed your data. Export a backup and reload."):t("Browser storage unavailable. Export a backup."));return false;}
 if(version===saveVersion)setSaveStatus("saved");
 return true;
}
function saveDrafts(){
 saveVersion++;
 setSaveStatus(hasConflict()?"conflict":"pending");
 clearTimeout(draftTimer);
 if(!hasConflict())draftTimer=setTimeout(flushDrafts,250);
}
// Exercise steps load the first time their section opens (toggle does not bubble, so listen while capturing).
document.addEventListener("toggle",event=>{
 const d=event.target;if(!d?.open)return;
 const body=d.querySelector?.(":scope>.exercise-row__body[data-row-name]");
 if(body&&!body.childElementCount)body.innerHTML=exerciseRowBody(body.dataset.rowName);
 hydrateExerciseSteps(d);
},true);
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden")void flushDrafts();});
window.addEventListener("pagehide",()=>{void flushDrafts();});
function setStatus(t){ $("#status").textContent = t; }
function savedStatus(){ setStatus(t("Saved on this device")); const el=$("#status"); if(el?.dataset)el.dataset.storage=getMode(); }
async function initStore(){
  S.mode = "local";
  const l = await initialize(); loadDrafts(l); S.sessions = sortSessions(l.sessions); S.calendarEvents=validateCalendarEvents(l.calendarEvents||[]); S.body = sortBody(l.body); S.custom = withCurrentIds(l.custom.filter(c => !BASE_DAY[c.id])); S.ready = true;
  S.defaultUnit=l.preferences.defaultUnit;S.schedules=l.schedules;S.activeScheduleId=l.preferences.activeScheduleId;ensureSchedules();S.bodyUnit=l.preferences.bodyUnit=== "lb" ? "lb":"kg";S.progressEx=l.preferences.progressExercise || null;S.exerciseDefaults=l.preferences.exerciseDefaults||{};S.workoutColours=cleanColours(l.preferences.workoutColours);S.trainingBlock=cleanBlock(l.preferences.trainingBlock);S.volumeTarget=cleanVolumeTarget(l.preferences.volumeTarget);if(adoptDeviceColours()|adoptDevicePlanning())writeLocal();S.progressionEnabled=l.preferences.progressionEnabled!==false;S.globalRestSeconds=Number.isInteger(l.preferences.globalRestSeconds)&&l.preferences.globalRestSeconds>=15&&l.preferences.globalRestSeconds<=600?l.preferences.globalRestSeconds:90;savedStatus(); S.dayId = getDay(l.preferences.selectedWorkoutId)?.id || nextDayId();
  const draftsBefore=JSON.stringify(S.drafts);
  const migratedClocks=Object.keys(S.drafts).filter(id=>getDay(id)&&!S.drafts[id].workoutTimer);
  Object.keys(S.drafts).filter(id=>getDay(id)).forEach(id=>getDraft(id));
  const draftsChanged=JSON.stringify(S.drafts)!==draftsBefore;
  if((migratedClocks.length||draftsChanged)&&!await writeLocal())setSaveStatus("error");
  render();
  maybeWelcome();
  requestPersistentStorage();
  void loadAutoBackup();void syncReminder();
  handleLaunchAction();
}
async function persist(field, value){
  const previous = S[field]; S[field] = value;
  if (!await writeLocal()) { S[field] = previous; throw new Error(t("Browser storage unavailable")); }
  scheduleAutoBackup();
}
async function putSession(s,advance=false,move=advance){
  const previous={sessions:S.sessions,schedules:S.schedules,drafts:S.drafts,dayId:S.dayId};
  const active=activeSchedule();
  if(move && active?.mode==="cycle" && nextSlot()===s.dayId)S.schedules=S.schedules.map(w=>w.id===active.id?{...w,cursor:(w.cursor+1)%w.days.length}:w);
  S.sessions=sortSessions([s,...S.sessions.filter(x=>x.id!==s.id)]);
  if(advance){
    const drafts={...S.drafts};delete drafts[s.dayId];S.drafts=drafts;
    S.dayId=nextDayId();
  }
  // One full-snapshot commit: session, schedule cursor, draft deletion and selection.
  if(!await writeLocal()){Object.assign(S,previous);throw new Error(hasConflict()?t("Another tab changed your data"):t("Browser storage unavailable"));}
  if(advance){timerWorkoutId=null;restOverlayOpen=false;}
  void syncReminder();
}
async function saveCalendarEvent(event){
 const next=upsertCalendarEvent(S.calendarEvents,event);
 await persist("calendarEvents",next);
}
async function deleteCalendarEvent(id){
 const next=removeCalendarEvent(S.calendarEvents,id);
 await persist("calendarEvents",next);
}
async function removeSession(id){ await persist("sessions", S.sessions.filter(x => x.id !== id)); }
async function putBody(b){ await persist("body", sortBody([b, ...S.body.filter(x => x.id !== b.id)])); }
async function removeBody(id){ await persist("body", S.body.filter(x => x.id !== id)); }
async function putCustom(list){ await persist("custom", list); }
/* ---------- logic ---------- */
const WEEKDAYS = ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
function starterSchedule(sessions=S.sessions){
  const last=sortSessions(sessions).find(s=>ORDER.includes(s.dayId));
  return {id:"starter-ppl",name:"PPL starter",mode:"cycle",days:ORDER.slice(),cursor:last ? (ORDER.indexOf(last.dayId)+1)%ORDER.length : 0};
}
function activeSchedule(){return S.schedules.find(s=>s.id===S.activeScheduleId) || null;}
const scheduleIndex = (schedule=activeSchedule()) => scheduleIndexFor(schedule);
// A one-week swap is stored as calendar events, so a weekly plan honours today's event first.
function todayOverride(){return (S.calendarEvents||[]).find(e=>e.date===today()&&(e.type==="planned"||e.type==="rest"))||null;}
function nextSlot(){
  const s=activeSchedule();if(!s)return null;
  if(s.mode==="weekly"){const o=todayOverride();if(o?.type==="rest")return null;if(o?.workoutId&&getDay(o.workoutId))return o.workoutId;}
  return s.days[scheduleIndex(s)];
}
function nextDayId(){
  const s=activeSchedule();
  if(s?.mode==="weekly"&&todayOverride()?.workoutId&&getDay(todayOverride().workoutId))return todayOverride().workoutId;
  if(s){for(let offset=0;offset<s.days.length;offset++){const id=s.days[(scheduleIndex(s)+offset)%s.days.length];if(id && getDay(id))return id;}}
  return ORDER.find(id=>getDay(id)) || S.custom[0]?.id;
}
// After today's workout: the next planned workout, with its day on a weekly plan.
function nextPlanned(){
  const s=activeSchedule();if(!s)return null;
  if(s.mode==="cycle"){const id=nextDayId();return id&&getDay(id)?getDay(id).name:null;}
  const i=scheduleIndex(s);
  for(let o=1;o<=7;o++){
    const ev=(S.calendarEvents||[]).find(e=>e.date===dateOffset(today(),o)&&(e.type==="planned"||e.type==="rest"));if(ev?.type==="rest")continue;
    const id=ev?.workoutId&&getDay(ev.workoutId)?ev.workoutId:s.days[(i+o)%7];
    if(id&&getDay(id))return t("{name}, {day}",{name:getDay(id).name,day:o===1?t("tomorrow"):weekdayName((i+o)%7)});
  }
  return null;
}
const doneToday=()=>sortSessions(S.sessions).find(x=>x.date===today()&&x.dayId!=="cardio")||null;
function nextScheduleLabel(){if(!activeSchedule())return t("Choose a plan");return nextSlot()==null ? t("Rest day") : getDay(nextSlot())?.name || t("Choose workout");}
function validateSchedules(list,custom=S.custom){
  if(!Array.isArray(list) || !list.length || new Set(list.map(s=>s.id)).size!==list.length)throw new Error(t("Schedules must have unique IDs and include at least one schedule."));
  const ids=new Set([...PROGRAM,...custom].map(w=>w.id));
  for(const s of list){
    if(!s || typeof s.id!=="string" || !/^(?!(?:__proto__|constructor|prototype)$)[A-Za-z0-9_\-.~:@+]{1,190}$/.test(s.id) || typeof s.name!=="string" || !s.name.trim() || s.name.length>80 || !["cycle","weekly"].includes(s.mode) || !Array.isArray(s.days) || !s.days.length || s.days.length>28 || !s.days.some(id=>id!=null) || s.days.some(id=>id!==null && !ids.has(id)) || !Number.isInteger(s.cursor) || s.cursor<0 || s.cursor>=s.days.length || (s.mode==="weekly" && (s.days.length!==7 || s.cursor!==0)))throw new Error(t("Use valid workouts, at least one training day, and exactly seven days for a weekly schedule."));
  }
}
function ensureSchedules(){
  try{validateSchedules(S.schedules);}catch{S.schedules=[starterSchedule()];}
  if(!S.schedules.some(s=>s.id===S.activeScheduleId))S.activeScheduleId=S.activeScheduleId===undefined&&S.sessions.length?S.schedules[0].id:null;
}
function scheduleDays(){
  const ids=[...new Set((activeSchedule()?.days || []).filter(Boolean))];
  return [...ids.map(getDay).filter(Boolean),...allDays().filter(w=>!ids.includes(w.id))];
}
async function saveScheduleList(list,activeId=S.activeScheduleId){
  validateSchedules(list);
  const previous={schedules:S.schedules,activeScheduleId:S.activeScheduleId,dayId:S.dayId};
  S.schedules=list;S.activeScheduleId=activeId;S.dayId=nextDayId();
  if(!await writeLocal()){Object.assign(S,previous);throw new Error(t("Browser storage is full or unavailable"));}
  void syncReminder();
}
async function useSchedule(id){
  if(!S.schedules.some(s=>s.id===id))return;
  await saveScheduleList(S.schedules,id);S.scheduleEditing=null;S.editing=null;render();
}
async function skipScheduleDay(){
  const s=activeSchedule();if(!s || s.mode!=="cycle")return;
  await saveScheduleList(S.schedules.map(w=>w.id===s.id ? {...w,cursor:(w.cursor+1)%w.days.length} : w));
  render();toast(t("Schedule advanced"));
}

// What setup learned about the person: name, level, where they train, goal, days, focus and areas to go
// easy on. Kept in this browser only (not in backups): a restore elsewhere simply asks again.
const PROFILE_KEY="gt-profile";
function readProfile(){try{const v=JSON.parse(localStorage.getItem(PROFILE_KEY)||"{}");return v&&typeof v==="object"&&!Array.isArray(v)?v:{};}catch{return {};}}
function writeProfile(patch){try{const next={...readProfile(),...patch};for(const k of Object.keys(next))if(next[k]==null||next[k]===""||(Array.isArray(next[k])&&!next[k].length))delete next[k];localStorage.setItem(PROFILE_KEY,JSON.stringify(next));return true;}catch{return false;}}
const LEVEL_LABEL={1:"Beginner",2:"Some experience",3:"Experienced"};
const PLACE_LABEL={gym:"Gym",home:"Dumbbells at home",body:"No equipment",kettlebell:"One kettlebell"};
const AVOID_LABEL={knees:"Knees",back:"Lower back",shoulders:"Shoulders",wrists:"Wrists"};
let planLibraryOpen=false;
// A ready-made plan becomes workouts of the person's own (built-in ones are used as they are) and a
// schedule. Exercises that load an area they go easy on are swapped first. Adding it twice just switches to it.
function readyPlanDays(plan,ids){if(plan.cycle)return plan.seq.map(k=>ids[k]);const d=Array(7).fill(null);plan.at.forEach((at,k)=>{d[at]=ids[plan.seq[k]];});return d;}
// The saved plan that already is this ready-made plan: added from here before, or (for plans made only of
// built-in workouts) any saved plan with the same days in the same order, such as the PPL starter.
function readyPlanSchedule(plan){
 const own=S.schedules.find(x=>x.id==="plan-"+plan.id);if(own)return own;
 const ws=Object.entries(plan.workouts);if(!ws.every(([,w])=>w.ref))return null;
 const days=JSON.stringify(readyPlanDays(plan,Object.fromEntries(ws.map(([k,w])=>[k,w.ref])))),mode=plan.cycle?"cycle":"weekly";
 return S.schedules.find(x=>x.mode===mode&&JSON.stringify(x.days)===days)||null;
}
// Switching plans changes what Today offers, so it always comes with Undo, and says where the old plan went.
function planSwitched(name,before,addedSchedule,addedWorkouts){
 const msg=before.name&&before.id!==addedSchedule?t("{name} is your plan now. {old} is still in Your plans.",{name,old:before.name}):t("{name} is your plan now",{name});
 toast(msg,{label:t("Undo"),run:async()=>{
  try{
   const list=addedSchedule?S.schedules.filter(x=>x.id!==addedSchedule):S.schedules;
   await saveScheduleList(list,list.some(x=>x.id===before.id)?before.id:null);
   if(addedWorkouts.length)await putCustom(S.custom.filter(c=>!addedWorkouts.includes(c.id)));
   render();toast(before.name?t("{name} is your plan again",{name:before.name}):t("Back to training without a plan"));
  }catch(err){toast(err?.message||t("Couldn't save. Try again."));}
 }});
}
async function useReadyPlan(id){
 const plan=READY_PLANS.find(p=>p.id===id);if(!plan)return;
 const scheduleId="plan-"+plan.id,before={id:S.activeScheduleId,name:activeSchedule()?.name||""};
 const existing=readyPlanSchedule(plan);
 if(existing){
  if(existing.id===S.activeScheduleId){toast(t("{name} is already your plan",{name:existing.name}));return;}
  try{await saveScheduleList(S.schedules,existing.id);}catch(err){toast(err?.message||t("Couldn't save. Try again."));return;}
  planLibraryOpen=false;S.manageSchedules=false;S.tab="plan";render();planSwitched(existing.name,before,null,[]);return;
 }
 const workouts=planWorkouts(plan,readProfile().avoid||[]),ids={},added=[];
 const taken=new Set(allDays().map(w=>w.name.toLowerCase()));
 const unique=name=>{let n=name,k=2;while(taken.has(n.toLowerCase()))n=`${name} ${k++}`;taken.add(n.toLowerCase());return n;};
 for(const [key,w] of Object.entries(workouts)){
  if(w.ref){if(!getDay(w.ref)){toast(t("Some starter exercises are unavailable in this program. Create your own workout instead."));return;}ids[key]=w.ref;continue;}
  const saved={id:uid("c"),name:unique(t(w.name)),type:"other",unit:(S.defaultUnit||DEFAULT_UNIT)==="kg"?"kg":"lb",
   ex:w.ex.map(e=>({n:e.n,s:e.s,lo:e.lo,hi:e.hi,alt:[],...(resolveExerciseIdentity(e.n)?{exerciseId:resolveExerciseIdentity(e.n)}:{})}))};
  added.push(saved);ids[key]=saved.id;
 }
 const prior=S.custom;
 try{
  if(added.length)await putCustom([...S.custom,...added]);
  const days=readyPlanDays(plan,ids);
  await saveScheduleList([...S.schedules,{id:scheduleId,name:t(plan.name),mode:plan.cycle?"cycle":"weekly",days,cursor:0}],scheduleId);
 }catch(err){if(added.length&&S.custom!==prior){try{await putCustom(prior);}catch{}}toast(err?.message||t("Couldn't save. Try again."));return;}
 planLibraryOpen=false;S.manageSchedules=false;S.tab="plan";render();planSwitched(t(plan.name),before,scheduleId,added.map(w=>w.id));
}
function viewPlanLibrary(){
 const profile=readProfile(),avoid=profile.avoid||[];
 const facts=plan=>[t("{n} days a week",{n:planDays(plan)}),t("about {n} min",{n:plan.minutes}),t(LEVEL_LABEL[plan.level]),t(PLACE_LABEL[plan.place])].join(listComma());
 const line=e=>`<li><span>${exName(e.n)}</span><small dir="ltr">${t("{sets} × {lo}–{hi}",{sets:e.s,lo:e.lo,hi:e.hi}).replace(/(\d+)–\1(?!\d)/,"$1")}</small>${e.swapped?`<small class="plan-swap">${t("instead of {name}",{name:exName(e.swapped)})}</small>`:""}</li>`;
 const inside=plan=>{const ws=planWorkouts(plan,avoid);return [...new Set(plan.seq)].map(k=>{const w=ws[k];if(w.ref){const d=getDay(w.ref);return d?`<div class="plan-workout"><h4>${esc(d.name)}</h4><ol>${d.ex.map(e=>line({n:e.n,s:e.s,lo:e.lo,hi:e.hi})).join("")}</ol></div>`:"";}return `<div class="plan-workout"><h4>${esc(t(w.name))}</h4><ol>${w.ex.map(line).join("")}</ol></div>`;}).join("");};
 const week=plan=>plan.cycle?`<p class="muted">${t("A repeating sequence of {n} workouts, not tied to weekdays.",{n:plan.seq.length})}</p>`:`<p class="plan-week">${plan.at.map(d=>weekdayName(d,"short")).join(listComma())}</p>`;
 const answered=profile.place||profile.level||profile.days;
 const ranked=READY_PLANS.map(plan=>({plan,fit:planFit(plan,profile)})).sort((a,b)=>b.fit-a.fit);
 const best=answered?ranked.filter(x=>x.fit>=4).slice(0,3).map(x=>x.plan):[];
 const saved=Object.fromEntries(READY_PLANS.map(plan=>[plan.id,readyPlanSchedule(plan)]));
 const top=best.find(plan=>saved[plan.id]?.id!==S.activeScheduleId);
 const action=plan=>{const sv=saved[plan.id];
  if(sv&&sv.id===S.activeScheduleId)return `<p class="plan-current">${icon('check')} ${t("Your plan now")}</p>`;
  return `<button type="button" class="btn${plan===top?" primary":""}" data-act="usereadyplan" data-id="${esc(plan.id)}">${sv?t("Switch to this plan"):t("Use this plan")}</button>`;};
 const row=plan=>`<li class="plan-row${saved[plan.id]?.id===S.activeScheduleId?" is-current":""}"><div class="plan-row__head"><h3>${esc(t(plan.name))}</h3><p class="plan-facts">${esc(facts(plan))}</p></div><p class="muted">${esc(t(plan.blurb))}</p>${week(plan)}<details class="plan-inside"><summary>${t("See the workouts")}</summary>${inside(plan)}</details>${action(plan)}</li>`;
 const current=READY_PLANS.find(plan=>saved[plan.id]?.id===S.activeScheduleId&&!best.includes(plan));
 const rest=READY_PLANS.filter(plan=>!best.includes(plan)&&plan!==current);
 const byDays=[...new Set(rest.map(planDays))].sort((a,b)=>a-b).map(n=>`<h4 class="plan-days-title">${t("{n} days a week",{n})}</h4><ul class="plan-list">${rest.filter(p=>planDays(p)===n).map(row).join("")}</ul>`).join("");
 const others=best.length||current?`<details class="plan-more" data-disclosure="plan-more" ${openDisclosures.has("plan-more")?"open":""}><summary>${t("More plans ({n})",{n:rest.length})}</summary>${byDays}</details>`:byDays;
 const note=avoid.length?`<p class="notice">${t("Going easy on {areas}: exercises that load them are swapped for gentler ones. This is a general rule, not medical advice. If something hurts, stop and ask a professional.",{areas:esc(avoid.map(a=>t(AVOID_LABEL[a]).toLocaleLowerCase(intlLocale())).join(listComma()))})}</p>`:"";
 return `<div class="section stack plan-library"><button class="btn small ghost back-btn" data-act="closeplans">${icon('back')} ${t("Back to plan")}</button><h2 class="display-title">${t("Ready-made plans")}</h2><p class="muted">${t("Pick one to add its workouts and its week. You can change any workout, exercise or day afterwards.")}</p>${note}
 ${current?`<h3 class="plan-group-title">${t("Your plan now")}</h3><ul class="plan-list">${row(current)}</ul>`:""}${best.length?`<h3 class="plan-group-title">${t("Suits your answers")}</h3><ul class="plan-list">${best.map(row).join("")}</ul>`:""}${others}</div>`;
}
function newSchedule(mode){
  S.scheduleEditing={id:uid("schedule"),name:"",mode,days:mode==="weekly"?Array(7).fill(null):[null],cursor:0};S.manageSchedules=false;render();
}
function viewScheduleManager(){
  const kind=s=>s.mode==="weekly"?t("Weekly, Monday to Sunday."):t("Repeats every {n} days, whatever the weekday.",{n:s.days.length});
  return `<div class="section stack schedule-manager"><button class="btn small ghost back-btn schedule-back" data-act="closeschedules">${icon('back')} ${t("Back to plan")}</button><h2 class="display-title">${t("Your plans")}</h2>${activeSchedule()?"":'<p class="muted">'+t("No plan in use. Pick one below or make a new one.")+'</p>'}${S.schedules.map(s=>`<div class="schedule-list-row ${s.id===S.activeScheduleId?"is-active":""}"><div><h3>${esc(s.name)}</h3><p class="muted">${kind(s)}</p>${s.id===S.activeScheduleId?`<p class="plan-current">${icon('check')} ${t("Your plan now")}</p>`:""}</div><div class="row-actions"><button class="btn small" data-act="editschedule" data-id="${esc(s.id)}">${t("Edit")}</button>${s.id!==S.activeScheduleId?`<button class="btn small" data-act="activateschedule" data-id="${esc(s.id)}">${t("Use this plan")}</button>`:""}${S.schedules.length>1?`<button class="btn small danger" data-act="deleteschedule" data-id="${esc(s.id)}" aria-label="${S.armedDelete===s.id?t("Confirm delete plan {name}",{name:esc(s.name)}):t("Delete plan {name}",{name:esc(s.name)})}">${S.armedDelete===s.id?t("Confirm delete plan"):t("Delete plan")}</button>`:""}</div></div>`).join("")}
  <h3 class="plan-group-title">${t("New plan")}</h3><p class="muted">${t("Start from a ready-made plan, or put your own workouts in order. Make workouts in the Workouts tab first.")}</p><button class="btn" data-act="openplans">${t("Choose a ready-made plan")}</button><div class="stack plan-new"><button class="btn" data-act="newschedule" data-mode="weekly">${t("+ Weekly plan")}</button><button class="btn" data-act="newschedule" data-mode="cycle">${t("+ Repeating plan")}</button></div>${activeSchedule()?'<button class="link-btn" data-act="noschedule">'+t("Train without a plan")+'</button>':""}</div>`;
}
function viewScheduleEditor(){
  const s=S.scheduleEditing;
  const options=id=>`<option value="" ${id==null?"selected":""}>${t("Rest day")}</option>`+allDays().map(w=>`<option value="${esc(w.id)}" ${w.id===id?"selected":""}>${esc(w.name)}</option>`).join("");
  return `<div class="section stack schedule-editor"><h2 class="display-title">${S.schedules.some(w=>w.id===s.id)?t("Edit plan"):t("New plan")}</h2><p class="muted">${s.mode==="weekly"?t("Assign any workout or rest to each weekday."):t("Reorder days, repeat workouts, or insert rest days. This sequence repeats independently of calendar weekdays.")}</p><label class="field-label">${t("Plan name")}<input type="text" maxlength="80" data-schedule-name data-key="schedule-name" value="${esc(s.name)}" placeholder="${t("e.g. Upper / Lower, Full body, My PPL")}"></label>
  ${s.days.map((id,i)=>`<div class="schedule-edit-row"><label>${s.mode==="weekly"?weekdayName(i):t("Step {n}",{n:i+1})}<select data-schedule-day="${i}" aria-label="${s.mode==="weekly"?t("{day} workout",{day:weekdayName(i)}):t("Step {n} workout",{n:i+1})}">${options(id)}</select></label><div class="row-actions"><select class="schedule-swap" data-schedule-swap="${i}" aria-label="${s.mode==="weekly"?t("Swap {day} with another day",{day:weekdayName(i)}):t("Swap step {n} with another day",{n:i+1})}"><option value="">${t("Swap with…")}</option>${s.days.map((other,k)=>k===i?"":`<option value="${k}">${t("{label}: {workout}",{label:s.mode==="weekly"?weekdayName(k):t("Step {n}",{n:k+1}),workout:esc(other?getDay(other)?.name||t("Workout"):t("Rest"))})}</option>`).join("")}</select><button class="btn small" data-act="movescheduleday" data-i="${i}" data-dir="-1" aria-label="${t("Move day {n} up",{n:i+1})}" ${i===0?"disabled":""}>↑</button><button class="btn small" data-act="movescheduleday" data-i="${i}" data-dir="1" aria-label="${t("Move day {n} down",{n:i+1})}" ${i===s.days.length-1?"disabled":""}>↓</button>${s.mode==="cycle"?`<button class="btn small danger" data-act="removescheduleday" data-i="${i}" ${s.days.length===1?"disabled":""}>${t("Remove")}</button>`:""}</div></div>`).join("")}
  ${s.mode==="cycle"?`<button class="btn" data-act="addscheduleday" ${s.days.length>=28?"disabled":""}>${t("+ Add day")}</button><label class="field-label">${t("Next step after saving")}<select data-schedule-cursor>${s.days.map((id,i)=>`<option value="${i}" ${i===s.cursor?"selected":""}>${t("Step {n}: {workout}",{n:i+1,workout:esc(id?getDay(id)?.name:t("Rest"))})}</option>`).join("")}</select></label>`:""}<p class="muted">${t("Include at least one workout. Saving makes this your plan.")}</p><div class="row-actions two"><button class="btn primary" data-act="saveschedule">${t("Save and use this plan")}</button><button class="btn" data-act="cancelschedule">${t("Cancel")}</button></div></div>`;
}
async function scheduleAction(b){
  const act=b.dataset.act,s=S.scheduleEditing;
  try{
    if(act==="manageschedules"){S.tab="plan";S.manageSchedules=true;S.editing=null;S.armedDelete=null;render();}
    else if(act==="closeschedules"){S.manageSchedules=false;render();}
    else if(act==="newschedule")newSchedule(b.dataset.mode);
    else if(act==="editschedule"){S.scheduleEditing=JSON.parse(JSON.stringify(S.schedules.find(w=>w.id===b.dataset.id)));S.manageSchedules=false;render();}
    else if(act==="cancelschedule"){S.scheduleEditing=null;S.manageSchedules=true;render();}
    else if(act==="activateschedule"){await useSchedule(b.dataset.id);toast(t("Plan switched"));}
    else if(act==="skipscheduled")await skipScheduleDay();
    else if(act==="movescheduleday"){const i=+b.dataset.i,j=i+(+b.dataset.dir);if(s && j>=0 && j<s.days.length){[s.days[i],s.days[j]]=[s.days[j],s.days[i]];render();}}
    else if(act==="addscheduleday" && s && s.days.length<28){s.days.push(null);render();}
    else if(act==="removescheduleday" && s && s.days.length>1){s.days.splice(+b.dataset.i,1);s.cursor=Math.min(s.cursor,s.days.length-1);render();}
    else if(act==="saveschedule" && s){const clean={...s,name:s.name.trim(),cursor:s.mode==="weekly"?0:s.cursor};await saveScheduleList(S.schedules.some(w=>w.id===s.id)?S.schedules.map(w=>w.id===s.id?clean:w):[...S.schedules,clean],s.id);S.scheduleEditing=null;S.manageSchedules=false;render();toast(t("Plan saved"));}
    else if(act==="deleteschedule" && S.schedules.length>1){if(S.armedDelete!==b.dataset.id){S.armedDelete=b.dataset.id;render();document.querySelector(`[data-act="deleteschedule"][data-id="${CSS.escape(b.dataset.id)}"]`)?.focus({preventScroll:true});toast(t("Press again to delete this plan, or choose another action to cancel."));return;}const list=S.schedules.filter(w=>w.id!==b.dataset.id);await saveScheduleList(list,S.activeScheduleId===b.dataset.id?null:S.activeScheduleId);S.armedDelete=null;render();toast(t("Plan deleted"));}
  }catch(err){toast(err.message);}
}

function matchDraftDefinition(day,entry,index){
  if(!day?.ex||!entry)return null;
  const savedId=resolveExerciseIdentity(entry.name,entry.exerciseId);
  if(savedId){
    const byId=day.ex.find(def=>resolveExerciseIdentity(def.n,def.exerciseId)===savedId);
    if(byId)return byId;
  }
  // When legacy custom exercises share a name, their original position is the
  // only unambiguous identity until the saved draft has an explicit ID.
  const positional=day.ex[index];
  if(positional&&(entry.name===positional.n||(positional.alt||[]).includes(entry.name)))return positional;
  const named=day.ex.find(def=>entry.name===def.n||(def.alt||[]).includes(entry.name));
  if(named)return named;
  // A swapped exercise keeps the targets of the one it replaced, while the draft still matches the workout.
  const d=S.drafts[day.id];
  return d?.ex?.[index]===entry&&d.sig===day.ex.map(e=>e.n).join("|")&&day.ex.length===d.ex.length?positional||null:null;
}
// The workout's exercise a swapped one stands in for, or null.
const swappedFrom=(entry,definition)=>definition&&entry?.name&&entry.name!==definition.n&&!(definition.alt||[]).includes(entry.name)?definition.n:null;
// Supersets are chains of adjacent exercises linked with supersetNext, capped at four.
const SUPERSET_MAX=4;
function supersetGroup(list,i){
 if(!Array.isArray(list)||!list[i])return [i];
 let a=i,b=i;
 while(a>0&&list[a-1]?.supersetNext)a--;
 while(b<list.length-1&&list[b]?.supersetNext)b++;
 return Array.from({length:b-a+1},(_,k)=>a+k);
}
// Caps every chain at SUPERSET_MAX members and clears a dangling link on the last row.
function capSupersets(list){
 let size=1;
 list.forEach((e,i)=>{
  if(e.supersetNext&&i<list.length-1&&size<SUPERSET_MAX){e.supersetNext=true;size++;}
  else{delete e.supersetNext;size=1;}
 });
 return list;
}
const MEASURES=["reps","time","distance"];
const measureOf=e=>MEASURES.includes(e?.measure)?e.measure:"reps";
// Fields a session copies from the workout template.
const MEASURE_WORD={get reps(){return t("reps");},get time(){return t("seconds");},get distance(){return t("meters");}},MEASURE_SHORT={get reps(){return t("reps");},get time(){return t("sec");},get distance(){return t("m");}},MEASURE_LABEL={get reps(){return t("Reps");},get time(){return t("Time (seconds)");},get distance(){return t("Distance (meters)");}},MEASURE_CAP={reps:50,time:3600,distance:10000};
// Distance is counted in metres or yards, saved on the exercise as distanceUnit "yd" (absent means metres).
// Stored amounts are never converted; last time's numbers are converted for display, like weights.
const distanceUnitOf=e=>e?.distanceUnit==="yd"?"yd":"m";
const systemDistanceUnit=()=>(S.defaultUnit||DEFAULT_UNIT)==="lb"?"yd":"m";
// Waist is stored in centimetres; Imperial shows and takes inches.
const waistUnit=()=>(S.defaultUnit||DEFAULT_UNIT)==="lb"?"in":"cm";
// A body entry without a unit (from an old backup) reads in the body-weight unit the person chose.
const bodyUnitOf=b=>b?.unit||S.bodyUnit||"kg";
const waistShown=cm=>waistUnit()==="in"?Math.round(cm/2.54*10)/10:cm;
const waistStored=v=>v==null?v:waistUnit()==="in"?Math.round(v*2.54*100)/100:v;
const convDistance=(v,from,to)=>{const n=Number(v);return from===to||!Number.isFinite(n)?v:Math.round(from==="yd"?n*0.9144:n/0.9144);};
const measureFields=e=>measureOf(e)==="reps"?{}:{measure:measureOf(e),...(measureOf(e)==="distance"&&e.distanceUnit==="yd"?{distanceUnit:"yd"}:{})};
const measureValue=e=>measureOf(e)==="distance"&&distanceUnitOf(e)==="yd"?"distance-yd":measureOf(e);
// What a set can count, with the unit system's distance first.
const measureChoices=()=>{const m=["distance",t("Distance (meters)")],y=["distance-yd",t("Distance (yards)")];return [["reps",t("Reps")],["time",t("Time (seconds)")],...(systemDistanceUnit()==="yd"?[y,m]:[m,y])];};
function applyMeasure(target,value){
 delete target.distanceUnit;
 if(value==="time"||value==="distance")target.measure=value;
 else if(value==="distance-yd"){target.measure="distance";target.distanceUnit="yd";}
 else delete target.measure;
}
const templateFields=e=>({...(e.supersetNext?{supersetNext:true}:{}),...measureFields(e)});
function getDraft(dayId){
  let d=S.drafts[dayId];
  const day=getDay(dayId);
  const sig=day.ex.map(e=>e.n).join("|");
  const existingDraft=!!d&&typeof d==="object"&&!Array.isArray(d);
  if(!existingDraft){
    d={sig,date:today(),notes:"",extra:[],ex:[]};
    S.drafts[dayId]=d;
  }
  if(!Array.isArray(d.ex)||!d.ex.length){
    if(existingDraft)d.recoveryWarning=true;
    d.ex=day.ex.map(e=>({name:e.n,...(e.exerciseId?{exerciseId:e.exerciseId}:{}),...templateFields(e),sets:Array.from({length:e.s},()=>({w:"",r:""}))}));
  }
  if(!Array.isArray(d.extra)){d.extra=[];if(existingDraft)d.recoveryWarning=true;}
  // A draft is a snapshot of the workout the user started. A template can
  // change later, so keep the saved exercise order and set counts intact.
  if(d.sig!==sig||d.ex.length!==day.ex.length)d.recoveryWarning=true;
  const normalizeExercise=(entry,index,extra=false)=>{
    if(!entry||typeof entry!=="object"||Array.isArray(entry)){
      d.recoveryWarning=true;
      return {name:extra?"":"Saved exercise",unit:S.defaultUnit||day.unit||DEFAULT_UNIT,sets:[]};
    }
    if(typeof entry.name!=="string"){entry.name=extra?"":"Saved exercise";d.recoveryWarning=true;}
    if(!Array.isArray(entry.sets)){entry.sets=[];d.recoveryWarning=true;}
    else{
      for(let i=0;i<entry.sets.length;i++){
        const set=entry.sets[i];
        if(!set||typeof set!=="object"||Array.isArray(set)){
          entry.sets[i]={w:"",r:""};
          d.recoveryWarning=true;
        }else{
          if(set.w==null)set.w="";
          if(set.r==null)set.r="";
        }
      }
    }
    if(!entry.unit)entry.unit=extra?(S.defaultUnit||day.unit||DEFAULT_UNIT):unitFor(entry.name,day);
    const definition=extra?null:matchDraftDefinition(day,entry,index);
    if(entry.exerciseId)entry.exerciseId=resolveExerciseIdentity(entry.name,entry.exerciseId);
    else if(definition?.exerciseId)entry.exerciseId=definition.exerciseId;
    else if(entry.name)entry.exerciseId=resolveExerciseIdentity(entry.name)||undefined;
    if(entry.restSeconds==null)entry.restSeconds=settingFor(entry,index,extra?"x":"",dayId)?.restSeconds;
    return entry;
  };
  for(let i=0;i<d.ex.length;i++)d.ex[i]=normalizeExercise(d.ex[i],i);
  for(let i=0;i<d.extra.length;i++)d.extra[i]=normalizeExercise(d.extra[i],i,true);
  if(!d.workoutTimer){
    // Legacy drafts started timing merely by being opened. Freeze those clocks.
    d.workoutTimer=Number.isFinite(d.startedAt)&&draftHasData(d)
      ? {state:"paused",elapsedMs:timerTools.elapsed(d.startedAt)*1000,startedAt:null}
      : timerTools.idleWorkout();
  }
  if(!Number.isInteger(d.restSeconds)||d.restSeconds<15||d.restSeconds>600)d.restSeconds=S.globalRestSeconds||90;
  return d;
}
function refreshDraftFromTemplate(dayId){
 const day=getDay(dayId),d=S.drafts[dayId];
 if(!day||!d||!Array.isArray(d.ex))throw new Error(t("No saved workout draft to update"));
 const previous=[...d.ex,...(Array.isArray(d.extra)?d.extra:[])];
 const used=new Set();
 const hasEntryData=e=>(e?.sets||[]).some(set=>set&&(set.completed===true||String(set.w??"").trim()!==""||String(set.r??"").trim()!==""));
 const next=day.ex.map((definition,index)=>{
  let matchIndex=previous.findIndex((entry,i)=>!used.has(i)&&resolveExerciseIdentity(entry?.name,entry?.exerciseId)&&resolveExerciseIdentity(entry?.name,entry?.exerciseId)===resolveExerciseIdentity(definition.n,definition.exerciseId));
  if(matchIndex<0)matchIndex=previous.findIndex((entry,i)=>!used.has(i)&&(entry?.name===definition.n||(definition.alt||[]).includes(entry?.name)));
  const saved=matchIndex>=0?previous[matchIndex]:null;
  if(matchIndex>=0)used.add(matchIndex);
  const oldSets=Array.isArray(saved?.sets)?saved.sets:[];
  const sets=Array.from({length:Math.max(definition.s,oldSets.length)},(_,i)=>oldSets[i]?{...oldSets[i]}:{w:"",r:""});
  return {name:definition.n,...(definition.exerciseId?{exerciseId:definition.exerciseId}:{}),...templateFields(definition),unit:saved?.unit||unitFor(definition.n,day),sets,...(saved?.restSeconds!=null?{restSeconds:saved.restSeconds}:{})};
 });
 const retainedExtras=previous.filter((entry,i)=>!used.has(i)&&entry&&typeof entry.name==="string"&&entry.name.trim()&&entry.name!=="Extra exercise"&&hasEntryData(entry)).map(entry=>({...entry,sets:(entry.sets||[]).map(set=>({...set}))}));
 d.ex=next;
 d.extra=retainedExtras;
 d.sig=day.ex.map(e=>e.n).join("|");
 d.recoveryWarning=false;
 saveDrafts();
}
// Match by catalog identity too, so history logged as "Bench press" fills "Barbell bench press".
function lastFor(name,id){
  const target=name?resolveExerciseIdentity(name,id):null,same=x=>x.name===name||(target&&resolveExerciseIdentity(x.name,x.exerciseId)===target);
  for (const s of S.sessions) { const e = (s.exercises||[]).find(same); if (e && e.sets && e.sets.length) return { date:s.date, sets:e.sets, unit: exUnit(e, s) }; }
  return null;
}
function unitFor(name, day){ const l = name ? lastFor(name) : null; return S.defaultUnit || (l ? l.unit : ((day && day.unit) || DEFAULT_UNIT)); }
function unitSeg(g, i, u){ return `<span class="seg" role="group" aria-label="${t("Weight unit")}">${["kg","lb"].map(x => `<button type="button" data-act="unit" data-g="${g}" data-i="${i}" data-u="${x}" aria-pressed="${u===x}">${x}</button>`).join("")}</span>`; }
function draftHasData(d){ return [...d.ex, ...(d.extra||[])].some(e => e.sets.some(s => String(s.w).trim() !== "" || String(s.r).trim() !== "")) || (d.notes||"").trim() !== ""; }

function activeWorkoutId(){
 const entries=Object.entries(S.drafts).filter(([id,d])=>getDay(id)&&d&&Array.isArray(d.ex));
 return entries.find(([,d])=>d.workoutTimer?.state==="running")?.[0]
  ||entries.find(([,d])=>d.workoutTimer?.state==="paused"||d.workoutTimer?.state==="stopped"||draftHasData(d))?.[0];
}
function dateOffset(date, days){
 const value=new Date(date+"T12:00:00Z");value.setUTCDate(value.getUTCDate()+days);return value.toISOString().slice(0,10);
}
function dashboardWeek(){
 const now=today(),weekday=(new Date(now+"T12:00:00Z").getUTCDay()+6)%7;
 const from=dateOffset(now,-weekday+homeWeekOffset*7);
 return calendarDays(from,dateOffset(from,6),S.sessions,S.calendarEvents||[],activeSchedule());
}
// A workout's colour is the person's choice: a few plate colours to pick from, or none.
// The stored workout type only carries a starting colour (ready-made plans arrive coloured); a choice the
// type can't hold (blue, white, or a custom colour) is kept in the workoutColours setting, which goes into
// backups. Nothing is named push, pull or legs. A custom colour is stored as "c-rrggbb" and gets its classes
// from customColourStyles(). Older versions kept the setting on the device under COLOUR_KEY; it moves over once.
const COLOURS=[["red","Red"],["yellow","Yellow"],["green","Green"],["blue","Blue"],["white","White"],["none","No colour"]];
const COLOUR_IDS=new Set(COLOURS.map(c=>c[0])),COLOUR_FROM_TYPE={push:"red",pull:"yellow",legs:"green"},TYPE_FROM_COLOUR={red:"push",yellow:"pull",green:"legs"};
const COLOUR_KEY="gt-colours";
const colourMap=()=>S.workoutColours||{};
function saveColourMap(m){const prior=S.workoutColours;S.workoutColours=m;writeLocal().then(ok=>{if(!ok){S.workoutColours=prior;render();toast(t("Couldn't save. Try again."));}});}
// Keeps only well-formed entries, so a hand-edited backup or old device setting can't break rendering.
const cleanColours=m=>Object.fromEntries(Object.entries(m&&typeof m==="object"&&!Array.isArray(m)?m:{}).filter(([id,c])=>typeof id==="string"&&id&&id.length<=80&&!["__proto__","constructor","prototype"].includes(id)&&typeof c==="string"&&/^(red|yellow|green|blue|white|none|c-[0-9a-f]{6})$/.test(c)));
function adoptDeviceColours(){let old={};try{old=cleanColours(JSON.parse(localStorage.getItem(COLOUR_KEY)||"{}"));}catch{}if(!Object.keys(old).length)return false;S.workoutColours={...old,...S.workoutColours};try{localStorage.removeItem(COLOUR_KEY);}catch{}return true;}
// Built-in workouts start without a colour; an own workout's type holds the colour its owner picked.
const defaultColour=(id,type)=>BASE_DAY[id]?"none":COLOUR_FROM_TYPE[type]||"none";
const isColour=k=>COLOUR_IDS.has(k)||/^c-[0-9a-f]{6}$/.test(k||"");
const toColourKey=v=>/^#[0-9a-f]{6}$/i.test(v||"")?"c-"+v.slice(1).toLowerCase():v;
function colourFor(id,type){const o=colourMap()[id];return isColour(o)?o:defaultColour(id,type);}
// Every custom colour in use, oldest first, so the picker can offer them again for other workouts.
const customColours=()=>[...new Set([...Object.values(colourMap()),toColourKey(S.editing?.color)].filter(k=>/^c-/.test(k||"")))];
// Readable companions for a custom colour on chalk and iron: text mixes toward ink, the soft fill toward the
// surface, and a solid fill takes whichever of white or ink reads better on it.
function customColourStyles(){
 if(typeof document.getElementById!=="function"||!document.head)return;
 const el=document.getElementById("custom-colours")||document.head.appendChild(Object.assign(document.createElement("style"),{id:"custom-colours"}));
 const css=customColours().map(k=>{const h="#"+k.slice(2),[r,g,b]=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(c=>c<=.03928?c/12.92:((c+.055)/1.055)**2.4),L=.2126*r+.7152*g+.0722*b,ink=(1.05)/(L+.05)>=(L+.05)/(.0065+.05)?"#fff":"#101316",faint=lum=>Math.max(L,lum)+.05<3*(Math.min(L,lum)+.05),onChalk=faint(.86),onIron=faint(.012),ring=onChalk&&onIron?"var(--control)":onChalk?"var(--chalk-only)":onIron?"var(--iron-only)":"transparent";
  return `.type-${k},.plate-${k}{--type:${h};--plate:${h};--plate-ink:${ink};--ring:${ring};--type-text:color-mix(in srgb,${h} 62%,var(--ink));--type-soft:color-mix(in srgb,${h} 18%,var(--surface))}`;}).join("");
 if(el.textContent!==css)el.textContent=css;
}
const colourOf=w=>w?colourFor(w.id,w.type):"none";
const sessionColour=s=>{const d=getDay(s.dayId);return d?colourOf(d):colourFor(s.dayId,s.type);};
// Records a colour for a workout: in its type when the type can hold it, otherwise on this device.
function rememberColour(id,colour,type){const m={...colourMap()};if(colour===defaultColour(id,type))delete m[id];else m[id]=colour;saveColourMap(m);}
const forgetColour=id=>{const m={...colourMap()};if(id in m){delete m[id];saveColourMap(m);}};
const capitalize=s=>String(s||"").replace(/^./,c=>c.toUpperCase());
const clockState=clock=>({idle:t("Ready"),running:t("Training"),paused:t("Paused"),stopped:t("Stopped")})[clock.state];
const isWarmup=s=>s?.type==="warmup";
// Warm-ups added today push the working sets down; last time's sets line up again after them.
const warmupShift=(lastSets,sets)=>Math.max(0,(sets||[]).filter(isWarmup).length-(lastSets||[]).filter(isWarmup).length);
function matchLastSet(lastSets,sets,j){if(!lastSets)return null;const k=j-warmupShift(lastSets,sets);return k>=0?lastSets[k]||null:null;}
function draftProgress(d){const sets=[...d.ex,...d.extra].flatMap(e=>e.sets).filter(s=>!isWarmup(s));return {done:sets.filter(s=>s.completed===true).length,total:sets.length};}
// Only ticked sets are saved; the review can opt in sets that have reps but no tick.
function loggedSet(s,includeUnticked){return s.completed===true||(!!includeUnticked&&!isWarmup(s)&&num(s.r)>0&&s.completed!==false);}
// Weight fields are text inputs so a decimal comma ("72,5") survives; accept only empty or plain decimals, so "7a" is not read as 7.
function validWeightText(v){return /^\d*(?:[.,]\d+)?$/.test(String(v??"").trim());}
function nextSetLabel(d){
 for(const e of [...d.ex,...d.extra]){const j=e.sets.findIndex(s=>s.completed!==true);if(j>=0)return t("{name}, set {set}",{name:e.name||t("Extra exercise"),set:j+1});}
 return t("All sets done");
}
function planStepLabel(){
 const s=activeSchedule();if(!s)return "";
 return s.mode==="cycle"?t("{name}, step {step} of {total}",{name:esc(s.name),step:scheduleIndex(s)+1,total:s.days.length}):t("{name}, {day}",{name:esc(s.name),day:weekdayName(scheduleIndex(s))});
}
// Today's eyebrow: the weekday is already in the page header, and a cycle step reads before the plan's name.
function heroPlanLine(rest){
 const s=activeSchedule();if(!s)return rest?"":t("Up next");
 const name=`<b>${esc(s.name)}</b>`;
 if(s.mode==="cycle"){const v={step:scheduleIndex(s)+1,total:s.days.length,plan:name};return rest?t("Recovery day, step {step} of {total} in {plan}",v):t("Up next, step {step} of {total} in {plan}",v);}
 return rest?t("Recovery day in {plan}",{plan:name}):t("Up next in {plan}",{plan:name});
}
function lastDoneLabel(id){const s=sortSessions(S.sessions).find(x=>x.dayId===id);return s?listComma()+t("last {date}",{date:fmtDate(s.date)}):"";}
function activityOverview(){
 if(!S.sessions.length)return "";
 const end=today(),monday=dateOffset(end,-((new Date(end+"T12:00:00Z").getUTCDay()+6)%7)),start=dateOffset(monday,-77),counts=new Map();
 for(const session of S.sessions)if(session.date>=start&&session.date<=end)counts.set(session.date,(counts.get(session.date)||0)+1);
 const total=[...counts.values()].reduce((a,b)=>a+b,0),first=S.sessions.reduce((a,x)=>!a||x.date<a?x.date:a,"");
 return `<section class="section activity-overview"><div class="section-heading"><h2>${t("Consistency")}</h2><span class="muted">${t("{n} sessions in the last 12 weeks",{n:total})}</span></div><div class="activity-grid" role="img" aria-label="${t("{n} sessions across {days} training days in the last 12 weeks",{n:total,days:counts.size})}">${[0,1,2,3,4,5,6].map(i=>`<span class="activity-day" aria-hidden="true">${i%2?"":esc(weekdayName(i,"short"))}</span>`).join("")}${Array.from({length:84},(_,i)=>{const date=dateOffset(start,i),count=counts.get(date)||0;return date>end?`<span class="activity-cell future" aria-hidden="true"></span>`:`<span class="activity-cell ${count?'trained':date<first?'before':''}" title="${t("{date}: {n} sessions",{date:fmtDate(date),n:count})}" aria-hidden="true"></span>`;}).join("")}</div><div class="axis-row"><span>${esc(fmtDate(start))}</span><span>${t("Today")}</span></div></section>`;
}
// Whether the browser promised not to clear this site's data: true, false, or null when it has no Storage API or hasn't answered yet.
let storagePersisted=null,persistAskedAfterSave=false;
function requestPersistentStorage(){
 let storage;
 try{storage=globalThis.navigator?.storage;}catch{return;}
 if(!storage||typeof storage.persist!=="function")return;
 (async()=>{
  try{
   let kept=typeof storage.persisted==="function"?await storage.persisted():false;
   if(kept!==true)kept=await storage.persist();
   kept=kept===true;
   if(kept!==storagePersisted){storagePersisted=kept;if(S.ready&&["home","more","data"].includes(S.tab))render();}
  }catch{}
 })();
}
function backupInfo(){
 let exported=0,snoozed=0;
 try{exported=Number(localStorage.getItem("gt-last-export"))||0;snoozed=Number(localStorage.getItem("gt-backup-snooze"))||0;}catch{}
 const now=Date.now();if(exported<0||exported>now||!Number.isFinite(exported))exported=0;
 // Storage the browser may clear on its own gets a shorter reminder.
 const days=7;
 return {exported,days,due:S.sessions.length>=3&&now>=snoozed&&(!exported||now-exported>=days*86400000)};
}
function backupStatus(){
 const {exported}=backupInfo();
 const storageLine=storagePersisted===true?t("Storage: protected from automatic clearing."):storagePersisted===false?t("Your browser may clear this data. Export backups regularly."):'';
 const counts=listWords([t("{n} sessions",{n:S.sessions.length}),t("{n} saved workouts",{n:allDays().length}),t("{n} body entries",{n:S.body.length})]);
 return `<p class="muted backup-export-status">${counts}. ${exported?t("Last exported {date}. Check that the file is saved somewhere safe.",{date:esc(new Date(exported).toLocaleString(intlLocale()))}):t("Not backed up yet, so this browser holds the only copy.")}${storageLine?` <span class="storage-status">${storageLine}</span>`:''}</p>`;
}
// Settings shows one line: when the last backup was, or that there is none, plus the one risk that matters.
function backupLine(){
 const {exported}=backupInfo();
 const when=exported?t("Last exported {date}.",{date:esc(new Date(exported).toLocaleDateString(intlLocale(),{day:"numeric",month:"short",year:"numeric"}))}):t("Not backed up yet, so this browser holds the only copy.");
 return storagePersisted===false?when+" "+t("The browser may clear it on its own."):when;
}

/* ---------- this device: backup file handle, progress photos ---------- */
// Kept apart from the training data: neither goes into backups.
function deviceDB(){return new Promise((ok,no)=>{const r=indexedDB.open("gt-device",1);r.onupgradeneeded=()=>{const db=r.result;if(!db.objectStoreNames.contains("kv"))db.createObjectStore("kv");if(!db.objectStoreNames.contains("photos"))db.createObjectStore("photos",{keyPath:"id"});};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});}
async function deviceStore(name,mode,fn){const db=await deviceDB();return new Promise((ok,no)=>{const tx=db.transaction(name,mode);const req=fn(tx.objectStore(name));tx.oncomplete=()=>ok(req?.result);tx.onerror=()=>no(tx.error);tx.onabort=()=>no(tx.error);});}
// Automatic backups: Chrome and Edge can keep writing to one file the person picked once.
const canAutoBackup=()=>typeof window!=="undefined"&&typeof window.showSaveFilePicker==="function"&&typeof indexedDB!=="undefined";
let autoBackup={on:false,name:"",needsPermission:false,at:0};
async function loadAutoBackup(){
 if(!canAutoBackup())return;
 try{const h=await deviceStore("kv","readonly",st=>st.get("backup"));if(!h)return;
  let at=0;try{at=Number(localStorage.getItem("gt-auto-backup-at"))||0;}catch{}
  autoBackup={on:true,name:h.name,needsPermission:(await h.queryPermission({mode:"readwrite"}))!=="granted",at};render();}catch{}
}
async function writeAutoBackup(ask=false){
 if(!canAutoBackup())return false;
 try{
  const h=await deviceStore("kv","readonly",st=>st.get("backup"));if(!h)return false;
  let p=await h.queryPermission({mode:"readwrite"});if(p!=="granted"&&ask)p=await h.requestPermission({mode:"readwrite"});
  if(p!=="granted"){autoBackup={...autoBackup,on:true,name:h.name,needsPermission:true};return false;}
  const json=JSON.stringify(buildAppData([]),null,2),w=await h.createWritable();await w.write(json);await w.close();
  const now=Date.now();try{localStorage.setItem("gt-last-export",String(now));localStorage.setItem("gt-auto-backup-at",String(now));localStorage.removeItem("gt-backup-snooze");}catch{}
  autoBackup={on:true,name:h.name,needsPermission:false,at:now};return true;
 }catch{return false;}
}
async function startAutoBackup(){
 try{const h=await window.showSaveFilePicker({suggestedName:"gym-tracker-backup.json",types:[{description:"JSON",accept:{"application/json":[".json"]}}]});
  await deviceStore("kv","readwrite",st=>st.put(h,"backup"));autoBackup={on:true,name:h.name,needsPermission:false,at:0};
  if(await writeAutoBackup(true))toast(t("{file} is now updated after every change.",{file:h.name}));render();
 }catch(e){if(e?.name!=="AbortError")toast(t("Couldn't set up the backup file."));}
}
// Phones can't keep a file open, but they can hand a fresh backup to Files, Drive or email.
const canShareBackup=()=>{try{return typeof navigator!=="undefined"&&typeof navigator.canShare==="function"&&typeof File==="function"&&navigator.canShare({files:[new File(["{}"],"backup.json",{type:"application/json"})]});}catch{return false;}};
async function shareBackup(){
 try{const file=new File([JSON.stringify(buildAppData([]),null,2)],"gym-tracker-backup-"+today()+".json",{type:"application/json"});await navigator.share({files:[file],title:t("Gym Tracker backup")});
  try{localStorage.setItem("gt-last-export",String(Date.now()));localStorage.removeItem("gt-backup-snooze");}catch{}toast(t("Backup shared"));render();}
 catch(e){if(e?.name!=="AbortError")toast(t("Couldn't share the backup. Export it instead."));}
}
let autoBackupTimer=null;
function scheduleAutoBackup(){if(!autoBackup.on||autoBackup.needsPermission)return;clearTimeout(autoBackupTimer);autoBackupTimer=setTimeout(()=>{void writeAutoBackup();},3000);}
async function stopAutoBackup(){try{await deviceStore("kv","readwrite",st=>st.delete("backup"));}catch{}autoBackup={on:false,name:"",needsPermission:false,at:0};render();toast(t("Automatic backups stopped. The file stays where it is."));}
function autoBackupBlock(){
 if(!canAutoBackup())return canShareBackup()?'<div class="auto-backup"><h3>'+t("Back up to another app")+'</h3><p class="muted">'+t("This browser can't keep writing to one file. Share a backup to Files, Drive or email instead; Today reminds you every week.")+'</p><button class="btn" data-act="sharebackup">'+t("Share a backup")+'</button></div>':'<p class="muted auto-backup">'+t("This browser can't save backups on its own, so Today reminds you every week instead.")+'</p>';
 if(!autoBackup.on)return '<div class="auto-backup"><h3>'+t("Automatic backups")+'</h3><p class="muted">'+t("Pick a file once, for example in a folder that syncs to the cloud, and it's updated a few seconds after every change.")+'</p><button class="btn" data-act="autobackupstart">'+t("Save backups automatically")+'</button></div>';
 return '<div class="auto-backup"><h3>'+t("Automatic backups")+'</h3><p>'+t("Saving to {file} after every change.",{file:'<b>'+esc(autoBackup.name)+'</b>'})+(autoBackup.at?' '+t("Last saved {date}.",{date:esc(new Date(autoBackup.at).toLocaleString(intlLocale()))}):'')+'</p>'+(autoBackup.needsPermission?'<p class="muted">'+t("The browser needs your OK again before it writes the file.")+'</p>':'')+'<div class="row-actions">'+(autoBackup.needsPermission?'<button class="btn" data-act="autobackupallow">'+t("Allow and save now")+'</button>':'<button class="btn small" data-act="autobackupnow">'+t("Save now")+'</button>')+'<button class="btn small ghost" data-act="autobackupstop">'+t("Stop")+'</button></div></div>';
}
// Progress photos: scaled down to 1280px and kept on this device only.
const photoURLs=new Map();
async function fillPhotos(){
 const grid=document.querySelector("[data-photo-grid]");if(!grid)return;
 let list=[];try{list=await deviceStore("photos","readonly",st=>st.getAll());}catch{grid.innerHTML='<p class="muted">'+t("Photos aren't available in this browser.")+'</p>';return;}
 if(!grid.isConnected)return;
 list.sort((a,b)=>b.date.localeCompare(a.date)||b.createdAt-a.createdAt);
 grid.innerHTML=list.length?list.map(p=>{if(!photoURLs.has(p.id))photoURLs.set(p.id,URL.createObjectURL(p.blob));const armed=S.armedDelete==="photo:"+p.id;
  return '<figure class="progress-photo"><img src="'+photoURLs.get(p.id)+'" alt="'+t("Progress photo, {date}",{date:esc(fmtDate(p.date))})+'" loading="lazy"><figcaption><span>'+esc(fmtDate(p.date))+'</span><button type="button" class="link-btn quiet-delete" data-act="delphoto" data-id="'+esc(p.id)+'">'+(armed?t("Tap again to delete"):t("Delete"))+'</button></figcaption></figure>';}).join(""):'<p class="empty">'+t("No photos yet. Same light, same spot, every few weeks works best.")+'</p>';
}
async function addPhoto(file){
 if(!file||!/^image\//.test(file.type)){toast(t("Choose an image file."));return;}
 try{
  const bmp=await createImageBitmap(file),scale=Math.min(1,1280/Math.max(bmp.width,bmp.height)),c=document.createElement("canvas");
  c.width=Math.round(bmp.width*scale);c.height=Math.round(bmp.height*scale);c.getContext("2d").drawImage(bmp,0,0,c.width,c.height);
  const blob=await new Promise(ok=>c.toBlob(ok,"image/jpeg",.85));if(!blob)throw new Error("encode");
  await deviceStore("photos","readwrite",st=>st.put({id:uid("p"),date:today(),blob,createdAt:Date.now()}));
  toast(t("Photo added"));void fillPhotos();
 }catch{toast(t("Couldn't add the photo. Try another one."));}
}
async function deletePhoto(id){
 if(S.armedDelete!=="photo:"+id){S.armedDelete="photo:"+id;void fillPhotos();return;}
 S.armedDelete=null;try{await deviceStore("photos","readwrite",st=>st.delete(id));const url=photoURLs.get(id);if(url)URL.revokeObjectURL(url);photoURLs.delete(id);toast(t("Photo deleted"));}catch{toast(t("Couldn't delete. Try again."));}
 void fillPhotos();
}
function photoSection(){return '<section class="section progress-photos" aria-labelledby="photos-heading"><div class="section-heading"><h2 id="photos-heading" class="section-title">'+t("Progress photos")+'</h2><label class="btn small">'+icon('plus')+' '+t("Add photo")+'<input type="file" accept="image/*" data-photo-input class="sr-only"></label></div><p class="muted">'+t("Photos stay on this device. They are not in backups.")+'</p><div class="photo-grid" data-photo-grid></div></section>';}
// More body measurements, stored in centimetres like the waist.
const BODY_EXTRAS=[["chest","Chest"],["arm","Upper arm"],["thigh","Thigh"]];
function bodyExtraFields(){return '<details class="body-more" data-disclosure="body-more" '+(openDisclosures.has("body-more")?"open":"")+'><summary>'+t("More measurements")+'</summary><div class="sheet-grid">'+BODY_EXTRAS.map(([k,l])=>'<label class="field-label">'+t(l)+' ('+waistUnit()+')<input type="text" inputmode="decimal" autocomplete="off" id="b-'+k+'" placeholder="'+t("optional")+'"></label>').join("")+'</div></details>';}
/* ---------- cardio ---------- */
const CARDIO=[["run","Running"],["walk","Walking"],["bike","Cycling"],["row","Rowing"],["swim","Swimming"],["elliptical","Elliptical"],["stairs","Stair climber"],["other","Cardio"]];
const isCardio=s=>s?.dayId==="cardio";
function cardioSummary(s){
 const min=Math.round((s.exercises||[]).reduce((n,e)=>n+(e.sets||[]).reduce((m,x)=>m+(num(x.r)||0),0),0)/60),c=s.cardio||{};
 return [t("{n} min",{n:min}),c.distance?fmtNum(c.distance)+" "+(c.distanceUnit==="mi"?t("mi"):t("km")):"",c.calories?t("{n} kcal",{n:c.calories}):""].filter(Boolean).join(listComma());
}
function cardioSheet(){
 const metric=(S.defaultUnit||DEFAULT_UNIT)==="kg";
 return sheetHead("",t("Log cardio"),"")+'<div class="sheet-grid"><label class="field-label">'+t("Activity")+'<select id="cdKind">'+CARDIO.map(([k,l])=>'<option value="'+k+'">'+t(l)+'</option>').join("")+'</select></label><label class="field-label">'+t("Date")+'<input type="date" id="cdDate" value="'+today()+'"></label><label class="field-label">'+t("Minutes")+'<input type="number" inputmode="numeric" min="1" max="600" id="cdMin" data-autofocus></label><label class="field-label">'+(metric?t("Distance in km (optional)"):t("Distance in miles (optional)"))+'<input type="text" inputmode="decimal" autocomplete="off" id="cdDist"></label><label class="field-label">'+t("Calories (optional)")+'<input type="number" inputmode="numeric" min="1" max="10000" id="cdCal"></label></div><label class="field-label">'+t("Notes")+'<textarea id="cdNotes" rows="2"></textarea></label><div class="sheet-actions"><button class="btn primary" data-act="savecardio">'+t("Save cardio")+'</button></div>';
}
async function saveCardio(){
 const kind=$("#cdKind").value,minutes=Math.round(num($("#cdMin").value)||0),date=$("#cdDate").value,distText=$("#cdDist").value.trim(),dist=distText?weightValue(distText):null,calText=$("#cdCal").value.trim(),cal=Math.round(num(calText)||0);
 if(!(minutes>=1&&minutes<=600)){fieldError($("#cdMin"),t("Enter the minutes, from 1 to 600."));return;}
 if(!validDataDate(date)){fieldError($("#cdDate"),t("Pick a valid date for this session."));return;}
 if(distText&&!(dist>0&&dist<=1000)){fieldError($("#cdDist"),t("Enter a distance above 0, like 5 or 5.2."));return;}
 if(calText&&!(cal>=1&&cal<=10000)){fieldError($("#cdCal"),t("Enter calories from 1 to 10000."));return;}
 const label=t(CARDIO.find(c=>c[0]===kind)?.[1]||"Cardio"),metric=(S.defaultUnit||DEFAULT_UNIT)==="kg";
 const extra={...(dist?{distance:Math.round(dist*100)/100,distanceUnit:metric?"km":"mi"}:{}),...(cal?{calories:cal}:{})};
 const s={id:uid("s"),dayId:"cardio",dayName:label,type:"other",date,notes:($("#cdNotes").value||"").trim(),createdAt:Date.now(),exercises:[{name:label,unit:metric?"kg":"lb",measure:"time",sets:[{w:0,r:minutes*60,completed:true}]}],...(Object.keys(extra).length?{cardio:extra}:{})};
 try{await putSession(s,false,false);closeSheet();toast(t("Cardio logged"));void writeAutoBackup();}catch{toast(t("Couldn't save. Try again."));}
}
/* ---------- last week, in one card ---------- */
function weekRecap(){
 if(!S.sessions.length)return "";
 const now=today(),weekday=(new Date(now+"T12:00:00Z").getUTCDay()+6)%7;if(weekday>2)return "";
 const from=dateOffset(now,-weekday-7),to=dateOffset(from,6);
 let seen="";try{seen=localStorage.getItem("gt-recap-seen")||"";}catch{}if(seen===from)return "";
 const week=S.sessions.filter(s=>s.date>=from&&s.date<=to);if(!week.length)return "";
 const lifts=week.filter(s=>!isCardio(s)),cardio=week.length-lifts.length,unit=S.defaultUnit||DEFAULT_UNIT;
 const volume=Math.round(lifts.reduce((n,s)=>n+s.exercises.filter(e=>measureOf(e)==="reps"&&!isAssisted(e.name)).reduce((m,e)=>m+e.sets.reduce((k,x)=>k+(conv(num(x.w)||0,e.unit||unit,unit)||0)*(num(x.r)||0),0),0),0));
 const bests=S.sessions.length<3000?lifts.reduce((n,s)=>n+newRecords(S.sessions.filter(x=>x.date<s.date),s).length,0):0;
 const stat=(n,label)=>`<span><b>${n}</b>${label}</span>`;
 const parts=[lifts.length?stat(lifts.length,t("Workouts")):"",cardio?stat(cardio,t("Cardio")):"",volume>0?stat(fmtNum(volume),t("{unit} lifted",{unit:esc(unitWord(unit))})):"",bests?stat(bests,t("New bests")):""].filter(Boolean);
 let balance="";
 if(lifts.length){try{const m=muscleVolumeSummary(lifts,{from,to,unit,secondaryCredit:0.5}),sets=new Map();for(const x of [...m.primary,...m.secondary])sets.set(x.muscle,(sets.get(x.muscle)||0)+x.hardSets);
  const ranked=Object.keys(MUSCLE_HEADS).filter(k=>k!=="forearms"&&k!=="adductors").map(k=>[k,sets.get(k)||0]).sort((a,b)=>b[1]-a[1]);
  if(ranked[0]?.[1]>0)balance=ranked.at(-1)[1]>0?t("Most work: {most}. Least: {least}.",{most:muscleWord(ranked[0][0]),least:muscleWord(ranked.at(-1)[0])}):t("Most work: {most}. {least} got none.",{most:muscleWord(ranked[0][0]),least:capitalize(muscleWord(ranked.at(-1)[0]))});}catch{}}
 return '<aside class="week-recap" aria-labelledby="recap-heading"><div><h2 id="recap-heading">'+t("Last week")+'</h2><div class="recap-stats">'+parts.join("")+'</div>'+(balance?'<p class="muted">'+capitalize(balance)+'</p>':'')+'</div><button type="button" class="icon-btn" data-act="recapdone" data-week="'+from+'" aria-label="'+t("Dismiss last week's summary")+'">'+icon('close')+'</button></aside>';
}
/* ---------- reminders ---------- */
// The service worker wakes now and then (periodic background sync, installed Chrome and Edge) and shows a
// notification on a planned day with nothing logged. It reads what to say from a small cached file.
const remindersSupported=()=>typeof Notification!=="undefined"&&typeof navigator!=="undefined"&&"serviceWorker" in navigator&&typeof ServiceWorkerRegistration!=="undefined"&&"periodicSync" in ServiceWorkerRegistration.prototype;
function reminderPref(){try{const r=JSON.parse(localStorage.getItem("gt-reminder")||"{}");return {on:r.on===true,hour:Number.isInteger(r.hour)?r.hour:18};}catch{return {on:false,hour:18};}}
function setReminderPref(r){try{localStorage.setItem("gt-reminder",JSON.stringify(r));}catch{}}
async function syncReminder(){
 try{
  if(typeof caches==="undefined")return;const pref=reminderPref(),url=new URL("./reminder.json",document.baseURI).href,cache=await caches.open("gt-reminder");
  if(!pref.on){await cache.delete(url);return;}
  const prev=await cache.match(url).then(r=>r?r.json():null).catch(()=>null),plan=activeSchedule(),days={},end=dateOffset(today(),13);
  if(plan?.mode==="weekly")for(const d of calendarDays(today(),end,S.sessions,S.calendarEvents||[],plan))if(d.type==="planned")days[d.date]={title:t("Workout day"),body:t("{workout} is on your plan today.",{workout:getDay(d.workoutId)?.name||t("Workout")})};
  const done=[...new Set(S.sessions.filter(s=>!isCardio(s)&&s.date>=today()).map(s=>s.date))];
  await cache.put(url,new Response(JSON.stringify({on:true,hour:pref.hour,days,done,sent:prev?.sent||""}),{headers:{"content-type":"application/json"}}));
 }catch{}
}
async function toggleReminders(input){
 const pref=reminderPref();
 if(input.checked){
  let ok=false;try{ok=(await Notification.requestPermission())==="granted";}catch{}
  if(!ok){input.checked=false;toast(t("Notifications are blocked. Allow them in your browser's site settings."));return;}
  try{const reg=await navigator.serviceWorker.ready;await reg.periodicSync.register("gt-reminder",{minInterval:3*3600*1000});}
  catch{input.checked=false;toast(t("This browser won't wake the app for reminders. Install the app first."));return;}
  setReminderPref({...pref,on:true});toast(t("Reminders on"));
 }else{
  try{const reg=await navigator.serviceWorker.ready;await reg.periodicSync.unregister("gt-reminder");}catch{}
  setReminderPref({...pref,on:false});toast(t("Reminders off"));
 }
 await syncReminder();render();
}
function reminderSettings(){
 const r=reminderPref(),weekly=activeSchedule()?.mode==="weekly";
 const body=remindersSupported()?'<label class="toggle-row"><span>'+t("Remind me on workout days")+'<small>'+(weekly?t("A notification at the time you choose, on days your weekly plan has a workout and nothing is logged yet."):t("Reminders follow a weekly plan. Yours repeats without weekdays, so there's nothing to remind you of."))+'</small></span><input type="checkbox" data-act="remindertoggle" '+(r.on&&weekly?"checked":"")+(weekly?"":" disabled")+'></label><label class="setting-row"><span>'+t("Time")+'</span><select data-reminder-hour '+(r.on&&weekly?"":"disabled")+'>'+[6,7,8,9,12,16,17,18,19,20].map(h=>'<option value="'+h+'" '+(r.hour===h?"selected":"")+'>'+new Date(2026,0,1,h).toLocaleTimeString(intlLocale(),{hour:"numeric",minute:"2-digit"})+'</option>').join("")+'</select></label>'
  :'<p class="muted">'+t("This browser can't send reminders while the app is closed. Install the app with Chrome or Edge to get them.")+'</p>';
 return '<section class="section settings-reminders" aria-labelledby="reminders-heading"><h2 class="eyebrow" id="reminders-heading">'+t("Reminders")+'</h2>'+body+'</section>';
}
/* ---------- home screen shortcuts ---------- */
// The installed app's shortcuts open ./#start, ./#body or ./#cardio.
function handleLaunchAction(){
 const a=(typeof location!=="undefined"&&location.hash||"").slice(1);if(!["start","body","cardio"].includes(a))return;
 try{history.replaceState(history.state,"",location.pathname+location.search);}catch{}
 if(welcomeStep>=0)return;
 if(a==="body"){openSheet({kind:"weight"});return;}
 if(a==="cardio"){openSheet({kind:"cardio"});return;}
 if(S.tab!=="home")navigateView("home");
 document.querySelector('#app [data-act="homecontinue"],#app [data-act="homestart"]')?.click();
}
function backupReminder(){
 if(autoBackup.on&&autoBackup.needsPermission)return `<aside class="backup-reminder" aria-label="${t("Backup reminder")}">${icon('download')}<div><h2>${t("Your backup file needs your OK")}</h2><p class="muted">${t("The browser asks again after a restart before the app can write to {file}.",{file:esc(autoBackup.name)})}</p></div><div class="row-actions"><button class="btn small" data-act="autobackupallow">${t("Allow and save now")}</button></div></aside>`;
 if(autoBackup.on)return "";
 const info=backupInfo();if(!info.due)return "";
 return `<aside class="backup-reminder" aria-label="${t("Backup reminder")}">${icon('download')}<div><h2>${t("Keep a copy of your training")}</h2><p class="muted">${info.exported?t("It has been a week or more since your last backup."):t("Not backed up yet, so this browser holds the only copy.")}</p></div><div class="row-actions">${!canAutoBackup()&&canShareBackup()?`<button class="btn small" data-act="sharebackup">${t("Share a backup")}</button>`:`<button class="btn small" data-destination="data">${t("Back up my data")}</button>`}<button class="btn small ghost" data-act="snoozebackup">${t("Remind me in a week")}</button></div></aside>`;
}
// The first day this person used the app: the day setup finished, or their first session if earlier.
// Planned days before it were never theirs to miss. A per-device UI flag, like the welcome.
const STARTED_KEY="gt-started";
function startedOn(){
 let set="";try{set=localStorage.getItem(STARTED_KEY)||"";}catch{}
 const first=S.sessions.reduce((min,s)=>!min||s.date<min?s.date:min,"");
 return [set,first].filter(Boolean).sort()[0]||"";
}
function blockLine(){const now=blockNow();if(!now)return "";return now.lighter?`<p class="block-line is-lighter">${t("Lighter week: weights at about 90%")}</p>`:`<p class="block-line">${t("Block week {week} of {weeks}",{week:now.week,weeks:now.weeks})}</p>`;}
function weekOverview(week,count){
 const since=startedOn(),unlogged=d=>d.type==='planned'&&d.date<today()&&(!since||d.date>=since);
 return `<section class="section week-overview" aria-label="${t("Weekly training overview")}"><div class="week-heading"><button class="icon-btn" data-act="homeweek" data-delta="-1" aria-label="${t("Previous week")}">${icon('back')}</button><div><h2>${homeWeekOffset===0?t("This week"):esc(fmtDate(week[0].date))+' – '+esc(fmtDate(week[6].date))}</h2>${homeWeekOffset===0?`<p class="muted">${t("<b>{n}</b> sessions, Monday to Sunday",{n:count})}</p>${blockLine()}`:`<button class="week-reset" data-act="homeweekreset">${t("Back to this week")}</button>`}</div><button class="icon-btn" data-act="homeweek" data-delta="1" aria-label="${t("Next week")}">${icon('next')}</button></div>
 <div class="week-strip">${week.map((d,i)=>{const gone=unlogged(d),plate=d.type==='planned'?colourOf(getDay(d.workoutId)):d.type==='completed'?(()=>{const s=S.sessions.find(x=>x.date===d.date);return s?sessionColour(s):'none';})():'';
   return `<div class="week-day ${d.type}${gone?' is-unlogged':''}${d.type==='completed'?' plate-'+esc(plate):''}" ${d.date===today()?'aria-current="date"':''} aria-label="${t("{date}: {status}",{date:esc(fmtDate(d.date)),status:d.type==='none'?t("No scheduled workout"):d.type==='completed'?t("completed"):gone?t("planned, not logged"):d.type==='planned'?t("planned"):d.type==='rest'?t("rest"):d.type==='skipped'?t("skipped"):d.type})}"><span>${weekdayName(i,"narrow")}</span><strong>${Number(d.date.slice(-2))}</strong><small aria-hidden="true">${d.type==='completed'?icon('check'):d.type==='planned'?`<i class="week-dot plate-${esc(plate)}"></i>`:d.type==='rest'?'<i class="week-rest"></i>':d.type==='skipped'?'×':''}</small></div>`;}).join('')}</div>${week.some(d=>d.type==='planned')?`<p class="week-note" aria-hidden="true">${week.some(d=>d.type==='planned'&&!unlogged(d))?`<span><i class="week-dot plate-none"></i>${t("Planned")}</span>`:''}${week.some(unlogged)?`<span><i class="week-dot is-hollow"></i>${t("Planned but not logged")}</span>`:''}</p>`:''}</section>`;
}
// This week's days around today, for swapping a workout with a rest day. Weekly plans only.
function weekSwapState(){
 const s=activeSchedule();if(s?.mode!=="weekly")return null;
 const now=today(),from=dateOffset(now,-((new Date(now+"T12:00:00Z").getUTCDay()+6)%7));
 const week=calendarDays(from,dateOffset(from,6),S.sessions,S.calendarEvents||[],s),todayRow=week.find(d=>d.date===now);
 if(!todayRow||todayRow.type==="completed")return null;
 const resting=todayRow.type==="rest"||(todayRow.type==="planned"&&!getDay(todayRow.workoutId));
 const options=week.filter(d=>d.date!==now&&(resting?(d.type==="planned"&&getDay(d.workoutId)):d.type==="rest"));
 const swap=(S.calendarEvents||[]).find(e=>e.date===now&&e.id.startsWith("swap-"));
 return {now,todayRow,resting,options,swap};
}
const weekdayOfDate=date=>weekdayName((new Date(date+"T12:00:00Z").getUTCDay()+6)%7);
function weekSwapButton(){
 const w=weekSwapState();if(!w)return "";
 if(w.swap)return `<p class="swap-note">${icon('swap')}<span>${t("Swapped for this week only.")}</span><button type="button" class="link-btn" data-act="weekswapundo">${t("Undo swap")}</button></p>`;
 if(!w.options.length)return "";
 return `<button class="btn small ghost" data-act="opensheet" data-sheet="reschedule">${icon(w.resting?'calendar':'moon')} ${w.resting?t("Train today instead"):t("Rest today")}</button>`;
}
function rescheduleSheet(){
 const w=weekSwapState();if(!w)return `${sheetHead(t("Swap with a rest day"),"")}<p class="muted">${t("Swapping days works with a weekly plan. In a repeating sequence, just choose a workout or mark the rest done.")}</p><div class="sheet-actions"><button type="button" class="btn primary" data-act="closesheet">${t("Done")}</button></div>`;
 const todayName=getDay(w.todayRow.workoutId)?.name;
 const rows=w.options.map(d=>{const name=getDay(d.workoutId)?.name,past=d.date<w.now;
  return `<button type="button" class="pick" data-act="weekswap" data-date="${esc(d.date)}"><span><strong>${w.resting?t("Do {name} today",{name:esc(name)}):t("Move {name} to {weekday}",{name:esc(todayName),weekday:weekdayOfDate(d.date)})}</strong><small>${w.resting?(past?t("Missed on {date}. {weekday} becomes a rest day.",{date:esc(fmtDate(d.date)),weekday:weekdayOfDate(d.date)}):t("Planned for {date}. {weekday} becomes a rest day.",{date:esc(fmtDate(d.date)),weekday:weekdayOfDate(d.date)})):t("Rest today. {date} becomes a training day.",{date:esc(fmtDate(d.date))})}</small></span></button>`;}).join("");
 return `${sheetHead(w.resting?t("Train today instead"):t("Rest today"),w.resting?t("Pull a workout from this week into today"):t("Move today's workout to a rest day"))}
 <div class="stack">${rows}</div>
 <p class="muted">${t("This changes this week only. To change every week, edit the plan.")}</p>
 <div class="sheet-actions"><button type="button" class="btn ghost" data-act="editplan">${t("Edit the plan")}</button><button type="button" class="btn primary" data-act="closesheet">${t("Cancel")}</button></div>`;
}
async function weekSwap(otherDate){
 const w=weekSwapState(),other=w?.options.find(d=>d.date===otherDate);if(!w||!other)throw new Error(t("That day can no longer be swapped."));
 const key=`swap-${[w.now,otherDate].sort().join("-")}`,stamp=new Date().toISOString(),moving=w.resting?other.workoutId:w.todayRow.workoutId;
 let next=(S.calendarEvents||[]).filter(e=>!((e.date===w.now||e.date===otherDate)&&(e.type==="planned"||e.type==="rest")));
 next=upsertCalendarEvent(next,{id:key+"-a",date:w.now,type:w.resting?"planned":"rest",workoutId:w.resting?moving:null,updatedAt:stamp});
 next=upsertCalendarEvent(next,{id:key+"-b",date:otherDate,type:w.resting?"rest":"planned",workoutId:w.resting?null:moving,updatedAt:stamp});
 await persist("calendarEvents",next);
 return getDay(moving)?.name||t("Workout");
}
async function weekSwapUndo(){
 const w=weekSwapState();if(!w?.swap)return;
 const key=w.swap.id.replace(/-[ab]$/,"");
 await persist("calendarEvents",(S.calendarEvents||[]).filter(e=>!e.id.startsWith(key+"-")));
}
// The day's plate, cropped by the card's edge, in the workout's colour (plain iron when it has none).
function heroPlate(type){
 const stamp=type==="rest"?t("Rest"):"Gym Tracker";
 return `<svg class="hero-plate" viewBox="0 0 400 400" aria-hidden="true"><defs><path id="hero-plate-arc" d="M200 200m-150 0a150 150 0 1 1 300 0a150 150 0 1 1-300 0"/></defs><circle cx="200" cy="200" r="194" class="rim"/><circle cx="200" cy="200" r="176"/><circle cx="200" cy="200" r="118"/><circle cx="200" cy="200" r="62"/><circle cx="200" cy="200" r="26" class="bore"/><text><textPath href="#hero-plate-arc" startOffset="37%">${esc(stamp)}</textPath><textPath href="#hero-plate-arc" startOffset="87%">${esc(stamp)}</textPath></text></svg>`;
}
function heroThumbs(day){
 const shown=day.ex.filter(e=>exerciseImageFor(e.n)).slice(0,5);if(!shown.length)return "";
 const rest=day.ex.length-shown.length;
 return `<ul class="hero-thumbs" aria-label="${t("Exercises in {name}",{name:esc(day.name)})}">${shown.map(e=>`<li>${exerciseThumbnail(e.n)}</li>`).join('')}${rest>0?`<li class="more">+${rest}</li>`:''}</ul>`;
}
function todayHero(active,day){
 const finished=!active&&doneToday();
 if(finished){
  const colour=sessionColour(finished),next=nextPlanned(),sets=finished.exercises.reduce((n,e)=>n+e.sets.length,0);
  return `<section class="today-workout hero is-done type-${colour}" aria-label="${t("Done for today")}">${heroPlate(colour)}<div class="hero-row"><p class="eyebrow hero-plan">${t("Done for today")}</p></div><h2>${esc(finished.dayName)}</h2><p class="muted">${t("{n} sets logged.",{n:sets})}${next?" "+t("Next up: {workout}",{workout:`<b>${esc(next)}</b>`}):""}</p><button class="btn primary" data-act="opensession" data-id="${esc(finished.id)}">${t("View session")}</button><div class="hero-more"><button class="btn small ghost" data-act="opensheet" data-sheet="swap">${icon('plus')} ${t("Train again")}</button></div></section>`;
 }
 if(active&&day){
  const d=getDraft(day.id),{done,total}=draftProgress(d),clock=d.workoutTimer;
  return `<section class="today-workout hero is-active" aria-label="${t("Workout in progress")}">${heroPlate(colourOf(day))}<div class="hero-row"><p class="eyebrow"><span class="live-dot" aria-hidden="true"></span><span data-clock-state>${clock.state==="running"?t("In progress"):clockState(clock)}</span></p><strong class="hero-clock" data-timer="workout" role="timer" aria-label="${t("Workout elapsed time")}">${timerLabel(timerTools.workoutElapsed(clock))}</strong></div><h2>${esc(day.name)}</h2><div class="hero-progress"><div><span>${t("Next: {set}",{set:esc(nextSetLabel(d))})}</span><span class="nowrap">${done} / ${total}</span></div><span class="bar" aria-hidden="true"><span style="width:${total?Math.round(done/total*100):0}%"></span></span></div><button class="btn primary" data-act="homecontinue" data-id="${esc(day.id)}">${t("Resume workout")} ${icon('arrow')}</button><button class="btn ghost" data-act="opensheet" data-sheet="swap">${icon('swap')} ${t("Switch workout")}</button></section>`;
 }
 if(day){
  const sets=day.ex.reduce((n,e)=>n+e.s,0);
  return `<section class="today-workout hero type-${colourOf(day)}" aria-label="${t("Up next")}">${heroPlate(colourOf(day))}<div class="hero-row"><p class="eyebrow hero-plan">${heroPlanLine(false)}</p></div><h2>${esc(day.name)}</h2><div class="hero-stats"><span>${t("<b>{n}</b>exercises",{n:day.ex.length})}</span><span>${t("<b>{n}</b>sets",{n:sets})}</span><span>${t("<b>~{n}</b>minutes",{n:Math.round(sets*2.5/5)*5})}</span></div>${heroThumbs(day)}<button class="btn primary" data-act="homestart" data-id="${esc(day.id)}">${t("Start workout")} ${icon('arrow')}</button><div class="hero-more"><button class="btn small ghost" data-act="opensheet" data-sheet="swap">${icon('swap')} ${t("Switch workout")}</button>${weekSwapButton()}<button class="btn small ghost" data-act="opensheet" data-sheet="cardio">${icon('plus')} ${t("Log cardio")}</button></div></section>`;
 }
 if(activeSchedule())return `<section class="today-workout hero is-rest" aria-label="${t("Recovery day")}">${heroPlate("rest")}<p class="eyebrow hero-plan">${heroPlanLine(true)}</p><h2>${t("Time to recover")}</h2><p class="muted">${t("Rest is part of your plan. You can still train whenever you are ready.")}</p><button class="btn primary" data-act="opensheet" data-sheet="swap">${t("Choose a workout")}</button><div class="hero-more">${weekSwapButton()}${activeSchedule().mode==='cycle'?`<button class="btn small ghost" data-act="skipscheduled">${icon('check')} ${t("Mark rest complete")}</button>`:''}</div></section>`;
 const ppl=S.schedules.some(s=>s.id==="starter-ppl");
 let own=false;try{own=localStorage.getItem(WELCOME_KEY)==="own";}catch{}
 // Someone who said they already have a plan gets to enter it first; the starter waits below.
 if(own&&!S.sessions.length&&!S.custom.length)return `<section class="today-workout hero is-choose" aria-label="${t("Choose how you train")}"><h2>${t("Enter your first workout")}</h2><p class="muted">${t("Add the exercises from your plan once, and the app remembers your weights from then on.")}</p>
 <button class="btn primary" data-act="homecreate">${icon('plus')} ${t("Create my own workout")}</button>
 <div class="stack"><button class="btn ghost" data-act="opensheet" data-sheet="swap">${t("Choose a workout")}</button><button class="btn ghost" data-act="quickstarter" data-preset="full">${t("Start with Full body")}</button></div></section>`;
 // One clear start for a newcomer; everything else is a tap away but out of the way.
 return `<section class="today-workout hero is-choose" aria-label="${t("Choose how you train")}"><h2>${t("Choose how you train")}</h2><p class="muted">${S.sessions.length?t("Pick a workout for today, or set up a plan to follow."):t("New to the gym? Start with one full-body workout. You can change anything later.")}</p>
 <div class="start-pick"><span class="badge badge-accent" aria-hidden="true">${t("FB")}</span><span><strong>${t("Full body")}</strong><small>${t("A good first workout: 5 basic exercises, about 40 minutes")}</small></span></div>
 <button class="btn primary" data-act="quickstarter" data-preset="full">${t("Start with Full body")} ${icon('arrow')}</button>
 <div class="stack"><button class="btn ghost" data-act="opensheet" data-sheet="swap">${t("Choose a workout")}</button><button class="btn ghost" data-act="homecreate">${icon('plus')} ${t("Create my own workout")}</button></div>
 <details class="more-starts" data-disclosure="starts" ${openDisclosures.has("starts")?"open":""}><summary>${t("More ways to start")}</summary><div class="starter-list">
 <button class="pick" data-act="quickstarter" data-preset="upper"><span class="badge">${t("UP")}</span><span><strong>${t("Upper body")}</strong><small>${t("Chest, back, shoulders and arms, 6 exercises")}</small></span></button>
 <button class="pick" data-act="quickstarter" data-preset="lower"><span class="badge">${t("LO")}</span><span><strong>${t("Lower body")}</strong><small>${t("Legs, hips and core, 6 exercises")}</small></span></button>
 ${ppl?`<button class="pick" data-act="activateschedule" data-id="starter-ppl"><span class="badge">${t("PPL")}</span><span><strong>${t("Push / Pull / Legs")}</strong><small>${t("A repeating plan of 6 workouts, for 3 or more days a week")}</small></span></button>`:''}</div>
 ${S.sessions.length?'':`<button class="link-btn" data-destination="data">${t("Restore a backup")}</button>`}</details></section>`;
}
// Built-in exercises show their name in the interface language. The stored name stays English, so
// sessions, backups, photos and search keep matching; an alias shows as its catalog entry.
// exLabel is plain text (for sorting, search and text escaped later), exText is escaped for attributes
// and exName is the escaped name for element content.
const exLabel=name=>{const raw=String(name??"");if(lang()==="en")return raw;const meta=builtInExerciseMetadata(raw);return meta?exerciseNameIn(meta.name):raw;};
const exText=name=>esc(exLabel(name));
setExerciseLabel(exLabel);
const exName=name=>{const label=exLabel(name);return label===String(name??"")&&lang()!=="en"&&builtInExerciseMetadata(name)?`<bdi lang="en">${esc(name)}</bdi>`:esc(label);};
// Search text for exercise names: the stored English name and the name on screen both match.
const exSearch=names=>[...new Set(names.filter(Boolean).flatMap(n=>[n,exLabel(n)]))].join(" ");
const listWords=items=>items.length<2?items.join(""):t("{list} and {last}",{list:items.slice(0,-1).join(listComma()),last:items.at(-1)});
// Today's body figure: which muscles are still recovering (red, fading as they recover) and which
// ones this workout trains (outlined). It is shown once there is a workout to preview or recent
// training to recover from, never on first run.
const hoursLabel=h=>h>=36?t("about {n} days",{n:Math.round(h/24)}):h>1?t("about {n} hours",{n:h}):t("under an hour");
// On a rest day the figure always shows, even with nothing left to recover.
function todayMuscles(day,restDay=false){
 const recovery=muscleRecovery(S.sessions);
 const planned=new Set(),plannedGroups=new Set();
 for(const e of day?.ex||[]){
  const meta=resolveExerciseMetadata(e.n);if(!meta)continue;
  plannedGroups.add(meta.primaryMuscle);
  for(const head of meta.focus.length?meta.focus:MUSCLE_HEADS[meta.primaryMuscle]||[])planned.add(head);
 }
 const recovering=Object.entries(recovery.muscles).sort((a,b)=>b[1].hoursLeft-a[1].hoursLeft);
 if(!planned.size&&!recovering.length&&!restDay)return "";
 const plan=planned.size?t("{name} trains your {muscles}.",{name:esc(day.name),muscles:listWords([...plannedGroups].map(muscleWord))}):"";
 const rest=recovering.length?(recovering.length>3?t("Still recovering: {list}, plus {n} more.",{list:listWords(recovering.slice(0,3).map(([muscle,r])=>`${muscleWord(muscle)} (${hoursLabel(r.hoursLeft)})`)),n:recovering.length-3}):t("Still recovering: {list}.",{list:listWords(recovering.slice(0,3).map(([muscle,r])=>`${muscleWord(muscle)} (${hoursLabel(r.hoursLeft)})`))})):S.sessions.length||restDay?t("Everything is recovered."):"";
 // Worth a warning only while a muscle is less than about two thirds recovered.
 const clash=recovering.filter(([muscle,r])=>plannedGroups.has(muscle)&&r.level>.34).map(([muscle])=>muscle);
 const warn=clash.length?(clash.length===1&&!/s$/.test(clash[0])?t("Your {muscles} is still recovering. Go lighter there, or switch workout.",{muscles:listWords(clash.map(muscleWord))}):t("Your {muscles} are still recovering. Go lighter there, or switch workout.",{muscles:listWords(clash.map(muscleWord))})):"";
 const figure=renderMuscleFigure(head=>{
  const r=recovery.heads[head];
  return r?{kind:"recovering",level:r.level,target:planned.has(head)}:{kind:"inactive",target:planned.has(head)};
 },{prefix:"today",label:`${plan} ${rest}`.trim()});
 return `<section class="today-muscles" aria-label="${t("Muscle recovery")}">${figure}<div class="today-muscles__text"><h2>${planned.size?t("What today trains"):t("Recovery")}</h2>${plan?`<p>${plan}</p>`:""}${warn?`<p class="today-muscles__warn">${warn}</p>`:""}${rest?`<p class="muted">${rest}</p>`:""}<ul class="today-muscles__key" aria-hidden="true">${planned.size?`<li class="is-today">${t("Today")}</li>`:""}${recovering.length?`<li class="is-recovering">${t("Recovering, fades as it recovers")}</li>`:""}</ul><button class="link-btn" data-destination="progress">${t("See muscle balance")}</button></div></section>`;
}
// Copyright and contact, at the end of Settings.
function siteFooter(){
 return `<footer class="site-footer" aria-label="${t("About this app")}">
  <div class="footer-top">
   <div class="footer-brand"><img src="./assets/icons/icon.svg" alt="" width="36" height="36"><div><strong>Gym Tracker</strong><span>${t("Designed and built by {name}",{name:"Elio El Hajj"})}</span></div></div>
   <ul class="footer-contact" aria-label="${t("Contact")}">
    <li><a href="mailto:elioelhajj4@gmail.com">${icon('mail')}<span>elioelhajj4@gmail.com</span></a></li>
    <li><a href="tel:81802418">${icon('phone')}<span>81 802 418</span></a></li>
   </ul>
  </div>
  <div class="footer-legal"><p>${t("© {year} {name}. Released under the {license}.",{year:String(new Date().getFullYear()),name:"Elio El Hajj",license:`<a href="https://github.com/mshelio/gym-tracker/blob/main/LICENSE" target="_blank" rel="noopener">${t("MIT License")}</a>`})}</p><a href="https://github.com/mshelio/gym-tracker" target="_blank" rel="noopener">${t("Source code")}</a></div>
 </footer>`;
}
function viewHome(){
 const active=activeWorkoutId(),day=getDay(active||nextSlot()),last=sortSessions(S.sessions)[0],week=dashboardWeek();
 const body=sortBody(S.body).filter(b=>num(b.weight)>0).at(-1);
 const thisWeekStart=dateOffset(today(),-((new Date(today()+"T12:00:00Z").getUTCDay()+6)%7));
 const weeklyCount=S.sessions.filter(x=>x.date>=thisWeekStart&&x.date<=today()).length,finished=!active&&doneToday();
 const lastTile=finished?"":last?`<button class="tile today-last" data-act="opensession" data-id="${esc(last.id)}"><span class="eyebrow">${t("Last session")}</span><strong class="tile-title">${esc(last.dayName)}</strong><span class="muted">${esc(fmtDate(last.date))}${listComma()}${isCardio(last)?cardioSummary(last):t("{n} sets",{n:last.exercises.reduce((n,e)=>n+e.sets.filter(s=>!isWarmup(s)).length,0)})}</span><span class="tile-action">${t("View session")}</span></button>`
  :`<div class="tile today-last"><span class="eyebrow">${t("Last session")}</span><p class="muted">${t("Your first completed workout will appear here.")}</p></div>`;
 const hero=todayHero(active,day),cardioInHero=hero.includes('data-sheet="cardio"');
 return `<section class="today-dashboard" aria-label="${t("Today dashboard")}">${weekOverview(week,weeklyCount)}${weekRecap()}${hero}${finished?todayMuscles(null,true):day||S.sessions.length||activeSchedule()?todayMuscles(day,!day&&!!activeSchedule()):""}
 <div class="home-metrics"><button class="tile" data-act="homebody"><span class="eyebrow">${t("Body weight")}</span><strong class="metric-value">${body?esc(body.weight)+' <small>'+esc(bodyUnitOf(body))+'</small>':'—'}</strong><span class="muted">${body?esc(fmtDate(body.date)):t("No entries yet")}</span><span class="tile-action">${t("+ Log weight")}</span></button>${lastTile}</div>${cardioInHero?"":`<div class="row-actions home-extra"><button class="btn small ghost" data-act="opensheet" data-sheet="cardio">${icon('plus')} ${t("Log cardio")}</button></div>`}${backupReminder()}</section>`;
}
const STARTER_WORKOUTS={
 full:{name:"Full body",description:"One balanced session: squat, push, pull and core",names:["Back squat","Dumbbell bench press","Seated cable row","Romanian deadlift","Cable crunch"]},
 upper:{name:"Upper body",description:"Upper/lower split: chest, back, shoulders and arms",names:["Dumbbell bench press","Lat pulldown","Seated cable row","Lateral raise","EZ-bar curl","Triceps pushdown"]},
 lower:{name:"Lower body",description:"Upper/lower split: legs, hips and core",names:["Back squat","Romanian deadlift","Leg extension","Lying leg curl","Standing calf raise","Cable crunch"]}
};
// First-run equipment choices, each shown with a lift a beginner would recognise. Bodyweight moves are always available.
const EQUIPMENT_CHOICES=[["machine","Machines","Leg press","Seats with a weight stack and a pin, like the leg press or chest press."],["cable","Cable station","Lat pulldown","A tall frame with a pulley and a handle, for pulldowns and rows."],["dumbbell","Dumbbells","Dumbbell bench press","Hand weights in pairs, from light to heavy."],["barbell","Barbell and rack","Back squat","A long bar you load with plates, and a rack that holds it."],["bar","Pull-up bar","Pull-ups","A bar overhead to hang and pull up from."]];
// "Where do you train?" fills in the list; the person can still tick or untick anything.
const WELCOME_PLACES=[["gym","A full gym",["machine","cable","dumbbell","barbell","bar"]],["home","At home with dumbbells",["dumbbell"]],["body","No equipment",[]]];
// What each goal changes: rep ranges for big lifts (c) and smaller ones (i), sets, and rest between sets.
const WELCOME_GOALS={muscle:{c:[8,12],i:[10,15],sets:3,rest:90},strength:{c:[5,8],i:[8,12],sets:3,rest:150},fitness:{c:[10,15],i:[12,15],sets:2,rest:60}};
// How a week of 2 to 5 days is split, and which days after today they fall on, so the first one is today.
const WELCOME_SPLITS={2:{seq:["fullA","fullB"],at:[0,3]},3:{seq:["fullA","fullB","fullA"],at:[0,2,4]},4:{seq:["upper","lower","upper","lower"],at:[0,1,3,4]},5:{seq:["upper","lower","upper","lower","full"],at:[0,1,2,4,5]}};
// One exercise per movement, taking the first option the gym can do; easier machines come first.
// A slot: [c for a big lift or i for a smaller one, the shortest workout in minutes that includes it, options].
// An option: [equipment needed (null for none), exercise, and for body-weight moves their own rep range].
const WORKOUT_SLOTS={
 full:[
  ["c",30,[["machine","Leg press"],["dumbbell","Goblet squat"],["barbell","Back squat"],[null,"Step-up",8,12]]],
  ["c",30,[["machine","Machine chest press"],["dumbbell","Dumbbell bench press"],["barbell","Barbell bench press"],[null,"Push-up",6,15]]],
  ["c",30,[["cable","Seated cable row"],["machine","Machine row"],["dumbbell","Single-arm dumbbell row"],["barbell","Barbell row"],[null,"Inverted row",6,12]]],
  ["c",45,[["cable","Lat pulldown"],["machine","Assisted pull-up machine"],["bar","Pull-ups",4,8]]],
  ["i",30,[["machine","Seated leg curl"],["dumbbell","Dumbbell Romanian deadlift"],["barbell","Romanian deadlift"],[null,"Glute bridge",12,20]]],
  ["i",45,[["cable","Cable crunch"],[null,"Crunch",12,20]]],
  ["c",60,[["machine","Machine shoulder press"],["dumbbell","Seated dumbbell shoulder press"],["barbell","Standing overhead press"]]]],
 upper:[
  ["c",30,[["machine","Machine chest press"],["dumbbell","Dumbbell bench press"],["barbell","Barbell bench press"],[null,"Push-up",6,15]]],
  ["c",30,[["cable","Seated cable row"],["machine","Machine row"],["dumbbell","Single-arm dumbbell row"],["barbell","Barbell row"],[null,"Inverted row",6,12]]],
  ["c",30,[["cable","Lat pulldown"],["machine","Assisted pull-up machine"],["bar","Pull-ups",4,8]]],
  ["c",45,[["machine","Machine shoulder press"],["dumbbell","Seated dumbbell shoulder press"],["barbell","Standing overhead press"]]],
  ["i",45,[["dumbbell","Lateral raise"],["cable","Cable lateral raise"],["machine","Machine lateral raise"]]],
  ["i",60,[["dumbbell","Dumbbell curl"],["cable","Cable curl"],["barbell","EZ-bar curl"]]],
  ["i",60,[["cable","Triceps pushdown"],["dumbbell","Overhead triceps extension"],[null,"Bench dip",8,15]]]],
 lower:[
  ["c",30,[["machine","Leg press"],["dumbbell","Goblet squat"],["barbell","Back squat"],[null,"Step-up",8,12]]],
  ["c",30,[["dumbbell","Dumbbell Romanian deadlift"],["barbell","Romanian deadlift"],["machine","Machine hip thrust"],[null,"Glute bridge",12,20]]],
  ["i",45,[["machine","Leg extension"],["dumbbell","Bulgarian split squat"],[null,"Split squat",8,12]]],
  ["i",45,[["machine","Lying leg curl"],[null,"Glute bridge",12,20]]],
  ["i",60,[["machine","Standing calf raise"],[null,"Single-leg calf raise",10,15]]],
  ["i",60,[["cable","Cable crunch"],["bar","Hanging knee raise",8,15],[null,"Crunch",12,20]]]]
};
const WORKOUT_NAMES={full:"Full body",fullA:"Full body A",fullB:"Full body B",upper:"Upper body",lower:"Lower body"};
// The equipment to plan for: nothing ticked means a standard gym, unless they said they have no equipment.
function welcomeEquipment(choice=welcomeChoice){return choice.place!=="body"&&!choice.equip.size?new Set(WELCOME_PLACES[0][2]):choice.equip;}
// One workout of a kind, from the gym's equipment, the goal's rep ranges and the time they have.
// Level: experienced lifters get free weights first and an extra set on big lifts. Focus areas add an
// exercise each. An exercise that loads an area they go easy on is passed over for the next option.
// The B version of a full-body day takes each movement's second usable option, so the two days differ.
function tailoredWorkout(kind,equip,goal="muscle",minutes=45,{level=1,focus=[],avoid=[]}={}){
 const base=kind.replace(/[AB]$/,""),variant=kind.endsWith("B")?1:0;
 const g=WELCOME_GOALS[goal]||WELCOME_GOALS.muscle,names=[],reps={},setsBy={};
 const usable=([need,name])=>(!need||equip.has(need))&&!names.includes(name)&&gentlerExercise(name,avoid)===name;
 const FREE=["barbell","dumbbell"];
 for(const [size,from,options] of WORKOUT_SLOTS[base]){
  if(from>minutes)continue;
  const order=level>=3&&size==="c"?[...options].sort((a,b)=>(FREE.includes(b[0])?1:0)-(FREE.includes(a[0])?1:0)):options;
  const fits=order.filter(usable),o=fits[variant]||fits[0];if(!o)continue;
  names.push(o[1]);reps[o[1]]=o[2]!=null?[o[2],o[3]]:g[size];setsBy[o[1]]=g.sets+(level>=3&&size==="c"?1:0);
 }
 for(const area of focus){
  const f=FOCUS_AREAS[area];if(!f||!f.kinds.includes(base))continue;
  for(const slot of f.slots){const o=slot.find(usable);if(!o)continue;names.push(o[1]);reps[o[1]]=g.i;setsBy[o[1]]=g.sets;}
 }
 return {key:kind,name:WORKOUT_NAMES[kind],names,reps,sets:g.sets,setsBy};
}
// Kept for callers that tailor only the full-body workout to a gym's equipment.
function tailoredFirstWorkout(equip){return equip&&equip.size?tailoredWorkout("full",equip):null;}
// The whole first plan: its workouts, the days they fall on counted from today, and the rest between sets.
function tailoredPlan(choice=welcomeChoice){
 const days=WELCOME_SPLITS[choice.days]?choice.days:3,split=WELCOME_SPLITS[days],equip=welcomeEquipment(choice);
 const workouts=[...new Set(split.seq)].map(k=>tailoredWorkout(k,equip,choice.goal,choice.minutes,{level:choice.level||1,focus:[...(choice.focus||[])],avoid:[...(choice.avoid||[])]}));
 return {days,workouts,seq:split.seq,at:split.at,rest:(WELCOME_GOALS[choice.goal]||WELCOME_GOALS.muscle).rest,
  title:days<4?t("Full body, {n} days a week",{n:days}):t("Upper and lower, {n} days a week",{n:days})};
}
// Saves a starter as a workout of its own, once. Returns it, or null after telling the user why not.
async function saveStarter(key,name,tailored){
 const preset=tailored||STARTER_WORKOUTS[key];if(!preset)return null;
 const same=(a,b)=>String(a||"").toLowerCase()===String(b||"").toLowerCase(),existing=S.custom.find(c=>same(c.name,preset.name)||(name&&same(c.name,name)));if(existing)return existing;
 const definitions=allDays().flatMap(d=>d.ex),ex=preset.names.map(n=>tailored?{n,lo:tailored.reps[n][0],hi:tailored.reps[n][1],...(resolveExerciseIdentity(n)?{exerciseId:resolveExerciseIdentity(n)}:{})}:definitions.find(e=>e.n===n));
 if(ex.some(e=>!e)){toast(t("Some starter exercises are unavailable in this program. Create your own workout instead."));return null;}
 const saved={id:uid("c"),name:name||t(preset.name),type:"other",unit:(S.defaultUnit||DEFAULT_UNIT)==="kg"?"kg":"lb",ex:ex.map(e=>({n:e.n,s:tailored?.setsBy?.[e.n]||tailored?.sets||3,lo:e.lo,hi:e.hi,alt:[],...(e.exerciseId?{exerciseId:e.exerciseId}:{})}))};
 try{await putCustom([...S.custom,saved]);}catch{toast(t("Couldn't save. Try again."));return null;}
 return saved;
}
function starterChoices(){
 const describe=(id,p)=>id==="full"?t("One balanced session: squat, push, pull and core"):id==="upper"?t("Upper/lower split: chest, back, shoulders and arms"):id==="lower"?t("Upper/lower split: legs, hips and core"):p.description;return `<section class="starter-choices" aria-label="${t("Starter workout choices")}"><h2 class="eyebrow">${t("Add from starters")}</h2><div class="chip-row">${Object.entries(STARTER_WORKOUTS).map(([id,p])=>`<button class="chip-btn" data-act="reviewstarter" data-preset="${id}" title="${esc(describe(id,p))}">${icon('plus')} ${esc(t(p.name))}</button>`).join("")}</div><p class="muted">${t("Starters open in the editor so you can review them before saving. Put saved workouts in order on the Schedule tab.")}</p></section>`;
}
function viewLibrary(){
 if(S.editing)return viewEditor();
 if(templateId&&getDay(templateId)){
  const day=getDay(templateId);
  return `<button class="btn small ghost back-btn" data-act="closetemplate">${icon('back')} ${t("Workouts")}</button><section class="section template-detail type-${colourOf(day)}"><div class="hero-row"><h2 class="display-title">${esc(day.name)}</h2></div>${colourPicker(colourOf(day),`data-colourfor="${esc(day.id)}"`,"tpl-colour")}<p class="muted">${t("{exercises} exercises, {sets} sets.",{exercises:day.ex.length,sets:day.ex.reduce((n,e)=>n+e.s,0)})} ${BASE_DAY[day.id]?t("A built-in workout: editing saves your own copy, and this one stays as it is."):""}</p><ol class="template-exercises">${day.ex.map(e=>`<li class="exercise-photo-row">${exerciseThumbnail(e.n)}<div><strong>${exName(e.n)}</strong><span class="template-ex-meta"><span class="muted">${t("{n} sets of {lo}–{hi} reps",{n:e.s,lo:e.lo,hi:e.hi})}</span>${exerciseVideoLink(e.n,false,true)}</span></div></li>`).join("")}</ol><div class="row-actions two"><button class="btn primary" data-act="starttemplate" data-id="${esc(day.id)}">${t("Start workout")}</button><button class="btn" data-act="${BASE_DAY[day.id]?'copytemplate':'editday'}" data-id="${esc(day.id)}">${t("Edit workout")}</button></div></section>`;
 }
 // The workouts the active schedule uses come first, so the ones in play are not lost among the rest.
 const inPlan=new Set((activeSchedule()?.days||[]).filter(id=>typeof id==="string"&&getDay(id))),all=allDays(),mine=all.filter(d=>inPlan.has(d.id)),rest=all.filter(d=>!inPlan.has(d.id));
 const grid=list=>`<div class="template-grid template-list">${list.map(card).join("")}</div>`;
 const grids=mine.length&&rest.length?`<h3 class="template-group">${t("In your plan")}</h3>${grid(mine)}<h3 class="template-group">${t("Other workouts")}</h3>${grid(rest)}`:grid(all);
 return `<section aria-label="${t("Workout templates")}"><div class="section-heading"><h2>${t("Your workouts")}</h2><button class="btn small accent" data-act="newworkout">${icon('plus')} ${t("New workout")}</button></div>${grids}</section>${starterChoices()}`;
 function card(day){
  const sets=day.ex.reduce((n,e)=>n+e.s,0),last=S.sessions.find(x=>x.dayId===day.id);
  return `<button class="template-card type-${colourOf(day)}" data-act="opentemplate" data-id="${esc(day.id)}"><span class="stripe" aria-hidden="true"></span><span class="template-main"><strong>${esc(day.name)}</strong><span class="muted">${t("{exercises} exercises, about {minutes} min",{exercises:day.ex.length,minutes:Math.max(5,Math.round(sets*2.5/5)*5)})}</span></span><span class="template-last">${last?t("Last done {date}",{date:esc(fmtDate(last.date))}):t("Not done yet")}</span>${icon('next')}</button>`;}
}
// Every row shows what the app actually counts: the built-in values, or the user's own edit of them.
const resolvedExercise=name=>{const m=resolveExerciseMetadata(name);return {primaryMuscle:m?.primaryMuscle||null,secondaryMuscles:m?.secondaryMuscles||[],equipment:m?.equipment||'other',focus:m?.focus||[],edited:!!m?.edited};};
// The open part of a row in Plan › Exercises. Built when the row opens: with 900-odd exercises,
// building every row's muscles and photos up front would make the list slow to draw.
function exerciseRowBody(name){
 const e={name,...resolvedExercise(name)};
 const muscles=[e.primaryMuscle,...e.secondaryMuscles].filter(Boolean);
 const targets=muscles.length?`<span class="exercise-target-primary">${t("Primary: {muscle}",{muscle:esc(muscleName(e.primaryMuscle))})}</span>${e.focus?.length?`<span>${t("Emphasis: {focus}",{focus:esc(e.focus.map(headLabel).reduce((a,b)=>t("{list} and {last}",{list:a,last:b})).toLowerCase())})}</span>`:''}${e.secondaryMuscles.length?`<span>${t("Secondary: {muscles}",{muscles:esc(e.secondaryMuscles.map(muscleName).join(listComma()))})}</span>`:''}`:`<span class="muted">${t("Muscles not linked yet")}</span>`;
 const edit=`<button type="button" class="link-btn" data-act="opensheet" data-sheet="muscles" data-name="${esc(e.name)}">${muscles.length?t("Edit muscles"):t("Link muscles")}</button>${e.edited?`<span class="exercise-edited">${t("Edited by you")}</span>`:''}`;
 return `${exercisePhotoDetail(e.name,true)}<span class="exercise-targets">${targets}<span class="exercise-equipment">${t("Equipment: {equipment}",{equipment:esc(equipmentName(e.equipment||'other'))})}</span></span><button type="button" class="btn small exercise-addto" data-act="opensheet" data-sheet="addto" data-name="${esc(e.name)}">${t("Add to a workout")}</button><span class="exercise-edit">${edit}</span>`;
}
// Adding from the library goes to the end of one of the person's own workouts, with the usual 3 × 8–12.
function addToSheet(name){
 const head=sheetHead(t("Add to a workout"),exName(name));
 if(!S.custom.length)return `${head}<p class="muted">${t("Only your own workouts can change. Make one in the Workouts tab, or customize a copy of a built-in workout, then come back.")}</p><div class="sheet-actions"><button type="button" class="btn primary" data-act="closesheet">${t("Done")}</button></div>`;
 const key=String(name).toLowerCase();
 const rows=S.custom.map(w=>{const has=w.ex.some(e=>String(e.n).toLowerCase()===key);return `<button type="button" class="pick" data-act="addtoworkout" data-id="${esc(w.id)}" data-name="${esc(name)}"${has?" disabled":""}><span><strong>${esc(w.name)}</strong><small>${has?t("Already in this workout"):t("{n} exercises",{n:w.ex.length})}</small></span></button>`;}).join("");
 return `${head}<div class="stack">${rows}</div><p class="muted">${t("It goes at the end with 3 sets of 8 to 12 reps. You can change that in the workout.")}</p><div class="sheet-actions"><button type="button" class="btn ghost" data-act="closesheet">${t("Cancel")}</button></div>`;
}
// Strength covers powerlifting and olympic lifts; conditioning covers plyometrics, strongman and cardio.
const KIND_GROUP={strength:"strength",powerlifting:"strength",olympic:"strength",stretching:"stretching",plyometrics:"conditioning",strongman:"conditioning",cardio:"conditioning"};
let exerciseKind="";
function viewExercises(){
 const resolved=resolvedExercise;
 const catalog=getExerciseCatalog().map(e=>({...e,...resolved(e.name)}));
 // The person's own exercises: names in their workouts, then names added here by linking muscles.
 const own=[...allDays().flatMap(d=>d.ex.flatMap(e=>[e.n,...(e.alt||[])])),...Object.keys(S.exerciseDefaults||{}).filter(k=>k.startsWith("muscles:")).map(k=>capitalize(k.slice(8)))];
 const seen=new Set(catalog.map(e=>e.name.toLowerCase()));
 const extras=own.filter(name=>{const k=String(name||"").trim().toLowerCase();if(!k||seen.has(k)||resolveExerciseMetadata(name)?.exerciseId)return false;seen.add(k);return true;}).map(name=>({name,custom:true,...resolved(name)}));
 const entries=[...catalog,...extras].sort((a,b)=>exLabel(a.name).localeCompare(exLabel(b.name),intlLocale()));
 const row=e=>{
  const muscles=[e.primaryMuscle,...e.secondaryMuscles].filter(Boolean);
  const search=[exSearch([e.name]),...muscles.map(muscleName),e.equipment,equipmentName(e.equipment||'other')].join(' ').toLowerCase();
  // One line per exercise; the detail opens on tap so the list can be scanned.
  const brief=[e.primaryMuscle?muscleName(e.primaryMuscle):"",e.equipment&&e.equipment!=="other"?equipmentName(e.equipment).toLocaleLowerCase(intlLocale()):""].filter(Boolean).join(listComma());
  return `<li class="exercise-row" data-exercise-search-item="${esc(search)}" data-kind="${KIND_GROUP[e.kind]||"strength"}"><details><summary>${exerciseThumbnail(e.name)}<span class="exercise-row__name"><strong>${exName(e.name)}</strong>${brief?`<small>${esc(brief)}</small>`:""}</span></summary><div class="exercise-row__body" data-row-name="${esc(e.name)}"></div></details></li>`;
 };
 // Grouped by primary muscle, in head-to-toe order. The buttons filter the list in place.
 const ORDER=["chest","back","shoulders","biceps","triceps","forearms","core","glutes","quadriceps","hamstrings","adductors","calves"];
 const groups=new Map(ORDER.map(m=>[m,[]]));groups.set("none",[]);
 for(const e of entries)(groups.get(e.primaryMuscle)||groups.get("none")).push(e);
 const filled=[...groups].filter(([,list])=>list.length);
 if(exerciseGroup&&!groups.get(exerciseGroup)?.length)exerciseGroup="";
 const groupName=m=>m!=="none"?muscleName(m):t("Not linked");
 const chip=(m,label,count)=>`<button type="button" class="chip-btn" data-act="filtergroup" data-group="${esc(m)}" aria-pressed="${exerciseGroup===m}">${esc(label)} <span>${count}</span></button>`;
 const kindCount=k=>entries.filter(e=>(KIND_GROUP[e.kind]||"strength")===k).length;
 const kindChip=(k,label)=>`<button type="button" data-act="filterkind" data-kind="${k}" aria-pressed="${exerciseKind===k}">${esc(label)}</button>`;
 const kinds=`<div class="seg exercise-kind-nav" role="group" aria-label="${t("Show one type")}">${kindChip("",t("All types"))}${kindChip("strength",t("Strength"))}${kindCount("stretching")?kindChip("stretching",t("Stretching")):""}${kindCount("conditioning")?kindChip("conditioning",t("Conditioning")):""}</div>`;
 const nav=kinds+`<div class="exercise-group-nav" role="group" aria-label="${t("Show one muscle")}">${chip("",t("All"),entries.length)}${filled.map(([m,list])=>chip(m,groupName(m),list.length)).join('')}</div>`;
 const sections=filled.map(([m,list])=>`<section class="exercise-group" data-exercise-group="${esc(m)}" aria-labelledby="exercise-group-title-${esc(m)}"><h3 id="exercise-group-title-${esc(m)}">${esc(groupName(m))} <span class="muted">${list.length}</span></h3><ul>${list.map(row).join('')}</ul></section>`).join('');
 return `${exerciseSearchBox(true)}<p class="muted exercise-library-intro">${t("{n} exercises, grouped by the muscle they train most.",{n:entries.length})}</p><section class="section exercise-library" aria-label="${t("Exercise encyclopedia")}">${nav}${sections}</section>`;
}
/* ---------- training blocks ---------- */
// A block is a few weeks of building, then a lighter week; it repeats until ended. It is saved with the
// rest of the data and goes into backups (an optional trainingBlock setting).
const BLOCK_LENGTHS=[4,5,6];
const mondayOf=date=>dateOffset(date,-((new Date(date+"T12:00:00Z").getUTCDay()+6)%7));
function cleanBlock(b){return b&&typeof b==="object"&&validDataDate(b.start)&&BLOCK_LENGTHS.includes(b.weeks)?{start:b.start,weeks:b.weeks}:undefined;}
const readBlock=()=>cleanBlock(S.trainingBlock)||null;
function writeBlock(b){const prior=S.trainingBlock;S.trainingBlock=b?cleanBlock(b):undefined;writeLocal().then(ok=>{if(!ok){S.trainingBlock=prior;render();toast(t("Couldn't save. Try again."));}});}
// An earlier version kept the block and the volume target on this device only; they move into saved data once.
function adoptDevicePlanning(){
 let moved=false;
 try{
  const block=cleanBlock(JSON.parse(localStorage.getItem("gt-block")||"null"));if(block&&!S.trainingBlock){S.trainingBlock=block;moved=true;}
  const target=cleanVolumeTarget(localStorage.getItem("gt-volume-target"));if(target&&!S.volumeTarget){S.volumeTarget=target;moved=true;}
  localStorage.removeItem("gt-block");localStorage.removeItem("gt-volume-target");
 }catch{}
 return moved;
}
// Where this week sits in the block: week 1 to n, the lighter week last, and the date the next block starts.
function blockNow(date=today()){
 const b=readBlock();if(!b)return null;
 const idx=Math.floor((Date.parse(mondayOf(date)+"T12:00:00Z")-Date.parse(b.start+"T12:00:00Z"))/604800000);if(idx<0)return null;
 const week=idx%b.weeks+1,round=Math.floor(idx/b.weeks)+1;
 return {...b,week,round,lighter:week===b.weeks,lighterStarts:dateOffset(mondayOf(date),(b.weeks-week)*7),nextStarts:dateOffset(mondayOf(date),(b.weeks-week+1)*7)};
}
const lighterWeek=()=>!!blockNow()?.lighter;
function blockCard(){
 const now=blockNow();
 if(!now)return `<section class="section block-card" aria-labelledby="block-heading"><h2 id="block-heading">${t("Training block")}</h2><p class="muted">${t("Build for a few weeks, then take a lighter week to recover. Progress tends to keep coming when the hard weeks have an end.")}</p><p class="block-start-label">${t("Start this week, with the last week lighter:")}</p><div class="row-actions block-lengths">${BLOCK_LENGTHS.map(n=>`<button type="button" class="btn" data-act="blockstart" data-weeks="${n}">${t("{n} weeks",{n})}</button>`).join("")}</div></section>`;
 const pills=Array.from({length:now.weeks},(_,k)=>{const w=k+1,last=w===now.weeks;return `<li class="block-week${w===now.week?" is-now":""}${w<now.week?" is-done":""}${last?" is-lighter":""}" ${w===now.week?'aria-current="step"':""}><span>${last?t("Lighter"):w}</span></li>`;}).join("");
 const detail=now.lighter?t("Use about 90% of your usual weights and keep the reps. The next block starts {date}.",{date:esc(fmtDate(now.nextStarts))}):t("Add a little weight or a rep when you reach the top of the range. The lighter week starts {date}.",{date:esc(fmtDate(now.lighterStarts))});
 return `<section class="section block-card is-on" aria-labelledby="block-heading"><div class="block-head"><h2 id="block-heading">${now.lighter?t("Lighter week"):t("Week {week} of {weeks}",{week:now.week,weeks:now.weeks})}</h2>${now.round>1?`<span class="muted">${t("Block {n}",{n:now.round})}</span>`:""}</div>
 <ol class="block-weeks" aria-label="${t("Weeks in this block")}">${pills}</ol><p>${detail}</p><p class="muted">${t("Blocks repeat until you end them.")}</p>
 <div class="row-actions">${now.lighter?"":`<button type="button" class="btn small" data-act="blocklighter">${t("Take the lighter week now")}</button>`}<button type="button" class="btn small ghost" data-act="blockend">${t("End block")}</button></div></section>`;
}
function viewPlan(){
 if(planLibraryOpen)return viewPlanLibrary();
 if(S.scheduleEditing)return viewScheduleEditor();
 if(S.manageSchedules)return viewScheduleManager();
 const s=activeSchedule();
 if(!s)return `<section class="section plan-overview is-empty" aria-label="${t("Schedule overview")}"><p class="eyebrow">${t("No active schedule")}</p><h2 class="display-title">${t("Train your way")}</h2><p class="muted">${t("A plan puts your workouts in order, so Today always shows what comes next. You can also train without one and pick a workout each day.")}</p><button class="btn primary" data-act="openplans">${t("Choose a ready-made plan")}</button><button class="btn" data-act="manageschedules">${t("Make your own plan")}</button><button type="button" class="btn ghost" data-destination="library">${t("Browse workouts")}</button></section>${blockCard()}`;
 const idx=scheduleIndex(s);
 const steps=s.days.map((id,i)=>{
  const w=id?getDay(id):null,state=i===idx?"current":s.mode==="cycle"&&i<idx?"done":"";
  return `<li class="plan-step ${state} type-${id?colourOf(w):'rest'}" ${i===idx?'aria-current="step"':''}><button type="button" class="plan-step__open" data-act="editschedule" data-id="${esc(s.id)}"><span class="plan-step__num">${s.mode==="weekly"?weekdayName(i,"short"):i+1}</span><span class="dot" aria-hidden="true"></span><span class="plan-step__name">${esc(id?w?.name||t("Missing workout"):t("Rest"))}</span>${i===idx?`<span class="eyebrow accent">${s.mode==="weekly"?t("Today"):t("Next")}</span>`:state==="done"?icon('check'):""}<span class="plan-step__go" aria-hidden="true">${icon('next')}</span></button></li>`;
 }).join("");
 return `<section class="section plan-overview" aria-label="${t("Active schedule")}"><div class="plan-overview-head"><div><h2 class="display-title">${esc(s.name)}</h2><p class="muted">${s.mode==="weekly"?t("Weekly plan that follows your calendar"):t("Repeating sequence of {n} steps, not tied to weekdays",{n:s.days.length})}</p></div></div><ol class="plan-steps">${steps}</ol>
 ${nextSlot()==null?`<p class="notice">${s.mode==="weekly"?t("Today is a rest day."):t("Rest is next in your sequence.")} ${t("You can still log any workout from Today.")}</p>`:""}
 <div class="row-actions two">${s.mode==="cycle"?`<button class="btn ghost" data-act="skipscheduled">${nextSlot()==null?t("Mark rest complete"):t("Skip {name}",{name:esc(getDay(nextSlot())?.name||t("step"))})}</button>`:""}<button class="btn" data-act="editschedule" data-id="${esc(s.id)}">${s.mode==="weekly"?t("Edit week"):t("Edit sequence")}</button></div><div class="plan-links"><button type="button" class="link-btn plan-manage" data-act="manageschedules">${t("Your plans")}</button><button type="button" class="link-btn" data-act="openplans">${t("Ready-made plans")}</button></div></section>${blockCard()}`;
}
const FOCUS_LABEL={chest:"Chest",back:"Back",shoulders:"Shoulders",arms:"Arms",legs:"Legs",glutes:"Glutes",core:"Core"};
// Settings › You: setup's answers. Kept on this device; ready-made plans and new setups use them.
function profileSettings(){
 const p=readProfile(),focus=p.focus||[],avoid=p.avoid||[];
 const chips=(field,keys,labels,on,max)=>keys.map(k=>`<button type="button" class="chip-btn" data-act="profiletoggle" data-field="${field}" data-value="${k}" aria-label="${field==="focus"?t("Focus on {area}",{area:t(labels[k])}):t("Go easy on {area}",{area:t(labels[k])})}" aria-pressed="${on.includes(k)}" ${max&&!on.includes(k)&&on.length>=max?"disabled":""}>${t(labels[k])}</button>`).join("");
 return `<section class="section settings-profile" aria-labelledby="profile-heading"><h2 class="eyebrow" id="profile-heading">${t("You")}</h2>
 <label class="setting-row"><span>${t("First name")}</span><input type="text" maxlength="40" autocomplete="given-name" data-profile-field="name" data-key="profile-name" value="${esc(p.name||"")}"></label>
 ${[["level",t("Experience"),[1,2,3].map(v=>[v,t(LEVEL_LABEL[v])])],
   ["goal",t("Goal"),[["muscle",t("Build muscle")],["strength",t("Get stronger")],["fitness",t("Get fit and stay healthy")]]],
   ["place",t("Where you train"),Object.entries(PLACE_LABEL).map(([v,l])=>[v,t(l)])],
   ["days",t("Days a week"),[2,3,4,5,6].map(n=>[n,String(n)])],
   ["minutes",t("Time per workout"),[30,45,60,75].map(n=>[n,t("{n} min",{n})])]]
  .map(([f,label,opts])=>`<label class="setting-row"><span>${label}</span><select data-profile-field="${f}" aria-label="${label}"><option value="" ${p[f]?"":"selected"}>${t("Not set")}</option>${opts.map(([v,l])=>`<option value="${v}" ${p[f]===v?"selected":""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}
 <p class="welcome-label" id="profile-focus">${t("Focus on, up to two")}</p><div class="chip-row" role="group" aria-labelledby="profile-focus">${chips("focus",Object.keys(FOCUS_LABEL),FOCUS_LABEL,focus,2)}</div>
 <p class="welcome-label" id="profile-avoid">${t("Go easy on")}</p><div class="chip-row" role="group" aria-labelledby="profile-avoid">${chips("avoid",AVOID_AREAS,AVOID_LABEL,avoid)}</div>
 <p class="muted">${t("These stay on this device and are not in backups. Ready-made plans use them to suggest a plan and swap exercises.")}</p>
 <button type="button" class="btn" data-act="openplans">${t("Ready-made plans")}</button></section>`;
}
function viewSettings(){
 const theme=document.documentElement?.dataset?.themePreference||"system";
 return `<section class="section settings-form" aria-label="${t("Training settings")}"><h2 class="eyebrow">${t("Preferences")}</h2><label class="setting-row"><span>${t("Appearance")}</span><select id="theme-preference" aria-label="${t("Color theme")}">${['system','light','dark'].map(th=>`<option value="${th}" ${theme===th?'selected':''}>${th==='system'?t("Auto"):th==='light'?t("Light"):t("Dark")}</option>`).join('')}</select></label><label class="setting-row"><span>${t("Language")}</span><select id="language-preference" data-key="language-preference" aria-label="${t("Language")}">${[['auto',t("Auto")],['en','English'],['fr','Français'],['ar','العربية']].map(([v,label])=>`<option value="${v}" ${languagePreference()===v?'selected':''} ${v==='auto'?'':`lang="${v}"`}>${label}</option>`).join('')}</select></label><label class="setting-row"><span>${t("Units")}</span><select data-setting="unit">${[['kg',t("Metric")],['lb',t("Imperial")]].map(([u,label])=>`<option value="${u}" ${(S.defaultUnit||DEFAULT_UNIT)===u?'selected':''}>${label}</option>`).join('')}</select></label><p class="muted setting-help">${t("Metric uses kilograms and meters, imperial pounds and yards. It applies to new workouts and new distance exercises; sets you've already logged keep their units.")}</p><label class="setting-row"><span>${t("Rest between sets")}</span><select data-setting="rest">${[...new Set([30,60,90,120,180,240,300,S.globalRestSeconds])].sort((a,b)=>a-b).map(n=>`<option value="${n}" ${S.globalRestSeconds===n?'selected':''}>${restLabel(n)}</option>`).join('')}</select></label><label class="setting-row check-setting"><span>${t("Show progression suggestions")}</span><input type="checkbox" data-act="progressiontoggle" ${S.progressionEnabled===false?'':'checked'}></label></section>
 ${profileSettings()}
 <section class="section settings-data"><h2 class="eyebrow">${t("Your data")}</h2><p class="muted data-summary">${listWords([t("{n} sessions",{n:S.sessions.length}),t("{n} saved workouts",{n:allDays().length}),t("{n} body entries",{n:S.body.length})])}. ${backupLine()}</p><button class="btn" data-destination="data">${icon('download')} ${esc(t("Data and backups"))}</button></section>
 ${reminderSettings()}
 <section class="section settings-updates" aria-labelledby="updates-heading"><h2 class="eyebrow" id="updates-heading">${t("App updates")}</h2><p class="muted">${t("The app updates itself when it can. Check now to get the newest version straight away. Your workouts and drafts stay on this device.")}</p><div class="row-actions"><button type="button" class="btn" data-check-updates>${icon('download')} ${t("Check for updates")}</button></div><p class="update-status muted" data-update-status role="status" aria-live="polite"></p><p class="muted small" data-app-version></p></section>
 <section class="section settings-help" aria-labelledby="help-heading"><h2 class="eyebrow" id="help-heading">${t("Help")}</h2><p class="muted">${t("See where everything is in five short steps, or read the full guide.")}</p><div class="row-actions"><button type="button" class="btn" data-act="tourstart">${tallyMark(5)} ${t("Take the tour")}</button><a class="btn ghost" href="https://github.com/mshelio/gym-tracker/wiki" target="_blank" rel="noopener">${t("User guide")}</a></div></section>`;
}
function sessionOverview(session,compare=false){
 return `<ul class="session-review-list">${session.exercises.map(e=>{const delta=compare?sinceLastTime(session,e):"";return `<li><strong>${exName(e.name)}</strong><span>${e.sets.map(x=>`<span class="set-pair">${x.w} × ${x.r}</span>`).join(listComma())} ${esc(unitWord(e.unit))}</span>${delta?`<small class="since-last">${delta}</small>`:""}</li>`;}).join('')}</ul>`;
}
function scheduleAdvanceHint(dayId){
 const s=activeSchedule();
 if(!s||s.mode!=="cycle"||nextSlot()!==dayId)return "";
 const next=s.days[(s.cursor+1)%s.days.length];
 return t("Saving moves {schedule} on to {next}.",{schedule:esc(s.name),next:esc(next?getDay(next)?.name||t("the next step"):t("a rest day"))});
}
function viewSessionReview(){
 if(!sessionReview)return viewLog();
 const count=sessionReview.exercises.reduce((n,e)=>n+e.sets.length,0),draft=getDraft(S.dayId),total=[...draft.ex,...draft.extra].reduce((n,e)=>n+e.sets.length,0);
 const pending=sessionReview.pending||0,empty=[...draft.ex,...draft.extra].reduce((n,e)=>n+e.sets.filter(s=>!(num(s.r)>0)).length,0);
 const unticked=total-count-empty-(sessionReview.includeUnticked?0:pending),plural=n=>n===1?"":"s";
 const leftOut=[empty>0?t("{n} empty sets",{n:empty}):"",unticked>0?t("{n} unticked sets",{n:unticked}):""].filter(Boolean);
 const units=[...new Set(sessionReview.exercises.map(e=>e.unit))];
 const volume=units.length===1?Math.round(sessionReview.exercises.reduce((n,e)=>measureOf(e)!=="reps"||isAssisted(e.name)?n:n+e.sets.reduce((m,x)=>m+x.w*x.r,0),0)):null;
 return `<section class="session-review" aria-labelledby="review-heading"><button class="link-btn back-btn" data-act="backtosession">${icon('back')} ${t("Keep training")}</button><h1 id="review-heading" class="eyebrow-heading">${t("Review session")}</h1><p class="muted">${t("Clock paused at {time}",{time:timerLabel(timerTools.workoutElapsed(draft.workoutTimer))})}</p><h2 class="display-title">${esc(sessionReview.dayName)}</h2>
 <p class="stats review-sentence"><span class="stat"><b>${count}</b> ${t("sets logged",{n:count})}</span> ${t("across")} <span class="stat"><b>${sessionReview.exercises.length}</b> ${t("exercises",{n:sessionReview.exercises.length})}</span>${volume!=null?`, <span class="stat"><b>${volume.toLocaleString(intlLocale())}</b> ${t("{unit} moved",{unit:esc(units[0])})}</span>`:''}.</p>
 ${pending>0&&sessionReview.forcedInclude?`<p class="notice" id="review-pending" role="status">${icon('info')} ${t("You didn't tick any sets, so every set with reps will be saved. To save only some, go back and tick them.")}</p>`:pending>0?`<p class="notice" id="review-pending" role="status">${icon('info')} ${t("{n} sets have reps but aren't ticked.",{n:pending})}</p><label class="toggle-row"><span>${t("Include them")}</span><input type="checkbox" id="review-include-unticked" data-act="reviewinclude" aria-describedby="review-pending" ${sessionReview.includeUnticked?"checked":""}></label>`:''}
  ${sessionReview.exercises.filter(e=>measureOf(e)==="reps"&&e.sets.some(x=>num(x.w)>0)&&e.sets.some(x=>!(num(x.w)>0))).map(e=>`<p class="notice warn" role="status">${icon('info')} ${t("{name} has a set at 0 {unit}. Go back to fix it, or save it as it is.",{name:exName(e.name),unit:esc(e.unit)})}</p>`).join("")}
  ${leftOut.length?`<p class="notice warn" role="status">${icon('info')} ${t("{items} will be left out.",{items:listWords(leftOut)})}</p>`:''}${sessionOverview(sessionReview)}
 <div class="review-fields"><label class="field-label session-date">${t("Workout date")}<input type="date" id="review-workout-date" value="${esc(sessionReview.date)}"></label>${sessionReview.date!==today()?`<p class="muted">${t("This draft is dated earlier or later than today. Check the date before saving.")}</p>`:''}${sessionReview.date!==today()?`<button class="btn small ghost" data-act="reviewtoday">${t("Use today ({date})",{date:esc(fmtDate(today()))})}</button>`:""}<label class="field-label">${t("Notes")}<textarea id="review-notes" rows="2" placeholder="${t("Energy, sleep, a new best…")}">${esc(draft.notes||'')}</textarea></label></div>
 <p id="session-validation" class="notice warn" role="alert" hidden></p><div class="bottom-actions">${scheduleAdvanceHint(S.dayId)&&sessionReview.partial?`<label class="toggle-row"><span>${t("Count {name} as done and move the plan on",{name:esc(sessionReview.dayName)})}<small>${t("Leave this off to keep {name} next, since most of it is still to do.",{name:esc(sessionReview.dayName)})}</small></span><input type="checkbox" data-act="reviewcount" ${sessionReview.keepNext?"":"checked"}></label>`:""}<button class="btn primary" data-act="save">${t("Save session")}</button>${scheduleAdvanceHint(S.dayId)&&!(sessionReview.partial&&sessionReview.keepNext)?`<p class="muted">${scheduleAdvanceHint(S.dayId)}</p>`:""}</div></section>`;
}
// newRecords() stores English labels; show them in the interface language.
const recordLabel=label=>label==="heaviest"?t("heaviest"):label==="est. 1RM"?t("estimated 1RM"):label;
// What changed on each lift since the last time it was logged, from the heaviest working set.
function sinceLastTime(session,e){
 if(measureOf(e)!=="reps"||isAssisted(e.name))return "";
 const target=resolveExerciseIdentity(e.name,e.exerciseId),same=x=>x.name===e.name||(target&&resolveExerciseIdentity(x.name,x.exerciseId)===target);
 const top=(sets,from)=>sets.filter(x=>(x.type||"working")==="working"&&num(x.r)>0).map(x=>({w:conv(num(x.w)||0,from,e.unit),r:num(x.r)})).sort((a,b)=>b.w-a.w||b.r-a.r)[0];
 const vol=(sets,from)=>sets.filter(x=>(x.type||"working")==="working").reduce((n,x)=>n+conv(num(x.w)||0,from,e.unit)*num(x.r),0);
  const now=top(e.sets,e.unit);if(!now)return "";
 for(const p of S.sessions){if(p.id===session.id||(p.date||"")>(session.date||""))continue;const x=(p.exercises||[]).find(same);if(!x)continue;
  const was=top(x.sets||[],x.unit||p.unit||e.unit);if(!was)continue;
  const dw=Math.round((now.w-was.w)*100)/100,v={weight:tidy(Math.abs(dw),e.unit),unit:esc(e.unit),reps:now.r-was.r};
  const main=dw>0.01?t("+{weight} {unit} on your top set",v):dw<-0.01?(was.w>0&&now.w/was.w>=.85&&now.w/was.w<=.95?t("Lighter day, about 90% of last time"):t("Top set {weight} {unit} lighter than last time",v)):now.r>was.r?t("+{n} reps on your top set",{n:now.r-was.r}):now.r===was.r?t("Top set matched last time"):t("{n} fewer reps on your top set",{n:was.r-now.r});
   const more=vol(e.sets,e.unit)>vol(x.sets||[],x.unit||p.unit||e.unit)*1.005;
   return more&&!(dw>0.01||now.r>was.r)?main+listComma()+t("more total volume"):main;}
 return t("First time logged");
}
function sessionVolume(session){
 const units=[...new Set(session.exercises.map(e=>e.unit))];
 return units.length===1?{volume:Math.round(session.exercises.reduce((n,e)=>measureOf(e)!=="reps"||isAssisted(e.name)?n:n+e.sets.reduce((m,x)=>isWarmup(x)?m:m+num(x.w)*num(x.r),0),0)),unit:units[0]}:null;
}
function viewSessionSummary(){
 if(!savedSummary)return viewHome();
 const meta=savedSummaryMeta||{},sets=savedSummary.exercises.reduce((n,e)=>n+e.sets.filter(s=>!isWarmup(s)).length,0),planned=Math.max(sets,meta.planned||sets),whole=sets>=planned,loaded=whole?3:Math.max(1,Math.min(2,Math.round(3*sets/planned)));
 // The celebration is kept for something worth it: a new best, the first workout, the 10th and every 25th.
 const records=meta.records||[],count=meta.count||0,milestone=count===1||count===10||(count>0&&count%25===0);
 const lead=records.length===1?t("New best on {name}",{name:exName(records[0].name)}):records.length>1?t("{n} new personal records",{n:records.length}):count===1?t("Your first workout in the log."):milestone?t("That's {n} workouts logged.",{n:count}):"";
 return `<section class="session-summary ${lead?"is-big":"is-quiet"}" aria-labelledby="summary-heading"><span class="summary-burst">${barbell("summary-barbell",loaded)}</span><p class="eyebrow">${t("{name}, {date}, saved",{name:esc(savedSummary.dayName),date:esc(fmtDate(savedSummary.date))})}</p><h1 id="summary-heading" class="display-title">${whole?t("Workout complete"):t("Workout saved")}</h1>${whole?"":`<p class="muted">${t("{done} of {planned} planned sets done.",{done:sets,planned})}</p>`}${lead?`<p class="summary-lead">${lead}</p>`:""}
 ${records.length?`<section class="section pr-list" aria-label="${t("New personal records")}">${records.map(r=>`<div class="pr-row"><span><span class="tag tag-pr">${t("PR")}</span> ${exName(r.name)}</span><span><b>${r.value} ${esc(unitWord(r.unit))}</b> <small class="muted">${r.previous!=null?t("{label}, was {previous}",{label:esc(recordLabel(r.label)),previous:r.previous}):esc(recordLabel(r.label))}</small></span></div>`).join('')}</section>`:''}
 <p class="summary-stats summary-sentence"><b>${sets}</b> ${t("sets logged",{n:sets})} ${t("across")} <b>${savedSummary.exercises.length}</b> ${t("exercises",{n:savedSummary.exercises.length})}${meta.elapsed?` ${t("in {time}",{time:`<b>${timerLabel(meta.elapsed)}</b>`})}`:""}${sessionVolume(savedSummary)?.volume>0?`, <b>${fmtNum(sessionVolume(savedSummary).volume)}</b> ${t("{unit} moved",{unit:esc(unitWord(sessionVolume(savedSummary).unit))})}`:""}.</p>
 ${sessionOverview(savedSummary,true)}${meta.next?`<p class="muted next-up">${icon('calendar')} ${t("Up next in {schedule}: <b>{label}</b>",{schedule:esc(meta.next.schedule),label:esc(meta.next.label)})}</p>`:''}
 <div class="bottom-actions two"><button class="btn" data-destination="history">${t("History")}</button><button class="btn primary" data-destination="home">${t("Back to Today")}</button></div></section>`;
}
/* ---------- render ---------- */
const TAB_FOR={log:"home",review:"home",summary:"home",history:"progress",lifts:"progress",body:"progress",calendar:"progress",data:"more",library:"plan",exercises:"plan"};
const TITLES=tab=>({home:t("Today"),plan:t("Plan"),library:t("Plan"),exercises:t("Plan"),history:t("Progress"),calendar:t("Progress"),progress:t("Progress"),lifts:t("Progress"),body:t("Progress"),more:t("Settings"),data:t("Data and backups")})[tab];
function subnav(label,items){
 return `<nav class="subnav" aria-label="${label}">${items.map(([dest,text])=>`<button data-destination="${dest}" ${S.tab===dest||(dest==="history"&&S.tab==="calendar")?'aria-current="page"':''}>${text}</button>`).join("")}</nav>`;
}
function viewFor(tab){
 const planNav=subnav(t("Plan views"),[["plan",t("Schedule")],["library",t("Workouts")],["exercises",t("Exercises")]]);
 const progressNav=subnav(t("Progress views"),[["progress",t("Overview")],["lifts",t("Lifts")],["history",t("History")],["body",t("Body")]]);
 switch(tab){
  case "home":return viewHome();
  case "log":return viewLog();
  case "review":return viewSessionReview();
  case "summary":return viewSessionSummary();
  case "plan":return planNav+viewPlan();
  case "library":return planNav+viewLibrary();
  case "exercises":return planNav+viewExercises();
  case "progress":return progressNav+viewProgress();
  case "lifts":return progressNav+viewLifts();
  case "history":case "calendar":return progressNav+viewHistory();
  case "body":return progressNav+viewBody();
  case "more":return viewSettings();
  default:return `<nav class="subnav" aria-label="${t("Settings views")}"><button data-destination="more">${icon('back')} ${t("Settings")}</button></nav>${viewData()}`;
 }
}
// Muscles the user linked to their own exercises live in preferences under "muscles:<name>" keys.
const muscleLinkKey=name=>"muscles:"+String(name||"").trim().toLowerCase().replace(/[‘’]/g,"'").replace(/\s+/g," ");
const syncMuscleLinks=()=>setUserExerciseMuscles(Object.entries(S.exerciseDefaults||{}).filter(([key])=>key.startsWith("muscles:")).map(([key,link])=>[key.slice(8),link]));
// index.html ships English; the shell around #app is relabelled for the chosen language.
function translateShell(){
  const labels={home:t("Today"),plan:t("Plan"),progress:t("Progress")};
  document.querySelectorAll("nav.tabs button").forEach(b=>{const span=b.querySelector?.("span");if(span&&labels[b.dataset.tab])span.textContent=labels[b.dataset.tab];});
  document.querySelector("nav.tabs")?.setAttribute?.("aria-label",t("Primary navigation"));
  const settings=document.querySelector(".settings-launch");
  if(settings?.setAttribute){settings.setAttribute("aria-label",t("Settings"));settings.setAttribute("title",t("Settings"));const span=settings.querySelector?.("span");if(span)span.textContent=t("Settings");}
  const skip=document.querySelector(".skip-link");if(skip)skip.textContent=t("Skip to main content");
  document.querySelector(".brand")?.setAttribute?.("aria-label",t("Gym Tracker home"));
  document.title=t("Gym Tracker — Your training space");
}
function changeLanguage(){
  translateShell();
  if(S.ready)savedStatus();
  render();
}
onLanguageChange(changeLanguage);
document.addEventListener("change",event=>{if(event.target?.id==="language-preference")setLanguage(event.target.value);});
// Keep the photos of every workout in the plan on this device, so the gym works offline.
// Other photos download the first time they are shown. Only sent when the list changes.
let keptPhotos="";
function keepPlanPhotos(){try{const sw=navigator.serviceWorker?.controller;if(!sw)return;const urls=exercisePhotoUrls([...new Set(allDays().flatMap(d=>(d.ex||[]).flatMap(e=>[e.n,...(e.alt||[])])))]);const sig=urls.join("|");if(sig===keptPhotos)return;keptPhotos=sig;sw.postMessage({type:"KEEP_PHOTOS",urls});}catch{}}
try{navigator.serviceWorker?.addEventListener("controllerchange",()=>{keptPhotos="";keepPlanPhotos();});}catch{}
function render(){
  customColourStyles();syncMuscleLinks();keepPlanPhotos();  document.querySelectorAll("nav.tabs button").forEach(b => b.setAttribute("aria-current", b.dataset.tab === (TAB_FOR[S.tab] || S.tab) ? "page" : "false"));
  document.querySelector(".settings-launch")?.setAttribute?.("aria-current",S.tab==="more"||S.tab==="data"?"page":"false");
  const active = document.activeElement, key = active && active.dataset ? active.dataset.key : null;
  const mapFocus = S.tab==="progress" && active?.matches?.(".muscle-map [data-muscle]") ? {muscle:active.dataset.muscle,id:active.id} : null;
  const selStart = key && "selectionStart" in active ? active.selectionStart : null;
  // Re-rendering replaces dialog content; return focus to the same control afterwards.
  const dialogControl = active?.closest?.(".sheet,[data-rest-overlay]") && active.dataset?.act ? `[data-act="${CSS.escape(active.dataset.act)}"]`+["type","g","i","j","kind","direction","u","seconds","muscle"].filter(k=>active.dataset[k]!=null).map(k=>`[data-${k}="${CSS.escape(active.dataset[k])}"]`).join("") : null;
  const app = $("#app");
  if (!S.ready) { app.innerHTML = `<div class="empty">${t("Loading your log…")}</div>`; return; }
  const modal=!!(sheet||restOverlayOpen),root=document.documentElement;
  const intro=["log","review","summary"].includes(S.tab)?"":`<div class="page-intro"><div>${S.tab==="home"?`<p class="eyebrow">${(()=>{const date=esc(new Date().toLocaleDateString(intlLocale(),{weekday:"long",month:"short",day:"numeric"})),name=String(readProfile().name||"").trim();return name?t("Hi {name}, it's {date}",{name:esc(name),date}):date;})()}</p>`:""}<h1>${esc(TITLES(S.tab)||t("Today"))}</h1></div></div>`;
  const restDraft=restOverlayOpen?timerContext().draft:null;
  // Build the complete view before applying full-screen navigation styles. If
  // a render fails, the previous screen and its navigation remain available.
  app.innerHTML=`<div class="view view-${S.tab}"${modal?' inert aria-hidden="true"':''}>${intro}${viewFor(S.tab)}${resumeBar()}${S.tab==="more"?siteFooter():""}</div>${sheetMarkup()}${restDraft?restOverlayMarkup(restDraft):""}`;
  updateSessionMeter();
  applyExerciseFilter();
  if(S.tab==="body")void fillPhotos();
  if (key) { const el = app.querySelector(`[data-key="${CSS.escape(key)}"]`); if (el) { el.focus({preventScroll:true}); try { if (selStart != null) el.setSelectionRange(selStart, selStart); } catch {} } }
  if(dialogControl)app.querySelector(`.sheet ${dialogControl},[data-rest-overlay] ${dialogControl}`)?.focus({preventScroll:true});
  if(mapFocus){const el=[...app.querySelectorAll(".muscle-map [data-muscle]")].find(x=>x.id===mapFocus.id&&x.dataset.muscle===mapFocus.muscle)||[...app.querySelectorAll(".muscle-map [data-muscle]")].find(x=>x.dataset.muscle===mapFocus.muscle);el?.focus({preventScroll:true});}
  // Commit full-screen/navigation state only after every render step succeeds.
  if(root){root.dataset.view=S.tab;if(modal)root.dataset.modal="true";else delete root.dataset.modal;}
  document.querySelector("header.top")?.toggleAttribute?.("inert",modal);
}

// Scrolls a session card so its title sits just below the sticky session bar.
function cardIntoView(el){
 if(!el)return;try{const bar=document.querySelector(".session-bar"),top=bar?bar.getBoundingClientRect().bottom:0;
 const reduce=matchMedia("(prefers-reduced-motion: reduce)").matches;window.scrollTo({top:Math.max(0,scrollY+el.getBoundingClientRect().top-top-12),behavior:reduce?"auto":"smooth"});}catch{el.scrollIntoView?.({block:"start"});}
}
// When a rest starts, the bar slides over the bottom of the screen; move Next (or the open set) above it.
function keepClearOfRestBar(){
 try{const bar=document.querySelector(".rest-bar");if(!bar)return;const target=document.querySelector(".next-exercise")||document.querySelector(".finish-cta");if(!target)return;
 const r=target.getBoundingClientRect(),limit=bar.getBoundingClientRect().top-12;if(r.bottom>limit&&r.top<innerHeight)window.scrollBy({top:r.bottom-limit,behavior:"auto"});}catch{}
}
function timerLabel(seconds){const n=Math.max(0,seconds);return String(Math.floor(n/60)).padStart(2,"0")+":"+String(n%60).padStart(2,"0");}
let restOverlayOpen=false;
// Contain keyboard focus in the open sheet or rest dialog and restore it on dismissal.
document.addEventListener("keydown",e=>{
 const dialog=restOverlayOpen?document.querySelector("[data-rest-overlay]"):sheet?document.querySelector(".sheet"):null;
 if(!dialog)return;
 if(e.key==="Escape"){
  e.preventDefault();e.stopPropagation();
  if(restOverlayOpen){restOverlayOpen=false;render();document.querySelector("[data-act=timeropen]")?.focus({preventScroll:true});}
  else closeSheet();
  return;
 }
 if(e.key!=="Tab")return;
 const controls=[...dialog.querySelectorAll('button:not([disabled]):not([tabindex="-1"]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href]')].filter(x=>x.getClientRects().length);
 if(!controls.length)return;
 const first=controls[0],last=controls[controls.length-1];
 if(e.shiftKey&&(document.activeElement===first||!dialog.contains(document.activeElement))){e.preventDefault();last.focus();}
 else if(!e.shiftKey&&(document.activeElement===last||!dialog.contains(document.activeElement))){e.preventDefault();first.focus();}
},true);
function openSheet(next,opener){
 sheet=next;restOverlayOpen=false;S.armedDelete=null;if(next?.kind==="exswap"){swapQuery="";swapKeep=false;}
 sheetReturn=opener?.dataset?`[data-act="${CSS.escape(opener.dataset.act)}"]`+["sheet","g","i","j","id"].filter(k=>opener.dataset[k]!=null).map(k=>`[data-${k}="${CSS.escape(opener.dataset[k])}"]`).join(""):null;
 render();
 const panel=document.querySelector(".sheet");
 (panel?.querySelector("[data-autofocus]")||panel?.querySelector('button:not([disabled]):not([tabindex="-1"]),input,select,textarea'))?.focus({preventScroll:true});
}
function closeSheet(){
 if(!sheet)return;
 sheet=null;render();
 if(sheetReturn)document.querySelector(sheetReturn)?.focus({preventScroll:true});
}
function restOverlayMarkup(d){
 const rest=d.restTimer,remaining=timerTools.remaining(rest),paused=rest?.pausedRemainingMs!=null;
 return `<div class="rest-overlay" role="dialog" aria-modal="true" aria-label="${t("Rest timer")}" data-rest-overlay>
 <div class="rest-overlay__card"><button type="button" class="icon-btn rest-overlay__close" data-act="timerclose" aria-label="${t("Close rest timer")}">${icon('close')}</button>
 <h2 class="display-title">${t("Rest")}</h2>
 <strong class="rest-overlay__count" data-timer="overlay-rest" role="timer" aria-label="${t("Remaining rest time")}">${rest?timerLabel(remaining):"00:00"}</strong>
 <span class="rest-overlay__state" data-rest-state>${!rest?t("Timer is not running"):remaining===0?t("Rest complete"):paused?t("Paused"):t("Counting down")}</span>
 <div class="rest-overlay__adjust" role="group" aria-label="${t("Adjust rest duration")}">
 <button type="button" class="btn" data-act="timeradjust" data-seconds="-15" aria-label="${t("Subtract 15 seconds")}" ${!rest?"disabled":""}>${t("−15s")}</button>
 <button type="button" class="btn" data-act="timeradjust" data-seconds="15" aria-label="${t("Add 15 seconds")}" ${!rest?"disabled":""}>${t("+15s")}</button></div>
 <div class="rest-overlay__buttons" role="group" aria-label="${t("Rest timer controls")}">
 <button type="button" class="btn primary" data-act="${paused?"timerresume":"timerpause"}" ${!rest?"disabled":""}>${paused?t("Resume rest"):t("Pause rest")}</button>
 <button type="button" class="btn" data-act="timerskip" ${!rest?"disabled":""}>${t("Skip rest")}</button></div>
 </div></div>`;
}
function timerContext(){
 const valid=id=>id&&getDay(id)&&S.drafts[id];
 if(valid(timerWorkoutId)&&S.drafts[timerWorkoutId].workoutTimer?.state==="idle"&&!S.drafts[timerWorkoutId].restTimer&&S.tab==="log"&&getDay(S.dayId))timerWorkoutId=S.dayId;
 if(!valid(timerWorkoutId)||(S.drafts[timerWorkoutId].workoutTimer?.state==="idle"&&activeWorkoutId()&&activeWorkoutId()!==timerWorkoutId)){
  timerWorkoutId=Object.keys(S.drafts).find(id=>valid(id)&&(S.drafts[id].workoutTimer?.state==="running"||S.drafts[id].restTimer))
   ||Object.keys(S.drafts).find(id=>valid(id)&&S.drafts[id].workoutTimer?.state==="paused")
   ||S.dayId||nextDayId();
 }
 return {id:timerWorkoutId,draft:getDraft(timerWorkoutId)};
}
function startWorkoutFor(id){
 for(const [otherId,other] of Object.entries(S.drafts)){
  if(otherId===id)continue;
  if(other.workoutTimer?.state==="running")other.workoutTimer=timerTools.pauseWorkout(other.workoutTimer);
  if(other.restTimer?.pausedRemainingMs==null&&other.restTimer)other.restTimer=timerTools.pause(other.restTimer);
 }
 const d=getDraft(id);
 if(d.workoutTimer.state==="idle"&&!draftHasData(d))d.date=today();
 d.workoutTimer=timerTools.startWorkout(d.workoutTimer);
 if(d.restTimer?.pausedRemainingMs!=null)d.restTimer=timerTools.resume(d.restTimer);
 timerWorkoutId=id;saveDrafts();
}
// A minimized workout stays one tap away on every other screen.
function resumeBar(){
 if(["home","log","review","summary"].includes(S.tab))return "";
 const id=activeWorkoutId();if(!id)return "";
 const d=getDraft(id),day=getDay(id),{done,total}=draftProgress(d);
 return `<button type="button" class="resume-bar" data-act="homecontinue" data-id="${esc(id)}" aria-label="${t("Resume {name}",{name:esc(day.name)})}"><span class="live-dot" aria-hidden="true"></span><span class="resume-bar__name">${t("<b>{name}</b> {done}/{total} sets",{name:esc(day.name),done,total})}</span><strong data-timer="workout">${timerLabel(timerTools.workoutElapsed(d.workoutTimer))}</strong><span class="resume-bar__cta">${t("Resume")}</span></button>`;
}
function restBar(d){
 const rest=d.restTimer;if(!rest||restOverlayOpen)return "";
 const remaining=timerTools.remaining(rest),paused=rest.pausedRemainingMs!=null;
 const width=rest.durationSeconds?Math.min(100,Math.round(remaining/rest.durationSeconds*100)):0;
 if(remaining<=0&&!paused)return `<section class="rest-bar is-done" aria-label="${t("Rest timer")}"><button type="button" class="rest-bar__main" data-act="timeropen" aria-label="${t("Open rest timer")}"><span><span class="eyebrow">${t("Rest over")}</span><small>${t("Next: {set}",{set:esc(nextSetLabel(d))})}</small></span><strong data-timer="rest" role="timer">${timerLabel(0)}</strong></button><div class="rest-bar__actions"><button type="button" class="btn light" data-act="timerskip">${t("Dismiss")}</button></div></section>`;
 return `<section class="rest-bar ${paused?"is-paused":""}" aria-label="${t("Rest timer")}"><span class="rest-bar__track" aria-hidden="true"><span data-rest-progress style="width:${width}%"></span></span><button type="button" class="rest-bar__main" data-act="timeropen" aria-label="${t("Open rest timer")}"><span><span class="eyebrow">${paused?t("Rest paused"):t("Rest")}</span><small>${t("Next: {set}",{set:esc(nextSetLabel(d))})}</small></span><strong data-timer="rest" role="timer">${remaining>0?timerLabel(remaining):t("Done")}</strong></button><div class="rest-bar__actions"><button type="button" class="btn" data-act="timeradjust" data-seconds="-15" aria-label="${t("Subtract 15 seconds")}">${t("−15s")}</button><button type="button" class="btn" data-act="timeradjust" data-seconds="15" aria-label="${t("Add 15 seconds")}">${t("+15s")}</button><button type="button" class="btn light" data-act="timerskip">${t("Skip rest")}</button></div></section>`;
}
function updateTimers(){
 if(!S.ready||(!activeWorkoutId()&&S.tab!=="log"))return;
 const {draft:d}=timerContext(),rest=d.restTimer;
 const restText=!rest?"—":timerLabel(timerTools.remaining(rest));
 // The countdown isn't read out each second; its start and its end are, once.
 const restPhase=!rest?"none":timerTools.remaining(rest)>0?"running":"done";
 if(restPhase!==lastRestPhase){if(restPhase==="done"&&lastRestPhase==="running"){announce(t("Rest complete"));const bar=document.querySelector(".rest-bar");if(bar){const had=bar.contains(document.activeElement);bar.outerHTML=restBar(d);if(had)document.querySelector(".rest-bar [data-act=timerskip]")?.focus();}}lastRestPhase=restPhase;}
 // A finished rest stays on screen briefly, then gets out of the way of the next set.
 if(restPhase==="done"&&rest.pausedRemainingMs==null){restDoneSince??=Date.now();const bar=document.querySelector(".rest-bar.is-done");if(bar&&!restOverlayOpen&&Date.now()-restDoneSince>=REST_DONE_LINGER_MS&&!bar.contains(document.activeElement)){d.restTimer=null;saveDrafts();bar.remove();lastRestPhase="none";restDoneSince=null;return;}}else restDoneSince=null;
 const restState=document.querySelector('[data-rest-state]');
 if(restState){const text=!rest?t("Timer is not running"):timerTools.remaining(rest)===0?t("Rest complete"):rest.pausedRemainingMs!=null?t("Paused"):t("Counting down");if(restState.textContent!==text)restState.textContent=text;}
 const track=document.querySelector('[data-rest-progress]');
 if(track&&rest?.durationSeconds)track.style.width=Math.min(100,Math.round(timerTools.remaining(rest)/rest.durationSeconds*100))+"%";
 for(const el of document.querySelectorAll('[data-timer]')){
  const key=el.dataset.timer;
  const value=key==="workout"||key==="workout-panel"?timerLabel(timerTools.workoutElapsed(d.workoutTimer))
   :key==="rest"?restText:key==="overlay-rest"?rest?timerLabel(timerTools.remaining(rest)):"00:00":key==="hold"?timerLabel(holdSeconds()):null;
  if(value!=null&&el.textContent!==value)el.textContent=value;
 }
}
if(typeof setInterval === 'function')timerTicker=setInterval(updateTimers,1000);
document.addEventListener("visibilitychange",updateTimers);
const SET_TYPE_BADGE={warmup:"W",drop:"D","reverse-drop":"R"},setTypeBadge=type=>type==="warmup"?t("W"):type==="drop"?t("D"):type==="reverse-drop"?t("R"):"",measureWordText=(m,du="m")=>m==="time"?t("seconds"):m==="distance"?(du==="yd"?t("yards"):t("meters")):t("reps");
// A hold timer counts up for a timed set. It lives outside the DOM and is based on timestamps.
let holdTimer=null,prJustHit="";
// One set's problem, shown under its row: {key,g,i,j,field,message,confirm?}. confirm holds a weight the
// user may log anyway by ticking again.
let setIssue=null;
const setKey=(g,i,j)=>`${g||""}-${i}-${j}`;
function setProblem(set,e,{ticking=false}={}){
 const m=measureOf(e),r=String(set.r??"").trim();
 if(!validWeightText(set.w))return {field:"w",message:t("Weight must be a number, 0 or more.")};
 if(r&&(num(r)==null||!Number.isInteger(num(r))||num(r)<0))return {field:"r",message:m==="time"?t("Seconds must be a whole number, 1 or more."):m==="distance"?(distanceUnitOf(e)==="yd"?t("Yards must be a whole number, 1 or more."):t("Meters must be a whole number, 1 or more.")):t("Reps must be a whole number, 1 or more.")};
 if(ticking&&!(num(r)>0))return {field:"r",message:String(r??"").trim()!==""?(m==="reps"?t("Reps must be at least 1."):t("Enter a number above 0.")):m==="time"?t("Enter seconds before completing a set."):m==="distance"?(distanceUnitOf(e)==="yd"?t("Enter yards before completing a set."):t("Enter meters before completing a set.")):t("Enter reps before completing a set.")};
 return null;
}
// Far heavier than this lift's best, or than anyone lifts: most likely a typo.
function unlikelyWeight(set,e){
 const w=num(set.w);if(!(w>0))return false;
 const kg=e.unit==="kg",best=historicBest(e)?.heaviest;
 return w>(kg?500:1100)||(best>0&&w>best*1.5+(kg?20:45));
}
function showSetIssue(issue){
 setIssue=issue;workoutExpanded.add((issue.g==="x"?"extra-":"base-")+issue.i);render();
 const field=document.querySelector(`#app [data-key="${issue.g||""}${issue.field}-${issue.i}-${issue.j}"]`);
 if(field){for(let el=field.parentElement;el;el=el.parentElement)if(el.tagName==="DETAILS")el.open=true;field.focus();field.scrollIntoView?.({block:"center"});}
}
function clearSetIssue(){
 if(!setIssue)return;setIssue=null;document.getElementById("set-issue")?.remove();
 document.querySelectorAll('#app [aria-describedby="set-issue"]').forEach(el=>{el.removeAttribute("aria-invalid");el.removeAttribute("aria-describedby");});
}
const holdSeconds=()=>holdTimer?Math.max(0,Math.floor((Date.now()-holdTimer.startedAt)/1000)):0;
const isHolding=(g,i,j)=>holdTimer&&holdTimer.dayId===S.dayId&&holdTimer.g===g&&holdTimer.i===i&&holdTimer.j===j;
// The weight an empty row suggests: today's last working set once one is ticked, otherwise last time's.
function todayWeight(sets,j){for(let k=j-1;k>=0;k--){const p=sets[k];if(p&&p.completed===true&&(p.type||"working")==="working"&&num(p.w)>0)return String(p.w).trim();}return null;}
function setRows(i, prefix, name, sets, last, lo, hi, unit, measure="reps", best=null, du="m"){
  const word=measureWordText(measure,du),yd=measure==="distance"&&du==="yd",at=j=>({name:exText(name),n:j+1});
  const issueAt=j=>setIssue?.key===setKey(prefix,i,j)?setIssue:null,invalid=(j,f)=>issueAt(j)?.field===f?' aria-invalid="true" aria-describedby="set-issue"':"";
  return sets.map((s, j) => {
    const prior=last?matchLastSet(last.sets,sets,j):null;
    const ph = prior ? { w: tidy(conv(prior.w ?? 0, last.unit, unit), unit), r: measure==="distance"?convDistance(prior.r,distanceUnitOf(last),du):prior.r } : null, todayW=todayWeight(sets,j);
    if(ph&&todayW)ph.w=todayW;
    const badge = setTypeBadge(s.type) || (s.toFailure ? t("F") : "") || (s.prAttempt ? t("PR") : "");
    const drop=s.type==="drop"||s.type==="reverse-drop",holding=measure==="time"&&isHolding(prefix,i,j);
    const hold=measure==="time"&&s.completed!==true?`<button type="button" class="hold-btn ${holding?"is-running":""}" data-act="holdtimer" data-g="${prefix}" data-i="${i}" data-j="${j}" aria-label="${holding?t("Stop {name} set {n} timer",at(j)):t("Start {name} set {n} timer",at(j))}" aria-pressed="${!!holding}">${holding?`<span data-timer="hold" role="timer">${timerLabel(holdSeconds())}</span> ${t("Stop")}`:t("Start timer")}</button>`:"";
    return `<div class="setrow workout-set-row ${s.completed===true?"is-complete":""} ${isPRSet(s,best)?"is-pr":""} ${prJustHit===`${prefix}-${i}-${j}`?"pr-new":""} ${drop?"is-drop":""} ${hold?"has-hold":""}" role="group" aria-label="${drop?t("{name} set {n} (drop)",at(j)):t("{name} set {n}",at(j))}"><span class="setrow__label">${drop?`<span class="drop-arrow" aria-hidden="true">↳</span>`:""}${j+1}${badge?`<small class="set-badge" title="${esc(s.prAttempt&&!SET_TYPE_BADGE[s.type]&&!s.toFailure?t("PR attempt"):s.type==="warmup"?t("warmup"):s.type==="drop"?t("drop"):s.type==="reverse-drop"?t("reverse-drop"):s.type==="working"?t("working"):s.type||t("to failure"))}">${badge}</small>`:""}</span>
      <input type="text" inputmode="decimal" autocomplete="off" aria-label="${unit === "kg" ? t("{name} set {n} weight in kilograms",at(j)) : t("{name} set {n} weight in pounds",at(j))}" data-f="w" data-g="${prefix}" data-i="${i}" data-j="${j}" data-key="${prefix}w-${i}-${j}"${invalid(j,"w")} value="${esc(s.w)}" placeholder="${ph ? esc(ph.w) : todayW ? esc(todayW) : measure==="reps"?" ":"+"+unit}">
      <input type="number" inputmode="numeric" step="1" min="0" aria-label="${measure==="time"?t("{name} set {n} seconds",at(j)):measure==="distance"?(yd?t("{name} set {n} yards",at(j)):t("{name} set {n} meters",at(j))):t("{name} set {n} reps",at(j))}" data-f="r" data-g="${prefix}" data-i="${i}" data-j="${j}" data-key="${prefix}r-${i}-${j}"${invalid(j,"r")}${!ph&&lo?' class="is-target"':""} value="${esc(s.r)}" placeholder="${ph ? esc(ph.r ?? "") : (lo ? (measure==="reps"?lo+"–"+hi:measure==="time"?t("{lo}–{hi} sec",{lo,hi}):yd?t("{lo}–{hi} yd",{lo,hi}):t("{lo}–{hi} m",{lo,hi})) : word)}">
      <button type="button" class="set-complete" data-act="completeset" data-g="${prefix}" data-i="${i}" data-j="${j}" aria-label="${s.completed===true ? t("{name} set {n} mark incomplete",at(j)) : t("{name} set {n} mark complete",at(j))}" data-label-complete="${t("{name} set {n} mark complete",at(j))}" aria-pressed="${s.completed===true}" title="${s.completed===true?t("Mark set incomplete"):t("Complete set and start rest timer")}">${icon('check')}</button>
      <button type="button" class="set-more" data-act="opensheet" data-sheet="set" data-g="${prefix}" data-i="${i}" data-j="${j}" aria-label="${t("{name} set {n} options",at(j))}">${icon('moreV')}</button>${hold}
    </div>${issueAt(j)?`<p class="set-issue" id="set-issue" role="alert">${icon('info')} ${esc(issueAt(j).message)}</p>`:""}`; }).join("");
}
function lastBlock(name, e, unit, measure="reps"){
  const last = lastFor(name,e?.exerciseId);
  if (!last || !name) return { last:null, html:`<p class="last workout-previous">${t("No history yet. Start light and focus on form.")}</p>` };
  const text=measure==="reps"?`${last.sets.map(s => `${esc(s.w ?? 0)}&thinsp;×&thinsp;${esc(s.r)}`).join(listComma())} ${esc(unitWord(last.unit))}`:last.sets.map(s=>{const v={value:esc(s.r),weight:esc(s.w),unit:esc(last.unit)};return Number(s.w)>0?(measure==="time"?t("{value}&thinsp;sec with {weight} {unit}",v):distanceUnitOf(last)==="yd"?t("{value}&thinsp;yd with {weight} {unit}",v):t("{value}&thinsp;m with {weight} {unit}",v)):(measure==="time"?t("{value}&thinsp;sec",v):distanceUnitOf(last)==="yd"?t("{value}&thinsp;yd",v):t("{value}&thinsp;m",v));}).join(listComma());
  return { last, html:`<p class="last workout-previous" aria-label="${t("Previous performance")}"><span class="eyebrow">${t("Last time, {date}",{date:esc(fmtDate(last.date))})}</span> <span>${text}</span>${last.unit !== unit ? ` <small>${t("(placeholders converted to {unit})",{unit})}</small>` : ""}<small class="workout-previous__tip">${t("Tick an empty set to log the numbers it shows.")}</small></p>` };
}

function exerciseDefaultControls(e,i,group,d){
 const key=settingKey(e,i,group),saved=settingFor(e,i,group);
 const inc=e.loadIncrement??saved.loadIncrement??"",unit=e.incrementUnit||saved.incrementUnit||e.unit||"kg";
 const converted=inc!==""?convertIncrement(Number(inc),unit,e.unit||unit):null;
 const unitLabel=converted==null?"":`≈ ${converted} ${esc(e.unit||unit)}`;
 return `<div class="exercise-default-controls"><label class="field-label">${t("Rest between sets (sec)")}<input type="number" min="15" max="600" step="5" data-f="exrest" data-g="${group}" data-i="${i}" data-key="exrest-${group}-${i}" list="rest-presets" value="${e.restSeconds??saved.restSeconds??d.restSeconds}"><small class="field-help">${restLabel(Number(e.restSeconds??saved.restSeconds??d.restSeconds)||0)}</small><datalist id="rest-presets">${[30,45,60,90,120,180,240,300].map(n=>`<option value="${n}" label="${restLabel(n)}"></option>`).join("")}</datalist></label><label class="field-label">${t("Load increment")}<input type="number" min="0.1" max="100" step="0.1" data-f="increment" data-g="${group}" data-i="${i}" data-key="increment-${group}-${i}" aria-label="${t("{name} load increment",{name:exText(e.name)})}" value="${esc(inc)}"></label><label class="field-label">${t("Increment unit")}<select data-act="incrementunit" data-g="${group}" data-i="${i}" aria-label="${t("{name} increment unit",{name:exText(e.name)})}"><option value="kg" ${unit==="kg"?"selected":""}>kg</option><option value="lb" ${unit==="lb"?"selected":""}>lb</option></select></label><span class="muted" aria-label="${t("Converted load increment")}">${unitLabel}</span><div class="row-actions"><button type="button" class="btn small" data-act="savedefault" data-g="${group}" data-i="${i}">${t("Save default")}</button><button type="button" class="btn small ghost" data-act="resetdefault" data-g="${group}" data-i="${i}">${t("Reset default")}</button></div></div>`;
}
function suggestionFor(e,definition){
 const settings=S.exerciseDefaults?.[exerciseKey(e.name,e.exerciseId)]||{};
 return recommendProgression({sessions:S.sessions,exerciseName:e.name,exerciseId:e.exerciseId,minimum:definition?.lo||6,maximum:definition?.hi||12,unit:e.unit||"lb",increment:settings.loadIncrement||2.5,incrementUnit:settings.incrementUnit||e.unit||"lb",enabled:S.progressionEnabled!==false,assisted:isAssisted(e.name)});
}
const isAssisted=name=>resolveExerciseMetadata(name)?.equipment==="assisted";
// The single weight suggestion per exercise; it never edits the draft unless the user taps Fill.
function progressionHint(e,definition,group="",i=0,result=suggestionFor(e,definition)){
 const tv={weight:result.weight,unit:result.unit},assisted=isAssisted(e.name),title=result.weight==null?t("No load suggestion"):result.kind==="increase"?(assisted?t("Try {weight} {unit} assistance",tv):t("Try {weight} {unit}",tv)):(assisted?t("Stay at {weight} {unit} assistance",tv):t("Stay at {weight} {unit}",tv));
  const fillable=result.weight!=null&&!e.sets.some(s=>s.completed===true&&(s.type||"working")==="working")&&e.sets.some(s=>s.completed!==true&&String(s.w??"").trim()==="");
 // Once today's sets pass the suggestion, it says where it came from instead of contradicting them.
 const todayTop=Math.max(0,...e.sets.filter(s=>s.completed===true&&(s.type||"working")==="working").map(s=>num(s.w)||0));
 const reason=!assisted&&result.weight!=null&&todayTop>result.weight?t("From your last session. Today you've already lifted {weight} {unit}.",{weight:tidy(todayTop,e.unit),unit:e.unit}):!assisted&&result.weight!=null&&todayTop>0&&todayTop<result.weight?t("From your last session. Today you're working at {weight} {unit}.",{weight:tidy(todayTop,e.unit),unit:e.unit}):result.reason;
 return `<div class="progression-hint suggestion kind-${esc(result.kind)}" role="status">${icon('trend')}<span><strong>${esc(title)}</strong><small>${esc(reason)}</small></span>${fillable?`<button type="button" class="btn small" data-act="applysuggestion" data-g="${group}" data-i="${i}" aria-label="${t("Use {weight} {unit} in empty {name} sets",{weight:esc(result.weight),unit:esc(result.unit),name:exText(e.name)})}">${t("Use {weight} {unit}",{weight:esc(result.weight),unit:esc(result.unit)})}</button>`:""}</div>`;
}
// One recommendation per exercise: the weight suggestion leads, and last time and the numbers
// to beat sit one tap down so the sets stay near the top. A new best shows as it happens.
function coachBlock(e,definition,g,i,lb,id,override=""){
 const result=override?{weight:null}:suggestionFor(e,definition),hint=override||(result.weight!=null?progressionHint(e,definition,g,i,result):"");
 const pr=prTargetLine(e,definition,i,g),hit=pr.includes("is-hit");
 const lead=hint||lb.html,last=hint&&lb.last?lb.html:"",best=hit?"":pr;
 if(!last&&!best)return lead+(hit?pr:"");
 const key="coach-"+id,label=last&&best?t("Last time and your best"):last?t("Last time"):t("Your best");
 return lead+(hit?pr:"")+`<details class="coach-more" data-disclosure="${key}" ${openDisclosures.has(key)?"open":""}><summary>${label}</summary>${last}${best}</details>`;
}
let exerciseQuery="",exerciseGroup="";
function exerciseNameSuggestions(){
 const names=[...new Set([...getExerciseCatalog().map(e=>e.name),...allDays().flatMap(day=>(day.ex||[]).flatMap(e=>[e.n,...(e.alt||[])]).filter(n=>n&&!resolveExerciseMetadata(n)?.exerciseId))])].sort((a,b)=>a.localeCompare(b));
 return `<datalist id="exercise-name-suggestions">${names.map(n=>`<option value="${esc(n)}"${exLabel(n)!==n?` label="${exText(n)}"`:""}></option>`).join("")}</datalist>`;
}
function exerciseSearchBox(add=false){
 return `<div class="exercise-search-panel" role="search" aria-label="${t("Find an exercise")}"><label class="search-field" for="exercise-search">${icon('search')}<span class="sr-only">${t("Search exercises")}</span>
 <input id="exercise-search" type="search" data-exercise-search aria-describedby="exercise-search-count" placeholder="${t("Search exercises")}" value="${esc(exerciseQuery)}" autocomplete="off"></label>
 <button class="btn small ghost" type="button" data-act="clearexercisesearch">${t("Clear search")}</button>
 <p id="exercise-search-count" class="muted" data-exercise-search-count role="status" aria-live="polite"></p>
 <p class="muted" data-exercise-search-empty hidden>${add?`${t("No matching exercises.")} <button type="button" class="link-btn" data-act="opensheet" data-sheet="muscles" data-name="${esc(exerciseQuery.trim())}" data-exercise-add>${t("Add “{name}” as a new exercise",{name:esc(exerciseQuery.trim())})}</button>`:t("No matching exercises. Clear search to show all.")}</p></div>`;
}
function applyExerciseFilter(){
 const input=document.querySelector('[data-exercise-search]');
 if(!input)return;
 const needle=input.value.trim().toLocaleLowerCase();
 const items=[...document.querySelectorAll('[data-exercise-search-item]')];
 let shown=0;
 for(const item of items){
  const group=item.closest?.('[data-exercise-group]')?.dataset.exerciseGroup;
  const match=(item.dataset.exerciseSearchItem||"").toLocaleLowerCase().includes(needle)&&(!exerciseGroup||group===undefined||group===exerciseGroup)&&(!exerciseKind||!item.dataset.kind||item.dataset.kind===exerciseKind);
  item.hidden=!match;
  if(match)shown++;
 }
 for(const group of document.querySelectorAll('[data-exercise-group]'))if(group.querySelectorAll)group.hidden=![...group.querySelectorAll('[data-exercise-search-item]')].some(item=>!item.hidden);
 // Each muscle's count is what that chip would show with the current type and search, so no number promises
 // rows that aren't there; chips with nothing to show step aside.
 const perGroup={};let total=0;
 for(const item of items){
  if(!((item.dataset.exerciseSearchItem||"").toLocaleLowerCase().includes(needle)&&(!exerciseKind||!item.dataset.kind||item.dataset.kind===exerciseKind)))continue;
  const g=item.closest?.('[data-exercise-group]')?.dataset.exerciseGroup;if(g)perGroup[g]=(perGroup[g]||0)+1;total++;
 }
 for(const chip of document.querySelectorAll('[data-act=filtergroup]')){
  const g=chip.dataset.group||"",n=g?perGroup[g]||0:total;
  chip.setAttribute?.('aria-pressed',String(g===exerciseGroup));
  const num=chip.querySelector?.('span');if(num)num.textContent=String(n);
  chip.hidden=!!g&&!n&&g!==exerciseGroup;
 }
 document.querySelector('.exercise-group-nav')?.toggleAttribute?.('hidden',total===0&&!exerciseGroup);
 for(const group of document.querySelectorAll('[data-exercise-group]')){const num=group.querySelector?.('h3 .muted');if(num)num.textContent=String(perGroup[group.dataset.exerciseGroup]||0);}
 const filtered=!!(needle||exerciseKind||exerciseGroup);
 const count=document.querySelector('[data-exercise-search-count]');
 if(count){count.textContent=t("{shown} of {n} exercises shown",{shown,n:items.length});count.hidden=!filtered;}
 const intro=document.querySelector('.exercise-library-intro');if(intro)intro.hidden=filtered;
 const clear=document.querySelector('[data-act=clearexercisesearch]');if(clear)clear.hidden=!needle||!!document.querySelector('.exercise-library');
 const empty=document.querySelector('[data-exercise-search-empty]');
 if(empty)empty.hidden=shown!==0;
 const add=document.querySelector('[data-exercise-add]');
 if(add){const q=input.value.trim();add.dataset.name=q;add.textContent=t("Add “{name}” as a new exercise",{name:q});}
}
function exerciseActivationInfo(name){
 const metadata=resolveExerciseMetadata(name);
 // Any exercise's muscles can be edited; one the app does not know yet can be linked.
 const link=`<button type="button" class="btn" data-act="opensheet" data-sheet="muscles" data-name="${esc(name)}">${metadata?t("Edit muscles"):t("Link muscles")}</button>`;
 return `<details class="exercise-activation sheet-more" ${metadata?"":"open"}><summary>${t("Muscles worked")}</summary>${renderExerciseMusclePreview(metadata)}${link}</details>`;
}
const LINKABLE_MUSCLES=Object.keys(MUSCLE_HEADS);
// Sentences in English use the raw lowercase muscle ids; other languages use the translated name.
const muscleWord=m=>lang()==="en"||!MUSCLE_HEADS[m]?m:muscleName(m).toLocaleLowerCase(intlLocale());
const muscleName=m=>{switch(m){case "adductors":return t("Inner thigh");case "chest":return t("Chest");case "back":return t("Back");case "shoulders":return t("Shoulders");case "biceps":return t("Biceps");case "triceps":return t("Triceps");case "forearms":return t("Forearms");case "quadriceps":return t("Quadriceps");case "hamstrings":return t("Hamstrings");case "glutes":return t("Glutes");case "calves":return t("Calves");case "core":return t("Core");default:return capitalize(m);}},equipmentName=x=>{switch(x){case "assisted":return t("Assisted");case "band":return t("Band");case "barbell":return t("Barbell");case "bodyweight":return t("Bodyweight");case "cable":return t("Cable");case "dumbbell":return t("Dumbbell");case "kettlebell":return t("Kettlebell");case "machine":return t("Machine");case "other":return t("Other");case "plate":return t("Plate");default:return capitalize(x);}};
// One line under each editor row: what the typed name is connected to.
function editorMuscles(name){
 const clean=String(name||"").trim();if(!clean)return "";
 const m=resolveExerciseMetadata(clean);
 if(!m)return t("No muscles linked yet");
 return [muscleName(m.primaryMuscle)+(m.focus.length?" ("+m.focus.map(h=>headLabel(h).toLowerCase()).join(listComma())+")":""),...m.secondaryMuscles.map(x=>muscleName(x).toLowerCase())].join(listComma());
}
// What the editor starts from: the user's saved edit, else the values the app counts today.
function muscleEditState(name){
 const meta=resolveExerciseMetadata(name),saved=S.exerciseDefaults?.[muscleLinkKey(muscleLinkName(name))];
 if(saved?.primaryMuscle)return {primaryMuscle:saved.primaryMuscle,secondaryMuscles:[...(saved.secondaryMuscles||[])],focus:[...(meta?.focus||[])],equipment:meta?.equipment||"other"};
 return meta?{primaryMuscle:meta.primaryMuscle,secondaryMuscles:[...meta.secondaryMuscles],focus:[...meta.focus],equipment:meta.equipment}:{primaryMuscle:"",secondaryMuscles:[],focus:[],equipment:"other"};
}
function muscleSheet(name){
 const clean=String(name||"").trim();if(!clean)return "";
 const builtIn=builtInExerciseMetadata(clean),meta=resolveExerciseMetadata(clean),state=muscleEditState(clean),p=state.primaryMuscle;
 const n=esc(clean),describe=m=>[muscleName(m.primaryMuscle)+(m.focus.length?" ("+m.focus.map(h=>headLabel(h).toLowerCase()).join(listComma())+")":""),...m.secondaryMuscles.map(x=>muscleName(x).toLowerCase())].join(listComma());
 const heads=p?MUSCLE_HEADS[p]||[]:[];
 const intro=builtIn?(meta?.edited?`<p class="notice">${t("You changed this from the built-in setting: {setting}.",{setting:esc(describe(builtIn))})}</p>`:`<p class="muted">${t("These are the built-in settings. Change anything here and your version is what counts.")}</p>`):`<p class="muted">${t("Choose what this exercise trains, so it counts in your muscle balance, recovery and body map.")}</p>`;
 return `${sheetHead(t("Edit muscles"),n)}${intro}
 <div class="muscle-edit-grid"><label class="field-label">${t("Main muscle")}<select data-act="linkprimary" data-name="${n}" data-autofocus>${builtIn?"":`<option value="">${t("Not linked")}</option>`}${LINKABLE_MUSCLES.map(m=>`<option value="${m}" ${p===m?"selected":""}>${muscleName(m)}</option>`).join("")}</select></label>
 <label class="field-label">${t("Equipment")}<select data-act="linkequipment" data-name="${n}" ${p?"":"disabled"}>${EQUIPMENT_TYPES.map(x=>`<option value="${x}" ${state.equipment===x?"selected":""}>${esc(equipmentName(x))}</option>`).join("")}</select></label></div>
 ${heads.length>1?`<div class="sheet-group"><p class="group-label" id="link-focus-label">${t("Emphasis within {muscle}",{muscle:esc(muscleName(p).toLowerCase())})}</p><div class="colors" role="group" aria-labelledby="link-focus-label">${heads.map(h=>`<label class="choice"><input type="checkbox" data-act="linkfocus" data-name="${n}" data-head="${h}" ${state.focus.includes(h)?"checked":""}>${esc(headLabel(h))}</label>`).join("")}</div><p class="muted small">${t("Leave these off when the exercise works the whole muscle evenly.")}</p></div>`:""}
 <div class="sheet-group"><p class="group-label" id="link-secondary-label">${t("Also works (up to 6)")}</p><div class="colors" role="group" aria-labelledby="link-secondary-label">${LINKABLE_MUSCLES.filter(m=>m!==p).map(m=>`<label class="choice"><input type="checkbox" data-act="linksecondary" data-name="${n}" data-muscle="${m}" ${state.secondaryMuscles.includes(m)?"checked":""} ${p?"":"disabled"}>${muscleName(m)}</label>`).join("")}</div>${p?"":`<p class="muted">${t("Pick the main muscle first.")}</p>`}</div>
 ${meta?renderExerciseMusclePreview(meta):""}
 <div class="sheet-actions">${meta?.edited?`<button type="button" class="btn ghost" data-act="resetmuscles" data-name="${n}">${t("Use built-in setting")}</button>`:""}<button type="button" class="btn primary" data-act="closesheet">${t("Done")}</button></div>`;
}
// The exercise card's muscle line: the main muscle with the heads it emphasises, then the helpers.
function muscleTargetHTML(name){
 const m=resolveExerciseMetadata(name);if(!m)return "";
 const heads=(m.focus||[]).map(h=>headLabel(h).toLowerCase());
 const list=a=>a.length<2?a.join(""):t("{list} and {last}",{list:a.slice(0,-1).join(listComma()),last:a.at(-1)});
 return `<p class="target-muscles"><span>${heads.length?t("<b>{muscle}</b>, mostly {heads}",{muscle:esc(muscleName(m.primaryMuscle)),heads:esc(list(heads))}):`<b>${esc(muscleName(m.primaryMuscle))}</b>`}</span>${m.secondaryMuscles.length?`<span>${t("Also works {muscles}",{muscles:esc(list(m.secondaryMuscles.map(x=>muscleName(x).toLowerCase())))})}</span>`:""}</p>`;
}
function muscleSummary(name){
 const m=resolveExerciseMetadata(name);
 return m?[m.primaryMuscle,...(m.secondaryMuscles||[]).slice(0,1)].filter(Boolean).map(capitalize).join(listComma()):"";
}
const workoutExpanded = new Set();

/* ---------- bottom sheets ---------- */
function sheetHead(eyebrow,title,meta=""){
 return `<header class="sheet-head"><div>${eyebrow?`<p class="eyebrow">${eyebrow}</p>`:""}<h2 id="sheet-title" class="display-title">${title}</h2></div>${meta?`<p class="sheet-meta">${meta}</p>`:""}<button type="button" class="icon-btn sheet-close" data-act="sheetclose" aria-label="${t("Close")}">${icon('close')}</button></header>`;
}
function swapSheet(){
 const next=nextSlot(),active=activeWorkoutId();
 const current=active?getDay(active):null;
 const pick=w=>`<li><button class="pick type-${colourOf(w)} ${w.id===next?"is-next":""}" data-act="homestart" data-id="${esc(w.id)}"><span class="stripe" aria-hidden="true"></span><span><strong>${esc(w.name)}</strong><small>${t("{exercises} exercises, {sets} sets",{exercises:w.ex.length,sets:w.ex.reduce((n,e)=>n+e.s,0)})}${esc(lastDoneLabel(w.id))}</small></span>${w.id===active?`<span class="eyebrow accent">${t("In progress")}</span>`:w.id===next?`<span class="eyebrow accent">${t("Up next")}</span>`:""}</button></li>`;
 // The schedule you follow comes first; everything else waits behind one tap, grouped by where it lives.
 const schedule=activeSchedule(),all=allDays(),seen=new Set();
 const inSchedule=s=>[...new Set((s?.days||[]).filter(Boolean))].map(getDay).filter(w=>w&&!seen.has(w.id)&&seen.add(w.id));
 const mine=schedule?inSchedule(schedule):all.filter(w=>seen.add(w.id));
 const groups=schedule?[...(S.schedules||[]).filter(s=>s.id!==schedule.id).map(s=>({name:t("In {name}",{name:s.name}),list:inSchedule(s)})),{name:t("Not in a plan"),list:all.filter(w=>!seen.has(w.id))}].filter(g=>g.list.length):[];
 const others=groups.reduce((n,g)=>n+g.list.length,0);
 const openOthers=groups.some(g=>g.list.some(w=>w.id===active));
 const more=others?`<details class="more-workouts" ${openOthers||!mine.length?"open":""}><summary>${t("Other workouts")} <span class="muted">${others}</span></summary>${groups.map(g=>`<p class="group-label">${esc(g.name)}</p><ul class="pick-list">${g.list.map(pick).join("")}</ul>`).join("")}</details>`:"";
 return `${sheetHead("",current?t("Switch workout"):t("Choose a workout"))}${current?`<p class="notice">${t("{name} stays saved as it is. Pick it again any time to carry on.",{name:esc(current.name)})}</p>`:""}${schedule&&mine.length?`<p class="group-label">${t("From {name}",{name:esc(schedule.name)})}</p>`:""}<ul class="pick-list">${mine.map(pick).join("")}</ul>${more}
 ${schedule?`<p class="muted">${t("Training a different workout keeps your plan where it is.")}</p>`:''}<div class="row-actions two"><button class="btn ghost" data-act="homecreate">${icon('plus')} ${t("New workout")}</button><button class="btn ghost" data-destination="library">${t("Manage workouts")}</button></div>`;
}function weightSheet(){
 const last=sortBody(S.body).filter(b=>num(b.weight)>0).at(-1),unit=S.bodyUnit||last?.unit||"kg";
 return `${sheetHead("",t("Body weight"),last?`<span>${t("Last {weight} {unit} on {date}",{weight:esc(last.weight),unit:esc(bodyUnitOf(last)),date:esc(fmtDate(last.date))})}</span>`:"")}<div class="weight-entry"><label class="sr-only" for="bWeight">${t("Weight")}</label><input type="text" inputmode="decimal" autocomplete="off" id="bWeight" data-autofocus><select id="bUnit" aria-label="${t("Body weight unit")}">${["kg","lb"].map(u=>`<option ${u===unit?"selected":""}>${u}</option>`).join("")}</select></div>
 <div class="sheet-grid"><label class="field-label">${t("Date")}<input type="date" id="bDate" value="${today()}"></label><label class="field-label">${waistUnit()==="in"?t("Waist in (optional)"):t("Waist cm (optional)")}<input type="text" inputmode="decimal" autocomplete="off" id="bWaist" placeholder="—"></label></div>${bodyExtraFields()}
 <div class="sheet-actions"><button class="btn primary" data-act="addbody">${t("Add entry")}</button></div><button class="link-btn" data-destination="body">${t("See your trend in Progress")}</button>`;
}
// One way to write a rest length everywhere it is chosen: "45 s", "1 min 30 s", "2 min".
function restLabel(n){return n<60?t("{n} s",{n}):n%60?t("{m} min {s} s",{m:Math.floor(n/60),s:n%60}):t("{n} min",{n:n/60});}
function sessionSheet(){
 const day=getDay(S.dayId),d=getDraft(S.dayId),clock=d.workoutTimer;
 return `${sheetHead(t("Workout options"),esc(day.name),`<span>${clockState(clock)}</span> <strong data-timer="workout-panel">${timerLabel(timerTools.workoutElapsed(clock))}</strong>`)}
 <div class="sheet-group"><div class="sheet-grid"><label class="field-label">${t("Rest between sets")}<select data-act="restpreset" aria-label="${t("Rest between sets")}">${[...new Set([30,60,90,120,180,240,300,d.restSeconds])].sort((a,b)=>a-b).map(n=>`<option value="${n}" ${d.restSeconds===n?"selected":""}>${restLabel(n)}</option>`).join("")}</select></label><button type="button" class="btn" data-act="reststart">${t("Start rest")}</button></div>
 <details class="training-rest"><summary>${t("Rest between exercises &amp; supersets")}</summary>${[["betweenExercisesRest",t("Between exercises"),120],["supersetTransitionRest",t("Between superset exercises"),0],["supersetRoundRest",t("After a superset round"),90]].map(([key,label,fallback])=>{const v=Number(d[key]??fallback);return `<label class="field-label">${label}<select data-f="${key}" data-key="${key}">${[...new Set([0,15,30,45,60,90,120,180,v])].sort((a,b)=>a-b).map(n=>`<option value="${n}" ${v===n?"selected":""}>${n?restLabel(n):t("No timer")}</option>`).join("")}</select></label>`;}).join("")}<p class="muted">${t("Link 2 to 4 exercises in a row from their options, or save the superset in the workout editor. A set-specific rest overrides these defaults.")}</p></details></div>
 <div class="sheet-group timer-actions"><span class="muted">${t("Workout timer")}</span><button type="button" class="btn small ghost" data-act="clockstop" ${clock.state==="idle"||clock.state==="stopped"?"disabled":""}>${t("Stop timer")}</button><button type="button" class="btn small ghost" data-act="clockreset">${t("Reset timer")}</button></div>
 <details class="sheet-group sheet-more" data-disclosure="session-notes" ${openDisclosures.has("session-notes")?"open":""}><summary>${t("Date and notes")}</summary><label class="field-label session-date">${t("Workout date")}<input type="date" data-f="date" data-key="date" value="${esc(d.date)}"></label><label class="field-label" for="notes">${t("Notes")}</label><textarea id="notes" data-f="notes" data-key="notes" rows="2" placeholder="${t("Energy, sleep, a new best…")}">${esc(d.notes)}</textarea></details>
 <div class="sheet-group"><div class="row-actions two"><button type="button" class="btn" data-act="opensheet" data-sheet="swap">${icon('swap')} ${t("Switch workout")}</button><button type="button" class="btn danger" data-act="discardworkout">${S.armedDelete==="draft:"+day.id?t("Tap again to discard"):t("Discard workout")}</button></div><p class="muted">${t("Switching keeps what you logged here. After discarding, you have a few seconds to undo.")}</p></div>
 <div class="sheet-actions"><button type="button" class="btn primary" data-act="closesheet">${t("Done")}</button></div>`;
}
function exerciseSheet(g,i){
 const d=getDraft(S.dayId),e=(g==="x"?d.extra:d.ex)[i];if(!e)return "";
 return `${sheetHead(t("Exercise options"),e.name?exName(e.name):esc(t("Extra exercise")))}
 ${e.name.trim()?`<label class="field-label">${t("Your notes")}<textarea data-f="exnote" data-g="${g}" data-i="${i}" data-key="exnote-${g}-${i}" rows="2" maxlength="500" placeholder="${t("Seat height, grip, anything to remember")}">${esc(settingFor(e,i,g).note||"")}</textarea><small class="field-help">${t("Shown on this exercise every workout.")}</small></label>`:""}
 ${e.name.trim()?`<button type="button" class="btn swap-open" data-act="opensheet" data-sheet="exswap" data-g="${g}" data-i="${i}">${icon('swap')}<span>${t("Swap exercise")}${swappedFrom(e,g==="x"?null:matchDraftDefinition(getDay(S.dayId),e,i))?`<small>${t("Instead of {name}",{name:exName(swappedFrom(e,matchDraftDefinition(getDay(S.dayId),e,i)))})}</small>`:""}</span></button>`:""}
 ${g!=="x"&&i<d.ex.length-1?`<label class="toggle-row"><span>${t("Superset with {name}",{name:esc(d.ex[i+1].name)})}</span><input type="checkbox" data-act="supersetpair" data-i="${i}" ${e.supersetNext?"checked":""}></label>`:""}
 <details class="sheet-group sheet-more" data-disclosure="exercise-setup" ${openDisclosures.has("exercise-setup")?"open":""}><summary>${t("Unit, counting and defaults")}</summary>
 <div class="sheet-group"><p class="eyebrow">${t("Weight unit")}</p>${unitSeg(g,i,e.unit)}</div>
 <label class="field-label">${t("Count each set in")}<select data-act="exmeasure" data-g="${g}" data-i="${i}" aria-label="${e.name?t("What {name} counts",{name:exText(e.name)}):t("What this exercise counts")}">${measureChoices().map(([v,label])=>`<option value="${v}" ${measureValue(e)===v?"selected":""}>${label}</option>`).join("")}</select></label>
 <div class="sheet-group"><p class="eyebrow">${t("Defaults for this exercise")}</p>${exerciseDefaultControls(e,i,g,d)}</div></details>
 ${e.name.trim()?exerciseActivationInfo(e.name):""}
 <div class="sheet-actions">${g==="x"?`<button type="button" class="btn danger" data-act="rmextra" data-i="${i}">${t("Remove exercise")}</button>`:""}<button type="button" class="btn primary" data-act="closesheet">${t("Done")}</button></div>`;
}
/* ---------- swapping an exercise ---------- */
// The gear each training place has; a full gym has everything.
const PLACE_GEAR={home:["dumbbell","bodyweight","band"],body:["bodyweight","band"],kettlebell:["kettlebell","bodyweight","band"]};
const SWAP_KINDS=new Set(["strength","powerlifting"]);
const SWAP_GEAR_WORDS=new Set(["barbell","dumbbell","cable","machine","smith","seated","standing","the","with"]);
let swapQuery="",swapKeep=false,swapPool=null,searchPool=null;
const swapCatalog=()=>swapPool||=getExerciseCatalog().filter(x=>SWAP_KINDS.has(x.kind));
const swapSearchCatalog=()=>searchPool||=getExerciseCatalog();
// Ticked sets on this slot, and anything typed into it.
const slotTicked=e=>(e?.sets||[]).some(s=>s.completed===true);
const slotTyped=e=>(e?.sets||[]).some(s=>String(s.w??"").trim()!==""||String(s.r??"").trim()!=="");
const hardOn=(name,avoid)=>avoid.find(a=>AVOID_SWAPS[a]&&Object.hasOwn(AVOID_SWAPS[a],name))||null;
// Swaps for an exercise: the same emphasis, then the same main muscle, then the workout's own alternatives.
// Suggestions fit the person's gear, leave out what is hard on an area they go easy on, and put
// compound lifts first for a compound lift (isolation first for an isolation one). A search looks everywhere.
function swapGroups(e,definition,query=""){
 const profile=readProfile(),avoid=Array.isArray(profile.avoid)?profile.avoid:[],gear=PLACE_GEAR[profile.place]||null;
 const self=resolveExerciseIdentity(e.name,e.exerciseId),meta=resolveExerciseMetadata(e.name);
 // Exercises already in today's workout are not offered again.
 const d=getDraft(S.dayId),taken=[...d.ex,...d.extra].filter(x=>x!==e&&x.name?.trim()),takenNames=new Set(taken.map(x=>x.name)),takenIds=new Set(taken.map(x=>resolveExerciseIdentity(x.name,x.exerciseId)).filter(Boolean));
 const busy=n=>takenNames.has(n)||takenIds.has(resolveExerciseIdentity(n));
 const same=n=>n===e.name||(!!self&&resolveExerciseIdentity(n)===self)||busy(n);
 const alts=[...new Set([definition?.n,...(definition?.alt||[])].filter(Boolean))].filter(n=>n!==e.name&&!busy(n));
 const altKeys=new Set(alts.flatMap(n=>[n,resolveExerciseIdentity(n)]).filter(Boolean));
 const compound=swapCatalog().find(x=>x.exerciseId===meta?.exerciseId)?.compound??(meta?.secondaryMuscles||[]).length>=2;
 const pool=swapCatalog().filter(x=>!same(x.name)&&!altKeys.has(x.name)&&!altKeys.has(x.exerciseId));
 // Closest first: the same movement words (press, row, curl), compound for compound, free weights for free weights.
 const words=n=>new Set(String(n).toLowerCase().split(/[^a-z]+/).filter(w=>w.length>2&&!SWAP_GEAR_WORDS.has(w)));
 const own=words(e.name),loaded=x=>x!=="bodyweight"&&x!=="band";
 const rank=list=>list.map(x=>({x,s:(x.library?0:4)+(x.compound===compound?3:0)+2*[...words(x.name)].filter(w=>own.has(w)).length+(loaded(x.equipment)===loaded(meta?.equipment)?1:0)+(x.level<=2?1:0)})).sort((a,b)=>b.s-a.s||exLabel(a.x.name).localeCompare(exLabel(b.x.name),intlLocale())).map(({x})=>x.name);
 const needle=query.trim().toLocaleLowerCase(intlLocale());
 if(needle){
  const hit=n=>exSearch([n]).toLocaleLowerCase(intlLocale()).includes(needle);
  // Search looks everywhere: the whole catalog and the person's own exercises.
  const known=new Set(swapSearchCatalog().map(x=>x.name.toLowerCase()));
  const own=[...new Set(allDays().flatMap(day=>day.ex.flatMap(x=>[x.n,...(x.alt||[])])))].filter(n=>n&&!known.has(n.toLowerCase())&&!same(n)&&!alts.includes(n)&&hit(n));
  const found=swapSearchCatalog().filter(x=>!same(x.name)&&!altKeys.has(x.name)&&!altKeys.has(x.exerciseId)&&(hit(x.name)||muscleName(x.primaryMuscle).toLocaleLowerCase(intlLocale()).includes(needle)));
  return [{key:"search",title:t("Matching exercises"),items:[...alts.filter(hit),...own,...rank(found)].slice(0,30)}].filter(group=>group.items.length);
 }
 const fits=x=>(!gear||gear.includes(x.equipment))&&!hardOn(x.name,avoid);
 const muscle=meta?pool.filter(x=>x.primaryMuscle===meta.primaryMuscle&&fits(x)):[];
 const focus=meta?.focus||[],emphasis=focus.length?muscle.filter(x=>x.focus.some(f=>focus.includes(f))):[];
 const top=rank(emphasis).slice(0,6),shown=new Set(top);
 return [
  {key:"emphasis",title:t("Same emphasis"),items:top},
  {key:"muscle",title:t("Same muscle"),items:rank(muscle).filter(n=>!shown.has(n)).slice(0,8)},
  {key:"alt",title:t("From this workout"),items:alts}
 ].filter(group=>group.items.length);
}
function swapOption(name,g,i,avoid){
 const meta=resolveExerciseMetadata(name),last=lastFor(name),area=hardOn(name,avoid);
 const kit=meta?.equipment&&meta.equipment!=="other"?equipmentName(meta.equipment):"";
 const date=last?esc(fmtDate(last.date)):"",note=last?(kit?t("{equipment}, last done {date}",{equipment:esc(kit),date}):t("Last done {date}",{date})):esc(kit);
 const warn=area?`<small class="swap-option__warn">${t("Hard on your {area}",{area:esc(t(AVOID_LABEL[area]||area).toLocaleLowerCase(intlLocale()))})}</small>`:"";
 return `<li><button type="button" class="swap-option" data-act="swappick" data-g="${g}" data-i="${i}" data-name="${esc(name)}">${exerciseThumbnail(name)}<span class="swap-option__name"><strong>${exName(name)}</strong>${note?`<small>${note}</small>`:""}${warn}</span></button></li>`;
}
function swapResults(g,i){
 const d=getDraft(S.dayId),e=(g==="x"?d.extra:d.ex)[i];if(!e)return "";
 const definition=g==="x"?null:matchDraftDefinition(getDay(S.dayId),e,i),avoid=readProfile().avoid||[];
 const groups=swapGroups(e,definition,swapQuery);
 if(!groups.length)return `<p class="muted swap-empty">${swapQuery.trim()?t("No matching exercises."):t("Search for the exercise you want instead.")}</p>`;
 return groups.map(group=>`<section class="swap-group" aria-labelledby="swap-${group.key}"><h3 class="swap-group__title" id="swap-${group.key}">${group.title}</h3><ul class="swap-list">${group.items.map(n=>swapOption(n,g,i,avoid)).join("")}</ul></section>`).join("");
}
function exerciseSwapSheet(g,i){
 const d=getDraft(S.dayId),e=(g==="x"?d.extra:d.ex)[i];if(!e?.name?.trim())return "";
 const day=getDay(S.dayId),definition=g==="x"?null:matchDraftDefinition(day,e,i),own=!!definition&&S.custom.some(c=>c.id===day.id);
 const place=PLACE_GEAR[readProfile().place]?t("Suggestions fit your equipment. Search shows everything."):"";
 return `${sheetHead(t("Swap exercise"),exName(e.name),`<span>${swappedFrom(e,definition)?t("Instead of {name}",{name:exName(swappedFrom(e,definition))}):t("Each exercise keeps its own history.")}</span>`)}
 <label class="search-field swap-search">${icon('search')}<span class="sr-only">${t("Search exercises")}</span><input type="search" data-act="swapsearch" data-g="${g}" data-i="${i}" placeholder="${t("Search exercises")}" value="${esc(swapQuery)}" autocomplete="off"></label>
 ${place?`<p class="muted swap-hint">${place}</p>`:""}
 ${own?`<label class="toggle-row swap-keep"><span>${t("Use in {workout} from now on",{workout:esc(day.name)})}<small>${t("Off, only today's workout changes.")}</small></span><input type="checkbox" id="swap-keep" data-act="swapkeep" ${swapKeep?"checked":""}></label>`:""}
 ${slotTicked(e)?`<p class="muted swap-hint">${t("Your ticked sets stay logged as {name}. The new exercise starts with empty sets.",{name:exName(e.name)})}</p>`:slotTyped(e)?`<p class="muted swap-hint">${t("What you typed here is cleared, so the new exercise starts fresh.")}</p>`:""}
 <div class="swap-results" data-swap-results>${swapResults(g,i)}</div>
 <div class="sheet-actions"><button type="button" class="btn" data-act="closesheet">${t("Cancel")}</button></div>`;
}
// Puts another exercise in this slot of today's workout; with keep, the custom workout uses it from now on.
async function swapExercise(g,i,name,keep){
 const d=getDraft(S.dayId),day=getDay(S.dayId),de=(g==="x"?d.extra:d.ex)[i];if(!de||!name)return;
 const definition=g==="x"?null:matchDraftDefinition(day,de,i);
 // Ticked sets stay logged under the old exercise, as an extra; the swap starts with empty sets.
 if(slotTicked(de)){const {supersetNext,...rest}=de;d.extra.push({...rest,sets:de.sets.filter(s=>s.completed===true).map(s=>({...s}))});}
 if(slotTicked(de)||slotTyped(de))de.sets=Array.from({length:Math.max(1,de.sets.filter(s=>!isWarmup(s)).length)},()=>({w:"",r:""}));
 de.name=name;de.exerciseId=resolveExerciseIdentity(name)||undefined;de.unit=unitFor(name,day);
 const rest=settingFor(de,i,g).restSeconds;if(rest!=null)de.restSeconds=rest;else delete de.restSeconds;
 let kept=false;
 const own=definition&&S.custom.find(c=>c.id===day.id),k=own?own.ex.indexOf(definition):-1;
 if(keep&&k>=0){
  const next={...definition,n:name,exerciseId:resolveExerciseIdentity(name)||uid("ex"),alt:[...new Set([definition.n,...(definition.alt||[])])].filter(n=>n!==name).slice(0,6)};
  try{await putCustom(S.custom.map(c=>c.id===own.id?{...c,ex:c.ex.map((x,j)=>j===k?next:x)}:c));d.sig=getDay(S.dayId).ex.map(x=>x.n).join("|");kept=true;}
  catch{toast(t("Couldn't save. Try again."));}
 }
 saveDrafts();
 sheetReturn=`[data-act="opensheet"][data-sheet="exercise"][data-g="${g}"][data-i="${i}"]`;
 closeSheet();
 toast(kept?t("{workout} uses {name} from now on.",{workout:day.name,name:exLabel(name)}):t("Swapped for today."));
}
/* ---------- personal records during a session ---------- */
// The best estimated 1RM in saved history, in the exercise's current unit. Null without history.
function historicBest(e){
 if(!e?.name?.trim()||measureOf(e)!=="reps"||isAssisted(e.name))return null;
 try{const r=calculateRecords(S.sessions,e.name,e.unit==="lb"?"lb":"kg");return r.estimated1RM?{e1rm:r.estimated1RM.value,weight:r.estimated1RM.weight,reps:r.estimated1RM.reps,heaviest:r.heaviest?.value??null}:null;}catch{return null;}
}
function loadStep(e,i,g){const saved=settingFor(e,i,g),amount=Number(e.loadIncrement||saved.loadIncrement)||(e.unit==="kg"?2.5:5);return convertIncrement(amount,e.incrementUnit||saved.incrementUnit||e.unit,e.unit)||(e.unit==="kg"?2.5:5);}
// The lightest loadable weight that beats the best estimated 1RM at a given rep count.
function beatWeight(best,reps,step){const need=best.e1rm/(1+reps/30);let w=Math.ceil((need+1e-6)/step)*step;if(e1rm(w,reps)<=best.e1rm+1e-6)w+=step;return Math.round(w*100)/100;}
const isPRSet=(s,best)=>!!best&&s.completed===true&&(s.type||"working")==="working"&&num(s.w)>0&&Number.isInteger(num(s.r))&&num(s.r)>0&&e1rm(num(s.w),num(s.r))>best.e1rm+1e-6;
function prTargetLine(e,definition,i,g){
 const best=historicBest(e);if(!best)return "";
 const step=loadStep(e,i,g),lo=definition?.lo||5,hi=definition?.hi||lo,reps=[...new Set([lo,Math.round((lo+hi)/2),hi])].filter(r=>r>0&&r<=30);
 const hit=e.sets.find(s=>isPRSet(s,best));
 if(hit)return `<p class="pr-target is-hit" role="status"><span class="tag tag-pr">${t("PR")}</span><span><b>${t("New best: {weight} {unit} × {reps}",{weight:esc(tidy(num(hit.w),e.unit)),unit:esc(e.unit),reps:esc(hit.r)})}</b><small>${t("Your previous best was {weight} × {reps} (estimated 1RM {e1rm} {unit}).",{weight:esc(tidy(best.weight,e.unit)),reps:esc(best.reps),e1rm:esc(best.e1rm),unit:esc(e.unit)})}</small></span></p>`;
 return `<p class="pr-target"><span class="eyebrow">${t("To beat your best")}</span><span>${reps.map(r=>`<b>${esc(tidy(beatWeight(best,r,step),e.unit))} × ${r}</b>`).reduce((a,b)=>a?t("{first} or {second}",{first:a,second:b}):b,"")} <small>${t("{unit}. Best so far {weight} × {reps}.",{unit:esc(e.unit),weight:esc(tidy(best.weight,e.unit)),reps:esc(best.reps)})}</small></span></p>`;
}
const PR_RAMP=[[.5,5,60],[.7,3,90],[.85,1,180]];
function prAttemptControls(e,s,g,i,j){
 const best=historicBest(e),step=loadStep(e,i,g),reps=num(s.r)>0?num(s.r):null,at=`data-g="${g}" data-i="${i}" data-j="${j}"`;
 const target=best?(reps?t("{weight} {unit} × {reps} beats your best.",{weight:tidy(beatWeight(best,reps,step),e.unit),unit:esc(e.unit),reps}):t("Beat your best with {weight3} × 3 or {weight5} × 5 {unit}.",{weight3:tidy(beatWeight(best,3,step),e.unit),weight5:tidy(beatWeight(best,5,step),e.unit),unit:esc(e.unit)})):t("No history yet, so any clean set is your first record.");
 return `<div class="sheet-group pr-attempt"><label class="toggle-row"><span>${t("PR attempt")}<small>${t("Longer rest before it, a warm-up ramp and a safety check")}</small></span><input type="checkbox" data-act="prattempt" ${at} ${s.prAttempt?"checked":""}></label>
 ${s.prAttempt?`<p class="pr-goal">${target}</p><button type="button" class="btn" data-act="prramp" ${at} ${s.completed?"disabled":""}>${t("Add warm-up ramp: 50%, 70%, 85%")}</button>
 <ul class="pr-safety"><li>${t("Set safety arms or pins, or ask for a spotter.")}</li><li>${t("Use the same depth and form as your normal sets. A rep that breaks form doesn't count.")}</li><li>${t("Stop on sharp pain, and skip the attempt if anything is sore or injured.")}</li><li>${t("One attempt is enough. Rest 3 to 5 minutes before it.")}</li></ul>`:""}</div>`;
}
/* ---------- plates, warm-ups and lighter weeks ---------- */
// What goes on each side of a standard bar (20 kg or 45 lb), heaviest first, in competition plate colours.
const BAR={kg:20,lb:45},PLATES={kg:[25,20,15,10,5,2.5,1.25],lb:[45,35,25,10,5,2.5]};
const PLATE_COLOUR={kg:{25:"red",20:"blue",15:"yellow",10:"green",5:"white"},lb:{45:"blue",35:"yellow",25:"green",10:"white"}};
const isBarbell=name=>resolveExerciseMetadata(name)?.equipment==="barbell";
const weightValue=v=>num(String(v??"").trim().replace(",","."));
function platesFor(weight,unit){
 const u=unit==="lb"?"lb":"kg",bar=BAR[u];if(!(weight>0))return null;
 let side=(weight-bar)/2;if(side<-1e-9)return {u,bar,under:true,plates:[],left:0};
 const plates=[];for(const p of PLATES[u])while(side>=p-1e-9){plates.push(p);side-=p;}
 return {u,bar,plates,left:Math.round(side*2*100)/100};
}
function plateLine(weight,unit){
 const r=platesFor(weight,unit);if(!r)return "";
 const bar={bar:fmtNum(r.bar),unit:esc(unitWord(r.u))};
 if(r.under)return `<p class="plate-line muted">${t("Lighter than the empty bar ({bar} {unit}).",bar)}</p>`;
 if(!r.plates.length)return `<p class="plate-line muted">${t("Just the empty bar ({bar} {unit}).",bar)}</p>`;
 const top=r.u==="kg"?25:45,chips=r.plates.map(p=>`<span class="plate-chip plate-${PLATE_COLOUR[r.u][p]||"none"}" style="--pr:${(Math.round(p/top*100)/100)}">${fmtNum(p)}</span>`).join("");
 return `<div class="plate-line"><span class="muted">${t("Each side of a {bar} {unit} bar",bar)}</span><span class="plate-chips" role="img" aria-label="${t("Each side: {plates} {unit}",{plates:esc(r.plates.map(p=>fmtNum(p)).join(listComma())),unit:esc(unitWord(r.u))})}">${chips}</span>${r.left>0?`<small class="muted">${t("{left} {unit} more needs smaller plates.",{left:fmtNum(r.left),unit:esc(unitWord(r.u))})}</small>`:""}</div>`;
}
// The weight the working sets will use: typed today, or last time's heaviest working set.
function workWeight(ex){
 const typed=ex.sets.find(s=>(s.type||"working")==="working"&&weightValue(s.w)>0);if(typed)return weightValue(typed.w);
 const last=lastFor(ex.name,ex.exerciseId);if(!last)return null;
 const w=Math.max(0,...(last.sets||[]).filter(s=>(s.type||"working")==="working").map(s=>conv(num(s.w)||0,last.unit,ex.unit)));
 return w>0?w:null;
}
// Bar, then about half, 70% and 85% of the working weight, rounded to loadable steps, lightest first.
function warmupSets(ex,work){
 const u=ex.unit==="lb"?"lb":"kg",step=u==="kg"?2.5:5,bar=isBarbell(ex.name)?BAR[u]:0,round=w=>Math.max(bar,Math.round(w/step)*step);
 const plan=[...(bar?[[bar,10]]:[]),[work*.5,5],[work*.7,3],[work*.85,1]].map(([w,r])=>[round(w),r]).reduce((kept,[w,r])=>w>0&&w<work&&(!kept.length||w>kept.at(-1)[0])?[...kept,[w,r]]:kept,[]);
 return plan.map(([w,r])=>({w:String(w),r:String(r),type:"warmup",restSeconds:60}));
}
// A lift has stalled when its best estimated 1RM in the last three sessions is no better than before them (five sessions or more).
let stallCache={ref:null,map:new Map()};
function stalledLift(name){
 if(stallCache.ref!==S.sessions)stallCache={ref:S.sessions,map:new Map()};
 if(stallCache.map.has(name))return stallCache.map.get(name);
 const pts=[];
 for(const s of S.sessions){const e=s.exercises.find(x=>x.name===name&&measureOf(x)==="reps");if(!e)continue;let best=0;
  for(const x of e.sets){if((x.type||"working")!=="working")continue;const w=conv(num(x.w)||0,e.unit,"kg"),r=num(x.r)||0;if(w>0&&r>0)best=Math.max(best,e1rm(w,r));}
  if(best>0)pts.push({date:s.date,c:s.createdAt||0,best});}
 pts.sort((a,b)=>a.date.localeCompare(b.date)||a.c-b.c);
 const stalled=pts.length>=5&&Math.max(...pts.slice(-3).map(p=>p.best))<=Math.max(...pts.slice(0,-3).map(p=>p.best))+1e-9;
 stallCache.map.set(name,stalled);return stalled;
}
// A lighter day is 90% of last time's heaviest working set, the same weight on every working set.
const deloadUndo=new Map(),deloadKey=(g,i)=>`${S.dayId}|${g}|${i}`;
function deloadWeight(ex,step){
 const last=lastFor(ex.name,ex.exerciseId),top=last?Math.max(0,...(last.sets||[]).filter(s=>(s.type||"working")==="working").map(s=>conv(num(s.w)||0,last.unit,ex.unit))):0,base=top>0?top:workWeight(ex);
 return base>0?Math.max(step,Math.round(base*.9/step)*step):null;
}
function deloadOn(ex,step){const w=deloadWeight(ex,step),work=ex.sets.filter(s=>(s.type||"working")==="working");return w!=null&&work.length>0&&work.every(s=>weightValue(s.w)===w);}
// Replaces the progression hint on a stalled lift, so the card gives one piece of advice.
function stallAside(de,g,i,done){
 const lighter=lighterWeek();
 if(!de.name?.trim()||measureOf(de)!=="reps"||!(lighter||stalledLift(de.name))||!workWeight(de))return "";
 const step=loadStep(de,i,g),at=`data-g="${g}" data-i="${i}"`;
 if(deloadOn(de,step))return `<div class="coach-aside is-on"><p>${t("Lighter day: {weight} {unit} on every set. Keep the reps, then build back up next time.",{weight:fmtNum(deloadWeight(de,step)),unit:esc(unitWord(de.unit))})}</p>${done?"":`<button type="button" class="btn small" data-act="deloadundo" ${at}>${t("Undo")}</button>`}</div>`;
 if(done)return "";
 return `<div class="coach-aside"><p>${lighter?t("It's your lighter week. About 90% today lets you recover and come back stronger."):t("No new best in your last three sessions. A lighter day at 90% often restarts progress.")}</p><button type="button" class="btn small" data-act="deload" ${at}>${t("Use 90% today")}</button></div>`;
}
function exerciseExtras(de,g,i,m,done){
 if(!de.name?.trim())return "";
 const note=settingFor(de,i,g).note,at=`data-g="${g}" data-i="${i}"`,out=[];
 if(note)out.push(`<p class="exercise-note">${icon('info')}<span>${esc(note)}</span></p>`);
 if(m==="reps"&&!done){
  const work=workWeight(de);
  const kind=resolveExerciseMetadata(de.name)?.equipment;
  if(work&&(kind==="barbell"||kind==="dumbbell")&&!de.sets.some(s=>s.type==="warmup")&&warmupSets(de,work).length){const ws=warmupSets(de,work).map(s=>fmtNum(num(s.w))).join(listComma());out.push(`<button type="button" class="warmup-chip" data-act="warmupsets" ${at} aria-label="${t("Add warm-up sets: {sets} {unit}",{sets:ws,unit:esc(unitWord(de.unit))})}">${icon('plus')}<span>${t("Warm-ups")}</span><span class="muted">${ws} ${esc(unitWord(de.unit))}</span></button>`);}
 }
 return out.join("");
}
const DROP_PERCENTS=[10,15,20,25,30,40];
const roundLoad=value=>Math.round(value*2)/2;
// The drop chain saved for this exercise: 20% and one drop unless the person chose otherwise.
function dropPlan(e,i,g){const saved=settingFor(e,i,g);return {percent:saved.dropPercent||20,count:saved.dropCount||1};}
function dropControls(e,s,g,i,j){
 const {percent,count}=dropPlan(e,i,g),at=`data-g="${g}" data-i="${i}" data-j="${j}"`,start=num(s.w);
 let load=start;const steps=start>0?Array.from({length:count},()=>load=roundLoad(load*(1-percent/100))):[];
 const preview=start>0?`${+start.toFixed(2)} → ${steps.join(" → ")} ${esc(unitWord(e.unit))}`:t("Enter this set's weight to see the drops.");
  const open=s.type==="drop"||s.type==="reverse-drop";
  return `<details class="sheet-group drop-chain sheet-more" data-disclosure="drops" ${open||openDisclosures.has("drops")?"open":""}><summary>${t("Drop sets")}</summary>
  <div class="sheet-grid"><label class="field-label">${t("Drop by")}<select data-act="droppercent" ${at} aria-label="${t("{name} drop percentage",{name:e.name?exText(e.name):esc(t("Exercise"))})}">${DROP_PERCENTS.map(p=>`<option value="${p}" ${p===percent?"selected":""}>${p}%</option>`).join("")}</select></label><label class="field-label">${t("Drops")}<select data-act="dropcount" ${at} aria-label="${t("{name} number of drops",{name:e.name?exText(e.name):esc(t("Exercise"))})}">${[1,2,3].map(n=>`<option value="${n}" ${n===count?"selected":""}>${n}</option>`).join("")}</select></label></div>
  <p class="drop-preview ${start>0?"":"is-empty"}" aria-live="polite">${preview}</p>
  <div class="row-actions two"><button type="button" class="btn ghost" data-act="chainset" data-kind="drop" ${at}>${t("+ {n} drop sets",{n:count})}</button><button type="button" class="btn ghost" data-act="chainset" data-kind="reverse-drop" ${at}>${t("+ Reverse drop")}</button></div>
   <p class="muted">${t("Saved for this exercise. Drops count toward volume, not hard sets.")}</p></details>`;
}
function setSheet(g,i,j){
 const d=getDraft(S.dayId),e=(g==="x"?d.extra:d.ex)[i],s=e?.sets[j];if(!s)return "";
 const name=e.name||t("Extra exercise"),previous=lastFor(e.name,e.exerciseId),prior=matchLastSet(previous?.sets,e.sets,j),sv={name:exText(name),n:j+1};
 const ph=prior?{w:todayWeight(e.sets,j)??tidy(conv(prior.w??0,previous.unit,e.unit),e.unit),r:prior.r}:null;
 const saved=settingFor(e,i,g),amount=Number(e.loadIncrement||saved.loadIncrement)||(e.unit==="kg"?2.5:5);
 const step=Math.round(convertIncrement(amount,e.incrementUnit||saved.incrementUnit||e.unit,e.unit)*100)/100;
 const at=`data-g="${g}" data-i="${i}" data-j="${j}"`;
 return `${sheetHead(exName(name),t("Set {n}",{n:j+1}),String(s.w??"").trim()||String(s.r??"").trim()?`${esc(String(s.w??"").trim()||"—")} ${esc(unitWord(e.unit))} × ${esc(String(s.r??"").trim()||"—")}`:`<span>${ph&&num(ph.r)>0?(num(ph.w)>0?t("Empty. Ticking logs {weight} {unit} × {reps}",{weight:esc(ph.w),unit:esc(unitWord(e.unit)),reps:esc(ph.r)}):t("Empty. Ticking logs {reps}",{reps:esc(ph.r)})):t("Nothing entered yet")}</span>`)}
 <div class="sheet-group"><p class="eyebrow">${t("Weight")}</p><div class="row-actions"><button type="button" class="btn" data-act="adjustweight" ${at} data-direction="-1" aria-label="${t("Decrease {name} set {n} weight",sv)}" ${s.completed?"disabled":""}>− ${step}</button><output class="weight-now" aria-live="polite">${String(s.w??"").trim()?esc(String(s.w).trim()):ph&&num(ph.w)>0?`<span class="is-pencilled">${esc(ph.w)}</span>`:"—"} ${esc(unitWord(e.unit))}</output><button type="button" class="btn" data-act="adjustweight" ${at} data-direction="1" aria-label="${t("Increase {name} set {n} weight",sv)}" ${s.completed?"disabled":""}>+ ${step}</button>${ph?`<button type="button" class="btn ghost" data-act="uselastset" ${at} aria-label="${t("Use previous {name} set {n}",sv)}" ${s.completed?"disabled":""}>${t("Last {weight} × {reps}",{weight:esc(ph.w),reps:esc(ph.r)})}</button>`:""}</div>${isBarbell(e.name)?plateLine(weightValue(String(s.w??"").trim()||ph?.w),e.unit):""}</div>
 <details class="sheet-group sheet-more" data-disclosure="set-kind" ${(s.type&&s.type!=="working")||s.rir!=null&&s.rir!==""||s.restSeconds!=null||openDisclosures.has("set-kind")?"open":""}><summary>${t("Set type, effort and rest")}<small class="muted"> ${esc(({working:t("Working"),warmup:t("Warm-up"),drop:t("Drop"),"reverse-drop":t("Reverse drop")})[s.type||"working"])}</small></summary>
 <div class="sheet-group"><p class="eyebrow" id="set-type-label">${t("Set type")}</p><div class="seg" role="group" aria-labelledby="set-type-label">${[["working",t("Working")],["warmup",t("Warm-up")],["drop",t("Drop")],["reverse-drop",t("Reverse drop")]].map(([type,l])=>`<button type="button" data-act="settype" data-type="${type}" ${at} aria-pressed="${(s.type||"working")===type}">${l}</button>`).join("")}</div><p class="muted setting-help">${t("Warm-ups don't count toward your records. A drop is lighter, straight after the set before; a reverse drop is heavier.")}</p></div>
 <div class="sheet-grid"><label class="field-label">${t("Reps in reserve")}<small class="field-help">${t("Reps you could still have done. 0 is nothing left; 1 to 3 is a hard set.")}</small><input type="number" min="0" max="10" step="1" inputmode="numeric" aria-label="${t("{name} set {n} RIR",sv)}" data-f="rir" ${at} data-key="rir-${g}-${i}-${j}" value="${s.rir??""}" placeholder="—"></label><label class="field-label">${t("Rest after this set")}<select data-f="setrest" ${at} data-key="setrest-${g}-${i}-${j}"><option value="" ${s.restSeconds==null?"selected":""}>${t("Default")}</option>${[...new Set([0,15,30,45,60,90,120,180,240,300,...(s.restSeconds!=null?[s.restSeconds]:[])])].sort((a,b)=>a-b).map(n=>`<option value="${n}" ${s.restSeconds===n?"selected":""}>${n?restLabel(n):t("No timer")}</option>`).join("")}</select></label></div></details>
 <details class="sheet-group sheet-more" data-disclosure="set-more" ${s.toFailure||s.prAttempt||openDisclosures.has("set-more")?"open":""}><summary>${t("Failure and PR attempt")}</summary><label class="toggle-row"><span>${t("Taken to failure")}<small>${t("No more clean reps were possible")}</small></span><input type="checkbox" data-act="setfailure" ${at} ${s.toFailure?"checked":""}></label>
 ${measureOf(e)==="reps"&&(s.type||"working")==="working"?prAttemptControls(e,s,g,i,j):""}</details>
 ${dropControls(e,s,g,i,j)}
 <div class="sheet-actions"><button type="button" class="btn danger" data-act="rmsetat" ${at} ${e.sets.length<2?"disabled":""}>${t("Remove set")}</button><button type="button" class="btn primary" data-act="closesheet">${t("Done")}</button></div>`;
}
function sheetMarkup(s=sheet){
 if(!s||!S.ready)return "";
 const body=s.kind==="swap"?swapSheet():s.kind==="weight"?weightSheet():s.kind==="session"&&getDay(S.dayId)?sessionSheet():s.kind==="exercise"?exerciseSheet(s.g||"",+s.i):s.kind==="exswap"?exerciseSwapSheet(s.g||"",+s.i):s.kind==="set"?setSheet(s.g||"",+s.i,+s.j):s.kind==="muscles"?muscleSheet(s.name):s.kind==="addto"?addToSheet(s.name):s.kind==="reschedule"?rescheduleSheet():s.kind==="cardio"?cardioSheet():"";
 if(!body)return "";
 return `<div class="sheet-layer" data-sheet-layer><button type="button" class="sheet-backdrop" data-act="closesheet" tabindex="-1" aria-hidden="true"></button><section class="sheet sheet-${esc(s.kind)}" role="dialog" aria-modal="true" aria-labelledby="sheet-title"><span class="sheet-grabber" aria-hidden="true"></span>${body}</section></div>`;
}

function exerciseCard(d,e,i,isOpen,group="base"){
  const isExtra=group==="extra",de=isExtra?d.extra[i]:d.ex[i],g=isExtra?"x":"",id=(isExtra?"extra-":"base-")+i;
  const name=de.name||"",m=measureOf(de),du=distanceUnitOf(de),lo=e&&m==="distance"?convDistance(e.lo,distanceUnitOf(e),du):e?.lo,hi=e&&m==="distance"?convDistance(e.hi,distanceUnitOf(e),du):e?.hi,lb=lastBlock(name.trim(),e,de.unit,m),work=de.sets.filter(z=>!isWarmup(z)),done=work.filter(z=>z.completed===true).length,allDone=done===work.length&&de.sets.every(z=>z.completed===true||!isWarmup(z));
  const ssGroup=isExtra?[i]:supersetGroup(d.ex,i),superset=ssGroup.length>1?`${listComma()}${t("{position} of {total} in superset",{position:ssGroup.indexOf(i)+1,total:ssGroup.length})}`:"";
  const muscles=name.trim()?muscleSummary(name):"";
  const next=!isExtra&&i<d.ex.length-1?d.ex[i+1]:null;
  return `<details class="ex active-exercise focused-exercise ${allDone?"is-done":""}" data-exercise-id="${id}" ${isOpen?"open":""} data-exercise-search-item="${esc(exSearch([name,...(e?[e.n,...(e.alt||[])]:[])]))}">
   <summary class="focused-exercise-summary">${exerciseThumbnail(name)}<span class="focused-exercise-summary-title">${name?exName(name):t("Extra exercise")}<small><span class="sr-only">${t("{done}/{total} sets",{done,total:work.length})}</span><span aria-hidden="true">${t("{n} sets",{n:work.length})}</span>${e?`${listComma()}${m==="time"?t("{lo}–{hi} seconds",{lo:e.lo,hi:e.hi}):m==="distance"?(du==="yd"?t("{lo}–{hi} yards",{lo,hi}):t("{lo}–{hi} meters",{lo,hi})):t("{lo}–{hi} reps",{lo:e.lo,hi:e.hi})}`:""}${superset}</small></span>${allDone?`<span class="done-badge" role="img" aria-label="${t("All sets done")}">${icon('check')}</span>`:`<span class="set-count ${done?"is-part":""}" aria-hidden="true">${done}/${work.length}</span>`}<span class="ex-chevron" aria-hidden="true">${icon('down')}</span></summary>
   <div class="focused-exercise-body">
    <div class="exercise-head">${e?`<div class="target-block"><p class="target">${m==="time"?t("Target <b>{sets} × {lo}–{hi} sec</b> hold",{sets:e.s,lo:e.lo,hi:e.hi}):m==="distance"?(du==="yd"?t("Target <b>{sets} × {lo}–{hi} yd</b> each",{sets:e.s,lo,hi}):t("Target <b>{sets} × {lo}–{hi} m</b> each",{sets:e.s,lo,hi})):t("Target <b>{sets} × {lo}–{hi}</b>",{sets:e.s,lo:e.lo,hi:e.hi})}</p></div>`:isExtra?`<input type="text" class="ex-name" list="exercise-name-suggestions" aria-label="${t("Extra exercise name")}" placeholder="${t("Exercise name")}" data-f="xname" data-i="${i}" data-key="xname-${i}" value="${esc(name)}">`:`<p class="target">${t("Saved exercise, not in the current template")}</p>`}<button type="button" class="btn small ghost ex-options" data-act="opensheet" data-sheet="exercise" data-g="${g}" data-i="${i}" aria-label="${name?t("Exercise options for {name}",{name:esc(name)}):t("Exercise options for extra exercise")}">${icon('sliders')}<span>${t("Options")}</span></button></div>
    ${name.trim()?(m==="reps"?coachBlock(de,e,g,i,lb,id,stallAside(de,g,i,done)):lb.html):""}
    ${exerciseExtras(de,g,i,m,done)}
    <div class="colhead workout-set-heading" aria-hidden="true"><span>${t("Set")}</span><span>${esc(unitWord(de.unit))}</span><span>${m==="reps"?t("Reps"):m==="time"?t("Sec"):du==="yd"?t("Yards"):t("Meters")}</span><span>${t("Done")}</span><span></span></div>
    <div class="sets">${setRows(i, g, name||t("Extra exercise"), de.sets, lb.last, lo, hi, de.unit, m, historicBest(de), du)}</div>
    <div class="row-actions two"><button class="btn small" data-act="addset" ${g?'data-g="x" ':''}data-i="${i}">${icon('plus')} ${t("Add set")}</button><button class="btn small" data-act="copyforward" ${g?'data-g="x" ':''}data-i="${i}" ${lb.last||isExtra?"":"disabled"}>${t("Copy last time")}</button></div>
    ${next?`<button class="btn ghost next-exercise" data-act="nextexercise" data-i="${i+1}"><span><span class="muted">${t("Next:")}</span> ${exName(next.name)}</span>${icon('arrow')}</button>`:""}
    ${name.trim()?`<details class="exercise-media"><summary>${muscles?t("Muscles, form and video"):t("Form video and photo")}</summary>${muscles?muscleTargetHTML(name):""}${exercisePhotoDetail(name,true)}</details>`:""}
   </div></details>`;
}

// Renders the main exercises, wrapping each superset in one block that shows the current round.
function supersetBlocks(d,card){
 let html="",letter=0;
 for(let i=0;i<d.ex.length;){
  const group=supersetGroup(d.ex,i);
  if(group.length<2){html+=card(i);i++;continue;}
  const label=String.fromCharCode(65+letter++),rounds=Math.max(...group.map(k=>d.ex[k].sets.length));
  const done=Math.min(...group.map(k=>d.ex[k].sets.filter(s=>s.completed===true).length)),finished=group.every(k=>d.ex[k].sets.every(s=>s.completed===true));
  const between=d.supersetTransitionRest??0,after=d.supersetRoundRest??90;
  html+=`<section class="superset-block ${finished?"is-done":""}" aria-label="${t("Superset {label}",{label})}"><header class="superset-head"><span class="superset-tag">${t("Superset {label}",{label})}</span><span class="superset-round">${finished?t("All rounds done"):t("Round {round} of {total}",{round:Math.min(done+1,rounds),total:rounds})}</span><small>${between?t("{count} exercises back to back, {between}s between, {after}s rest after each round",{count:group.length,between,after}):t("{count} exercises back to back, {after}s rest after each round",{count:group.length,after})}</small></header>${group.map(k=>card(k)).join("")}</section>`;
  i=group[group.length-1]+1;
 }
 return html;
}
// The session meter is a bar that loads: one plate per exercise, filling as its sets are ticked, and a collar when everything is done.
// Plates go on heaviest first, in competition colours (25 red, 20 blue, 15 yellow, 10 green, 5 white),
// the same on both sleeves; an exercise's plate fills as its sets are ticked.
function sessionBarbell(d,current,done,total){
 const plates=[...d.ex,...d.extra].map((x,k)=>{const n=x.sets.length,c=x.sets.filter(z=>z.completed===true).length;
  return `<i class="plate c${k%5}${n&&c===n?" is-done":c?" is-part":""}${k===current&&c<n?" is-now":""}" style="--p:${n?Math.round(c/n*100):0}%;--h:${Math.max(48,100-Math.max(0,k-1)*10)}%"></i>`;}).join("");
 const on=total&&done===total?" is-on":"";
 return `<span class="session-barbell" aria-hidden="true"><span class="sleeve left">${plates}</span><b class="collar${on}"></b><span class="shaft"></span><b class="collar${on}"></b><span class="sleeve right">${plates}</span></span>`;
}
function viewLog(){
  if (S.editing) return viewEditor();
  const day = getDay(S.dayId) || getDay(nextDayId());
  S.dayId = day.id;
  const d = getDraft(day.id), clock=d.workoutTimer, {done,total}=draftProgress(d);
  const firstOpen = Math.max(0,d.ex.findIndex(x=>x.sets.some(z=>!z.completed)));
  const isOpen=(id,i)=>workoutExpanded.size?workoutExpanded.has(id):id==="base-"+firstOpen;
  const startAction=clock.state==="running"?"clockpause":"clockstart";
  const clockLabel=clock.state==="running"?t("Pause workout"):clock.state==="paused"?t("Resume workout"):clock.state==="stopped"?t("Restart workout timer"):t("Start workout timer");
  const cards=supersetBlocks(d,i=>exerciseCard(d,matchDraftDefinition(day,d.ex[i],i),i,isOpen("base-"+i,i)))+d.extra.map((x,i)=>exerciseCard(d,null,i,workoutExpanded.has("extra-"+i),"extra")).join("");
  const totalExercises=d.ex.length+d.extra.length;
  const position=total&&done===total?totalExercises:Math.min(totalExercises,firstOpen+1);
  return `<header class="session-bar session-toolbar" aria-label="${t("Session controls")}">
    <button type="button" class="icon-btn" data-act="minimize" aria-label="${t("Minimize workout")}" title="${t("Minimize workout")}">${icon('down')}</button>
    <div class="page-intro session-title"><h1>${esc(day.name)}</h1><button type="button" class="session-clock state-${clock.state}" data-act="${startAction}" aria-label="${clockLabel}"><span class="clock-icon" aria-hidden="true">${icon(clock.state==="running"?'pause':'play')}</span><strong data-timer="workout">${timerLabel(timerTools.workoutElapsed(clock))}</strong><span class="sr-only" data-clock-state>${clockState(clock)}</span></button></div>
    <button type="button" class="btn small session-options-btn" data-act="opensheet" data-sheet="session" aria-label="${t("Workout options")}">${icon('more')}<span>${t("Workout")}</span></button>
    <button type="button" class="btn ${done?"primary":"ghost"} finish-btn" data-act="reviewworkout" aria-label="${t("Finish workout")}">${t("Finish")}</button>
    <div class="session-progress"><div><span>${t("Exercise {position} of {total}",{position,total:totalExercises})}</span><span>${t("{done} / {total} sets done",{done:`<b id="loggedSets">${done}</b>`,total})}</span></div><progress class="sr-only" aria-label="${t("Completed sets")}" max="${total||1}" value="${done}" data-session-meter></progress>${sessionBarbell(d,firstOpen,done,total)}</div>
  </header>
  <p id="session-validation" class="notice warn" role="alert" hidden></p>
  <div class="workout-layout" id="workout-editor" tabindex="-1">
   ${S.drafts[S.dayId]?.recoveryWarning?`<div class="notice warn" role="status"><p>${t("Your saved draft is from an earlier version of this workout. Update it to the current template; matching sets, notes, and timer state will be kept.")}</p><button class="btn small" type="button" data-act="refreshdraft">${t("Update to current template")}</button><p class="muted">${t("Unmatched exercises with logged data are retained as extras. Completed workout history is not changed.")}</p></div>`:""}
   ${exerciseNameSuggestions()}${cards}
   ${total&&done===total?`<section class="finish-bottom" aria-label="${t("All sets done")}"><p><strong>${t("All sets done")}</strong><span class="muted">${t("Check the review, then save.")}</span></p><button type="button" class="btn primary" data-act="reviewworkout">${t("Finish and review")}</button></section>`:""}
   <button class="btn add-exercise" data-act="addextra">${icon('plus')} ${t("Add an exercise")}</button>
   <div class="save-status"><p class="autosave-note" role="status" aria-live="polite" data-save-status data-state="${saveStatus}">${({pending:t("Saving changes…"),saved:t("Draft saved on this device"),error:t("Not saved — storage failed"),conflict:t("Not saved — another tab changed data")})[saveStatus]}</p><div data-save-recovery ${saveStatus==="error"||saveStatus==="conflict"?"":"hidden"}><p class="muted">${t("Your unsaved draft is still available in this tab. Export a backup before reloading.")}</p><div class="row-actions"><button class="btn small" data-act="recoverbackup">${t("Export unsaved backup")}</button><button class="btn small ghost" data-act="reloadconflict">${t("Reload stored data")}</button></div></div></div>
  </div>${restBar(d)}`;
}

// The colour choice, shared by the editor and a workout's page. Plate colours, with a suggestion for those who split by push, pull and legs.
const colourName=k=>{const c=COLOURS.find(x=>x[0]===k);if(c)return t(c[1]);const names=allDays().filter(d=>colourOf(d)===k).map(d=>d.name);return names.length?t("Custom colour, as on {names}",{names:names.slice(0,3).map(n=>t(n)).join(listComma())}):t("New custom colour");};
function colourPicker(current,attr,name){
 const opts=COLOURS.map(([k,label])=>`<label class="choice"><input type="radio" name="${name}" ${attr} value="${k}" ${current===k?"checked":""}><span class="swatch type-${k}" aria-hidden="true"></span>${t(label)}</label>`).join("");
 const mine=[...new Set([...customColours(),...(/^c-/.test(current)?[current]:[])])].map(k=>`<label class="choice colour-own"><input type="radio" name="${name}" ${attr} value="#${k.slice(2)}" ${current===k?"checked":""} aria-label="${esc(colourName(k))}"><span class="swatch type-${k}" aria-hidden="true" title="${esc(colourName(k))}"></span></label>`).join("");
 const seed=/^c-/.test(current)?"#"+current.slice(2):"#8a4fd8";
 const add=`<label class="choice colour-add"><input type="color" ${attr} value="${seed}" aria-label="${t("Add a custom colour")}"><span>${icon('plus')} ${t("Custom")}</span></label>`;
 const key="colour-"+name,shown=/^c-/.test(current)?t("Custom"):colourName(current);
 return `<details class="colour-pick" data-disclosure="${key}" ${openDisclosures.has(key)?"open":""}><summary><span class="colour-pick__label">${t("Colour")}</span><span class="swatch type-${current}" aria-hidden="true"></span><span class="colour-pick__value">${esc(shown)}</span></summary><fieldset><legend class="sr-only">${t("Colour")}</legend><div class="colors">${opts}${mine}${add}</div><p class="muted colour-hint">${t("Only you decide what a colour means. For reference, many lifters use red for push, yellow for pull and green for legs.")} ${t("Very light and very dark colours get an outline so they stay visible.")}</p></fieldset></details>`;
}
async function setWorkoutColour(id,value){
 const colour=toColourKey(value);
 if(!isColour(colour))return;
 const c=S.custom.find(x=>x.id===id);
 if(c){const type=TYPE_FROM_COLOUR[colour]||"other";if(c.type!==type)await putCustom(S.custom.map(x=>x.id===id?{...x,type}:x));rememberColour(id,colour,type);}
 else if(BASE_DAY[id])rememberColour(id,colour,BASE_DAY[id].type);
}
// The calendar's key names the workouts in view by their colour, so it means whatever the person chose.
function calendarLegend(days){
 const seen=new Map();for(const d of days)for(const s of d.sessions){const c=sessionColour(s),name=getDay(s.dayId)?.name||s.dayName;if(c!=="none"&&name&&!seen.has(name))seen.set(name,c);}
 if(!seen.size)return "";
 return `<div class="calendar-legend" aria-hidden="true">${[...seen].slice(0,8).map(([n,c])=>`<span><i class="type-${c}"></i>${esc(n)}</span>`).join("")}</div>`;
}
function viewEditor(){
  const w = S.editing, isNew = !S.custom.some(c => c.id === w.id);
  const colors = colourPicker(isColour(toColourKey(w.color))?toColourKey(w.color):colourOf(w),'data-ed="color"',"edcolour");
  const rows = w.ex.map((e, i) => { const m=measureOf(e),word=measureWordText(m,distanceUnitOf(e)),cap=MEASURE_CAP[m],linked=e.supersetNext&&i<w.ex.length-1,inGroup=linked||w.ex[i-1]?.supersetNext;
    return `<div class="edrow ${inGroup?"edrow-superset":""} ${linked?"edrow-linked":""}" data-exercise-search-item="${esc(exSearch([e.n]))}">
      <input type="text" aria-label="${t("Exercise {index} name",{index:i+1})}" list="exercise-name-suggestions" placeholder="${t("Exercise name")}" data-ef="n" data-i="${i}" data-key="ed-n-${i}" value="${esc(e.n)}">
      <input type="number" inputmode="numeric" min="1" max="10" aria-label="${t("Sets")}" data-ef="s" data-i="${i}" data-key="ed-s-${i}" value="${esc(e.s)}">
      <input type="number" inputmode="numeric" min="1" max="${cap}" aria-label="${m==="time"?t("Minimum seconds"):m==="distance"?(distanceUnitOf(e)==="yd"?t("Minimum yards"):t("Minimum meters")):t("Minimum reps")}" data-ef="lo" data-i="${i}" data-key="ed-lo-${i}" value="${esc(e.lo)}">
      <input type="number" inputmode="numeric" min="1" max="${cap}" aria-label="${m==="time"?t("Maximum seconds"):m==="distance"?(distanceUnitOf(e)==="yd"?t("Maximum yards"):t("Maximum meters")):t("Maximum reps")}" data-ef="hi" data-i="${i}" data-key="ed-hi-${i}" value="${esc(e.hi)}">
      <button class="icon-btn" data-act="edrmex" data-i="${i}" aria-label="${t("Remove exercise {index}",{index:i+1})}">${icon('close')}</button>
      <p class="edrow-muscles"><span data-row-muscles>${esc(editorMuscles(e.n))}</span><button type="button" class="link-btn" data-act="opensheet" data-sheet="muscles" data-row="${i}" aria-label="${t("Muscles for exercise {index}",{index:i+1})}">${t("Muscles")}</button></p>
      <div class="edrow-options"><label class="edrow-measure">${t("Count")}<select data-ef="measure" data-i="${i}" aria-label="${t("What exercise {index} counts",{index:i+1})}">${measureChoices().map(([v,label])=>`<option value="${v}" ${measureValue(e)===v?"selected":""}>${label}</option>`).join("")}</select></label>${i<w.ex.length-1?`<label class="edrow-link"><input type="checkbox" data-ef="supersetNext" data-i="${i}" ${linked?"checked":""}><span>${t("Superset with next")}</span></label>`:""}</div>
    </div>`;}).join("");
  return `<div class="section workout-editor">
    <h2 class="display-title">${w.editTitle ? t("Edit {name}",{name:esc(w.editTitle)}) : isNew ? t("New workout") : t("Edit workout")}</h2>
    <label class="field-label">${t("Name")}
      <input type="text" data-ed="name" data-key="ed-name" placeholder="${t("e.g. Arms + abs, Upper body, Home workout")}" value="${esc(w.name)}"></label>
    ${colors}
    <p class="eyebrow">${t("Default weight unit")}</p>
    <div class="colors" role="radiogroup" aria-label="${t("Default weight unit")}">${((S.defaultUnit||DEFAULT_UNIT)==="kg"?["kg","lb"]:["lb","kg"]).map(u => `<label class="choice"><input type="radio" name="edunit" data-ed="unit" value="${u}" ${(w.unit||S.defaultUnit||DEFAULT_UNIT)===u?"checked":""}>${u}</label>`).join("")}</div>
    ${exerciseSearchBox()}${exerciseNameSuggestions()}<div class="edhead" aria-hidden="true"><span>${t("Exercise")}</span><span>${t("Sets")}</span><span>${t("Min")}</span><span>${t("Max")}</span><span></span></div>
    ${rows}
    <div class="row-actions"><button class="btn small" data-act="edaddex">${icon('plus')} ${t("Add exercise")}</button></div>
    <p class="muted">${w.replaces&&activeSchedule()?.days.includes(w.replaces)?t("Your plan will use this version from now on."):t("Add this workout to a plan from Your plans.")}</p>
    <div class="stack editor-actions">
      <button class="btn primary" data-act="edsave">${t("Save workout")}</button>
      <button class="btn" data-act="edcancel">${t("Cancel")}</button>
      ${isNew||w.replaces ? "" : `<button class="btn danger" data-act="eddelete">${S.armedDelete===w.id ? t("Tap again to delete this workout") : t("Delete workout")}</button>`}
    </div></div>`;
}

function viewSavedSessionEdit(){
 const s=savedSessionEdit;
 if(!s)return '';
 return `<div class="section stack session-editor" aria-label="${t("Edit saved session")}"><h2 class="display-title">${t("Edit saved session")}</h2>
 <p class="muted">${t("Changes are not saved until you confirm. Your plan will not advance.")}</p>
 <label class="field-label">${t("Date")} <input aria-label="${t("Saved session date")}" type="date" data-history-field="date" value="${esc(s.date)}"></label>
 <label class="field-label">${t("Notes")} <textarea aria-label="${t("Saved session notes")}" data-history-field="notes">${esc(s.notes||"")}</textarea></label>
 ${s.exercises.map((ex,i)=>`<fieldset><legend>${exName(ex.name)} (${esc(ex.unit||s.unit||DEFAULT_UNIT)})</legend>
 ${(ex.sets||[]).map((set,j)=>`<div class="edit-set-row"><label class="field-label">${t("Weight")} <input aria-label="${t("{exercise} set {set} weight",{exercise:exText(ex.name),set:j+1})}" type="text" inputmode="decimal" autocomplete="off" data-history-set="w" data-i="${i}" data-j="${j}" value="${esc(set.w??0)}"></label>
 <label class="field-label">${t("Reps")} <input aria-label="${t("{exercise} set {set} reps",{exercise:exText(ex.name),set:j+1})}" type="number" min="1" step="1" data-history-set="r" data-i="${i}" data-j="${j}" value="${esc(set.r??0)}"></label>
 <button class="btn small ghost" data-act="historyrmset" data-i="${i}" data-j="${j}">${t("Remove set {set}",{set:j+1})}</button></div>`).join("")}
 <button class="btn small" data-act="historyaddset" data-i="${i}">${t("Add set to {exercise}",{exercise:exText(ex.name)})}</button></fieldset>`).join("")}
 <div class="row-actions two"><button class="btn primary" data-act="historysave">${t("Save changes")}</button><button class="btn" data-act="historycancel">${t("Cancel")}</button></div></div>`;
}
function viewCalendar(){
 const month=calendarMonth||today().slice(0,7),period=calendarPeriod(month);
 const first=Date.parse(period.from+"T12:00:00Z");
 const offset=(new Date(first).getUTCDay()+6)%7;
 const start=new Date(first-offset*86400000).toISOString().slice(0,10);
 const finish=new Date(Date.parse(period.to+"T12:00:00Z")+(6-(new Date(period.to+"T12:00:00Z").getUTCDay()+6)%7)*86400000).toISOString().slice(0,10);
 const days=calendarDays(start,finish,S.sessions,S.calendarEvents,activeSchedule());
 const monthDays=days.filter(d=>d.date.slice(0,7)===month);
 const stats=calendarAdherence(monthDays);
 const label=new Date(month+"-01T12:00:00Z").toLocaleDateString(intlLocale(),{month:"long",year:"numeric",timeZone:"UTC"});
 const activeDays=calendarMode==="week" ? days.slice(calendarWeekOffset*7,calendarWeekOffset*7+7) : days,dayState=x=>x==="completed"?t("completed"):x==="skipped"?t("skipped"):x==="planned"?t("planned"):x==="rest"?t("rest"):x==="none"?t("none"):x;
 const cards=activeDays.map(d=>{
  const kind=d.sessions[0]?sessionColour(d.sessions[0]):"";
  return `<button type="button" class="calendar-day ${d.date.slice(0,7)===month?"":"outside"} ${kind?"plate-"+esc(kind):""} state-${esc(d.type)} ${d.date===today()?"is-today":""}" data-act="calendarday" data-date="${d.date}" data-calendar-date="${d.date}" aria-pressed="${d.date===calendarSelected}" aria-label="${esc(d.date)} ${esc(dayState(d.type))}">
  <span class="calendar-number">${Number(d.date.slice(-2))}</span><span class="calendar-state">${d.type==="none"?"":esc(dayState(d.type))}</span>${d.sessions.length?`<span class="calendar-mark type-${esc(kind)}" aria-hidden="true"></span><small class="sr-only">${t("{n} sessions",{n:d.sessions.length})}</small>`:""}</button>`;
 }).join("");
 const selected=calendarSelected&&days.find(d=>d.date===calendarSelected);
 const detail=selected?`<section class="section calendar-detail" aria-live="polite"><h3 class="calendar-detail-date">${esc(fmtDate(selected.date))}</h3>${selected.sessions.length?selected.sessions.map(s=>`<div class="calendar-session"><div><h3 class="display-title">${esc(s.dayName)}</h3><p class="muted">${t("{count} sets",{count:(s.exercises||[]).reduce((n,e)=>n+(e.sets||[]).length,0)})}: ${(s.exercises||[]).slice(0,3).map(e=>exName(e.name)).join(listComma())}</p></div><button class="btn small" data-act="opensession" data-id="${esc(s.id)}">${t("Open session")}</button></div>`).join(""):`<p class="muted">${selected.type==="planned"?t("A workout is planned for this day."):selected.type==="rest"?t("Planned rest day."):t("No session logged.")}</p>`}</section>`:"";
 return `<section class="section training-calendar" aria-label="${t("Training calendar")}"><div class="calendar-toolbar"><h2>${esc(label)}</h2><div class="row-actions">
   <button class="icon-btn" data-act="calendarprev" aria-label="${t("Previous month")}">${icon('back')}</button>
   <button class="btn small ghost" data-act="calendartoday">${t("Today")}</button>
   <button class="icon-btn" data-act="calendarnext" aria-label="${t("Next month")}">${icon('next')}</button>
  </div></div>
  <div class="calendar-toolbar"><label class="inline-field">${t("View")} <select data-calendar-mode aria-label="${t("Calendar view")}"><option value="month" ${calendarMode==="month"?"selected":""}>${t("Month")}</option><option value="week" ${calendarMode==="week"?"selected":""}>${t("Week")}</option></select></label>
  <p class="calendar-adherence" aria-live="polite">${activeSchedule()?.mode==="cycle"?(()=>{const n=monthDays.reduce((k,d)=>k+d.sessions.length,0);return t("Workouts this month: <b>{n}</b>",{n});})():stats.percent===null?t("Planned days done: nothing planned yet"):t("Planned days done: <b>{percent}%</b>",{percent:stats.percent})}${stats.percent===null||activeSchedule()?.mode==="cycle"?"":`<small>${t("{completed} completed, {skipped} skipped",{completed:stats.completed,skipped:stats.skipped})}</small>`}</p></div>
  <div class="calendar-weekdays" aria-hidden="true">${WEEKDAYS.map((d,i)=>`<span>${weekdayName(i,"narrow")}</span>`).join("")}</div>
  <div class="calendar-grid" role="group" aria-label="${t("{month} calendar",{month:esc(label)})}">${cards}</div>
  ${calendarLegend(days)}
  <p class="muted">${t("Days without a log don't count as missed. Planned dates show for weekly schedules only.")}</p>
 </section>${detail}`;
}
function viewHistory(){
  if(savedSessionEdit)return viewSavedSessionEdit();
  const toolbar=`<div class="history-toolbar"><h2 id="history-heading" class="section-title">${t("Workout history")}</h2><div class="seg" role="group" aria-label="${t("History view")}"><button type="button" data-act="historymode" data-mode="list" aria-pressed="${historyMode!=="calendar"}">${t("List")}</button><button type="button" data-act="historymode" data-mode="calendar" aria-pressed="${historyMode==="calendar"}">${t("Calendar")}</button></div></div>`;
  if(historyMode==="calendar")return toolbar+viewCalendar();
  if (!S.sessions.length) return toolbar+`<div class="empty"><p>${t("No sessions yet. Log your first workout and it will show up here.")}</p><button type="button" class="btn primary" data-destination="home">${t("Go to Today")}</button></div>`;
  const workouts=[...new Map(S.sessions.map(s=>[s.dayId,s.dayName||getDay(s.dayId)?.name||s.dayId])).entries()].sort((a,b)=>String(a[1]).localeCompare(String(b[1])));
  if(historyWorkout&&!workouts.some(([id])=>id===historyWorkout))historyWorkout="";
  const shown=historyWorkout?S.sessions.filter(s=>s.dayId===historyWorkout):S.sessions;
  const picker=workouts.length>1?`<label class="history-filter field-label">${t("Workout")}<select data-history-workout aria-label="${t("Show sessions of one workout")}"><option value="">${t("All workouts")}</option>${workouts.map(([id,name])=>`<option value="${esc(id)}" ${id===historyWorkout?"selected":""}>${esc(name)}</option>`).join("")}</select></label>`:"";
  const monthOf=s=>String(s.date||"").slice(0,7),perMonth={};for(const s of shown)perMonth[monthOf(s)]=(perMonth[monthOf(s)]||0)+1;
  const monthHead=key=>{const [y,m]=key.split("-").map(Number),label=y&&m?new Date(y,m-1,1).toLocaleDateString(intlLocale(),{month:"long",year:"numeric"}):key;return `<h3 class="hist-month">${esc(label)} <span class="muted">${t("{n} sessions",{n:perMonth[key]})}</span></h3>`;};
  let lastMonth=null;
  const consistency=historyWorkout?"":activityOverview();
  // The unit chosen in Settings, or, before one is chosen, the unit most sets were logged in.
  const historyUnit=S.defaultUnit||(()=>{let kg=0,lb=0;for(const x of S.sessions)for(const e of x.exercises||[])if(measureOf(e)==="reps"){if(exUnit(e,x)==="kg")kg+=(e.sets||[]).length;else lb+=(e.sets||[]).length;}return kg||lb?(kg>=lb?"kg":"lb"):DEFAULT_UNIT;})();
  return toolbar+consistency+picker+`<div class="history-list" aria-labelledby="history-heading"><div class="hist-head" aria-hidden="true"><span></span><span>${t("Workout")}</span><span>${t("Date")}</span><span>${t("Sets")}</span><span>${t("Volume")}</span></div>` + shown.map(s => {
    const head=monthOf(s)!==lastMonth?monthHead(lastMonth=monthOf(s)):"";
    const gd = getDay(s.dayId); const day = { name: s.dayName || (gd && gd.name) || t("Workout"), type: sessionColour(s) };
    const sets = (s.exercises||[]).reduce((a,e)=>a+(e.sets||[]).length,0);
    // Every row shows volume in one unit so sessions can be compared down the list, counting weighted rep sets only.
    const lifts=(s.exercises||[]).filter(e=>measureOf(e)==="reps"&&!isAssisted(e.name)),vu=historyUnit;
    const hard = hardSetCount([s]), counts = [t("{n} sets",{n:sets})];
    if(hard!==sets)counts.push(t("{n} hard sets",{n:hard}));
    if(isCardio(s))counts.splice(0,counts.length,cardioSummary(s));
    const vol = Math.round(lifts.reduce((a,e)=>a+(e.sets||[]).reduce((b,x)=>b+(conv(x.w||0, exUnit(e,s), vu)||0)*(num(x.r)||0),0),0));
    const rows = isCardio(s)?`<tr><td>${esc(s.dayName)}</td><td>${esc(cardioSummary(s))}</td></tr>`:(s.exercises||[]).map(e => `<tr><td>${exName(e.name)}</td><td>${(e.sets||[]).map(x=>`${esc(x.w ?? 0)}×${esc(x.r)}${x.type&&x.type!=="working"?" ["+esc(x.type)+"]":""}${[x.toFailure?t("failure"):"",x.restSeconds!=null?t("{seconds}s rest",{seconds:x.restSeconds}):""].filter(Boolean).map(v=>" ("+v+")").join("")}`).join(listComma())} ${exUnit(e,s)}</td></tr>`).join("");
    const armed = S.armedDelete === s.id;
    return `${head}<details data-session-id="${esc(s.id)}" class="hist type-${esc(day.type)}"><summary><span class="hist-dot" aria-hidden="true"></span><span class="hist-main"><strong>${esc(day.name)}</strong><span class="muted hist-date">${esc(fmtDate(s.date))}</span></span><span class="meta"><span class="hist-sets">${new Intl.ListFormat(intlLocale(),{style:"short",type:"unit"}).format(counts)}</span><span class="hist-vol">${isCardio(s)?"":vol.toLocaleString(intlLocale())+" "+vu}</span></span></summary>
      <div class="body"><div class="responsive-table" tabindex="0" role="region" aria-label="${t("Exercise sets in saved session")}"><table><thead><tr><th scope="col">${t("Exercise")}</th><th scope="col">${t("Logged sets")}</th></tr></thead><tbody>${rows}</tbody></table></div>
      ${s.notes ? `<p class="muted">${esc(s.notes)}</p>` : ""}
      <div class="row-actions"><button class="btn small" data-act="historyedit" data-id="${esc(s.id)}">${t("Edit session")}</button><button class="btn small danger" data-act="delsession" data-id="${esc(s.id)}" aria-label="${armed?t("Confirm delete session {name} on {date}",{name:esc(day.name),date:esc(fmtDate(s.date))}):t("Delete session {name} on {date}",{name:esc(day.name),date:esc(fmtDate(s.date))})}">${armed ? t("Confirm delete session") : t("Delete session")}</button></div></div></details>`;
  }).join("") + `</div>`;
}

// Bound chart DOM without changing the underlying exact analytics or PR totals.
function sampleChartPoints(points,maxPoints=240){
 if(points.length<=maxPoints)return points;
 const selected=new Set([0,points.length-1]);
 const buckets=Math.max(1,Math.floor((maxPoints-2)/2));
 for(let i=0;i<buckets;i++){
  const start=1+Math.floor((points.length-2)*i/buckets),end=1+Math.floor((points.length-2)*(i+1)/buckets);
  let low=start,high=start;
  for(let j=start+1;j<end;j++){if(points[j].y<points[low].y)low=j;if(points[j].y>points[high].y)high=j;}
  selected.add(low);selected.add(high);
 }
 return [...selected].sort((a,b)=>a-b).slice(0,maxPoints).map(i=>points[i]);
}
const analyticsCache={sessions:null,key:null,value:null};
function cachedAnalytics(sessions,filter){
 const key=JSON.stringify(filter);
 if(analyticsCache.sessions!==sessions||analyticsCache.key!==key){
  const filtered=analyticsRange(sessions,filter);
  analyticsCache.sessions=sessions;analyticsCache.key=key;
  analyticsCache.value={filtered,summary:analyticsSummary(filtered,{...filter,from:"",to:"",workout:"",exercise:filter.exercise,unit:filter.unit,includeExercisePoints:false,excludeVolume:isAssisted})};
 }
 return analyticsCache.value;
}
const recordsCache={sessions:null,exercise:null,unit:null,value:null};
function cachedRecords(sessions,exercise,unit){
 if(recordsCache.sessions!==sessions||recordsCache.exercise!==exercise||recordsCache.unit!==unit){
  recordsCache.sessions=sessions;recordsCache.exercise=exercise;recordsCache.unit=unit;
  recordsCache.value=calculateRecords(sessions,exercise,unit);
 }
 return recordsCache.value;
}
function chartSVG(points, color, unit){
  if (points.length < 2) return `<div class="empty">${t("Log this at least twice to see a trend line.")}</div>`;
  const displayed=sampleChartPoints(points);
  // Drawn at phone width so the 12px labels are not scaled down on a phone.
  // On a wide screen the chart is drawn at its shown width, so its labels stay at 12px instead of scaling up.
  const wide=typeof innerWidth==="number"&&innerWidth>=900,W=wide?520:300,H=wide?220:180,P={l:36,r:12,t:22,b:28};
  // Bounded-memory extrema: spread Math.min/Math.max fails for large histories.
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
  for(const p of points){if(p.x<x0)x0=p.x;if(p.x>x1)x1=p.x;if(p.y<y0)y0=p.y;if(p.y>y1)y1=p.y;}
  const pad=(y1-y0)*0.12 || 2; y0-=pad; y1+=pad;
  const nice=r=>{const e=10**Math.floor(Math.log10(r)),f=r/e;return (f<=1?1:f<=2?2:f<=2.5?2.5:f<=5?5:10)*e;},step=nice((y1-y0)/2);y0=Math.floor(y0/step)*step;y1=Math.ceil(y1/step)*step;
  const X=x=>P.l+((x-x0)/((x1-x0)||1))*(W-P.l-P.r), Y=y=>H-P.b-((y-y0)/((y1-y0)||1))*(H-P.t-P.b);
  const path=displayed.map((p,i)=>`${i?"L":"M"}${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join(" ");
  const dots=displayed.map(p=>`<circle cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="3" fill="${color}" stroke="var(--surface)" stroke-width="1.5"><title>${new Date(p.x).toLocaleDateString(intlLocale())}:${round1(p.y)} ${unitWord(unit)}</title></circle>`).join("");
  const grid=Array.from({length:Math.round((y1-y0)/step)+1},(_,k)=>y0+k*step).map(v=>{const y=Y(v);return `<line x1="${P.l}" x2="${W-P.r}" y1="${y}" y2="${y}" stroke="var(--line)"/><text x="${P.l-6}" y="${y+4}" text-anchor="end" font-size="12" fill="var(--muted)">${step<1?round1(v):Math.round(v)}</text>`;}).join("");
  const end=points.at(-1),endY=Y(end.y),prevY=displayed.length>1?Y(displayed.at(-2).y):endY,below=prevY<endY-2?endY<H-P.b-16:endY<P.t+14;
  const latest=`<text class="chart-latest" x="${X(end.x).toFixed(1)}" y="${(below?endY+18:endY-9).toFixed(1)}" text-anchor="end" font-size="13" font-weight="700" fill="var(--ink)" stroke="var(--surface)" stroke-width="4" stroke-linejoin="round" paint-order="stroke">${round1(end.y)}</text>`;
  const d0=new Date(x0).toLocaleDateString(intlLocale(),{day:"numeric",month:"short"}), d1=new Date(x1).toLocaleDateString(intlLocale(),{day:"numeric",month:"short"});
  return `<div class="chart"><svg dir="ltr" viewBox="0 0 ${W} ${H}" role="img" tabindex="0" aria-label="${t("Trend chart: {unit} with {n} points, from {from} to {to}",{unit:esc(unit),n:points.length,from:esc(d0),to:esc(d1)})}">${grid}
    <path d="${path}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>${dots}${latest}
    <text x="${P.l}" y="${H-8}" font-size="12" fill="var(--muted)">${d0}</text><text x="${W-P.r}" y="${H-8}" font-size="12" text-anchor="end" fill="var(--muted)">${d1}</text></svg></div>`;
}
const compactNumber=n=>n>=10000?fmtNum(Math.round(n/100)*100,{notation:"compact",maximumFractionDigits:1}):fmtNum(Math.round(n));
// One row of range presets plus an expandable set of exact filters; every Progress view shares them.
// Short definitions for the words Progress uses, opened where the words appear.
function glossary(keys,unit,note=""){
 const defs={hard:[t("Hard sets"),t("Working sets you ticked with at least one rep. Warm-ups and drop sets don't count.")],volume:[t("Volume"),t("Weight × reps, added up over your sets: the total weight you moved, shown in {unit}.",{unit:esc(unit)})],e1rm:[t("Estimated 1RM"),t("The most you could probably lift for one rep, worked out from a set's weight and reps with the Epley formula. An estimate, not a tested maximum.")]};
 return `<details class="glossary"><summary>${icon('info')} ${t("What these numbers mean")}</summary><dl>${keys.map(k=>`<dt>${defs[k][0]}</dt><dd>${defs[k][1]}</dd>`).join("")}</dl>${note?`<p class="muted">${note}</p>`:""}</details>`;
}
function analyticsFilterBar(filter,cls=""){
 const preset=filter.to?"":!filter.from?"all":String([28,84,365].find(n=>filter.from===dateOffset(today(),-(n-1)))||"");
 const workouts=[...new Map(S.sessions.map(s=>[s.dayId,s.dayName||s.dayId])).entries()];
 const active=filter.workout||filter.exercise||(!preset&&(filter.from||filter.to));
 return `<div class="filter-bar${cls?" "+cls:""}"><label class="field-label range-select">${cls==="progress-range"?t("Date range for the charts below"):t("Date range")}<select data-range-select>${[["28",t("Last 4 weeks")],["84",t("Last 12 weeks")],["365",t("Last year")],["all",t("All time")]].map(([value,label])=>`<option value="${value}" ${preset===value?"selected":""}>${label}</option>`).join("")}${preset?"":`<option value="" selected>${t("Your dates")}</option>`}</select></label>
 <details class="analytics-filters" ${analyticsFiltersOpen?"open":""}><summary>${icon('filter')} ${active?t("Filters (active)"):t("Filters")}</summary><div class="analytics-controls" role="group" aria-label="${t("Analytics filters")}"><label class="field-label">${t("From")} <input type="date" data-analytics="from" value="${esc(filter.from||"")}"></label><label class="field-label">${t("To")} <input type="date" data-analytics="to" value="${esc(filter.to||"")}"></label><label class="field-label">${t("Workout")} <select data-analytics="workout"><option value="">${t("All workouts")}</option>${workouts.map(([id,name])=>`<option value="${esc(id)}" ${id===filter.workout?"selected":""}>${esc(name)}</option>`).join("")}</select></label><label class="field-label">${t("Exercise")} <select data-analytics="exercise"><option value="">${t("All exercises")}</option>${[...new Set(S.sessions.flatMap(x=>(x.exercises||[]).map(e=>e.name)))].sort((a,b)=>exLabel(a).localeCompare(exLabel(b),intlLocale())).map(n=>`<option value="${esc(n)}" ${n===filter.exercise?"selected":""}>${exName(n)}</option>`).join("")}</select></label></div></details></div>`;
}
function progressHighlights(sessions){
 const rows=strengthHighlights(sessions,S.bodyUnit||"kg");
 return `<section class="section strength-highlights" aria-label="${t("Recent strength highlights")}"><div class="section-heading"><h2>${t("Recent strength")}</h2><span class="muted">${t("Estimated 1RM vs previous")}</span></div>${rows.length?`<ul class="lift-list">${rows.map(r=>{const delta=r.previous===null?t("First recorded session"):Math.abs(r.latest-r.previous)<0.01?t("= unchanged"):r.latest>r.previous?t("▲ +{value} {unit}",{value:tidyNumber(r.latest-r.previous),unit:r.unit}):t("▼ {value} {unit}",{value:tidyNumber(r.previous-r.latest),unit:r.unit});return `<li><button class="strength-highlight" data-act="progresslift" data-name="${esc(r.name)}"><span><strong>${exName(r.name)}</strong><small>${t("{date}, best in range {value} {unit}",{date:esc(fmtDate(r.date)),value:tidyNumber(r.best),unit:r.unit})}</small></span><span class="lift-change"><b>${tidyNumber(r.latest)} ${esc(unitWord(r.unit))}</b><small class="${r.previous!==null&&r.latest>r.previous+0.01?"up":r.previous!==null&&r.latest<r.previous-0.01?"down":""}">${delta}</small></span></button></li>`;}).join("")}</ul>`:`<p class="empty">${t("Log working sets to see strength changes here.")}</p>`}<p class="muted">${t("An estimate, not a tested maximum. Warm-ups and incomplete sets are excluded.")}</p></section>`;
}
// The top of Progress: what the numbers mean right now, in plain words. It looks at the last four
// full weeks against the four before, whatever date filter is set below it.
const tidyNumber=n=>String(Math.round(n*10)/10).replace(/\.0$/,"");
function progressInsights(){
 if(!S.sessions.length)return "";
 const unit=S.bodyUnit||"kg",now=today();
 const monday=dateOffset(now,-((new Date(now+"T12:00:00Z").getUTCDay()+6)%7));
 const recentFrom=dateOffset(monday,-28),recentTo=dateOffset(monday,-1),beforeFrom=dateOffset(monday,-56),beforeTo=dateOffset(monday,-29);
 const recent=analyticsSummary(S.sessions,{from:recentFrom,to:recentTo,unit,includeExercisePoints:false,excludeVolume:isAssisted});
 const before=analyticsSummary(S.sessions,{from:beforeFrom,to:beforeTo,unit,includeExercisePoints:false,excludeVolume:isAssisted});
 const schedule=activeSchedule(),planned=schedule?.mode==="weekly"?schedule.days.filter(Boolean).length:null;
 const firstDate=S.sessions.reduce((a,s)=>!a||s.date<a?s.date:a,""),firstMonday=dateOffset(firstDate,-((new Date(firstDate+"T12:00:00Z").getUTCDay()+6)%7));
 const recentWeeks=Math.max(1,Math.min(4,Math.round((Date.parse(recentTo+"T12:00:00Z")-Date.parse((firstMonday>recentFrom?firstMonday:recentFrom)+"T12:00:00Z"))/604800000)));
 const perWeek=recent.sessions/recentWeeks,items=[];
 // Consistency: weeks in a row with at least one session, counting this week if it already has one.
 const weeks=new Set(S.sessions.map(s=>dateOffset(s.date,-((new Date(s.date+"T12:00:00Z").getUTCDay()+6)%7))));
 let streak=0,cursor=weeks.has(monday)?monday:dateOffset(monday,-7);
 while(weeks.has(cursor)){streak++;cursor=dateOffset(cursor,-7);}
 const lastDate=S.sessions.reduce((latest,s)=>s.date>latest?s.date:latest,""),idle=Math.round((Date.parse(now+"T12:00:00Z")-Date.parse(lastDate+"T12:00:00Z"))/86400000);
 if(idle>=5)items.push({tone:"watch",title:t("Your last session was {n} days ago",{n:idle}),detail:streak?t("You had trained {n} weeks in a row before that.",{n:streak}):t("Pick a workout on Today to get going again.")});
 else if(streak>=2)items.push({tone:"good",title:t("{n} weeks in a row",{n:streak}),detail:planned?t("You plan {n} sessions a week and averaged {average} lately.",{n:planned,average:+tidyNumber(perWeek)}):t("At least one session in each of them.")});
 if(firstMonday<=beforeFrom&&before.volume>0&&recent.volume>0){
  const change=Math.round((recent.volume-before.volume)/before.volume*100);
  items.push(Math.abs(change)<5?{tone:"info",title:t("Training volume is steady"),detail:t("About {volume} {unit} lifted a week, the same as the four weeks before.",{volume:compactNumber(recent.volume/4),unit})}
   :{tone:change>0?"good":change<-10?"watch":"info",title:change>0?t("Volume is up {percent}%",{percent:Math.abs(change)}):t("Volume is down {percent}%",{percent:Math.abs(change)}),detail:t("{volume} {unit} lifted a week, against {before} in the four weeks before.",{volume:compactNumber(recent.volume/4),unit,before:compactNumber(before.volume/4)})});
 }
 // Strength over the last eight weeks: the lift that grew most, and one that has stopped growing.
 const windowStart=dateOffset(monday,-56),byLift=new Map();
 for(const s of S.sessions)if(s.date>=windowStart)for(const name of new Set((s.exercises||[]).map(e=>e.name).filter(n=>!isAssisted(n)))){
  const best=calculateRecords([s],name,unit).estimated1RM;
  if(best?.value>0){if(!byLift.has(name))byLift.set(name,[]);byLift.get(name).push({date:s.date,createdAt:s.createdAt||0,value:best.value});}
 }
 let riser=null,stalled=null;
 for(const [name,points] of byLift){
  if(points.length<3)continue;
  points.sort((a,b)=>a.date.localeCompare(b.date)||a.createdAt-b.createdAt);
  // Start from the average of the first two sessions, and ignore jumps so large they mean a
  // warm-up week or a different machine setting, not strength.
  const first=(points[0].value+points[1].value)/2,last=points.at(-1).value,gain=first>0?(last-first)/first*100:0;
  if(gain>=3&&first>=last*.5&&(!riser||gain>riser.gain))riser={name,gain,first,last,weeks:Math.max(1,Math.round((Date.parse(points.at(-1).date)-Date.parse(points[0].date))/604800000))};
  if(points.length>=5){
   const earlier=Math.max(...points.slice(0,-3).map(p=>p.value)),latest=Math.max(...points.slice(-3).map(p=>p.value));
   if(latest<=earlier&&(!stalled||points.length>stalled.count))stalled={name,count:points.length,best:earlier};
  }
 }
 if(riser)items.push({tone:"good",title:t("{name} is up {percent}%",{name:exLabel(riser.name),percent:Math.round(riser.gain)}),detail:t("Estimated one-rep max went from {from} to {to} {unit} in {n} weeks.",{from:+tidyNumber(riser.first),to:+tidyNumber(riser.last),unit,n:riser.weeks}),lift:riser.name});
 const levelled=stalled&&stalled.name!==riser?.name?{tone:"watch",title:t("{name} has levelled off",{name:exLabel(stalled.name)}),detail:t("No new best in your last three sessions (best {best} {unit}). A lighter week at about 90% often restarts it; the workout offers one.",{best:+tidyNumber(stalled.best),unit}),lift:stalled.name}:null;
 // Balance: the muscles that get the least direct work each week.
 const muscles=muscleVolumeSummary(S.sessions,{from:recentFrom,to:recentTo,unit,secondaryCredit:0.5});
 // Helper work counts at half (secondaryCredit), as in Muscle balance, so a squatter's glutes aren't "0".
 const sets=new Map();for(const m of [...muscles.primary,...muscles.secondary])sets.set(m.muscle,(sets.get(m.muscle)||0)+m.hardSets/4);
 const ranked=Object.keys(MUSCLE_HEADS).filter(m=>m!=="forearms"&&m!=="adductors").map(m=>[m,sets.get(m)||0]).sort((a,b)=>a[1]-b[1]);
 const low=ranked.filter(([,n])=>n<4).slice(0,2),top=ranked.at(-1);
 if(recent.sessions&&low.length&&top[1]>0)items.push({tone:"watch",title:t("{muscles} get the least work",{n:low.length,muscles:capitalize(listWords(low.map(([m])=>muscleWord(m))))}),detail:(low.every(([,n])=>!(n>0))?t("No hard sets in the last four weeks, against {top} a week for {muscle}.",{top:+tidyNumber(top[1]),muscle:muscleWord(top[0])}):t("{counts} hard sets a week over the last four weeks, against {top} for {muscle}.",{n:low.length===1?low[0][1]:low.length,counts:listWords(low.map(([,n])=>tidyNumber(n))),top:+tidyNumber(top[1]),muscle:muscleWord(top[0])}))+" "+t("Work as a helper muscle counts as half a set."),section:"progress-muscles"});
 if(levelled)items.push(levelled);
 const lead=recent.sessions?t("{n} sessions a week",{n:+tidyNumber(perWeek)}):t("No sessions in the last four weeks");
 const sub=recent.sessions?(planned?t("Your average over the last four full weeks, with {n} planned.",{n:planned}):t("Your average over the last four full weeks.")):t("The summary below fills in as you log workouts.");
 return `<section class="progress-summary" aria-label="${t("Summary of your training")}"><h2 class="progress-summary__lead">${lead}</h2><p class="muted">${sub}</p>${items.length?`<ul class="insights">${items.slice(0,5).map(x=>`<li class="insight is-${x.tone}"><div><strong>${esc(x.title)}</strong><span>${esc(x.detail)}</span></div>${x.lift?`<button type="button" class="btn small ghost" data-act="progresslift" data-name="${esc(x.lift)}">${t("See lift")}</button>`:""}</li>`).join("")}</ul>`:""}</section>`;
}
/* ---------- weekly sets per muscle ---------- */
// Hard sets each muscle got in a week, against a range. Helper work counts at half, as in Muscle balance.
const VOLUME_TARGETS={light:[6,12],standard:[10,20],high:[15,25]};
const volumeMuscles=()=>Object.keys(MUSCLE_HEADS).filter(m=>m!=="forearms"&&m!=="adductors");
let volumeWeek="this";
const cleanVolumeTarget=v=>Object.hasOwn(VOLUME_TARGETS,v)?v:undefined;
function volumeTargetKey(){if(S.volumeTarget)return S.volumeTarget;return [1,"1","beginner"].includes(readProfile().level)?"light":"standard";}
function weekMuscleSets(from,to){
 const m=muscleVolumeSummary(S.sessions.filter(s=>!isCardio(s)),{from,to,unit:"kg",secondaryCredit:0.5}),sets=new Map();
 for(const x of [...m.primary,...m.secondary])sets.set(x.muscle,(sets.get(x.muscle)||0)+x.hardSets);
 return sets;
}
function weeklyVolume(){
 const now=today(),monday=dateOffset(now,-((new Date(now+"T12:00:00Z").getUTCDay()+6)%7)),last=volumeWeek==="last";
 const from=last?dateOffset(monday,-7):monday,to=last?dateOffset(monday,-1):now;
 const key=volumeTargetKey(),[lo,hi]=VOLUME_TARGETS[key],sets=weekMuscleSets(from,to);
 const rows=volumeMuscles().map(m=>({m,n:Math.round((sets.get(m)||0)*10)/10}));
 const scale=Math.max(hi*1.25,...rows.map(r=>r.n)),pct=v=>Math.round(v/scale*1000)/10;
 const state=n=>n<lo?"under":n>hi?"over":"in";
 const under=rows.filter(r=>state(r.n)==="under").sort((a,b)=>a.n-b.n),over=rows.filter(r=>state(r.n)==="over").sort((a,b)=>b.n-a.n);
 const names=list=>listWords(list.slice(0,3).map(r=>muscleWord(r.m)));
 const inRange=rows.length-under.length-over.length;
 const summary=!rows.some(r=>r.n>0)?(last?t("No hard sets last week."):t("No hard sets yet this week. Each workout fills this in.")):!under.length&&!over.length?t("Every muscle is in range."):
  [t("{n} of {total} muscles in range.",{n:inRange,total:rows.length}),under.length?t("Lowest: {muscles}.",{muscles:names(under)}):"",over.length?t("Over {hi}: {muscles}.",{hi,muscles:names(over)}):""].filter(Boolean).join(" ");
 const word={under:t("below target"),in:t("in range"),over:t("over target")};
 const list=rows.map(({m,n})=>{const st=state(n);return `<li class="volume-row is-${st}"><span class="volume-row__name">${esc(muscleName(m))}</span><span class="volume-track" aria-hidden="true"><span class="volume-band" style="inset-inline-start:${pct(lo)}%;width:${pct(hi-lo)}%"></span><span class="volume-fill" style="width:${pct(n)}%"></span></span><b>${tidyNumber(n)}</b><span class="sr-only">${word[st]}</span></li>`;}).join("");
 return `<section id="progress-volume" class="section weekly-volume" aria-labelledby="weekly-volume-heading"><div class="section-heading"><h2 id="weekly-volume-heading">${t("Sets per muscle")}</h2><span class="seg" role="group" aria-label="${t("Week")}">${[["this",t("This week")],["last",t("Last week")]].map(([w,l])=>`<button type="button" data-act="volweek" data-week="${w}" aria-pressed="${volumeWeek===w}">${l}</button>`).join("")}</span></div>
 <p class="weekly-volume__summary">${esc(summary)}</p>
 <ul class="volume-list">${list}</ul>
 <div class="weekly-volume__key"><p class="muted"><span class="volume-key" aria-hidden="true"></span>${t("Target {lo}–{hi} hard sets a week. Helper muscles count half.",{lo,hi})}</p><label class="field-label volume-target">${t("Target")}<select data-volume-target>${[["light",t("6–12 sets, lighter")],["standard",t("10–20 sets")],["high",t("15–25 sets, high")]].map(([v,l])=>`<option value="${v}" ${v===key?"selected":""}>${l}</option>`).join("")}</select></label></div></section>`;
}
function progressEmpty(text){
 return `<section class="section empty-start" aria-label="${t("Nothing to chart yet")}"><h2 class="display-title">${t("Nothing to chart yet")}</h2><p class="muted">${text}</p><button type="button" class="btn primary" data-destination="home">${t("Go to Today")}</button></section>`;
}
function viewProgress(){
  if(!S.sessions.length)return progressEmpty(t("Log a workout and this page fills in with your weekly volume, strength changes and muscle balance."));
  const filter=S.analyticsFilter||{from:"",to:"",workout:"",exercise:""};
  const {filtered,summary}=cachedAnalytics(S.sessions,{...filter,unit:S.bodyUnit||"kg"});
  const weekPts=summary.weekly.map(w=>({x:Date.parse(w.week+"T12:00:00Z"),y:w.volume}));
  const hardPts=summary.weekly.map(w=>({x:Date.parse(w.week+"T12:00:00Z"),y:w.hardSets}));
  const recent=summary.weekly.slice(-12);
  let peak=1;for(const w of recent)if(w.volume>peak)peak=w.volume;
  const thisMonday=dateOffset(today(),-((new Date(today()+"T12:00:00Z").getUTCDay()+6)%7)),inProgress=recent.length>0&&recent.at(-1).week===thisMonday;
  const complete=inProgress?recent.slice(0,-1):recent,average=complete.length>1?complete.reduce((sum,w)=>sum+w.volume,0)/complete.length:0;
  const volumeBars=recent.length?`<div class="bar-chart" dir="ltr" role="img" aria-label="${t("Weekly volume for {n} weeks; latest week {volume} {unit}",{n:recent.length,volume:Math.round(recent.at(-1).volume),unit:esc(summary.unit)})}">${recent.map((w,i)=>`<span class="bar ${i===recent.length-1?"is-latest":""}" style="height:${Math.max(2,Math.round(w.volume/peak*100))}%" title="${t("Week of {week}: {volume} {unit}",{week:esc(w.week),volume:Math.round(w.volume),unit:esc(summary.unit)})}"></span>`).join("")}${average?`<span class="bar-average" style="bottom:${Math.round(average/peak*100)}%" aria-hidden="true"></span>`:""}</div>${average?`<p class="chart-key"><span class="chart-key__dash" aria-hidden="true"></span>${t("average {value}",{value:compactNumber(average)})}</p>`:""}<div class="axis-row" dir="ltr"><span dir="auto">${esc(fmtDate(recent[0].week))}</span><span dir="auto">${inProgress?t("This week so far"):esc(fmtDate(recent.at(-1).week))}, <b>${compactNumber(recent.at(-1).volume)}</b></span></div>`:`<p class="empty">${t("No training sessions match these filters.")}</p>`;
  const table=summary.weekly.length?`<details class="analytics-table-details"><summary>${t("Weekly data table (exact values)")}</summary><div class="responsive-table" tabindex="0" role="region" aria-label="${t("Exact weekly training analytics")}"><table><thead><tr><th>${t("Week of")}</th><th>${t("Volume ({unit})",{unit:summary.unit})}</th><th>${t("Hard sets")}</th></tr></thead><tbody>${summary.weekly.map(w=>`<tr><td>${esc(w.week)}</td><td>${w.volume}</td><td>${w.hardSets}</td></tr>`).join("")}</tbody></table></div></details>`:"";
  const analyticsHTML=`<section id="progress-training" class="section analytics-dashboard" aria-labelledby="training-analytics-heading"><div class="section-heading"><h2 id="training-analytics-heading">${t("Training analytics")}</h2><span class="muted">${filter.exercise?exName(filter.exercise):t("All exercises")}</span></div><div class="stats"><div class="stat"><b>${summary.sessions}</b><small>${t("Sessions")}</small></div><div class="stat"><b>${summary.hardSets}</b><small>${t("Hard sets")}</small></div><div class="stat"><b>${fmtNum(Math.round(summary.volume))}</b><small>${filter.exercise?t("Exercise volume ({unit})",{unit:summary.unit}):t("Volume ({unit})",{unit:summary.unit})}</small></div></div><h3 class="eyebrow">${t("Weekly volume")}</h3>${volumeBars}
   <details class="analytics-detail" data-disclosure="analytics" ${openDisclosures.has("analytics")?"open":""}><summary>${t("Hard sets &amp; volume trends")}</summary>${hardPts.length?`<h4>${t("Weekly hard sets")}</h4>${chartSVG(hardPts,"var(--accent-line)",t("hard sets"))}`:""}${weekPts.length?`<h4>${t("Weekly volume trend")}</h4>${chartSVG(weekPts,"var(--push)",summary.unit)}`:""}${table}</details></section>`;

  const muscle=muscleVolumeSummary(filtered,{unit:S.bodyUnit||"kg",exercise:filter.exercise||"",secondaryCredit:0.5});
  const mapData=muscleMapData(muscle,{metric:muscleMapMetric});
  // Aggregate only the already-filtered sessions. Reuse the canonical calculation
  // for each exercise; never infer muscle attribution from display strings.
  const grouped=new Map();
  for(const session of filtered)for(const item of session.exercises||[]){
    if(filter.exercise&&item.name!==filter.exercise)continue;
    const name=String(item.name||"");
    if(!grouped.has(name))grouped.set(name,[]);
    grouped.get(name).push({...session,exercises:[item]});
  }
  const contributors=[];
  for(const [name,entries] of grouped){
    const totals=muscleVolumeSummary(entries,{unit:S.bodyUnit||"kg",secondaryCredit:0.5});
    for(const [kind,values] of [["primary",totals.primary],["secondary",totals.secondary]]){
      for(const row of values)contributors.push({muscle:row.muscle,name:exLabel(name),kind,hardSets:row.hardSets,volume:row.volume});
    }
  }
  // Helper work counts at half, as in the insights above, so glutes trained by squats show up.
  const combined=new Map();for(const m of [...muscle.primary,...muscle.secondary])combined.set(m.muscle,Math.round(((combined.get(m.muscle)||0)+m.hardSets)*10)/10);
  const top=[...combined].map(([muscle,hardSets])=>({muscle,hardSets})).filter(m=>m.hardSets>0).sort((a,b)=>b.hardSets-a.hardSets);
  const weeksTrained=Math.max(1,summary.weekly.length);
  // The muscles the insights call out at zero are listed too, so they can be found here.
  const untrained=top.length?Object.keys(MUSCLE_HEADS).filter(m=>m!=="forearms"&&m!=="adductors"&&!(combined.get(m)>0)):[];
  const balanceFigure=top.length?renderMuscleFigure(head=>({kind:"heat",level:mapData.heads[head]||0}),{prefix:"balance",label:top.length>1?t("Body figure shaded by how much each muscle was trained: most for {most}, least for {least}",{most:muscleWord(top[0].muscle),least:muscleWord(top.at(-1).muscle)}):t("Body figure shaded by how much each muscle was trained: most for {most}",{most:muscleWord(top[0].muscle)})}):"";
  let most=1;for(const m of top)if(m.hardSets>most)most=m.hardSets;
  const muscleMapHTML=`<div class="muscle-map-controls"><label class="field-label">${t("Muscle map metric")} <select data-muscle-map-metric><option value="hardSets" ${muscleMapMetric==="hardSets"?"selected":""}>${t("Primary hard sets")}</option><option value="volume" ${muscleMapMetric==="volume"?"selected":""}>${t("Primary volume")}</option></select></label></div>${renderMuscleMap(mapData,{selected:muscleMapSelected,contributors})}`;
  const muscleRows=(entries,kind)=>entries.map(entry=>`<tr><td>${esc(muscleWord(entry.muscle))}</td><td>${entry.hardSets}</td><td>${entry.volume}</td><td>${kind}</td></tr>`).join("");
  const muscleHTML=`<section id="progress-muscles" class="section muscle-analytics" aria-label="${t("Muscle balance")}"><div class="section-heading"><h2>${t("Muscle balance")}</h2><span class="muted">${t("hard sets a week, helper work at half")}</span></div>
    ${top.length?`<div class="balance">${balanceFigure}<ul class="meter-list">${top.map(m=>`<li><span>${esc(muscleName(m.muscle))}</span><span class="meter" aria-hidden="true"><span style="width:${Math.round(m.hardSets/most*100)}%"></span></span><b title="${t("{count} hard sets in this range",{count:m.hardSets})}">${tidyNumber(m.hardSets/weeksTrained)}</b></li>`).join("")}</ul></div>${untrained.length?`<p class="muted balance-none">${t("Not trained in this range: {muscles}.",{muscles:listWords(untrained.map(muscleWord))})}</p>`:""}`:`<p class="empty">${t("Log working sets to see which muscles you train.")}</p>`}
    <details class="analytics-detail" data-disclosure="muscles" ${openDisclosures.has("muscles")?"open":""}><summary>${t("Body map &amp; details")}</summary>
    <details class="analytics-explanation"><summary>${t("How muscle estimates work")}</summary><p class="muted">${t("Primary sets count once; secondary credit is shown separately at 0.5 per hard set. Warm-ups are excluded; drop sets add volume but not hard sets. Unclassified exercises appear under Unknown. The figure shades each muscle head: an exercise that emphasises a head (overhead triceps work for the long head, for example) counts in full for that head and at half for the other heads of the same muscle. That split is this app&#39;s own estimate, not a measurement. Recovery on Today is also an estimate: a muscle is given 24 hours plus 6 hours for each hard set it did, up to 72 hours, with secondary work counted at half.")}</p></details>
    ${muscleMapHTML}
    <div class="stats"><div class="stat"><b>${muscle.hardSets}</b><small>${t("Total hard sets")}</small></div><div class="stat"><b>${muscle.unknown.hardSets}</b><small>${t("Unclassified hard sets")}</small></div></div>
    <details class="analytics-breakdown"><summary>${t("Detailed totals &amp; weekly trends")}</summary><div class="responsive-table"><table><caption>${t("Muscle totals ({unit})",{unit:muscle.unit})}</caption><thead><tr><th>${t("Muscle")}</th><th>${t("Hard sets")}</th><th>${t("Volume")}</th><th>${t("Credit")}</th></tr></thead><tbody>${muscleRows(muscle.primary,t("Primary"))}${muscleRows(muscle.secondary,t("Secondary (0.5)"))}${muscleRows([{...muscle.unknown,muscle:t("Unknown")}],t("Unclassified"))}</tbody></table></div>
    <h4>${t("Primary hard-set trend")}</h4>${muscle.weekly.length?chartSVG(muscle.weekly.map(w=>({x:Date.parse(w.week+"T12:00:00Z"),y:w.primary.reduce((sum,m)=>sum+m.hardSets,0)})),"var(--accent-line)",t("primary hard sets")):""}
    <h4>${t("Weekly muscle training")}</h4>${muscle.weekly.length?muscle.weekly.map(w=>`<details><summary>${t("Week of {week}",{week:esc(w.week)})}</summary><table><tbody>${muscleRows(w.primary,t("Primary"))}${muscleRows(w.secondary,t("Secondary"))}${muscleRows([{...w.unknown,muscle:t("Unknown")}],t("Unclassified"))}</tbody></table></details>`).join(""):`<p class="empty">${t("No muscle-volume data in this range.")}</p>`}</details></details>
  </section>`;
  return `${glossary(["hard","volume"],summary.unit)}${progressInsights()}${weeklyVolume()}${analyticsFilterBar(filter,"progress-range")}${analyticsHTML}${muscleHTML}`;
}
function viewLifts(){
  if(!S.sessions.length)return progressEmpty(t("Your strength trends appear here once you've logged a session."));
  const filter=S.analyticsFilter||{from:"",to:"",workout:"",exercise:""};
  const {filtered}=cachedAnalytics(S.sessions,{...filter,unit:S.bodyUnit||"kg"});
  const names = [...new Set(filtered.flatMap(s => (s.exercises||[]).map(e => e.name)).filter(n=>!filter.exercise||n===filter.exercise))].sort();
  if (!names.length) return `${analyticsFilterBar(filter)}<div class="empty">${t("Your strength trends appear here once you've logged a session.")}</div>`;
  if (!names.includes(S.progressEx)) S.progressEx = sortSessions(filtered).flatMap(s=>(s.exercises||[]).map(e=>e.name)).find(n=>names.includes(n))||names[0];
  const records=cachedRecords(filtered,S.progressEx,S.bodyUnit||"kg");
  const pts = [];
  let best=0, heaviest=0;
  const pu = S.bodyUnit || DEFAULT_UNIT;
  sortSessions(filtered).reverse().forEach(s => { const e=(s.exercises||[]).find(x=>x.name===S.progressEx); if(!e) return;
    const eu = exUnit(e, s);
    let top=0; e.sets.forEach(x=>{const w=num(x.w),r=num(x.r);if(measureOf(e)!=="reps"||x.type==="warmup"||x.completed===false||w==null||w<0||r==null||!Number.isInteger(r)||r<=0)return;const converted=conv(w,eu,pu)||0;top=Math.max(top,e1rm(converted,r));heaviest=Math.max(heaviest,converted);});
    if (top>0){ pts.push({x:new Date(s.date+"T12:00:00").getTime(), y:top}); best=Math.max(best,top);} });
  const first = pts[0] ? pts[0].y : 0, last = pts.length ? pts[pts.length-1].y : 0;
  const change = first ? Math.round(((last-first)/first)*100) : 0;
  const record=(label,value,note)=>`<div class="pr-card"><span class="eyebrow">${label}</span><strong>${value}</strong>${note?`<small class="muted">${note}</small>`:""}</div>`;
  return `${glossary(["e1rm","volume"],pu,t("Calculated for the selected exercise in matching sessions. Warm-up sets are excluded; drop sets contribute to volume. Ties share the record; estimated 1RM is calculated, not measured."))}<section class="section lift-hero" aria-label="${t("Estimated one-rep max trend")}"><div class="lift-controls"><label class="field-label lift-picker">${t("Exercise")}<select aria-label="${t("Exercise")}" data-act="progressEx">${[...names].sort((a,b)=>exLabel(a).localeCompare(exLabel(b),intlLocale())).map(n=>`<option value="${esc(n)}" ${n===S.progressEx?"selected":""}>${exName(n)}</option>`).join("")}</select></label>${analyticsFilterBar(filter)}</div><p class="eyebrow">${t("Best estimated one-rep max")}</p><div class="lift-value"><b>${tidyNumber(best)}</b><span>${esc(pu)}</span>${pts.length>1?`<span class="delta ${change>0?"up":change<0?"down":""}">${change>0?"▲ ":change<0?"▼ ":""}${t("{percent}% since first log",{percent:Math.abs(change)})}</span>`:""}</div>${chartSVG(pts, "var(--accent-line)", t("{unit} estimated 1RM",{unit:pu}))}</section>
   <div class="lift-side"><section class="pr-summary" aria-label="${t("Personal records")}"><h3>${t("Personal records")}</h3><div class="pr-grid">${record(t("Heaviest"),records.heaviest?String(Math.round(records.heaviest.value*100)/100)+" "+records.unit:"—",records.heaviest?t("× {reps}, {date}",{reps:records.heaviest.reps,date:esc(fmtDate(records.heaviest.date))}):"")}${record(t("Most reps"),records.mostReps?records.mostReps.value:"—",records.mostReps?t("at {weight} {unit}, {date}",{weight:tidyNumber(records.mostReps.weight),unit:records.unit,date:esc(fmtDate(records.mostReps.date))}):"")}${record(t("Most volume in one session"),records.sessionVolume&&!isAssisted(S.progressEx)?fmtNum(Math.round(records.sessionVolume.value))+" "+records.unit:"—","")}</div></section>${progressHighlights(filtered)}</div>`;
}
function viewBody(){
  const filter=S.analyticsFilter||{from:"",to:"",workout:"",exercise:""};
  const bu = S.body.length ? bodyUnitOf(S.body[S.body.length-1]) : (S.bodyUnit || "kg");
  const visibleBody=S.body.filter(b=>(!filter.from||b.date>=filter.from)&&(!filter.to||b.date<=filter.to));
  const bpts = visibleBody.filter(b=>num(b.weight)).map(b=>({x:new Date(b.date+"T12:00:00").getTime(), y:conv(b.weight, bodyUnitOf(b), bu)}));
  const wpts = visibleBody.filter(b=>num(b.waist)).map(b=>({x:new Date(b.date+"T12:00:00").getTime(), y:waistShown(num(b.waist))}));
  const recent = visibleBody.slice().reverse().slice(0,8).map(b => `<li><span>${esc(fmtDate(b.date))}</span><span>${b.weight?esc(b.weight)+" "+bodyUnitOf(b):""}${b.weight&&b.waist?listComma():""}${b.waist?(waistUnit()==="in"?t("{waist} in waist",{waist:esc(fmtNum(waistShown(num(b.waist))))}):t("{waist} cm waist",{waist:esc(fmtNum(num(b.waist)))})):""}${BODY_EXTRAS.filter(([k])=>num(b[k])).map(([k,l])=>listComma()+esc(t(l))+" "+esc(fmtNum(waistShown(num(b[k]))))+" "+waistUnit()).join("")}</span>
    <button class="link-btn quiet-delete" data-act="delbody" data-id="${esc(b.id)}" aria-label="${t("Delete body entry {date}",{date:esc(fmtDate(b.date))})}">${t("Delete")}</button></li>`).join("");
  return `<section id="progress-body" class="section progress-body" aria-labelledby="body-heading"><h2 id="body-heading" class="section-title">${t("Log a measurement")}</h2>
      <div class="form-row">
        <label class="field-label">${t("Date")}<input type="date" id="bDate" value="${today()}"></label>
        <div class="field-label weight-field"><label for="bWeight">${t("Weight")}</label><span class="field-pair"><input type="text" inputmode="decimal" autocomplete="off" id="bWeight"${sortBody(S.body).filter(b=>num(b.weight)>0).length?' aria-describedby="bWeight-last"':""}><select id="bUnit" aria-label="${t("Body weight unit")}">${["kg","lb"].map(u=>`<option ${u===(S.bodyUnit||bu)?"selected":""}>${u}</option>`).join("")}</select></span>${(()=>{const lb=sortBody(S.body).filter(b=>num(b.weight)>0).at(-1);return lb?`<small class="field-help" id="bWeight-last">${t("Last: {weight} {unit} on {date}",{weight:esc(lb.weight),unit:esc(bodyUnitOf(lb)),date:esc(fmtDate(lb.date))})}</small>`:"";})()}</div>
        <label class="field-label">${waistUnit()==="in"?t("Waist (in)"):t("Waist (cm)")}<input type="text" inputmode="decimal" autocomplete="off" id="bWaist" placeholder="${t("optional")}"></label>
      </div>${bodyExtraFields()}
      <div class="row-actions"><button class="btn primary" data-act="addbody">${t("Add entry")}</button></div>
      <p class="muted">${t("Weigh in a few mornings a week. The trend matters more than any single day.")}</p></section>
      ${bpts.length ? `<section class="section"><h2 class="section-title">${t("Body weight")}</h2>${chartSVG(bpts,"var(--accent-line)",bu)}</section>` : ""}
      ${wpts.length ? `<section class="section"><h2 class="section-title">${t("Waist")}</h2>${chartSVG(wpts,"var(--muted)",waistUnit())}</section>` : ""}
      ${BODY_EXTRAS.map(([k,l])=>{const pts=visibleBody.filter(b=>num(b[k])).map(b=>({x:new Date(b.date+"T12:00:00").getTime(),y:waistShown(num(b[k]))}));return pts.length>=2?`<section class="section"><h2 class="section-title">${t(l)}</h2>${chartSVG(pts,"var(--muted)",waistUnit())}</section>`:"";}).join("")}
      <section class="section"><h2 class="section-title">${t("Recent entries")}</h2>${recent ? `<ul class="list">${recent}</ul>` : `<div class="empty">${t("No body entries yet.")}</div>`}</section>${photoSection()}`;
}

function viewData(){
  return `<div class="data-grid" role="region" aria-label="${t("Backup and restore settings")}"><div class="section stack"><h2 class="section-title">${t("Back up this device")}</h2>${backupStatus()}
    <p class="muted">${t("Puts your workouts, schedules, drafts and settings in one file you can keep anywhere.")} ${t("Progress photos and your answers under You stay on this device.")}</p><button class="btn primary" data-act="export">${t("Export a backup file")}</button>${autoBackupBlock()}
    <textarea id="exportOut" readonly hidden aria-label="${t("Exported JSON")}"></textarea><button class="btn" data-act="copyexport" id="copyBtn" hidden>${t("Copy the backup as text")}</button></div>
    <div class="section stack"><h2 class="section-title">${t("Restore a backup")}</h2><p class="muted">${t("Works offline, with a backup from any version of Gym Tracker. The whole file is checked before anything changes.")}</p><label class="file-label">${t("Choose backup file")}<input type="file" id="importFile" accept="application/json,.json" aria-label="${t("Choose JSON backup")}"></label>
    <label class="field-label">${t("Import mode")}<select id="importMode" aria-describedby="import-mode-help"><option value="merge">${t("Add to what's here")}</option><option value="replace">${t("Replace everything here")}</option></select></label><p id="import-mode-help" class="muted">${t("Adding keeps what's here and brings in the rest. Replacing deletes anything that isn't in the backup, so export one first.")}</p><p id="importResult" role="status" aria-live="polite" aria-atomic="true" hidden></p><details class="sheet-more paste-backup" data-disclosure="paste-backup" ${openDisclosures.has("paste-backup")?"open":""}><summary>${t("Paste a backup as text")}</summary><textarea id="importText" placeholder="${t("Paste the backup text here…")}" aria-label="${t("Backup text")}"></textarea></details><button class="btn" data-act="import">${t("Review and import backup")}</button></div></div>
    <details class="section program-details sheet-more"><summary>${t("Starter program file")}</summary><div><h2 class="section-title">${t("Your workouts, one simple file.")}</h2><p class="muted">${t("Loaded from <code>ppl-default-workouts.json</code> ({source})",{source:esc(programSource==="JSON file"?t("JSON file"):programSource==="Selected JSON file"?t("Selected JSON file"):programSource==="Saved program, file unavailable"?t("Saved program, file unavailable"):programSource)})}</p><p class="muted">${t("These are starter workouts. Use Plan {arrow} Schedule to choose your own order, rest days and weekly or repeating split.",{arrow:'<span class="dir-icon">→</span>'})}</p><div class="rotation">${ORDER.map(id=>`<span class="chip type-${colourOf(BASE_DAY[id])}">${esc(BASE_DAY[id].name)}</span>`).join('<span class="dir-icon">→</span>')}</div></div><div class="stack"><button class="btn" data-act="reloadprogram">${t("Reload program")}</button><label class="file-label">${t("Load program JSON")}<input type="file" id="programFile" accept="application/json,.json" aria-label="${t("Load default workout program")}"></label></div></details>`;
}
function updateSessionMeter(){
  if (S.tab !== "log" || S.editing || S.scheduleEditing || S.manageSchedules || !S.ready) return;
  // One progress measure everywhere: sets explicitly marked done.
  const {done,total} = draftProgress(getDraft(S.dayId));
  const caption = $("#loggedSets"), meter = $("[data-session-meter]");
  if (caption) caption.textContent = done;
  if (meter) { meter.max = total || 1; meter.value = done; }
}
function programError(){
  setStatus(t("Program file needed"));
  $("#app").innerHTML = `<div class="empty load-error"><h2>${t("Let’s load your program.")}</h2><p>${t("Place <code>ppl-default-workouts.json</code> next to <code>index.html</code> on GitHub Pages. If you opened this HTML directly, choose the program file below.")}</p><button class="btn" data-act="retryprogram">${t("Try again")}</button><label class="file-label">${t("Choose program JSON")}<input type="file" id="programFile" accept="application/json,.json" aria-label="${t("Choose default workout program")}"></label></div>`;
}
async function initApp(){ translateShell(); setStatus(t("Loading program…")); if (await loadProgram()) { await initStore(); } else programError(); }
async function useProgramFile(file){
  try {
    const j = JSON.parse(await file.text()); applyProgram(j); programSource = "Selected JSON file";
    try { localStorage.setItem(PROGRAM_CACHE, JSON.stringify(j)); } catch {}
    if (!S.ready) { await initStore(); } else { ensureSchedules(); S.dayId = nextDayId(); render(); }
    toast(t("Program loaded"));
  } catch { toast(t("That file is not a valid workout program.")); }
}

/* ---------- events ---------- */
// Browsing between views should behave like navigation without a network request.
const NAV_VIEWS=new Set(["home","log","progress","lifts","body","plan","exercises","more","history","data","calendar","library","review","summary"]);
function navigateView(tab,{record=true}={}){
 if((tab==="review"&&!sessionReview)||(tab==="summary"&&!savedSummary))tab="home";
 if(tab==="calendar"){historyMode="calendar";tab="history";}
 if(!NAV_VIEWS.has(tab)||tab===S.tab){if(sheet){sheet=null;render();}return;}
 if(S.tab==="review")sessionReview=null;
 exerciseQuery="";
 sheet=null;restOverlayOpen=false;
 if(S.tab==="log"&&S.ready&&saveStatus==="pending")void flushDrafts();
 if(record&&typeof history!=="undefined")history.pushState({...history.state,gtView:tab},"",location.href);
 S.tab=tab;S.armedDelete=null;render();window.scrollTo({top:0});
}
if(typeof history!=="undefined")history.replaceState({...history.state,gtView:S.tab},"",location.href);
window.addEventListener("popstate",event=>{
 const tab=event.state?.gtView;
 if(NAV_VIEWS.has(tab))navigateView(tab,{record:false});
});
// The settings button toggles: a second tap returns to the screen it was opened from.
let settingsReturn="home";
/* ---------- first-run tour ---------- */
// Five stops, drawn as a chalk tally: four strokes, then the fifth strikes them
// through, like the app icon. Seen/dismissed is a per-device UI flag, not training
// data, so it lives in localStorage rather than the v4 backup.
const TOUR_KEY="gt-tour-v1";
const tourSeen=()=>{try{return localStorage.getItem(TOUR_KEY)!==null;}catch{return true;}};
const markTour=value=>{try{localStorage.setItem(TOUR_KEY,value);}catch{}};
// Five steps, one tally. Each describes only what is on screen; a target may list fallbacks for a new log.
const TOUR=[
 {tab:"home",target:".today-workout",get label(){return t("Today");},get title(){return t("Start from Today");},
  get body(){return t("Your next workout waits here, with one button to start it. Scroll up for the week: what's planned, what's done and your rest days.");}},
 {tab:"plan",target:[".plan-overview","#app .subnav"],with:"#app .subnav",get label(){return t("Schedule");},get title(){return t("Your week, planned");},
  get body(){const mode=activeSchedule()?.mode;return mode==="weekly"?t("Your plan decides which workout comes up on Today. Tap a day to change it. Workouts and Exercises, in the tabs above, hold your workouts and over 900 exercises with photos."):mode?t("Your plan decides which workout comes up on Today. This one is a sequence: it moves to the next workout each time you train, whatever the day. Workouts and Exercises, in the tabs above, hold your workouts and over 900 exercises with photos."):t("Choose a plan here and Today will suggest a workout. Workouts and Exercises, in the tabs above, hold your workouts and over 200 exercises with photos.");}},
 {tab:"progress",target:[".progress-summary",".empty-start","#app .subnav"],get label(){return t("Progress");},get title(){return t("See what's improving");},
  get body(){return t("Once you've logged a few sessions, this page sums up your training in plain words. Lifts, History and Body, in the tabs above, hold your records, past sessions and body weight.");}},
 {tab:"more",target:".settings-form",get label(){return t("Settings");},get title(){return t("Make it yours");},
  get body(){return t("Light or dark, language, units, rest time and weight suggestions. Your log is saved only on this device, so now and then save a backup from Data and backups, further down.");}},
 {tab:"home",target:".today-workout",get label(){return t("Your first workout");},get title(){return t("Your first workout");},
  get body(){return t("Tap Start and the session opens full screen. Enter the weight and reps, tick each set when it's done, and the rest timer starts by itself. Finish shows a review before anything is saved.");}}
];const TALLY_STROKES=["M7 5L6 27","M14 4.5L13.4 27.5","M21 5L20.6 27","M28 4.8L27.4 27.2","M3 22.5L33 8.5"];
function tallyMark(lit,fresh=-1){
 return `<svg class="tally" viewBox="0 0 36 32" aria-hidden="true">${TALLY_STROKES.map((d,k)=>`<path d="${d}" pathLength="1" class="${k<lit?"is-lit":""}${k===fresh?" is-fresh":""}"/>`).join("")}</svg>`;
}
// One tally of five per five steps; `step` strokes are drawn and the newest one animates.
function tourTally(step,fresh){
 return `<span class="tally-row">${Array.from({length:Math.ceil(TOUR.length/5)},(_,g)=>tallyMark(step-g*5,fresh<0?-1:fresh-g*5)).join("")}</span>`;
}
// var, not let: views read tourStep and may render before this line runs.
var tourStep=-1,tourReturnFocus=null,tourPlaceTimer=0;
function tourTarget(){
 const step=TOUR[tourStep];
 if(!step)return null;
 // A step may list fallbacks: a new log has no summary yet, so ring the section switcher instead.
 for(const sel of [].concat(step.target)){const el=[...document.querySelectorAll(sel)].find(el=>el.getClientRects().length);if(el)return el;}
 return null;
}
function placeTour(){
 const layer=document.getElementById("tour-layer");if(!layer||tourStep<0)return;
 const spot=layer.querySelector(".tour-spot"),card=layer.querySelector(".tour-card"),scrim=layer.querySelector(".tour-scrim"),el=tourTarget();
 const wide=matchMedia("(min-width: 760px)").matches;
 card.classList.toggle("is-floating",wide&&!!el);
 if(!el){spot.hidden=true;scrim.classList.add("is-dim");card.style.top=card.style.left="";return;}
 spot.hidden=false;scrim.classList.remove("is-dim");
 let r=el.getBoundingClientRect();const pad=8,also=TOUR[tourStep].with&&document.querySelector(TOUR[tourStep].with);
 if(also?.getClientRects().length){const e=also.getBoundingClientRect(),top=Math.min(r.top,e.top),bottom=Math.max(r.bottom,e.bottom),left=Math.min(r.left,e.left),right=Math.max(r.right,e.right);r={top,bottom,left,right,width:right-left,height:bottom-top};}
 // On a phone the card covers the lower screen, so bring the ring's top just under the top edge.
 if(!wide){const free=card.getBoundingClientRect().top-12,before=scrollY;if((r.top<24||r.bottom>free)&&Math.abs(r.top-28)>4){scrollBy(0,r.top-28);if(scrollY!==before)return placeTour();}}
 // Keep the ring inside the part of the screen the card leaves free.
 const floor=wide?innerHeight-8:card.getBoundingClientRect().top-12;
 const top=Math.max(12,r.top-pad),bottom=Math.max(top+40,Math.min(floor,r.bottom+pad));
 Object.assign(spot.style,{top:top+"px",left:Math.max(4,r.left-pad)+"px",width:Math.min(innerWidth-8,r.width+pad*2)+"px",height:(bottom-top)+"px"});
 if(wide){
  const cw=card.offsetWidth,ch=card.offsetHeight;
  // Below the ring, else above it, else tucked into its lower right corner so the heading stays visible.
  let y=bottom+16,x=r.left;
  if(y+ch>innerHeight-16){y=top-ch-16;if(y<16){y=innerHeight-ch-16;x=r.right-cw-16;}}
  card.style.top=Math.max(16,y)+"px";card.style.left=Math.min(Math.max(16,x),innerWidth-cw-16)+"px";
 }else card.style.top=card.style.left="";
}
function queueTourPlace(){
 if(tourStep<0)return;
 clearTimeout(tourPlaceTimer);
 requestAnimationFrame(placeTour);
 // Screens animate in; measure again once they have settled.
 tourPlaceTimer=setTimeout(placeTour,460);
}
function showTourStep(i,{forward=true}={}){
 tourStep=i;const step=TOUR[i],last=i===TOUR.length-1;
 sheet=null;
 if(S.tab!==step.tab)navigateView(step.tab);else render();
 const layer=document.getElementById("tour-layer");
 layer.innerHTML=`<div class="tour-scrim"></div><div class="tour-spot" hidden></div>
 <section class="tour-card" role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-body" tabindex="-1">
  <div class="tour-meta">${tourTally(i+1,forward?i:-1)}<span class="tour-count">${t("Tour {step} of {total}",{step:i+1,total:TOUR.length})}</span><button type="button" class="tour-skip" data-tour="skip">${t("Skip tour")}</button></div>
  <h2 id="tour-title">${esc(step.title)}</h2><p id="tour-body">${esc(step.body)}</p>
  <div class="tour-actions">${i?`<button type="button" class="btn ghost" data-tour="back">${t("Back a step")}</button>`:"<span></span>"}<button type="button" class="btn primary" data-tour="next">${last?t("Got it"):t("Next: {label}",{label:esc(TOUR[i+1].label)})}</button></div>
 </section>`;
 const el=tourTarget();
 if(el){const y=el.getBoundingClientRect().top+scrollY-(matchMedia("(min-width: 760px)").matches?120:88);window.scrollTo({top:Math.max(0,y)});}
 layer.querySelector(".tour-card").focus();
 queueTourPlace();
}
function startTour(){
 if(tourStep>=0)return;
 tourReturnFocus=document.activeElement;
 const layer=document.createElement("div");layer.id="tour-layer";document.body.append(layer);
 document.documentElement.classList.add("touring");
 showTourStep(0);
}
function endTour(how){
 if(tourStep<0)return;
 markTour(how);tourStep=-1;clearTimeout(tourPlaceTimer);
 document.getElementById("tour-layer")?.remove();document.documentElement.classList.remove("touring");
 if(how==="done"){
  if(S.tab!=="home")navigateView("home");else render();
  window.scrollTo({top:0});
  (document.querySelector('.today-workout .btn.primary')||document.querySelector('.today-workout button')||document.querySelector('nav.tabs button'))?.focus();
 }else{render();(tourReturnFocus?.isConnected?tourReturnFocus:document.querySelector(".settings-launch"))?.focus();}
}
// First run: pick a language, answer two setup questions, then take the tour or go straight in.
const WELCOME_KEY="gt-welcome-v1",WELCOME_LANGS=[["en","English"],["fr","Français"],["ar","العربية"]];
var welcomeWeightChecked="",welcomeStep=-1,welcomeChoice={unit:null,start:"new",goal:"muscle",place:"gym",equip:new Set(WELCOME_PLACES[0][2]),days:3,minutes:45,name:"",weight:"",level:1,focus:new Set(),avoid:new Set()};
// Someone who already has a plan skips the questions that build one, so their setup is three steps shorter.
function welcomeSteps(){return ["lang","unit","plan",...(welcomeChoice.start==="new"?["goal","level","equip","days","focus"]:[]),"done"];}
const welcomeAt=name=>welcomeSteps().indexOf(name);
function welcomeSeen(){try{return !!localStorage.getItem(WELCOME_KEY)||tourSeen();}catch{return true;}}
function maybeWelcome(){if(typeof document.getElementById==="function"&&welcomeStep<0&&S.ready&&!welcomeSeen()&&!welcomeHasData())showWelcome(0);}
// Anything the person has already made or chosen means they are not new, and setup must not replace it.
function welcomeHasData(){return !!(S.sessions.length||S.custom.length||S.body.length||S.activeScheduleId||Object.keys(S.drafts||{}).length);}
function welcomePlans(){
 return [["new",t("No, I'm new to this"),t("We'll ask what your gym has and build your first workout."),t("New"),"accent"],
  ["self",t("Yes, I have a plan"),t("Start with an empty plan and enter your own workouts."),"+","none"]];
}
// A bar that gains a plate with each question, and its collar on the last screen. Longer setups share the same four marks.
function welcomeLoader(i,total){
 const p=total>1?Math.round(i/(total-1)*3):0;
 return `<div class="welcome-loader" aria-hidden="true"><span class="loader-bar"></span>${[0,1,2].map(k=>`<span class="loader-plate p${k}${k<=p?" is-on":""}${k===p?" is-new":""}"></span>`).join("")}<span class="loader-collar${p>=3?" is-on":""}${p===3?" is-new":""}"></span></div>`;
}
// The big plate behind the screens turns a notch with each step.
function welcomeBackdrop(){
 return `<svg class="welcome-plate" viewBox="0 0 400 400" aria-hidden="true"><defs><path id="plate-arc" d="M200 200m-150 0a150 150 0 1 1 300 0a150 150 0 1 1-300 0"/></defs>
  <circle cx="200" cy="200" r="196" class="rim"/><circle cx="200" cy="200" r="178"/><circle cx="200" cy="200" r="118"/><circle cx="200" cy="200" r="62"/><circle cx="200" cy="200" r="26" class="bore"/>
  <text><textPath href="#plate-arc" startOffset="0">GYM TRACKER</textPath><textPath href="#plate-arc" startOffset="25%">20 KG</textPath><textPath href="#plate-arc" startOffset="50%">GYM TRACKER</textPath><textPath href="#plate-arc" startOffset="75%">45 LB</textPath></text></svg>`;
}
// loaded: how many of the three plates a side are on the bar (all three unless a share of the work was skipped).
function barbell(cls,loaded=3){
 const plates=[[26,150],[20,128],[14,100]];let left="",right="",x=96;
 plates.forEach(([w,h],k)=>{const off=k>=loaded?" is-off":"";left+=`<rect class="bb-plate l${k}${off}" x="${x-w}" y="${90-h/2}" width="${w}" height="${h}" rx="5"/>`;right+=`<rect class="bb-plate r${k}${off}" x="${640-x}" y="${90-h/2}" width="${w}" height="${h}" rx="5"/>`;x-=w+5;});
 return `<svg class="${cls}" viewBox="0 0 640 180" aria-hidden="true"><rect class="bb-bar" x="0" y="84" width="640" height="12" rx="6"/><rect class="bb-sleeve" x="0" y="80" width="112" height="20" rx="6"/><rect class="bb-sleeve" x="528" y="80" width="112" height="20" rx="6"/><rect class="bb-stop" x="100" y="68" width="12" height="44" rx="4"/><rect class="bb-stop" x="528" y="68" width="12" height="44" rx="4"/>${left}${right}</svg>`;
}
function welcomeMarkup(){
 const i=welcomeStep,steps=welcomeSteps(),total=steps.length,step=steps[i],last=i===total-1,count=`<p class="welcome-count">${t("Setup {n} of {total}",{n:i+1,total})}</p>`;
 const top=`<div class="welcome-top">${welcomeLoader(i,total)}${count}${!last?`<button type="button" class="welcome-skip" data-welcome="skip">${t("Skip setup")}</button>`:""}</div>`;
 const pick=(attr,value,on,inner)=>`<button type="button" class="pick welcome-pick${on?" is-on":""}" data-welcome-${attr}="${value}" aria-pressed="${on}">${inner}</button>`;
 let body="";
 if(step==="lang")body=`<p class="welcome-brand"><img src="./assets/icons/icon.svg" alt="" width="28" height="28">Gym Tracker</p><h1 id="welcome-title" tabindex="-1">${t("Choose your language")}</h1>
  <div class="welcome-langs">${WELCOME_LANGS.map(([code,name])=>`<button type="button" class="welcome-lang${lang()===code?" is-on":""}" data-welcome-lang="${code}" lang="${code}" dir="${code==="ar"?"rtl":"ltr"}" aria-pressed="${lang()===code}"><span>${name}</span><svg viewBox="0 0 120 10" preserveAspectRatio="none" aria-hidden="true"><path d="M2 6.5C30 3.5 70 3 118 5.5" pathLength="1"/></svg></button>`).join("")}</div>
  <p class="welcome-note">${t("You can change this later in Settings.")}</p>`;
 else if(step==="unit")body=`<h1 id="welcome-title" tabindex="-1">${t("Metric or imperial?")}</h1>
  <p class="welcome-lead">${t("Weights, distances and body weight use these units. You can change this in Settings.")}</p>
  <div class="welcome-units">${[["kg",t("Metric"),"20",t("Kilograms and meters")],["lb",t("Imperial"),"45",t("Pounds and yards")]].map(([v,label,stamp,detail])=>`<button type="button" class="welcome-unit${welcomeChoice.unit===v?" is-on":""}" data-welcome-unit="${v}" aria-pressed="${welcomeChoice.unit===v}" aria-label="${label}" aria-describedby="unit-${v}-detail"><span class="unit-plate" aria-hidden="true"><b>${stamp}</b><i>${v}</i></span><span class="unit-name">${label}<small id="unit-${v}-detail">${detail}</small></span></button>`).join("")}</div>`;
 else if(step==="plan")body=`<h1 id="welcome-title" tabindex="-1">${t("Do you already have a plan?")}</h1>
  <p class="welcome-lead">${t("If you do, you can enter it yourself. If not, we'll build a first workout for you. Every workout and day can be changed later in Plan.")}</p>
  <div class="welcome-picks">${welcomePlans().map(([v,label,desc,badge,tone])=>pick("start",v,welcomeChoice.start===v,`<span class="badge ${tone==="none"?"badge-quiet":"badge-"+tone}">${badge}</span><span><strong>${label}</strong><small>${desc}</small></span>`)).join("")}</div>
  <button type="button" class="link-btn welcome-restore" data-welcome="restore">${t("Moving from another phone? Restore a backup")}</button>`;
 else if(step==="you")body=`<h1 id="welcome-title" tabindex="-1">${t("A little about you")}</h1>
  <p class="welcome-lead">${t("Both are optional. Your name is for a hello on Today, and your weight starts your body log. They stay on this device.")}</p>
  <div class="welcome-fields"><label class="field-label">${t("Your first name")}<input type="text" maxlength="40" autocomplete="given-name" data-welcome-field="name" value="${esc(welcomeChoice.name)}"></label>
  <label class="field-label">${t("Body weight ({unit})",{unit:esc(unitWord(welcomeChoice.unit||"kg"))})}<input type="text" inputmode="decimal" maxlength="6" data-welcome-field="weight" value="${esc(welcomeChoice.weight)}" aria-describedby="welcome-weight-help"></label><small class="field-help" id="welcome-weight-help">${t("Leave it empty if you'd rather not say.")}</small></div>`;
 else if(step==="level")body=`<h1 id="welcome-title" tabindex="-1">${t("How much have you lifted before?")}</h1>
  <p class="welcome-lead">${t("This sets which exercises you start with and how many sets. Pick the one that sounds most like you.")}</p>
  <div class="welcome-picks">${[[1,t("I'm new to this"),t("Less than six months of regular training. You start on machines and cables, which are the easiest to learn.")],
   [2,t("Some experience"),t("Six months to two years. You know the main lifts and train fairly often.")],
   [3,t("Experienced"),t("More than two years. Free weights come first, with an extra set on the big lifts.")]]
   .map(([v,label,desc])=>pick("level",v,welcomeChoice.level===v,`<span class="level-bars" aria-hidden="true">${[1,2,3].map(k=>`<i class="${k<=v?"is-on":""}"></i>`).join("")}</span><span><strong>${label}</strong><small>${desc}</small></span>`)).join("")}</div>`;
 else if(step==="focus")body=`<h1 id="welcome-title" tabindex="-1">${t("Anything to focus on, or go easy on?")}</h1>
  <p class="welcome-lead">${t("Both are optional. A focus adds an exercise for it to your workouts.")}</p>
  <p class="welcome-label" id="welcome-focus-label">${t("Focus on, up to two")}</p>
  <div class="welcome-places" role="group" aria-labelledby="welcome-focus-label">${Object.keys(FOCUS_AREAS).map(a=>`<button type="button" class="chip-btn" data-welcome-focus="${a}" aria-label="${t("Focus on {area}",{area:t(FOCUS_LABEL[a])})}" aria-pressed="${welcomeChoice.focus.has(a)}" ${!welcomeChoice.focus.has(a)&&welcomeChoice.focus.size>=2?"disabled":""}>${t(FOCUS_LABEL[a])}</button>`).join("")}</div>
  <p class="welcome-label" id="welcome-avoid-label">${t("Go easy on")}</p>
  <div class="welcome-places" role="group" aria-labelledby="welcome-avoid-label">${AVOID_AREAS.map(a=>`<button type="button" class="chip-btn" data-welcome-avoid="${a}" aria-label="${t("Go easy on {area}",{area:t(AVOID_LABEL[a])})}" aria-pressed="${welcomeChoice.avoid.has(a)}">${t(AVOID_LABEL[a])}</button>`).join("")}</div>
  <p class="welcome-note">${welcomeChoice.avoid.size?t("Exercises that load these areas are swapped for gentler ones. This is a general rule, not medical advice. If something hurts, stop and ask a professional."):t("Ticking an area swaps exercises that load it for gentler ones.")}</p>`;
 else if(step==="goal")body=`<h1 id="welcome-title" tabindex="-1">${t("What are you training for?")}</h1>
  <p class="welcome-lead">${t("This sets how many reps and sets you do, and how long you rest between sets. Not sure? Building muscle suits most beginners.")}</p>
  <div class="welcome-picks">${[["muscle",t("Build muscle"),t("3 sets of 8 to 12 reps, with 90 seconds' rest. A weight you could lift a couple more times."),"8–12"],
   ["strength",t("Get stronger"),t("Heavier weights for fewer reps: 3 sets of 5 to 8, with 2½ minutes' rest."),"5–8"],
   ["fitness",t("Get fit and stay healthy"),t("Lighter weights for more reps: 2 sets of 12 to 15, with a minute's rest."),"12–15"]]
   .map(([v,label,desc,reps])=>pick("goal",v,welcomeChoice.goal===v,`<span class="goal-reps" aria-hidden="true"><b>${reps}</b><i>${t("reps")}</i></span><span><strong>${label}</strong><small>${desc}</small></span>`)).join("")}</div>`;
 else if(step==="equip"){
  const none=welcomeChoice.place!=="body"&&!welcomeChoice.equip.size;
  body=`<h1 id="welcome-title" tabindex="-1">${t("Where do you train?")}</h1>
  <p class="welcome-lead">${t("Pick a place to fill in the list, then tick or untick anything. Body-weight moves are always included.")}</p>
  <div class="welcome-places" role="group" aria-label="${t("Where you train")}">${WELCOME_PLACES.map(([v,label])=>`<button type="button" class="chip-btn" data-welcome-place="${v}" aria-pressed="${welcomeChoice.place===v}">${t(label)}</button>`).join("")}</div>
  <div class="welcome-picks">${EQUIPMENT_CHOICES.map(([v,label,example,desc])=>pick("equip",v,welcomeChoice.equip.has(v),`<span class="equip-photo" aria-hidden="true">${exerciseThumbnail(example)}</span><span><strong>${t(label)}</strong><small>${t(desc)}</small></span>`)).join("")}</div>
  <p class="welcome-note">${welcomeChoice.place==="body"?t("Your plan will use body-weight moves you can do anywhere."):none?t("Nothing ticked yet, so we'll plan for a standard gym."):""}</p>`;
 }
 else if(step==="days"){
  const plan=tailoredPlan(),count=Math.max(...plan.workouts.map(w=>w.names.length));
  const split={2:t("Full body twice a week, with at least two days between."),3:t("Full body three times a week, with a rest day between each. The classic way to start."),4:t("Upper body and lower body on alternate days."),5:t("Upper, lower, upper, lower, then a full-body day.")}[plan.days];
  body=`<h1 id="welcome-title" tabindex="-1">${t("How often can you train?")}</h1>
  <p class="welcome-lead">${t("Plan for a normal week. Muscles grow on rest days, so more days isn't always better.")}</p>
  <p class="welcome-label" id="welcome-days-label">${t("Days a week")}</p>
  <div class="welcome-days" role="group" aria-labelledby="welcome-days-label">${[2,3,4,5].map(n=>`<button type="button" data-welcome-days="${n}" aria-pressed="${plan.days===n}" aria-label="${t("{n} days a week",{n})}">${n}</button>`).join("")}</div>
  <p class="welcome-note" aria-live="polite">${split}</p>
  <p class="welcome-label" id="welcome-minutes-label">${t("Time per workout")}</p>
  <div class="welcome-minutes seg" role="group" aria-labelledby="welcome-minutes-label">${[30,45,60].map(n=>`<button type="button" data-welcome-minutes="${n}" aria-pressed="${welcomeChoice.minutes===n}">${t("{n} min",{n})}</button>`).join("")}</div>
  <p class="welcome-note">${t("About {n} exercises a workout, with a few minutes to warm up.",{n:count})}</p>`;
 }
 else{
  const plan=welcomeChoice.start==="new"?tailoredPlan():null,today=(new Date().getDay()+6)%7;
  const week=plan?plan.at.map((o,k)=>`<li><span>${o===0?t("Today"):weekdayName((today+o)%7,"long")}</span><b>${t(WORKOUT_NAMES[plan.seq[k]])}</b></li>`).join(""):"";
  body=`${barbell("welcome-barbell")}<h1 id="welcome-title" tabindex="-1">${welcomeChoice.name.trim()?t("The bar is loaded, {name}",{name:esc(welcomeChoice.name.trim())}):t("The bar is loaded")}</h1>
  ${plan?`<p class="welcome-lead">${esc(plan.title)}. ${t("Rest {time} between sets.",{time:restLabel(plan.rest)})}</p><ol class="welcome-week">${week}</ol>
  ${plan.workouts.map(w=>`<div class="welcome-workout"><h2>${t(w.name)}</h2><ol class="welcome-lineup">${w.names.map(n=>`<li><span>${exName(n)}</span><small dir="ltr">${t("{sets} × {lo}–{hi}",{sets:w.sets,lo:w.reps[n][0],hi:w.reps[n][1]})}</small></li>`).join("")}</ol></div>`).join("")}${plan.workouts.some(w=>w.names.some(n=>w.reps[n][1]>WELCOME_GOALS[welcomeChoice.goal].c[1]))?`<p class="welcome-note">${t("Smaller moves, like curls, raises and core work, use a few more reps.")}</p>`:""}
  <p class="welcome-note">${t("Change any workout, day or number later in Plan.")}</p>`:""}
  <p class="welcome-lead">${t("Take a one-minute walk through the app: where to start a workout, how to plan your week, and where your progress and backups live.")}</p>`;
 }
 const actions=!last?`${i?`<button type="button" class="btn ghost" data-welcome="back">${t("Back a step")}</button>`:"<span></span>"}<button type="button" class="btn primary" data-welcome="next">${t("Continue")}</button>`
  :`<button type="button" class="btn ghost welcome-back" data-welcome="back">${t("Back a step")}</button><button type="button" class="btn ghost" data-welcome="notour">${t("Skip the tour")}</button><button type="button" class="btn primary" data-welcome="tour">${tallyMark(5)} ${t("Show me around")}</button>`;
 return `${welcomeBackdrop()}<div class="welcome-inner step-${i}">${top}<div class="welcome-body">${body}</div><div class="welcome-actions">${actions}</div></div>`;
}function showWelcome(i){
 welcomeStep=i;
 if(welcomeSteps()[i]==="unit"&&!welcomeChoice.unit)welcomeChoice.unit=S.defaultUnit||(/^en-(US|LR|MM)$/i.test(navigator.language||"")?"lb":"kg");
 let layer=document.getElementById("welcome");
 if(!layer){layer=document.createElement("section");layer.id="welcome";layer.setAttribute("role","dialog");layer.setAttribute("aria-modal","true");layer.setAttribute("aria-labelledby","welcome-title");document.body.append(layer);document.documentElement.classList.add("welcoming");}
 const plate=layer.querySelector(".welcome-plate");
 if(plate){layer.querySelector(".welcome-inner").outerHTML=welcomeMarkup().slice(welcomeBackdrop().length);}else layer.innerHTML=welcomeMarkup();
 layer.dataset.step=i;layer.dataset.stepName=welcomeSteps()[i]||"";layer.scrollTop=0;
 layer.querySelector("#welcome-title")?.focus({preventScroll:true});
}
// Saves the unit and the chosen starting plan. A weekly plan keeps rest days predictable for a beginner.
async function applyWelcome(){
 const unit=welcomeChoice.unit==="lb"?"lb":"kg";S.defaultUnit=unit;S.bodyUnit=unit;
 if(welcomeChoice.start==="new")S.globalRestSeconds=tailoredPlan().rest;
 if(!await writeLocal()){toast(t("Could not save preference. Try again."));return false;}
 const start=welcomeChoice.start,c=welcomeChoice;
 writeProfile(start==="new"?{name:c.name.trim(),level:c.level,goal:c.goal,place:c.place||(welcomeEquipment(c).size>=4?"gym":welcomeEquipment(c).has("dumbbell")?"home":"body"),days:c.days,minutes:c.minutes,focus:[...c.focus],avoid:[...c.avoid]}:{name:c.name.trim()});
 const weight=c.weight.trim()&&validWeightText(c.weight)?num(c.weight):null;
 if(weight&&weight>=20&&weight<=700){try{const d=today();await putBody({id:"b"+d,date:d,weight,waist:null,unit,createdAt:Date.now()});}catch{toast(t("Couldn't save. Try again."));}}
 try{
  if(start==="new"){
   // The workouts come from the goal, equipment, days and time they chose; only the result is saved, not the answers.
   const plan=tailoredPlan(),ids={};
   for(const w of plan.workouts){const saved=await saveStarter(w.key,t(w.name),w);if(!saved)return false;ids[w.key]=saved.id;}
   // The week starts on the day they set up, so a newcomer's first screen is a workout, not a rest day.
   const today=(new Date().getDay()+6)%7,days=Array(7).fill(null);plan.at.forEach((o,k)=>{days[(today+o)%7]=ids[plan.seq[k]];});
   const id="welcome-plan";
   await saveScheduleList([...S.schedules.filter(s=>s.id!==id),{id,name:plan.title,days,mode:"weekly",cursor:0}],id);
  }
 }catch(err){toast(err.message);return false;}
 return true;
}
function closeWelcome(){
 // "own" remembers they came with a plan of their own, so Today leads with entering it rather than a starter.
 try{localStorage.setItem(WELCOME_KEY,welcomeStep>=0&&welcomeChoice.start!=="new"?"own":"done");if(!localStorage.getItem(STARTED_KEY))localStorage.setItem(STARTED_KEY,today());}catch{/* Private mode: the flow simply shows again next time. */}
 welcomeStep=-1;const leaving=document.getElementById("welcome");document.documentElement.classList.remove("welcoming");
 if(leaving){if(matchMedia("(prefers-reduced-motion: reduce)").matches)leaving.remove();else{leaving.classList.add("welcome-leaving");leaving.inert=true;setTimeout(()=>leaving.remove(),320);}}
 if(S.tab!=="home")navigateView("home");else render();window.scrollTo({top:0});
}
document.addEventListener("change",event=>{const f=event.target?.dataset?.profileField;if(!f)return;writeProfile({[f]:["level","days","minutes"].includes(f)?(+event.target.value||null):event.target.value.trim()});if(f!=="name")render();});
document.addEventListener("input",event=>{const f=event.target?.dataset?.welcomeField;if(f&&welcomeStep>=0)welcomeChoice[f]=event.target.value;});
document.addEventListener("click",async event=>{
 const b=event.target.closest?.("#welcome button");if(!b||welcomeStep<0)return;
 if(b.dataset.welcomeLang){setLanguage(b.dataset.welcomeLang);return;}
 if(b.dataset.welcomeUnit){welcomeChoice.unit=b.dataset.welcomeUnit;showWelcome(welcomeAt("unit"));document.querySelector(`[data-welcome-unit="${welcomeChoice.unit}"]`)?.focus();return;}
 if(b.dataset.welcomeStart){welcomeChoice.start=b.dataset.welcomeStart;showWelcome(welcomeAt("plan"));document.querySelector(`[data-welcome-start="${welcomeChoice.start}"]`)?.focus();return;}
 if(b.dataset.welcomeGoal){welcomeChoice.goal=b.dataset.welcomeGoal;showWelcome(welcomeStep);document.querySelector(`[data-welcome-goal="${welcomeChoice.goal}"]`)?.focus();return;}
 if(b.dataset.welcomePlace){const p=WELCOME_PLACES.find(([v])=>v===b.dataset.welcomePlace);welcomeChoice.place=p[0];welcomeChoice.equip=new Set(p[2]);showWelcome(welcomeStep);document.querySelector(`[data-welcome-place="${p[0]}"]`)?.focus();return;}
 if(b.dataset.welcomeLevel){welcomeChoice.level=+b.dataset.welcomeLevel;showWelcome(welcomeStep);document.querySelector(`[data-welcome-level="${welcomeChoice.level}"]`)?.focus();return;}
 if(b.dataset.welcomeFocus){const a=b.dataset.welcomeFocus;welcomeChoice.focus.has(a)?welcomeChoice.focus.delete(a):welcomeChoice.focus.size<2&&welcomeChoice.focus.add(a);showWelcome(welcomeStep);document.querySelector(`[data-welcome-focus="${a}"]`)?.focus();return;}
 if(b.dataset.welcomeAvoid){const a=b.dataset.welcomeAvoid;welcomeChoice.avoid.has(a)?welcomeChoice.avoid.delete(a):welcomeChoice.avoid.add(a);showWelcome(welcomeStep);document.querySelector(`[data-welcome-avoid="${a}"]`)?.focus();return;}
 if(b.dataset.welcomeDays){welcomeChoice.days=+b.dataset.welcomeDays;showWelcome(welcomeStep);document.querySelector(`[data-welcome-days="${welcomeChoice.days}"]`)?.focus();return;}
 if(b.dataset.welcomeMinutes){welcomeChoice.minutes=+b.dataset.welcomeMinutes;showWelcome(welcomeStep);document.querySelector(`[data-welcome-minutes="${welcomeChoice.minutes}"]`)?.focus();return;}
 if(b.dataset.welcomeEquip){const e=b.dataset.welcomeEquip;welcomeChoice.place=null;welcomeChoice.equip.has(e)?welcomeChoice.equip.delete(e):welcomeChoice.equip.add(e);const at=welcomeStep;showWelcome(at);document.querySelector(`[data-welcome-equip="${e}"]`)?.focus();return;}
 const act=b.dataset.welcome;
 if(act==="back")showWelcome(welcomeStep-1);
 else if(act==="next"){
  if(welcomeSteps()[welcomeStep]==="you"&&welcomeChoice.weight.trim()){const w=num(welcomeChoice.weight);if(!validWeightText(welcomeChoice.weight)||!w||w<20||w>700){fieldError(document.querySelector('[data-welcome-field="weight"]'),t("Enter numbers only, like 72.5 or 72,5."));return;}
  const kg=welcomeChoice.unit==="lb"?w*0.4536:w;
  if((kg<35||kg>250)&&welcomeWeightChecked!==welcomeChoice.weight.trim()){welcomeWeightChecked=welcomeChoice.weight.trim();fieldError(document.querySelector('[data-welcome-field="weight"]'),t("Is {weight} {unit} right? Check it, or press Continue again to keep it.",{weight:welcomeChoice.weight.trim(),unit:unitWord(welcomeChoice.unit||"kg")}));return;}}
  // A failed save keeps them on this step with the reason on screen.
  showWelcome(welcomeStep+1);
 }
 else if(act==="skip"||act==="notour"||act==="tour"){
  // The plan is saved only now, so stepping back from the last screen never saves it twice.
  if(welcomeStep===welcomeSteps().length-1){b.disabled=true;const saved=await applyWelcome();b.disabled=false;if(!saved)return;}
  if(act==="skip"){markTour("dismissed");closeWelcome();}
  else if(act==="notour"){markTour("dismissed");closeWelcome();toast(t("You can take the tour any time from Settings."));}
  else{closeWelcome();startTour();}
 }
 else if(act==="restore"){markTour("dismissed");closeWelcome();navigateView("data");}
});
document.addEventListener("keydown",event=>{
 if(welcomeStep<0||event.key!=="Tab")return;
 const items=[...document.querySelectorAll("#welcome button:not([disabled])")];if(!items.length)return;
 const first=items[0],last=items.at(-1);
 if(event.shiftKey&&(document.activeElement===first||!items.includes(document.activeElement))){event.preventDefault();last.focus();}
 else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
});
onLanguageChange(()=>{if(welcomeStep>=0){showWelcome(welcomeStep);document.querySelector(`[data-welcome-lang="${lang()}"]`)?.focus();}});document.addEventListener("click",event=>{
 const b=event.target.closest?.("#tour-layer [data-tour]");if(!b)return;
 const act=b.dataset.tour;
 if(act==="skip")endTour("skipped");
 else if(act==="back"&&tourStep>0)showTourStep(tourStep-1,{forward:false});
 else if(act==="next"){if(tourStep===TOUR.length-1)endTour("done");else showTourStep(tourStep+1);}
});
document.addEventListener("keydown",event=>{
 if(tourStep<0)return;
 if(event.key==="Escape"){event.preventDefault();endTour("skipped");return;}
 if(event.key!=="Tab")return;
 const card=document.querySelector("#tour-layer .tour-card");if(!card)return;
 const items=[...card.querySelectorAll("button")];if(!items.length)return;
 const first=items[0],last=items[items.length-1];
 if(event.shiftKey&&(document.activeElement===first||document.activeElement===card)){event.preventDefault();last.focus();}
 else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
 else if(!card.contains(document.activeElement)){event.preventDefault();first.focus();}
});
window.addEventListener("resize",queueTourPlace);
window.addEventListener("scroll",()=>{if(tourStep>=0)requestAnimationFrame(placeTour);},{passive:true});
window.addEventListener("popstate",()=>{if(tourStep>=0)endTour("skipped");});
if(typeof MutationObserver==="function"&&document.getElementById("app"))new MutationObserver(queueTourPlace).observe(document.getElementById("app"),{childList:true});document.querySelector(".settings-launch")?.addEventListener("click",()=>{
 if(S.tab==="more"||S.tab==="data"){navigateView(NAV_VIEWS.has(settingsReturn)?settingsReturn:"home");return;}
 settingsReturn=S.tab;navigateView("more");
});
document.querySelector("nav.tabs").addEventListener("click", e => {
  const b = e.target.closest("button[data-tab]"); if (!b) return;
  // Keep navigation intent even while IndexedDB is still hydrating.
  // render() shows a loading state until ready, then initStore renders the
  // selected tab. Dropping early clicks caused intermittent Firefox failures.
  navigateView(b.dataset.tab);
});

$("#app").addEventListener("click",e=>{
 const link=e.target.closest("button[data-destination]");if(!link)return;
 navigateView(link.dataset.destination);
});

document.addEventListener("toggle",e=>{
 const n=e.target;
 if(n?.dataset?.disclosure){if(n.open)openDisclosures.add(n.dataset.disclosure);else openDisclosures.delete(n.dataset.disclosure);}
 if(n?.matches?.("details.analytics-filters"))analyticsFiltersOpen=n.open;
 if(n?.matches?.("details[data-exercise-id]")){
   const id=n.dataset.exerciseId;
   if(n.open){workoutExpanded.add(id);}else{workoutExpanded.delete(id);}
 }
},true);

$("#app").addEventListener("change",e=>{
 if(e.target.matches("[data-calendar-mode]")){calendarMode=e.target.value;calendarWeekOffset=0;render();}
 if(e.target.matches('[data-f="w"][data-i][data-j]')&&S.tab==="log"){const tg=e.target,g=tg.dataset.g||"",i=+tg.dataset.i,j=+tg.dataset.j,d=getDraft(S.dayId),ex=(g==="x"?d.extra:d.ex)[i],set=ex?.sets[j];
  if(set&&set.completed===true&&unlikelyWeight(set,ex))showSetIssue({key:setKey(g,i,j),g,i,j,field:"w",confirm:String(set.w),message:t("{weight} {unit} is far heavier than anything you've logged. Check it before you finish.",{weight:tidy(num(set.w),ex.unit),unit:ex.unit})});}
});
$("#app").addEventListener("click",e=>{
 const b=e.target.closest("button[data-act]");
 if(!b||!["calendarprev","calendarnext","calendartoday"].includes(b.dataset.act))return;
 if(b.dataset.act==="calendartoday"){calendarMonth=today().slice(0,7);calendarWeekOffset=0;}
 else if(calendarMode==="week"){calendarWeekOffset+=b.dataset.act==="calendarprev"?-1:1;if(calendarWeekOffset<0){calendarMonth=shiftCalendarMonth(calendarMonth||today().slice(0,7),-1);calendarWeekOffset=4;}if(calendarWeekOffset>4){calendarMonth=shiftCalendarMonth(calendarMonth||today().slice(0,7),1);calendarWeekOffset=0;}}
 else calendarMonth=shiftCalendarMonth(calendarMonth||today().slice(0,7),b.dataset.act==="calendarprev"?-1:1);
 render();
});
$("#app").addEventListener("input", e => {
  const tg = e.target;
  if(tg.matches("[data-exercise-search]")){exerciseQuery=tg.value;applyExerciseFilter();return;}
  if(tg.dataset.act==="swapkeep"){swapKeep=tg.checked;return;}
  if(tg.dataset.act==="swapsearch"){swapQuery=tg.value;const box=document.querySelector("[data-swap-results]");if(box)box.innerHTML=swapResults(tg.dataset.g||"",+tg.dataset.i);return;}
  if(tg.dataset.ef==="n" && S.editing){S.editing.ex[+tg.dataset.i].n=tg.value;S.editing.ex[+tg.dataset.i].alt=[];const row=tg.closest("[data-exercise-search-item]");if(row){row.dataset.exerciseSearchItem=exSearch([tg.value]);const note=row.querySelector("[data-row-muscles]");if(note)note.textContent=editorMuscles(tg.value);}return;}
  if(savedSessionEdit && tg.dataset.historyField){savedSessionEdit[tg.dataset.historyField]=tg.value;return;}
  if(savedSessionEdit && tg.dataset.historySet){savedSessionEdit.exercises[+tg.dataset.i].sets[+tg.dataset.j][tg.dataset.historySet]=tg.value;return;}
  if(tg.hasAttribute?.("data-schedule-name") && S.scheduleEditing){S.scheduleEditing.name=tg.value;return;}
  if (S.editing) {
    if (tg.dataset.ed === "name") S.editing.name = tg.value;
    else if (tg.dataset.ed === "color") S.editing.color = tg.value;
    else if (tg.dataset.ed === "unit") S.editing.unit = tg.value;
    else if (tg.dataset.ef==="supersetNext"){const list=S.editing.ex,i=+tg.dataset.i;if(tg.checked){if(supersetGroup(list,i).length+supersetGroup(list,i+1).length>SUPERSET_MAX){tg.checked=false;toast(t("A superset can hold up to {n} exercises.",{n:SUPERSET_MAX}));return;}list[i].supersetNext=true;}else delete list[i].supersetNext;render();}
    else if (tg.dataset.ef==="measure"){applyMeasure(S.editing.ex[+tg.dataset.i],tg.value);render();}
    else if (tg.dataset.ef) S.editing.ex[+tg.dataset.i][tg.dataset.ef] = tg.value;
    return;
  }
  const f = tg.dataset.f; if (!f || S.tab !== "log") return;
  if(f==="exnote"){const d0=getDraft(S.dayId),e=(tg.dataset.g==="x"?d0.extra:d0.ex)[+tg.dataset.i];if(!e?.name?.trim())return;const key=settingKey(e,+tg.dataset.i,tg.dataset.g||""),prior={...settingFor(e,+tg.dataset.i,tg.dataset.g||"")},note=tg.value.slice(0,500);if(note.trim())prior.note=note;else delete prior.note;S.exerciseDefaults={...(S.exerciseDefaults||{}),[key]:prior};saveDrafts();return;}
  if(f==="increment"){const e=(tg.dataset.g==="x"?getDraft(S.dayId).extra:getDraft(S.dayId).ex)[+tg.dataset.i];e.loadIncrement=tg.value;saveDrafts();return;}
  const d = getDraft(S.dayId);
  if(['betweenExercisesRest','supersetTransitionRest','supersetRoundRest','setrest'].includes(f)){
   if(f==='setrest'&&tg.value===''){delete (tg.dataset.g==='x'?d.extra:d.ex)[+tg.dataset.i].sets[+tg.dataset.j].restSeconds;saveDrafts();return;}
   const n=Number(tg.value);if(tg.value===''||!Number.isInteger(n)||n<0||n>600){toast(t("Rest must be 0–600 seconds."));return;}
   if(f==='setrest')(tg.dataset.g==='x'?d.extra:d.ex)[+tg.dataset.i].sets[+tg.dataset.j].restSeconds=n;else d[f]=n;
  }
  else if (f === "exrest") { const n=Number(tg.value);if(Number.isInteger(n)&&n>=15&&n<=600)(tg.dataset.g==="x"?d.extra:d.ex)[+tg.dataset.i].restSeconds=n;else toast(t("Rest interval must be 15–600 seconds.")); }
   else if (f === "w" || f === "r" || f==="rir") {const set=(tg.dataset.g === "x" ? d.extra : d.ex)[+tg.dataset.i].sets[+tg.dataset.j];if(setIssue?.key===setKey(tg.dataset.g,tg.dataset.i,tg.dataset.j))clearSetIssue();set[f]=f==="rir"?cleanRir(tg.value):tg.value;
    // Correcting a ticked set keeps it ticked; it only unticks once it has no reps, as completeset requires them.
    if(set.completed===true && f==="r" && !(num(set.r)>0)){set.completed=false;delete set.completedAt;const row=tg.closest?.(".setrow"),tick=row?.querySelector(".set-complete");row?.classList.remove("is-complete");if(tick){tick.setAttribute("aria-pressed","false");tick.setAttribute("aria-label",tick.dataset.labelComplete||tick.getAttribute("aria-label").replace(/mark incomplete$/,"mark complete"));tick.title=t("Complete set and start rest timer");}}}
  else if (f === "xname") d.extra[+tg.dataset.i].name = tg.value;
  else if (f === "notes") d.notes = tg.value;
  else if (f === "date") {if(!validDataDate(tg.value))return;d.date = tg.value;}
  saveDrafts(); updateSessionMeter();
});
// RIR is a whole number from 0 to 10; an empty field means not recorded.
function cleanRir(value){
  if(value==="")return null;
  const n=Number(value);
  return Number.isFinite(n)?Math.min(10,Math.max(0,Math.round(n))):null;
}
// When a field loses focus, show the value that was actually kept: the previous date for a cleared one, the rounded RIR.
$("#app").addEventListener("focusout", e => {
  const t=e.target,f=t.dataset?.f;
  if(S.tab!=="log" || f!=="date" && f!=="rir")return;
  const d=S.drafts[S.dayId];if(!d)return;
  if(f==="date"){if(!validDataDate(t.value) && validDataDate(d.date))t.value=d.date;return;}
  const set=(t.dataset.g==="x"?d.extra:d.ex)?.[+t.dataset.i]?.sets?.[+t.dataset.j];
  if(set && t.value!==String(set.rir??""))t.value=set.rir??"";
});

$("#app").addEventListener("change", async e => {
  if(e.target?.matches?.("[data-photo-input]")){void addPhoto(e.target.files?.[0]);e.target.value="";return;}
  if(e.target?.matches?.("[data-reminder-hour]")){setReminderPref({...reminderPref(),hour:Number(e.target.value)});void syncReminder();toast(t("Reminder time saved"));return;}
  if(e.target.matches?.("[data-history-workout]")){historyWorkout=e.target.value;render();return;}
  if(e.target.id==="importMode"){const b=$('[data-act="import"]');if(b&&b.dataset.armed){delete b.dataset.armed;b.textContent=t("Review and import backup");const r=$("#importResult");if(r)r.hidden=true;}return;}
  if(e.target.dataset.act==="reviewcount"&&sessionReview){sessionReview.keepNext=!e.target.checked;const at=scrollY;render();scrollTo(0,at);return;}
  if(e.target.dataset.act==="reviewinclude"&&sessionReview){
   // Rebuild the review with or without the unticked sets, keeping the date and notes typed so far.
   const date=document.querySelector("#review-workout-date")?.value,notes=document.querySelector("#review-notes")?.value;
   if(typeof notes==="string")getDraft(S.dayId).notes=notes;
   await saveSession(null,{reviewOnly:true,includeUnticked:e.target.checked});
   if(sessionReview&&typeof date==="string")sessionReview.date=date;
   render();document.querySelector("#review-include-unticked")?.focus?.();return;
  }
  if(e.target.dataset.setting){
   const field=e.target.dataset.setting==='unit'?'defaultUnit':'globalRestSeconds',old=S[field];
   S[field]=field==='defaultUnit'?(e.target.value==='lb'?'lb':'kg'):Number(e.target.value);if(field==='defaultUnit')S.bodyUnit=S[field];
   if(!await writeLocal()){S[field]=old;toast(t("Could not save preference. Try again."));}else toast(t("Preference saved"));render();return;
  }
  if(e.target.matches("[data-volume-target]")){const prior=S.volumeTarget;S.volumeTarget=cleanVolumeTarget(e.target.value);render();writeLocal().then(ok=>{if(!ok){S.volumeTarget=prior;render();toast(t("Couldn't save. Try again."));}});return;}
  if(e.target.matches("[data-muscle-map-metric]")){muscleMapMetric=e.target.value==="volume"?"volume":"hardSets";render();return;}
  if(e.target.matches?.("[data-range-select]")){if(e.target.value==="")return;const days=Number(e.target.value);S.analyticsFilter={...(S.analyticsFilter||{workout:"",exercise:""}),from:days?dateOffset(today(),-(days-1)):"",to:""};render();return;}
  if(e.target.dataset.analytics){S.analyticsFilter={...(S.analyticsFilter||{}),[e.target.dataset.analytics]:e.target.value};render();return;}
  if(e.target.dataset.act==="progressiontoggle"){S.progressionEnabled=e.target.checked;saveDrafts();render();return;}
  if(e.target.dataset.act==="incrementunit"){const t=e.target;(t.dataset.g==="x"?getDraft(S.dayId).extra:getDraft(S.dayId).ex)[+t.dataset.i].incrementUnit=t.value;saveDrafts();return;}
  if(["linkprimary","linksecondary","linkfocus","linkequipment"].includes(e.target.dataset.act)){
   const tg=e.target,name=tg.dataset.name,key=muscleLinkKey(muscleLinkName(name)),prior=S.exerciseDefaults||{};
   const state=muscleEditState(name),builtIn=builtInExerciseMetadata(name);
   let next={...state};
   if(tg.dataset.act==="linkprimary"){
    if(!tg.value)next=null;
    else if(tg.value!==state.primaryMuscle){
     // A new main muscle gets that muscle's usual emphasis back, or none.
     next={...state,primaryMuscle:tg.value,secondaryMuscles:state.secondaryMuscles.filter(m=>m!==tg.value),focus:builtIn?.primaryMuscle===tg.value?[...builtIn.focus]:[]};
    }
   }else if(tg.dataset.act==="linksecondary"){
    const chosen=new Set(state.secondaryMuscles);
    if(tg.checked){if(chosen.size>=6){tg.checked=false;toast(t("Pick up to {n} muscles.",{n:6}));return;}chosen.add(tg.dataset.muscle);}else chosen.delete(tg.dataset.muscle);
    next.secondaryMuscles=LINKABLE_MUSCLES.filter(m=>chosen.has(m));
   }else if(tg.dataset.act==="linkfocus"){
    const chosen=new Set(state.focus);tg.checked?chosen.add(tg.dataset.head):chosen.delete(tg.dataset.head);
    next.focus=(MUSCLE_HEADS[state.primaryMuscle]||[]).filter(h=>chosen.has(h));
   }else next.equipment=tg.value;
   const all={...prior};
   const same=(a,b)=>a.length===b.length&&a.every(x=>b.includes(x));
   if(!next||(builtIn&&next.primaryMuscle===builtIn.primaryMuscle&&same(next.secondaryMuscles,builtIn.secondaryMuscles)&&same(next.focus,builtIn.focus)&&next.equipment===builtIn.equipment))delete all[key];
   else{const link={primaryMuscle:next.primaryMuscle};if(next.secondaryMuscles.length)link.secondaryMuscles=next.secondaryMuscles;link.focus=next.focus;if(next.equipment&&next.equipment!=="other"||builtIn)link.equipment=next.equipment;all[key]=link;}
   S.exerciseDefaults=all;
   if(!await writeLocal()){S.exerciseDefaults=prior;toast(t("Could not save. Try again."));}
   render();return;
  }
  if(e.target.dataset.act==="setfailure"){const t=e.target,d=getDraft(S.dayId);(t.dataset.g==='x'?d.extra:d.ex)[+t.dataset.i].sets[+t.dataset.j].toFailure=t.checked;saveDrafts();return;}
  if(e.target.dataset.act==="supersetpair"){const tg=e.target,d=getDraft(S.dayId),i=+tg.dataset.i;if(tg.checked&&supersetGroup(d.ex,i).length+supersetGroup(d.ex,i+1).length>SUPERSET_MAX){tg.checked=false;toast(t("A superset can hold up to {n} exercises.",{n:SUPERSET_MAX}));return;}if(tg.checked)d.ex[i].supersetNext=true;else delete d.ex[i].supersetNext;saveDrafts();render();return;}
  if(e.target.dataset.act==="prattempt"){const t=e.target,d=getDraft(S.dayId),ex=(t.dataset.g==="x"?d.extra:d.ex)[+t.dataset.i],j=+t.dataset.j,set=ex?.sets[j];if(!set)return;if(t.checked){set.prAttempt=true;const prev=ex.sets[j-1];if(prev&&prev.completed!==true&&!["drop","reverse-drop"].includes(prev.type))prev.restSeconds=Math.max(prev.restSeconds??0,240);}else delete set.prAttempt;saveDrafts();render();return;}
  if(e.target.dataset.act==="exmeasure"){const t=e.target,d=getDraft(S.dayId),ex=(t.dataset.g==="x"?d.extra:d.ex)[+t.dataset.i];if(!ex)return;applyMeasure(ex,t.value);saveDrafts();render();return;}
  if(["droppercent","dropcount"].includes(e.target.dataset.act)){
   const tg=e.target,d=getDraft(S.dayId),ex=(tg.dataset.g==="x"?d.extra:d.ex)[+tg.dataset.i],key=settingKey(ex,+tg.dataset.i,tg.dataset.g),prior=S.exerciseDefaults||{};
   const field=tg.dataset.act==="droppercent"?"dropPercent":"dropCount",base=Object.hasOwn(prior,key)?prior[key]:settingFor(ex,+tg.dataset.i,tg.dataset.g);
   S.exerciseDefaults={...prior,[key]:normalizeExerciseSetting({...base,[field]:Number(tg.value)})};
   if(!await writeLocal()){S.exerciseDefaults=prior;toast(t("Could not save the drop setting."));}
   render();return;
  }
  if(e.target.dataset.act==="settype"){const t=e.target;const d=getDraft(S.dayId);(t.dataset.g==="x"?d.extra:d.ex)[+t.dataset.i].sets[+t.dataset.j].type=t.value;saveDrafts();return;}
  if(e.target.dataset.act==="restpreset"){timerContext().draft.restSeconds=Number(e.target.value);saveDrafts();return;}
  const tg = e.target;
  if(tg.dataset.act==="useschedule"){useSchedule(tg.value).catch(err=>toast(err.message));return;}
  if(tg.dataset.scheduleSwap!=null && S.scheduleEditing){const i=+tg.dataset.scheduleSwap,k=Number(tg.value),days=S.scheduleEditing.days;if(tg.value===""||!Number.isInteger(k)||k===i||k<0||k>=days.length)return;[days[i],days[k]]=[days[k],days[i]];render();toast(t("Days swapped. Save to keep it for every week."));return;}
  if(tg.dataset.scheduleDay!=null && S.scheduleEditing){S.scheduleEditing.days[+tg.dataset.scheduleDay]=tg.value || null;render();return;}
  if(tg.hasAttribute?.("data-schedule-cursor") && S.scheduleEditing){S.scheduleEditing.cursor=+tg.value;return;}
  if (tg.id === "programFile" && tg.files?.[0]) { useProgramFile(tg.files[0]); return; }
  if (tg.dataset.ed === "color" && S.editing) { S.editing.color = tg.value; openDisclosures.delete("colour-edcolour"); render(); document.querySelector(".colour-pick>summary")?.focus({preventScroll:true}); return; }
  if (tg.dataset.colourfor) { openDisclosures.delete("colour-tpl-colour"); setWorkoutColour(tg.dataset.colourfor,tg.value).then(()=>{render();document.querySelector(".colour-pick>summary")?.focus({preventScroll:true});}).catch(()=>toast(t("Couldn't save. Try again."))); return; }

  if (tg.id === "bUnit") { S.bodyUnit = tg.value; return; }
  if (tg.dataset.act === "progressEx") { S.progressEx = tg.value; render(); }
  if (tg.id === "importFile" && tg.files && tg.files[0]) { tg.files[0].text().then(txt => { $("#importText").value = txt; toast(t("File loaded. Tap Import JSON.")); }); }
});

$("#app").addEventListener("keydown",e=>{
 if(S.tab!=="log"||e.key!=="Enter"||e.isComposing||e.shiftKey||e.altKey||e.ctrlKey||e.metaKey)return;
 const input=e.target.closest?.('.setrow input[data-f="w"],.setrow input[data-f="r"]');if(!input)return;
 const row=input.closest(".setrow"),tick=row?.querySelector(".set-complete");if(!tick||tick.getAttribute("aria-pressed")==="true")return;
 e.preventDefault();const {g="",i,j}=input.dataset;tick.click();
 if(document.querySelector(".set-issue"))return;
 const next=[...document.querySelectorAll('.setrow input[data-f="w"]')].find(x=>x.closest(".setrow")?.querySelector('.set-complete[aria-pressed="false"]')&&(x.dataset.g||"")===g&&(+x.dataset.i>+i||(+x.dataset.i===+i&&+x.dataset.j>+j)));
 next?.focus({preventScroll:false});
});
$("#app").addEventListener("keydown",e=>{if(S.tab!=="progress"||!["Enter"," "].includes(e.key))return;const region=e.target.closest?.("[data-muscle]");if(!region||!region.closest?.(".muscle-map"))return;e.preventDefault();muscleMapSelected=region.dataset.muscle;render();});
$("#app").addEventListener("click", async e => {
  const muscleRegion=e.target.closest?.("[data-muscle]");
  if(muscleRegion&&S.tab==="progress"){muscleMapSelected=muscleRegion.dataset.muscle;render();return;}
  const b = e.target.closest("[data-act]"); if (!b || b.tagName === "SELECT") return;
  const act = b.dataset.act;
  if(act==="opensheet"){
   const name=b.dataset.name??S.editing?.ex?.[+b.dataset.row]?.n;
   if(b.dataset.sheet==="muscles"&&!String(name||"").trim()){toast(t("Name the exercise first."));return;}
   openSheet({kind:b.dataset.sheet,g:b.dataset.g||"",i:b.dataset.i,j:b.dataset.j,name},b);return;}
  if(act==="closesheet"||act==="sheetclose"){closeSheet();return;}
  if(act==="blockstart"){const weeks=+b.dataset.weeks;if(!BLOCK_LENGTHS.includes(weeks))return;writeBlock({start:mondayOf(today()),weeks});render();toast(t("Block started: week 1 of {n}.",{n:weeks}));return;}
  if(act==="blocklighter"){const now=blockNow();if(!now)return;writeBlock({start:dateOffset(mondayOf(today()),-(now.weeks-1)*7),weeks:now.weeks});render();toast(t("This is now your lighter week."));return;}
  if(act==="blockend"){writeBlock(null);render();toast(t("Block ended."));return;}
  if(act==="volweek"){volumeWeek=b.dataset.week==="last"?"last":"this";render();return;}
  if(act==="swappick"){await swapExercise(b.dataset.g||"",+b.dataset.i,b.dataset.name,swapKeep&&!!document.querySelector("#swap-keep"));return;}
  if(act==="addtoworkout"){
   const w=S.custom.find(x=>x.id===b.dataset.id),n=b.dataset.name;if(!w||!n)return;
   const id=resolveExerciseIdentity(n);b.disabled=true;
   try{await putCustom(S.custom.map(x=>x.id===w.id?{...x,ex:[...x.ex,{n,s:3,lo:8,hi:12,alt:[],...(id?{exerciseId:id}:{})}]}:x));closeSheet();toast(t("Added to {name}",{name:w.name}));}
   catch{b.disabled=false;toast(t("Couldn't save. Try again."));}
   return;}
  if(act==="weekswap"){try{const name=await weekSwap(b.dataset.date);sheet=null;S.dayId=nextDayId();render();toast(todayOverride()?.type==="rest"?t("{name} moved. Rest today.",{name}):t("{name} is on for today.",{name}));}catch(err){toast(err.message||t("Could not swap days."));}return;}
  if(act==="weekswapundo"){try{await weekSwapUndo();S.dayId=nextDayId();render();toast(t("Swap undone. Back to your usual week."));}catch(err){toast(err.message||t("Could not undo the swap."));}return;}
  if(act==="editplan"){const s=activeSchedule();if(!s)return;S.scheduleEditing=JSON.parse(JSON.stringify(s));S.manageSchedules=false;S.editing=null;sheet=null;navigateView("plan");render();return;}
  if(act==="minimize"){if(saveStatus==="pending")void flushDrafts();navigateView("home");return;}
  if(act==="resetmuscles"){const prior=S.exerciseDefaults||{},all={...prior};delete all[muscleLinkKey(muscleLinkName(b.dataset.name))];delete all[muscleLinkKey(b.dataset.name)];S.exerciseDefaults=all;if(!await writeLocal()){S.exerciseDefaults=prior;toast(t("Could not save. Try again."));}else toast(t("Back to the built-in setting"));render();return;}
  if(act==="profiletoggle"){const p=readProfile(),f=b.dataset.field,v=b.dataset.value,list=new Set(p[f]||[]);list.has(v)?list.delete(v):(f!=="focus"||list.size<2)&&list.add(v);writeProfile({[f]:[...list]});render();document.querySelector(`[data-act="profiletoggle"][data-field="${f}"][data-value="${v}"]`)?.focus();return;}
  if(act==="openplans"){planLibraryOpen=true;S.tab="plan";S.manageSchedules=false;S.scheduleEditing=null;S.editing=null;render();window.scrollTo?.({top:0});return;}
  if(act==="closeplans"){planLibraryOpen=false;render();return;}
  if(act==="usereadyplan"){b.disabled=true;await useReadyPlan(b.dataset.id);b.disabled=false;return;}
  if(act==="filterkind"){exerciseKind=b.dataset.kind||"";document.querySelectorAll('[data-act="filterkind"]').forEach(x=>x.setAttribute("aria-pressed",String(x===b)));applyExerciseFilter();return;}
  if(act==="filtergroup"){const g=b.dataset.group||"";exerciseGroup=exerciseGroup===g?"":g;applyExerciseFilter();b.scrollIntoView?.({block:"nearest",inline:"nearest"});return;}
  if(act==="historymode"){historyMode=b.dataset.mode==="calendar"?"calendar":"list";if(historyMode==="calendar"&&!calendarSelected){calendarSelected=today();calendarMonth=today().slice(0,7);}render();return;}
  if(act==="calendarday"){calendarSelected=calendarSelected===b.dataset.date?null:b.dataset.date;render();document.querySelector(`[data-act="calendarday"][data-date="${CSS.escape(b.dataset.date)}"]`)?.focus({preventScroll:true});return;}
  if(act==="analyticsrange"){const days=Number(b.dataset.range);S.analyticsFilter={...(S.analyticsFilter||{workout:"",exercise:""}),from:days?dateOffset(today(),-(days-1)):"",to:""};render();return;}
  if(act==="reviewstarter"){
   const preset=STARTER_WORKOUTS[b.dataset.preset];if(!preset)return;
   const definitions=allDays().flatMap(d=>d.ex),ex=preset.names.map(name=>definitions.find(e=>e.n===name));
   if(ex.some(e=>!e)){toast(t("Some starter exercises are unavailable in this program. Create your own workout instead."));return;}
   S.editing={id:uid("c"),name:t(preset.name),type:"other",unit:S.defaultUnit||DEFAULT_UNIT,ex:ex.map(e=>({...structuredClone(e),s:3}))};templateId=null;
   if(S.tab!=="library")navigateView("library");else{render();window.scrollTo({top:0});}return;
  }
  // A starter chosen from Today is saved as it is and shown for review, so a newcomer never lands in the editor.
  if(act==="quickstarter"){
   const saved=await saveStarter(b.dataset.preset);if(!saved)return;
   S.editing=null;templateId=saved.id;if(S.tab!=="library")navigateView("library");else{render();window.scrollTo({top:0});}return;
  }
  // Discarding is the only way out of a workout started by mistake, so it asks twice.
  if(act==="discardworkout"){
   const id=S.dayId,key="draft:"+id;
   if(S.armedDelete!==key){S.armedDelete=key;render();return;}
    const removed=S.drafts[id];delete S.drafts[id];if(timerWorkoutId===id)timerWorkoutId=null;
    saveDrafts();S.dayId=nextDayId();navigateView("home");
    toast(t("Workout discarded"),{label:t("Undo"),run:()=>{if(S.drafts[id])return;S.drafts[id]=removed;S.dayId=id;S.armedDelete=null;saveDrafts();render();}});return;
  }
  if(act==="snoozebackup"){try{localStorage.setItem("gt-backup-snooze",String(Date.now()+7*86400000));render();}catch{toast(t("Could not save reminder preference."));}return;}
  if(act==="progresslift"){S.progressEx=b.dataset.name;if(S.tab==="lifts"){render();window.scrollTo({top:0,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});}else navigateView("lifts");return;}
  if(act==="reviewtoday"){const field=document.getElementById("review-workout-date");if(field)field.value=today();return;}
  if(act==="homecreate"){S.editing={id:uid("c"),name:"",type:"other",unit:S.defaultUnit||DEFAULT_UNIT,ex:[{n:"",s:3,lo:8,hi:12}]};navigateView("library");return;}
  if(act==="noschedule"){try{await saveScheduleList(S.schedules,null);render();toast(t("No plan in use. Choose workouts freely."));}catch(err){toast(err.message);}return;}
  if(act==="homeweek"){homeWeekOffset+=Number(b.dataset.delta);render();return;}
  if(act==="homeweekreset"){homeWeekOffset=0;render();return;}
  if(act==="homebody"){openSheet({kind:"weight"},b);return;}

  if(act==="refreshdraft"){
   if(saveStatus==="error"||saveStatus==="conflict"||!await flushDrafts()){toast(t("Draft could not be saved. Export a backup before updating."));return;}
   try{refreshDraftFromTemplate(S.dayId);await flushDrafts();render();toast(t("Workout updated. Your saved sets were kept."));}
   catch(err){toast(err.message||t("Could not update this workout."));}
   return;
  }
  if(act==="workoutsettings"){navigateView("more");return;}
  if(act==="opentemplate"){templateId=b.dataset.id;render();window.scrollTo({top:0});return;}
  if(act==="closetemplate"){templateId=null;S.editing=null;render();return;}
  if(act==="copytemplate"){const day=getDay(b.dataset.id);S.editing={...structuredClone(day),id:uid("c"),name:t(day.name),unit:S.defaultUnit||DEFAULT_UNIT,color:colourOf(day),replaces:day.id,editTitle:t(day.name)};render();return;}
  if(act==="starttemplate"){S.dayId=b.dataset.id;workoutExpanded.clear();startWorkoutFor(S.dayId);navigateView("log");return;}
  if(act==="opensession"){historyMode="list";if(S.tab==="history")render();else navigateView("history");const row=document.querySelector(`[data-session-id="${CSS.escape(b.dataset.id)}"]`);if(row){row.open=true;row.scrollIntoView({block:"start"});}return;}
  if(act==="jumpextra"){workoutExpanded.clear();workoutExpanded.add("extra-"+b.dataset.i);render();cardIntoView(document.querySelector(`[data-exercise-id="extra-${b.dataset.i}"]`));return;}
  if(act==="nextexercise"||act==="jumptoexercise"){workoutExpanded.clear();workoutExpanded.add("base-"+b.dataset.i);render();cardIntoView(document.querySelector(`[data-exercise-id="base-${b.dataset.i}"]`));return;}
  if(act==="reviewworkout")return saveSession(b,{reviewOnly:true});
  if(act==="backtosession"){startWorkoutFor(S.dayId);navigateView("log");return;}
  if(["clockstart","clockpause","clockstop","clockreset","reststart"].includes(act)){
   // Session controls always act on the workout on screen.
   if(S.tab==="log"&&getDay(S.dayId))timerWorkoutId=S.dayId;
   const {id,draft:d}=timerContext();
   if(act==="clockstart")startWorkoutFor(id);
   if(act==="clockpause"){d.workoutTimer=timerTools.pauseWorkout(d.workoutTimer);if(d.restTimer&&d.restTimer.pausedRemainingMs==null)d.restTimer=timerTools.pause(d.restTimer);}
   if(act==="clockstop"){d.workoutTimer=timerTools.stopWorkout(d.workoutTimer);d.restTimer=null;}
   if(act==="clockreset"){d.workoutTimer=timerTools.idleWorkout();d.restTimer=null;delete d.startedAt;}
   if(act==="reststart"){d.restTimer=timerTools.start(d.restSeconds);announce(t("Rest started, {time}",{time:restLabel(d.restSeconds)}));lastRestPhase="running";}
   saveDrafts();render();return;
  }
  if(act==="timeropen"){restOverlayOpen=true;sheet=null;render();document.querySelector("[data-act=timerclose]")?.focus({preventScroll:true});return;}
  if(act==="timerclose"){restOverlayOpen=false;render();document.querySelector("[data-act=timeropen]")?.focus({preventScroll:true});return;}
  if(act==="timeradjust"){const {draft:d}=timerContext(),t=d.restTimer,delta=Number(b.dataset.seconds);if(t&&Number.isFinite(delta)){const ms=Math.max(0,(t.pausedRemainingMs!=null?t.pausedRemainingMs:t.deadline-Date.now())+delta*1000);d.restTimer={...t,deadline:Date.now()+ms,pausedRemainingMs:t.pausedRemainingMs!=null?ms:null,durationSeconds:Math.max(0,(t.durationSeconds||0)+delta)};saveDrafts();render();}return;}

  if(["homestart","homecontinue","homechoose","homeschedule","homeprogress","homehistory"].includes(act)){
   if(act==="homechoose"){templateId=null;S.editing=null;navigateView("library");return;}
   if(act==="homeschedule"||act==="homeprogress"||act==="homehistory"){navigateView({homeschedule:"plan",homeprogress:"progress",homehistory:"history"}[act]);return;}
   S.dayId=getDay(b.dataset.id)?.id||activeWorkoutId()||nextDayId();workoutExpanded.clear();if(getDraft(S.dayId).workoutTimer.state!=="running")startWorkoutFor(S.dayId);navigateView("log");return;
  }
  if(act==="tourstart"){startTour();return;}
  
  if(act==="recoverbackup"){S.tab="data";render();await exportJSON();return;}
  if(act==="reloadconflict"){window.location.reload();return;}
  if(["manageschedules","closeschedules","newschedule","editschedule","cancelschedule","activateschedule","skipscheduled","movescheduleday","addscheduleday","removescheduleday","saveschedule","deleteschedule"].includes(act)){await scheduleAction(b);return;}
  if (act === "retryprogram") { await initApp(); return; }
  if (act === "reloadprogram") { if (await loadProgram()) { ensureSchedules(); S.dayId = nextDayId(); render(); toast(programSource === "JSON file" ? t("Program refreshed") : t("Using the saved program; file unavailable")); } else toast(t("Program file unavailable")); return; }
  if (act === "day") { if(saveStatus==="pending")void flushDrafts();S.dayId = b.dataset.id; render(); flushDrafts(); return; }
  const grp = () => { const d = getDraft(S.dayId); return (b.dataset.g === "x" ? d.extra : d.ex)[+b.dataset.i]; };
  if(act==="settype"&&b.dataset.type){const entry=grp()?.sets[+b.dataset.j];if(!entry)return;entry.type=b.dataset.type;saveDrafts();render();return;}
  if(act==="rmsetat"){const exercise=grp();if(!exercise||exercise.sets.length<2)return;exercise.sets.splice(+b.dataset.j,1);sheet=null;saveDrafts();render();toast(t("Set removed"));return;}
  if(act==="applysuggestion"){
   const exercise=grp(),definition=b.dataset.g==="x"?null:getDay(S.dayId)?.ex[+b.dataset.i],result=exercise&&suggestionFor(exercise,definition);
   if(!result||result.weight==null)return;
   let filled=0;for(const set of exercise.sets)if(set.completed!==true&&String(set.w??"").trim()===""){set.w=String(result.weight);filled++;}
   saveDrafts();render();toast(filled?t("{weight} {unit} added to {n} sets",{weight:result.weight,unit:result.unit,n:filled}):t("No empty sets to fill"));return;
  }
  if(act==="adjustweight"||act==="uselastset"){
   const exercise=grp(),entry=exercise.sets[+b.dataset.j];if(!entry||entry.completed)return;
   const previous=lastFor(exercise.name,exercise.exerciseId),last=matchLastSet(previous?.sets,exercise.sets,+b.dataset.j);
   if(act==="uselastset"){
    if(!last)return;
    if(String(entry.w??"").trim()!==""||String(entry.r??"").trim()!==""){toast(t("Clear this set before using the previous values."));return;}
    entry.w=String(tidy(conv(last.w??0,previous.unit,exercise.unit),exercise.unit));entry.r=String(last.r??"");
   }else{
    const saved=settingFor(exercise,+b.dataset.i,b.dataset.g),amount=Number(exercise.loadIncrement||saved.loadIncrement)|| (exercise.unit==="kg"?2.5:5);
    const increment=convertIncrement(amount,exercise.incrementUnit||saved.incrementUnit||exercise.unit,exercise.unit);
    const current=num(entry.w)??(last?conv(last.w??0,previous.unit,exercise.unit):0);
    entry.w=String(Math.round(Math.max(0,current+Number(b.dataset.direction)*increment)*1000)/1000);
   }
   saveDrafts();render();document.querySelector(`[data-act="${act}"][data-g="${b.dataset.g}"][data-i="${b.dataset.i}"][data-j="${b.dataset.j}"]`)?.focus({preventScroll:true});return;
  }
  if(act==="warmupsets"){
   const ex=grp(),work=workWeight(ex);if(!work){toast(t("Enter your working weight first."));return;}
   const sets=warmupSets(ex,work);if(!sets.length)return;ex.sets.unshift(...sets);saveDrafts();render();
   toast(t("{n} warm-up sets added. They don't count toward your records.",{n:sets.length}));return;
  }
  if(act==="deload"){
   const ex=grp(),g=b.dataset.g||"",i=+b.dataset.i,step=loadStep(ex,i,g),w=deloadWeight(ex,step);if(!w){toast(t("Enter your working weight first."));return;}
   const before=new Map();ex.sets.forEach((s,j)=>{if(s.completed||(s.type||"working")!=="working")return;before.set(j,s.w??"");s.w=String(w);});
   if(!before.size)return;deloadUndo.set(deloadKey(g,i),before);saveDrafts();render();toast(t("Lighter day: {weight} {unit} on every set",{weight:fmtNum(w),unit:esc(unitWord(ex.unit))}));return;
  }
  if(act==="deloadundo"){
   const ex=grp(),g=b.dataset.g||"",i=+b.dataset.i,before=deloadUndo.get(deloadKey(g,i));
   ex.sets.forEach((s,j)=>{if(s.completed||(s.type||"working")!=="working")return;s.w=before?.has(j)?before.get(j):"";});
   deloadUndo.delete(deloadKey(g,i));saveDrafts();render();toast(t("Back to your usual weights"));return;
  }
  if(act==="prramp"){
   const ex=grp(),j=+b.dataset.j,set=ex.sets[j];if(!set||set.completed)return;
   const best=historicBest(ex),target=num(set.w)>0?num(set.w):best?beatWeight(best,num(set.r)>0?num(set.r):3,loadStep(ex,+b.dataset.i,b.dataset.g)):null;
   if(!target){toast(t("Enter the weight you will attempt first."));return;}
   if(!(num(set.w)>0))set.w=String(target);
   ex.sets.splice(j,0,...PR_RAMP.map(([part,reps,rest])=>({w:String(roundLoad(target*part)),r:String(reps),type:"warmup",restSeconds:rest})));
   saveDrafts();sheet=null;render();toast(t("Warm-up ramp added before your attempt."));return;
  }
  if(act==="chainset"){
   const exercise=grp(),source=exercise.sets[+b.dataset.j],weight=num(source.w);
   if(weight==null||weight<=0){toast(t("Enter a positive weight before adding a drop sequence."));return;}
   const reverse=b.dataset.kind==="reverse-drop",{percent,count}=dropPlan(exercise,+b.dataset.i,b.dataset.g),added=[];
   let load=weight;
   for(let k=0;k<(reverse?1:count);k++){load=roundLoad(load*(reverse?1.1:1-percent/100));added.push({w:String(load),r:"",type:reverse?'reverse-drop':'drop'});}
   // Drops run straight on from the set before them, so only the last one rests.
   if(!reverse){source.restSeconds=0;added.slice(0,-1).forEach(set=>set.restSeconds=0);}
   exercise.sets.splice(+b.dataset.j+1,0,...added);saveDrafts();render();toast(added.length>1?t("{n} drop sets added. Adjust the weights and enter actual reps.",{n:added.length}):t("Suggested weight added. Adjust it and enter actual reps."));return;
  }
  if (act === "holdtimer") {
   const g=b.dataset.g||"",i=+b.dataset.i,j=+b.dataset.j,d=getDraft(S.dayId);
   const stop=()=>{const list=holdTimer.g==="x"?S.drafts[holdTimer.dayId]?.extra:S.drafts[holdTimer.dayId]?.ex,set=list?.[holdTimer.i]?.sets[holdTimer.j],secs=holdSeconds();if(set&&secs>0)set.r=String(secs);holdTimer=null;return secs;};
   if(isHolding(g,i,j)){const secs=stop();saveDrafts();render();toast(secs>0?t("{n} seconds recorded. Tick the set when you're done.",{n:secs}):t("Timer stopped."));return;}
   if(holdTimer)stop();
   if(!(g==="x"?d.extra:d.ex)[i]?.sets[j]){render();return;}
   holdTimer={dayId:S.dayId,g,i,j,startedAt:Date.now()};saveDrafts();render();return;
  }
  if (act === "completeset") { if(isHolding(b.dataset.g||"",+b.dataset.i,+b.dataset.j)){const list=b.dataset.g==="x"?getDraft(S.dayId).extra:getDraft(S.dayId).ex,set=list[+b.dataset.i].sets[+b.dataset.j],secs=holdSeconds();if(secs>0)set.r=String(secs);holdTimer=null;} const entry=grp().sets[+b.dataset.j]; if(entry.completed===true){entry.completed=false;delete entry.completedAt;}else{
   // Ticking an untouched row logs the numbers it shows: last time's reps, and today's weight once a set is logged.
   if(String(entry.w??"").trim()===""&&String(entry.r??"").trim()===""){const ex=grp(),previous=lastFor(ex.name,ex.exerciseId),last=matchLastSet(previous?.sets,ex.sets,+b.dataset.j),shown=b.closest(".setrow")?.querySelector('[data-f="r"]')?.placeholder;
    // Only accept what the row is showing; a warm-up stays a warm-up, as with "Fill from last time".
    const lastR=measureOf(ex)==="distance"?String(convDistance(last?.r,distanceUnitOf(previous),distanceUnitOf(ex))):String(last?.r);
    if(last&&num(last.r)>0&&shown===lastR){const shownW=String(b.closest(".setrow")?.querySelector('[data-f="w"]')?.placeholder||"").trim();entry.w=validWeightText(shownW)&&num(shownW.replace(",","."))>0?shownW:String(tidy(conv(last.w??0,previous.unit,ex.unit),ex.unit));entry.r=lastR;if(last.type&&last.type!=="working"&&(!entry.type||entry.type==="working"))entry.type=last.type;}}
   if(String(entry.w??"").trim()===""&&String(entry.r??"").trim()!==""){const shownW=String(b.closest(".setrow")?.querySelector('[data-f="w"]')?.placeholder||"").trim();if(validWeightText(shownW)&&num(shownW.replace(",","."))>0)entry.w=shownW;}
   if(String(entry.r??"").trim()===""&&String(entry.w??"").trim()!==""){const rf=b.closest(".setrow")?.querySelector('[data-f="r"]'),shownR=num(rf?.placeholder);if(rf&&!rf.classList.contains("is-target")&&Number.isInteger(shownR)&&shownR>0)entry.r=String(shownR);}
   {const g=b.dataset.g||"",i=+b.dataset.i,j=+b.dataset.j,key=setKey(g,i,j),problem=setProblem(entry,grp(),{ticking:true});
    // A rep target in an empty field is a hint, so say what to type and repeat the target.
    const target=b.closest(".setrow")?.querySelector('[data-f="r"].is-target')?.placeholder;
    if(problem&&problem.field==="r"&&target&&measureOf(grp())==="reps"&&!String(entry.r??"").trim())problem.message=t("Type the reps you did. The target is {range}.",{range:target});
    if(problem){showSetIssue({key,g,i,j,...problem});return;}
    if(unlikelyWeight(entry,grp())&&!(setIssue?.key===key&&setIssue.confirm===String(entry.w))){showSetIssue({key,g,i,j,field:"w",confirm:String(entry.w),message:t("{weight} {unit} is far heavier than anything you've logged. Check it, or tick again to log it.",{weight:tidy(num(entry.w),grp().unit),unit:grp().unit})});return;}
    setIssue=null;}entry.completed=true;entry.completedAt=new Date().toISOString();{const prBest=historicBest(grp());if(isPRSet(entry,prBest)){prJustHit=`${b.dataset.g||""}-${b.dataset.i}-${b.dataset.j}`;setTimeout(()=>{prJustHit="";},1500);}}const d=getDraft(S.dayId);timerWorkoutId=S.dayId;const exercise=grp();let seconds=resolveRestSeconds({set:entry,exercise,draft:d,defaults:settingFor(exercise,+b.dataset.i,b.dataset.g),globalRestSeconds:S.globalRestSeconds});
const index=+b.dataset.i,round=+b.dataset.j,group=b.dataset.g!=="x"?supersetGroup(d.ex,index):[index];
if(entry.toFailure)entry.rir=0;
if(group.length>1){
 // Go through every exercise in the group for this round, then rest and start the next round.
 const open=k=>d.ex[k].sets[round]&&d.ex[k].sets[round].completed!==true;
 const pos=group.indexOf(index),nextInRound=[...group.slice(pos+1),...group.slice(0,pos)].find(open);
 const nextRound=group.find(k=>d.ex[k].sets.some(s=>s.completed!==true));
 const target=nextInRound??nextRound;
 seconds=entry.restSeconds??(nextInRound!=null?(d.supersetTransitionRest??0):nextRound!=null?(d.supersetRoundRest??90):(d.betweenExercisesRest??120));
 if(target!=null){workoutExpanded.clear();workoutExpanded.add("base-"+target);}
}else if(exercise.sets.every(s=>s.completed))seconds=entry.restSeconds??d.betweenExercisesRest??120;
if([...d.ex,...d.extra].every(e=>e.sets.every(s=>s.completed)))seconds=0;
d.restTimer=seconds>0?timerTools.start(seconds):null;if(d.restTimer){announce(t("Rest started, {time}",{time:restLabel(seconds)}));lastRestPhase="running";}}saveDrafts();render();keepClearOfRestBar();return; }
  if (["timerpause","timerresume","timerskip","timerreset"].includes(act)){const {draft:d}=timerContext();if(act==="timerpause"&&d.restTimer)d.restTimer=timerTools.pause(d.restTimer);if(act==="timerresume"&&d.restTimer)d.restTimer=timerTools.resume(d.restTimer);if(act==="timerskip"){d.restTimer=null;restOverlayOpen=false;}if(act==="timerreset"){d.restTimer=null;d.workoutTimer=timerTools.idleWorkout();}saveDrafts();render();return;}
   if(act==="resetdefault"){const e=grp(),key=settingKey(e,+b.dataset.i,b.dataset.g),prior=S.exerciseDefaults||{},before={restSeconds:e.restSeconds,loadIncrement:e.loadIncrement,incrementUnit:e.incrementUnit};const next={...prior};if(Object.hasOwn(next,exerciseKey(e.name)))next[key]={};else delete next[key];S.exerciseDefaults=next;delete e.restSeconds;delete e.loadIncrement;delete e.incrementUnit;if(!await writeLocal()){S.exerciseDefaults=prior;for(const field of ["restSeconds","loadIncrement","incrementUnit"]){if(before[field]===undefined)delete e[field];else e[field]=before[field];}toast(t("Could not reset defaults"));}else{saveDrafts();render();toast(t("Exercise default reset"));}return;}
  if(act==="savedefault"){const e=grp();const key=settingKey(e,+b.dataset.i,b.dataset.g);const rawIncrement=e.loadIncrement==null||e.loadIncrement===""?S.exerciseDefaults?.[key]?.loadIncrement:e.loadIncrement;
   if(rawIncrement!=null && rawIncrement!=="" && (!Number.isFinite(Number(rawIncrement))||Number(rawIncrement)<=0||Number(rawIncrement)>100)){e.loadIncrement=S.exerciseDefaults?.[key]?.loadIncrement??"";saveDrafts();if(!await flushDrafts()){toast(t("Could not restore saved increment; export a backup before reloading."));return;}toast(t("Load increment must be greater than 0 and no more than 100."));return;}
   const value=normalizeExerciseSetting({...(S.exerciseDefaults?.[key]||{}),restSeconds:e.restSeconds,loadIncrement:rawIncrement==null||rawIncrement===""?undefined:Number(rawIncrement),incrementUnit:e.incrementUnit||S.exerciseDefaults?.[key]?.incrementUnit||e.unit||"kg"});
   if(e.restSeconds!=null&&!Object.hasOwn(value,"restSeconds")){toast(t("Rest interval must be 15–600 seconds."));return;}
   const prev=S.exerciseDefaults||{};S.exerciseDefaults={...prev,[key]:value};if(!await writeLocal()){S.exerciseDefaults=prev;toast(t("Could not save defaults"));}else {render();toast(t("Exercise defaults saved"));}return;}
  if(act==="copyforward"){const e=grp(),prev=lastFor(e.name,e.exerciseId);if(!prev){toast(t("No previous sets available"));return;}
   // Fill only empty, unticked rows in place (keeping their id, type and rest); never overwrite what was typed or ticked.
   let copied=0;const blank=v=>String(v??"").trim()==="";
   const shift=warmupShift(prev.sets,e.sets);
   prev.sets.forEach((x,j)=>{const w=String(tidy(conv(x.w||0,prev.unit,e.unit),e.unit)),r=String(x.r||""),type=x.type&&x.type!=="working"?x.type:null,target=e.sets[j+shift];
    if(!target){e.sets.push({w,r,...(type?{type}:{})});copied++;return;}
    if(target.completed===true||!blank(target.w)||!blank(target.r))return;
    target.w=w;target.r=r;if(type&&(!target.type||target.type==="working"))target.type=type;copied++;});
   if(!copied){toast(t("No empty sets to fill"));return;}saveDrafts();render();toast(t("Copied {n} sets from last time",{n:copied}));return;}
  if (act === "addset") { grp().sets.push({w:"",r:""}); saveDrafts(); render(); return; }
  if (act === "rmset") { const de = grp(); if (de.sets.length>1) de.sets.pop(); saveDrafts(); render(); return; }
  if (act === "unit") { const de = grp(); de.unit = b.dataset.u; saveDrafts(); render(); return; }
  if (act === "addextra") { workoutExpanded.add("extra-"+getDraft(S.dayId).extra.length);getDraft(S.dayId).extra.push({ name:"", unit:(S.defaultUnit||getDay(S.dayId).unit||DEFAULT_UNIT), sets:[{w:"",r:""},{w:"",r:""},{w:"",r:""}] }); saveDrafts(); render();
    const el = document.querySelector(`[data-key="xname-${getDraft(S.dayId).extra.length-1}"]`); if (el) el.focus(); return; }
  if (act === "rmextra") { getDraft(S.dayId).extra.splice(+b.dataset.i, 1); sheet=null; saveDrafts(); render(); return; }
  if (act === "newworkout") { S.editing = { id: uid("c"), name:"", type:"other", unit:S.defaultUnit||DEFAULT_UNIT, ex:[{n:"",s:3,lo:8,hi:12}] }; S.armedDelete = null; render(); window.scrollTo({top:0}); return; }
  if (act === "editday") { const c = S.custom.find(x => x.id === b.dataset.id); if (c) { S.editing = {...JSON.parse(JSON.stringify(c)),color:colourOf(c),editTitle:c.name};if(S.drafts[c.id]&&(draftHasData(S.drafts[c.id])||S.drafts[c.id].workoutTimer?.state!=="idle")){S.editing.id=uid("c");S.editing.name=c.name+" copy";S.editing.replaces=c.id;toast(t("Editing a copy keeps your active session safe."));} S.armedDelete = null; render(); window.scrollTo({top:0}); } return; }
  if (act === "edaddex") { S.editing.ex.push({n:"",s:3,lo:8,hi:12}); render(); const el = document.querySelector(`[data-key="ed-n-${S.editing.ex.length-1}"]`); if (el) el.focus(); return; }
  if (act === "edrmex") { const ri=+b.dataset.i,[removed]=S.editing.ex.splice(ri, 1); if(S.editing.ex[ri-1]&&!removed?.supersetNext)delete S.editing.ex[ri-1].supersetNext; if (!S.editing.ex.length) S.editing.ex.push({n:"",s:3,lo:8,hi:12}); render(); return; }
  if (act === "edcancel") { S.editing = null; S.armedDelete = null; render(); return; }
  if (act === "edsave") return saveWorkout(b);
  if (act === "eddelete") {
    const id = S.editing.id;
    if(S.schedules.some(s=>s.days.includes(id))){toast(t("Remove this workout from your plans before deleting it."));return;}
    if (S.armedDelete !== id) { S.armedDelete = id; b.textContent = t("Tap again to delete this workout"); return; }
    try { await putCustom(S.custom.filter(c => c.id !== id)); forgetColour(id); delete S.drafts[id]; saveDrafts(); S.editing = null; S.armedDelete = null; if (S.dayId === id) S.dayId = nextDayId(); render(); toast(t("Workout deleted")); }
    catch { toast(t("Couldn't delete. Try again.")); }
    return;
  }
  if(act==="clearexercisesearch"){exerciseQuery="";const input=document.querySelector("[data-exercise-search]");if(input){input.value="";applyExerciseFilter();input.focus();}return;}
  if(act==="historyedit"){
    const original=S.sessions.find(x=>x.id===b.dataset.id);
    if(original){savedSessionEdit=structuredClone(original);render();window.scrollTo({top:0});}
    return;
  }
  if(act==="historycancel"){savedSessionEdit=null;render();return;}
  if(act==="historyaddset"&&savedSessionEdit){
    const ex=savedSessionEdit.exercises[+b.dataset.i];
    ex.sets.push({w:0,r:1,type:"working",completed:true});
    render();return;
  }
  if(act==="historyrmset"&&savedSessionEdit){
    savedSessionEdit.exercises[+b.dataset.i].sets.splice(+b.dataset.j,1);
    render();return;
  }
  if(act==="historysave"&&savedSessionEdit){
    if(savedSessionEditPending)return;
    const corrected=structuredClone(savedSessionEdit);
    if(!validDataDate(corrected.date)){toast(t("Enter a valid session date."));return;}
    if(!corrected.exercises.length||corrected.exercises.some(ex=>!ex.sets?.length||ex.sets.some(set=>!validWeightText(set.w)||!Number.isInteger(Number(set.r))||Number(set.r)<1))){
      toast(t("Each exercise needs a set with non-negative weight and positive whole-number reps."));return;
    }
    corrected.notes=(corrected.notes||"").trim();
    for(const ex of corrected.exercises)for(const set of ex.sets){set.w=num(set.w)??0;set.r=Number(set.r);}
    if(!S.sessions.some(x=>x.id===corrected.id)){toast(t("Session no longer exists. Reload."));return;}
    savedSessionEditPending=true;b.disabled=true;
    try{
      await putSession(corrected,false);
      savedSessionEdit=null;render();toast(t("Session updated"));
    }catch(err){toast(t("Could not save changes: {error}",{error:err.message}));b.disabled=false;}
    finally{savedSessionEditPending=false;}
    return;
  }
  if (act === "save") return saveSession(b);
  if (act === "delbody") {
    const entry=S.body.find(x=>x.id===b.dataset.id);if(!entry)return;
    try { await removeBody(entry.id); toast(t("Entry deleted"),{label:t("Undo"),run:async()=>{try{await putBody(entry);toast(t("Entry restored"));}catch{toast(t("Couldn't save. Try again."));}render();}}); } catch { toast(t("Couldn't delete. Try again.")); }
    render(); return;
  }
  if (act === "delsession") {
    const id = b.dataset.id;
    if (S.armedDelete !== id) { S.armedDelete = id; b.textContent = t("Confirm delete session"); b.setAttribute?.("aria-label",b.textContent); toast(t("Press again to confirm deletion, or choose another action to cancel.")); return; }
    S.armedDelete = null;
    try { await removeSession(id); toast(t("Deleted")); } catch { toast(t("Couldn't delete. Try again.")); }
    render(); return;
  }
  if (act === "addbody") return addBody();
  if (act === "savecardio") return saveCardio();
  if (act === "sharebackup") return shareBackup();
  if (act === "autobackupstart") return startAutoBackup();
  if (act === "autobackupstop") return stopAutoBackup();
  if (act === "autobackupnow" || act === "autobackupallow") { const ok=await writeAutoBackup(true); render(); toast(ok?t("Backup saved to {file}",{file:autoBackup.name}):t("Couldn't write the backup file.")); return; }
  if (act === "recapdone") { try{localStorage.setItem("gt-recap-seen",b.dataset.week||"");}catch{} render(); return; }
  if (act === "delphoto") return deletePhoto(b.dataset.id);
  if (act === "remindertoggle") return toggleReminders(b);
  if (act === "export") return exportJSON();
  if (act === "copyexport") { const ta = $("#exportOut"); ta.select(); try { await navigator.clipboard.writeText(ta.value); toast(t("Copied")); } catch { document.execCommand && document.execCommand("copy"); toast(t("Copied")); } return; }
  if (act === "import") {
    const mode=$("#importMode")?.value;
    if(mode==="replace"&&b.dataset.armed!=="1"){
      b.dataset.armed="1";b.textContent=t("Replace all data");
      const items=new Intl.ListFormat(intlLocale(),{style:"long",type:"conjunction"}).format([t("{n} sessions",{n:S.sessions.length}),t("{n} body entries",{n:S.body.length}),t("{n} saved workouts",{n:S.custom.length})]);
      // Shown next to the form only; a toast would cover the button it asks you to press.
      const el=$("#importResult");if(el){el.hidden=false;el.style.color="#aa413b";el.textContent=t("Replacing deletes what is on this device now ({items}) and loads the backup in its place. Press Replace all data to continue.",{items});}return;
    }
    delete b.dataset.armed;b.textContent=t("Review and import backup");
    return importJSON();
  }
});

let sessionSavePending=false;
let savedSessionEdit=null;
let savedSessionEditPending=false;
function reportSessionValidation(message, field){
 const notice=document.querySelector('#session-validation');
 if(notice){notice.hidden=false;notice.textContent=message;}
 if(field){for(let el=field.parentElement;el;el=el.parentElement)if(el.tagName==="DETAILS")el.open=true;field.setAttribute('aria-invalid','true');field.setAttribute('aria-describedby','session-validation');field.focus();}
 toast(message);
}
// Records the saved session set, compared with history before it, for the summary only.
function newRecords(before,session){
 const found=[];
 try{
  for(const e of session.exercises){
   if(isAssisted(e.name))continue;
   const old=calculateRecords(before,e.name,e.unit),now=calculateRecords(S.sessions,e.name,e.unit);
   if(old.heaviest&&now.heaviest&&now.heaviest.value>old.heaviest.value+1e-9)found.push({name:e.name,value:now.heaviest.value,previous:old.heaviest.value,unit:e.unit,label:"heaviest"});
   else if(old.estimated1RM&&now.estimated1RM&&now.estimated1RM.value>old.estimated1RM.value+1e-9)found.push({name:e.name,value:now.estimated1RM.value,previous:old.estimated1RM.value,unit:e.unit,label:"est. 1RM"});
  }
 }catch{}
 return found.slice(0,4);
}
async function saveSession(btn,{reviewOnly=false,includeUnticked}={}){
  if(sessionSavePending)return;
  setIssue=null;
 const notice=document.querySelector('#session-validation');if(notice){notice.hidden=true;notice.textContent='';}
 document.querySelectorAll('#app [aria-invalid="true"][data-f]').forEach(input=>{input.removeAttribute?.('aria-invalid');if(input.getAttribute?.('aria-describedby')==='session-validation')input.removeAttribute?.('aria-describedby');});
  const day = getDay(S.dayId), d = getDraft(S.dayId);
  const reviewDate=document.querySelector("#review-workout-date");
  if(!reviewOnly&&sessionReview&&reviewDate){if(!validDataDate(reviewDate.value)){reportSessionValidation(t("Pick a valid workout date."),reviewDate);return;}d.date=reviewDate.value;}
  const reviewNotes=document.querySelector("#review-notes");
  if(!reviewOnly&&sessionReview&&typeof reviewNotes?.value==="string")d.notes=reviewNotes.value;
  {let bad=null;[["",d.ex],["x",d.extra]].some(([g,list])=>list.some((e,i)=>e.sets.some((x,j)=>{const p=setProblem(x,e);if(p)bad={key:setKey(g,i,j),g,i,j,name:e.name,...p};return !!p;})));
   if(bad){if(S.tab!=="log"){startWorkoutFor(S.dayId);navigateView("log");}showSetIssue(bad);const notice=document.querySelector('#session-validation');if(notice){notice.hidden=false;notice.textContent=t("Check {name} set {n}: {problem}",{name:bad.name||t("Extra exercise"),n:bad.j+1,problem:bad.message});}return;}}
  const named=[...d.ex, ...d.extra.filter(x => x.name.trim())];
  let include=includeUnticked ?? (!reviewOnly&&sessionReview?.includeUnticked===true),forcedInclude=false;
  const pending=named.reduce((n,e)=>n+e.sets.filter(s=>loggedSet(s,true)&&!loggedSet(s,false)).length,0);
  const build=include=>named.map(e => ({ name:e.name.trim(),...(e.supersetNext&&d.ex[d.ex.indexOf(e)+1]?.sets.some(s=>loggedSet(s,include))?{supersetNext:true}:{}), ...measureFields(e), ...(resolveExerciseIdentity(e.name,e.exerciseId) ? {exerciseId:resolveExerciseIdentity(e.name,e.exerciseId)} : {}), unit: e.unit || DEFAULT_UNIT, sets: e.sets.filter(s => loggedSet(s,include)).map(s => ({ w: num(s.w) ?? 0, r: num(s.r), completed: true, type:s.type||"working",...(s.toFailure?{toFailure:true}:{}),...(s.prAttempt?{prAttempt:true}:{}),...(s.restSeconds!=null?{restSeconds:s.restSeconds}:{}),...(s.toFailure?{rir:0}:s.rir===null||s.rir===""||s.rir===undefined?{}:{rir:Number(s.rir)}), ...(s.completedAt ? {completedAt:s.completedAt} : {}) })) })).filter(e => e.sets.length);
  let exercises=build(include);
  if([...d.ex,...d.extra].some(e=>e.sets.some(x=>x.rir!=null&&( !Number.isInteger(Number(x.rir))||Number(x.rir)<0||Number(x.rir)>10)))){reportSessionValidation(t("RIR must be a whole number from 0 to 10."),document.querySelector("#app [data-f=rir]"));return;}
  // Nothing ticked yet but some sets have reps: open the review with them included, or nothing could be saved.
  if(!exercises.length&&reviewOnly&&!include&&pending>0){include=forcedInclude=true;exercises=build(true);}
  // Unticked sets that will be saved never had a tick's heavy-weight check: run it now, and send
  // the lifter to the set. Ticking it there logs it, as a second tick does.
  if(include){let odd=null;[["",d.ex],["x",d.extra]].some(([g,list])=>list.some((e,i)=>e.sets.some((x,j)=>{if(x.completed!==true&&loggedSet(x,true)&&unlikelyWeight(x,e))odd={key:setKey(g,i,j),g,i,j,name:e.name,field:"w",confirm:String(x.w),message:t("{weight} {unit} is far heavier than anything you've logged. Check it, or tick again to log it.",{weight:tidy(num(x.w),e.unit),unit:e.unit})};return !!odd;})));
   if(odd){if(S.tab!=="log"){startWorkoutFor(S.dayId);navigateView("log");}showSetIssue(odd);const notice=document.querySelector('#session-validation');if(notice){notice.hidden=false;notice.textContent=t("Check {name} set {n}: {problem}",{name:odd.name||t("Extra exercise"),n:odd.j+1,problem:odd.message});}return;}}
  if (!exercises.length) { if(named.some(e=>e.sets.some(s=>num(s.r)>0)))reportSessionValidation(t("Tick ✓ at least one set first."));else reportSessionValidation(t("Enter reps for at least one set first."),document.querySelector("#app [data-f=r]")); return; }
  if (!validDataDate(d.date)) { reportSessionValidation(t("Pick a valid date for this session."),document.querySelector("#app [data-f=date]")); return; }
  const s = { id: uid("s"), dayId: day.id, dayName: day.name, type: day.type, ...Object.fromEntries(["betweenExercisesRest","supersetTransitionRest","supersetRoundRest"].filter(k=>d[k]!=null).map(k=>[k,d[k]])), date: d.date, notes: (d.notes||"").trim(), exercises, createdAt: Date.now() };
  if(reviewOnly){
    d.workoutTimer=timerTools.pauseWorkout(d.workoutTimer);
    if(d.restTimer&&d.restTimer.pausedRemainingMs==null)d.restTimer=timerTools.pause(d.restTimer);
    // Under half the planned sets done: keep this workout next unless they say it counts.
    const planned=[...d.ex,...d.extra].reduce((n,e)=>n+e.sets.length,0),done=exercises.reduce((n,e)=>n+e.sets.length,0);
    sessionReview={...s,includeUnticked:include,forcedInclude,pending,partial:done*2<planned,keepNext:sessionReview?.keepNext??(done*2<planned)};saveDrafts();navigateView("review");return;
  }
  sessionSavePending=true;btn.disabled = true; btn.textContent = t("Saving…");
  try {
    clearTimeout(draftTimer);
    const before=S.sessions,elapsed=timerTools.workoutElapsed(d.workoutTimer);
    await putSession(s,true,!(sessionReview?.partial&&sessionReview.keepNext));
    setSaveStatus("saved");
    savedSummaryMeta={elapsed,planned:[...d.ex,...d.extra].reduce((n,e)=>n+e.sets.length,0),records:newRecords(before,s),count:S.sessions.length,next:activeSchedule()&&nextPlanned()?{schedule:activeSchedule().name,label:nextPlanned()}:null};
    savedSummary=s;sessionReview=null;timerWorkoutId=null;navigateView("summary");void writeAutoBackup();
    toast(t("Session saved"));
    // Browsers are likelier to grant persistence once the site holds real data, so ask again after the first save.
    if(!persistAskedAfterSave&&storagePersisted!==true){persistAskedAfterSave=true;requestPersistentStorage();}
  } catch { btn.disabled = false; btn.textContent = t("Save session"); toast(t("Couldn't save. Browser storage is full or unavailable. Download a backup.")); } finally { sessionSavePending=false; }
}

async function saveWorkout(btn){
  const w = S.editing;
  const name = (w.name||"").trim();
  const previousDefinition=S.custom.find(c=>c.id===w.id);
  const ex = w.ex.map((e,i) => {
    const s = Math.min(10, Math.max(1, Math.round(num(e.s) || 3))), measure=measureOf(e), cap=MEASURE_CAP[measure];
    let lo = Math.min(cap, Math.max(1, Math.round(num(e.lo) || 8))), hi = Math.min(cap, Math.max(1, Math.round(num(e.hi) || lo)));
    if (lo > hi) [lo, hi] = [hi, lo];
    return { n: (e.n||"").trim().slice(0,80), s, lo, hi, alt: (Array.isArray(e.alt)?e.alt:[]).filter(a=>typeof a==="string"&&a.trim()&&a!==(e.n||"").trim()).slice(0,6), ...templateFields(e), ...(e.exerciseId||(!previousDefinition||!previousDefinition.ex?.[i]||previousDefinition.ex[i].n!==e.n)?{exerciseId:resolveExerciseIdentity(e.n,e.exerciseId)||uid("ex")}:{}) };
  }).filter(e => e.n);
  capSupersets(ex);
  if (!name) { toast(t("Give the workout a name.")); return; }
  if (!ex.length) { toast(t("Add at least one exercise.")); return; }
  const colour = isColour(toColourKey(w.color)) ? toColourKey(w.color) : colourOf(w);
  const clean = { id: w.id, name: name.slice(0,30), type: TYPE_FROM_COLOUR[colour] || "other", unit: w.unit === "kg" ? "kg" : "lb", ex };
  btn.disabled = true; btn.textContent = t("Saving…");
  try {
    const list = S.custom.some(c => c.id === clean.id) ? S.custom.map(c => c.id === clean.id ? clean : c) : [...S.custom, clean];
    await putCustom(list);
    rememberColour(clean.id,colour,clean.type);
    // The plan follows the edit: a copy made from a workout in the active plan takes its place there.
    const plan=activeSchedule();
    if(w.replaces&&plan?.days.includes(w.replaces)){try{await saveScheduleList(S.schedules.map(s=>s.id===plan.id?{...s,days:s.days.map(id=>id===w.replaces?clean.id:id)}:s));}catch{toast(t("Saved, but your plan still uses the original."));}}
    if(S.drafts[clean.id]&&!draftHasData(S.drafts[clean.id])&&S.drafts[clean.id].workoutTimer?.state==="idle")delete S.drafts[clean.id];
    S.editing = null; templateId=clean.id; flushDrafts(); render(); window.scrollTo({top:0}); toast(t("Workout saved"));
  } catch { btn.disabled = false; btn.textContent = t("Save workout"); toast(t("Couldn't save. Try again.")); }
}

// One error at a time, on the field it is about, like a set row's: red outline, a line under it, focus.
function fieldError(input,message){
 try{
  document.querySelectorAll(".field-error").forEach(el=>el.remove());
  document.querySelectorAll('[aria-describedby="field-error"]').forEach(el=>{el.removeAttribute("aria-invalid");el.removeAttribute("aria-describedby");});
  if(!input||!message)return;
  const note=document.createElement("p");note.className="set-issue field-error";note.id="field-error";note.setAttribute("role","alert");note.innerHTML=icon('info')+"<span></span>";note.lastChild.textContent=message;
  const host=input.closest(".field-label");if(host&&host.tagName==="LABEL")host.append(note);else (host||input).after(note);
  input.setAttribute("aria-invalid","true");input.setAttribute("aria-describedby","field-error");input.focus();
  input.addEventListener("input",()=>fieldError(null),{once:true});
 }catch{if(message)toast(message);}
}
async function addBody(){
  const badWeight=!validWeightText($("#bWeight").value),badWaist=!validWeightText($("#bWaist").value);
  if (badWeight || badWaist) { fieldError(badWeight?$("#bWeight"):$("#bWaist"),t("Enter numbers only, like 72.5 or 72,5.")); return; }
  const date = $("#bDate").value, weight = num($("#bWeight").value), waist = waistStored(num($("#bWaist").value)), unit = $("#bUnit").value === "lb" ? "lb" : "kg"; S.bodyUnit = unit;
  if (!validDataDate(date) || (weight!=null && weight<=0) || (waist!=null && waist<=0) || (!weight && !waist && !BODY_EXTRAS.some(([k])=>String($("#b-"+k)?.value??"").trim()))) { fieldError(!validDataDate(date)?$("#bDate"):$("#bWeight"),t("Add a weight or waist measurement.")); return; }
  const prev=S.body.find(x=>x.id==="b"+date),extras={};
  for(const [k] of BODY_EXTRAS){const v=$("#b-"+k)?.value??"";if(!String(v).trim())continue;if(!validWeightText(v)||!(num(v)>0)){fieldError($("#b-"+k),t("Enter numbers only, like 72.5 or 72,5."));return;}extras[k]=waistStored(num(v));}
  const b = { ...(prev||{}), id: "b" + date, date, weight: weight ?? prev?.weight ?? null, waist: waist ?? prev?.waist ?? null, unit: weight!=null||!prev?unit:prev.unit, ...extras, createdAt: Date.now() };
  try { await putBody(b); if(sheet?.kind==="weight")closeSheet(); else render(); toast(t("Entry added")); }
  catch { toast(t("Couldn't save. Try again.")); }
}

const DATA_SCHEMA = {"$schema":"https://json-schema.org/draft/2020-12/schema","title":"Gym Tracker app data","description":"Version 4 backup with flexible schedules. Default workouts remain in ppl-default-workouts.json. IDs are unique per collection; schedules must reference available workouts, include a training day, and weekly plans have seven days.","type":"object","properties":{"app":{"const":"ppl-tracker"},"version":{"const":4},"exportedAt":{"anyOf":[{"type":"string","format":"date-time"},{"type":"null"}]},"sessions":{"type":"array","items":{"$ref":"#/$defs/session"}},"body":{"type":"array","items":{"$ref":"#/$defs/body"}},"custom":{"type":"array","items":{"$ref":"#/$defs/custom"}},"drafts":{"type":"object","propertyNames":{"$ref":"#/$defs/id"},"additionalProperties":{"$ref":"#/$defs/draft"}},"preferences":{"$ref":"#/$defs/preferences"},"schedules":{"type":"array","minItems":1,"items":{"$ref":"#/$defs/schedule"}},"calendarEvents":{"type":"array","items":{"$ref":"#/$defs/calendarEvent"}}},"required":["app","version","exportedAt","sessions","body","custom","drafts","preferences","schedules"],"additionalProperties":false,"$defs":{"id":{"type":"string","pattern":"^(?!(?:__proto__|constructor|prototype)$)[A-Za-z0-9_\\-.~:@+]{1,190}$"},"unit":{"type":"string","enum":["kg","lb"]},"date":{"type":"string","format":"date"},"set":{"type":"object","properties":{"w":{"type":"number","minimum":0},"r":{"type":"integer","minimum":1},"id":{"$ref":"#/$defs/id"},"type":{"type":"string","enum":["working","warmup","drop","reverse-drop"]},"completed":{"type":"boolean"},"completedAt":{"anyOf":[{"type":"string","format":"date-time"},{"type":"null"}]},"rir":{"anyOf":[{"type":"integer","minimum":0,"maximum":10},{"type":"null"}]},"restSeconds":{"type":"integer","minimum":0,"maximum":3600},"toFailure":{"type":"boolean"},"prAttempt":{"type":"boolean"}},"required":["w","r"],"additionalProperties":false},"exercise":{"type":"object","properties":{"name":{"type":"string","minLength":1},"unit":{"type":"string","enum":["kg","lb"]},"sets":{"type":"array","items":{"$ref":"#/$defs/set"},"minItems":1},"exerciseId":{"$ref":"#/$defs/id"},"supersetNext":{"type":"boolean"},"measure":{"type":"string","enum":["reps","time","distance"]},"distanceUnit":{"type":"string","enum":["m","yd"]}},"required":["name","unit","sets"],"additionalProperties":false},"session":{"type":"object","properties":{"id":{"$ref":"#/$defs/id"},"dayId":{"$ref":"#/$defs/id"},"dayName":{"type":"string"},"type":{"type":"string","enum":["pull","push","legs","other"]},"date":{"type":"string","format":"date"},"notes":{"type":"string"},"exercises":{"type":"array","items":{"$ref":"#/$defs/exercise"},"minItems":1},"createdAt":{"type":"integer","minimum":0},"betweenExercisesRest":{"type":"integer","minimum":0,"maximum":600},"supersetTransitionRest":{"type":"integer","minimum":0,"maximum":600},"supersetRoundRest":{"type":"integer","minimum":0,"maximum":600},"cardio":{"type":"object","properties":{"distance":{"type":"number","exclusiveMinimum":0,"maximum":1000},"distanceUnit":{"type":"string","enum":["km","mi"]},"calories":{"type":"integer","minimum":1,"maximum":10000}},"additionalProperties":false}},"required":["id","dayId","dayName","type","date","notes","exercises","createdAt"],"additionalProperties":false},"body":{"type":"object","properties":{"id":{"$ref":"#/$defs/id"},"date":{"type":"string","format":"date"},"weight":{"anyOf":[{"type":"number","exclusiveMinimum":0},{"type":"null"}]},"waist":{"anyOf":[{"type":"number","exclusiveMinimum":0},{"type":"null"}]},"unit":{"type":"string","enum":["kg","lb"]},"createdAt":{"type":"integer","minimum":0},"chest":{"anyOf":[{"type":"number","exclusiveMinimum":0},{"type":"null"}]},"arm":{"anyOf":[{"type":"number","exclusiveMinimum":0},{"type":"null"}]},"thigh":{"anyOf":[{"type":"number","exclusiveMinimum":0},{"type":"null"}]}},"required":["id","date","weight","waist","unit","createdAt"],"additionalProperties":false},"customExercise":{"type":"object","properties":{"n":{"type":"string","minLength":1},"s":{"type":"integer","minimum":1,"maximum":30},"lo":{"type":"integer","minimum":1,"maximum":10000},"hi":{"type":"integer","minimum":1,"maximum":10000},"alt":{"type":"array","items":{"type":"string"}},"exerciseId":{"$ref":"#/$defs/id"},"supersetNext":{"type":"boolean"},"measure":{"type":"string","enum":["reps","time","distance"]},"distanceUnit":{"type":"string","enum":["m","yd"]}},"required":["n","s","lo","hi","alt"],"additionalProperties":false},"custom":{"type":"object","properties":{"id":{"$ref":"#/$defs/id"},"name":{"type":"string","minLength":1},"type":{"type":"string","enum":["pull","push","legs","other"]},"unit":{"type":"string","enum":["kg","lb"]},"ex":{"type":"array","items":{"$ref":"#/$defs/customExercise"},"minItems":1}},"required":["id","name","type","unit","ex"],"additionalProperties":false},"draftValue":{"anyOf":[{"type":"string"},{"type":"number"}]},"draftSet":{"type":"object","properties":{"w":{"$ref":"#/$defs/draftValue"},"r":{"$ref":"#/$defs/draftValue"},"id":{"type":"string"},"type":{"type":"string","enum":["working","warmup","drop","reverse-drop"]},"completed":{"type":"boolean"},"completedAt":{"type":"string","format":"date-time"},"rir":{"anyOf":[{"type":"integer","minimum":0,"maximum":10},{"type":"null"}]},"restSeconds":{"type":"integer","minimum":0,"maximum":3600},"toFailure":{"type":"boolean"},"prAttempt":{"type":"boolean"}},"required":["w","r"],"additionalProperties":false},"draftExercise":{"type":"object","properties":{"name":{"type":"string"},"unit":{"type":"string","enum":["kg","lb"]},"sets":{"type":"array","items":{"$ref":"#/$defs/draftSet"},"minItems":1},"exerciseId":{"type":"string"},"restSeconds":{"type":"integer","minimum":15,"maximum":600},"loadIncrement":{"anyOf":[{"type":"number","exclusiveMinimum":0,"maximum":100},{"type":"string"},{"type":"null"}]},"incrementUnit":{"type":"string","enum":["kg","lb"]},"supersetNext":{"type":"boolean"},"measure":{"type":"string","enum":["reps","time","distance"]},"distanceUnit":{"type":"string","enum":["m","yd"]}},"required":["name","unit","sets"],"additionalProperties":false},"draft":{"type":"object","properties":{"sig":{"type":"string"},"date":{"type":"string","format":"date"},"notes":{"type":"string"},"ex":{"type":"array","items":{"$ref":"#/$defs/draftExercise"},"minItems":1},"extra":{"type":"array","items":{"$ref":"#/$defs/draftExercise"}},"startedAt":{"type":"number","minimum":0},"restSeconds":{"type":"integer","minimum":15,"maximum":600},"recoveryWarning":{"type":"boolean"},"restTimer":{"anyOf":[{"type":"null"},{"type":"object","properties":{"durationSeconds":{"type":"integer","minimum":0,"maximum":3600},"deadline":{"type":"number"},"pausedRemainingMs":{"anyOf":[{"type":"number","minimum":0},{"type":"null"}]}},"required":["durationSeconds","deadline","pausedRemainingMs"],"additionalProperties":false}]},"workoutTimer":{"type":"object","properties":{"state":{"type":"string","enum":["idle","running","paused","stopped"]},"elapsedMs":{"type":"number","minimum":0},"startedAt":{"anyOf":[{"type":"null"},{"type":"number","minimum":0}]}},"required":["state","elapsedMs","startedAt"],"additionalProperties":false},"betweenExercisesRest":{"type":"integer","minimum":0,"maximum":600},"supersetTransitionRest":{"type":"integer","minimum":0,"maximum":600},"supersetRoundRest":{"type":"integer","minimum":0,"maximum":600}},"required":["sig","date","notes","ex","extra"],"additionalProperties":false},"preferences":{"type":"object","properties":{"bodyUnit":{"type":"string","enum":["kg","lb"]},"selectedWorkoutId":{"anyOf":[{"$ref":"#/$defs/id"},{"type":"null"}]},"progressExercise":{"anyOf":[{"type":"string"},{"type":"null"}]},"activeScheduleId":{"anyOf":[{"$ref":"#/$defs/id"},{"type":"null"}]},"exerciseDefaults":{"type":"object","propertyNames":{"type":"string","minLength":1,"maxLength":300,"pattern":"^(?!(__proto__|constructor|prototype)$).+$"},"additionalProperties":{"type":"object","properties":{"restSeconds":{"type":"integer","minimum":15,"maximum":600},"loadIncrement":{"type":"number","exclusiveMinimum":0,"maximum":100},"incrementUnit":{"type":"string","enum":["kg","lb"]},"primaryMuscle":{"type":"string","enum":["chest","back","shoulders","biceps","triceps","forearms","quadriceps","hamstrings","glutes","calves","core","adductors"]},"secondaryMuscles":{"type":"array","items":{"type":"string","enum":["chest","back","shoulders","biceps","triceps","forearms","quadriceps","hamstrings","glutes","calves","core","adductors"]},"maxItems":6},"focus":{"type":"array","items":{"type":"string","pattern":"^[a-z][a-z-]{1,40}$"},"maxItems":6},"equipment":{"type":"string","minLength":1,"maxLength":30},"dropPercent":{"type":"integer","minimum":5,"maximum":50},"dropCount":{"type":"integer","minimum":1,"maximum":3},"note":{"type":"string","maxLength":500}},"additionalProperties":false}},"workoutColours":{"type":"object","propertyNames":{"type":"string","minLength":1,"maxLength":80,"pattern":"^(?!(__proto__|constructor|prototype)$).+$"},"additionalProperties":{"type":"string","pattern":"^(red|yellow|green|blue|white|none|c-[0-9a-f]{6})$"}},"progressionEnabled":{"type":"boolean"},"globalRestSeconds":{"type":"integer","minimum":15,"maximum":600},"defaultUnit":{"$ref":"#/$defs/unit"},"trainingBlock":{"type":"object","description":"A training block: building weeks from the Monday it started, the last week lighter. Repeats until removed.","properties":{"start":{"$ref":"#/$defs/date"},"weeks":{"type":"integer","enum":[4,5,6]}},"required":["start","weeks"],"additionalProperties":false},"volumeTarget":{"type":"string","enum":["light","standard","high"],"description":"Weekly hard sets per muscle: light 6-12, standard 10-20, high 15-25."}},"required":["bodyUnit","selectedWorkoutId","progressExercise","activeScheduleId"],"additionalProperties":false},"schedule":{"type":"object","properties":{"id":{"$ref":"#/$defs/id"},"name":{"type":"string","minLength":1,"maxLength":80},"mode":{"type":"string","enum":["cycle","weekly"]},"days":{"type":"array","minItems":1,"maxItems":28,"items":{"anyOf":[{"$ref":"#/$defs/id"},{"type":"null"}]}},"cursor":{"type":"integer","minimum":0}},"required":["id","name","mode","days","cursor"],"additionalProperties":false},"calendarEvent":{"type":"object","properties":{"id":{"$ref":"#/$defs/id"},"date":{"$ref":"#/$defs/date"},"type":{"type":"string","enum":["planned","rest","skipped","completed"]},"workoutId":{"anyOf":[{"$ref":"#/$defs/id"},{"type":"null"}]},"sessionId":{"anyOf":[{"$ref":"#/$defs/id"},{"type":"null"}]},"updatedAt":{"type":"string","format":"date-time"}},"required":["id","date","type","updatedAt"],"additionalProperties":false}}};
function validDataDate(date){
  return typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) && !isNaN(Date.parse(date+"T12:00:00Z")) && new Date(date+"T12:00:00Z").toISOString().slice(0,10) === date;
}
function validDataDateTime(v){
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v) && validDataDate(v.slice(0,10)) && /(Z|[+-]\d{2}:\d{2})$/.test(v) && !isNaN(Date.parse(v));
}
function validateAppData(value){
  function check(v, schema, path){
    if (schema.$ref) return check(v, DATA_SCHEMA.$defs[schema.$ref.split("/").pop()], path);
    if (schema.anyOf) {
      if (!schema.anyOf.some(s=>{try {check(v,s,path);return true;}catch{return false;}})) throw new Error(t("{path}: invalid value",{path}));
      return;
    }
    const fail = msg => {throw new Error(path+": "+msg);};
    if (Object.hasOwn(schema,"const") && v !== schema.const) fail(t("unexpected value"));
    if (schema.enum && !schema.enum.includes(v)) fail(t("choose {options}",{options:schema.enum.join(" or ")}));
    if (schema.type) {
      const type = schema.type;
      const valid = type === "null" ? v===null : type === "array" ? Array.isArray(v) : type === "object" ? v!==null && typeof v==="object" && !Array.isArray(v) : type === "integer" ? Number.isInteger(v) : type === "number" ? typeof v==="number" && Number.isFinite(v) : typeof v === type;
      if (!valid) fail(t("expected {type}",{type}));
    }
    if (typeof v === "string") {
      if(schema.maxLength!=null && v.length>schema.maxLength)fail(t("text is too long"));
      if (schema.minLength != null && v.length < schema.minLength) fail(t("must not be empty"));
      if (schema.pattern && !new RegExp(schema.pattern).test(v)) fail(t("invalid format"));
      if (schema.format === "date" && !validDataDate(v)) fail(t("expected a valid YYYY-MM-DD date"));
      if (schema.format === "date-time" && !validDataDateTime(v)) fail(t("expected an ISO date and time with timezone"));
    }
    if (typeof v === "number") {
      if (schema.minimum != null && v<schema.minimum || schema.maximum != null && v>schema.maximum || schema.exclusiveMinimum != null && v<=schema.exclusiveMinimum) fail(t("number is outside the allowed range"));
    }
    if (Array.isArray(v)) {
      if(schema.maxItems!=null && v.length>schema.maxItems)fail(t("too many items"));
      if (schema.minItems != null && v.length<schema.minItems) fail(t("requires at least {min} item(s)",{min:schema.minItems}));
      if (schema.items) v.forEach((item,i)=>check(item,schema.items,path+"["+i+"]"));
    } else if (v && typeof v === "object") {
      for (const key of schema.required || []) if (!Object.hasOwn(v,key)) fail(t("missing {field}",{field:key}));
      for (const [key,item] of Object.entries(v)) {
        if (schema.propertyNames) check(key,schema.propertyNames,path+" key");
        if (schema.properties && Object.hasOwn(schema.properties,key)) check(item,schema.properties[key],path+"."+key);
        else if (schema.additionalProperties === false) fail(t("unknown field {field}",{field:key}));
        else if (schema.additionalProperties && typeof schema.additionalProperties === "object") check(item,schema.additionalProperties,path+"."+key);
      }
    }
  }
  check(value,DATA_SCHEMA,"data");
  validateCalendarEvents(value.calendarEvents||[]);
  for(const draft of Object.values(value.drafts||{})){
    const clock=draft.workoutTimer;if(!clock)continue;
    if(clock.state==="running"?clock.startedAt===null:clock.startedAt!==null)throw new Error(t("{path}: only running clocks may have a start timestamp",{path:"data.drafts.workoutTimer"}));
  }
  for (const key of ["sessions","body","custom","schedules"]) {
    if (new Set(value[key].map(x=>x.id)).size !== value[key].length) throw new Error(t("{path}: duplicate IDs",{path:"data."+key}));
  }
  value.custom.forEach(c=>{
    if (BASE_DAY[c.id]) throw new Error(t("Custom workout ID conflicts with the default program: {id}",{id:c.id}));
    c.ex.forEach(e=>{if(e.hi<e.lo)throw new Error(t("Custom exercise maximum reps must be at least its minimum reps"));});
  });
  for(const s of value.schedules){if(!s.days.some(Boolean) || s.cursor>=s.days.length || s.mode==="weekly" && (s.days.length!==7 || s.cursor!==0))throw new Error(t("Invalid schedule days or cursor"));}
  if(value.preferences.activeScheduleId!==null && !value.schedules.some(s=>s.id===value.preferences.activeScheduleId))throw new Error(t("Active schedule does not exist"));
  return value;
}
function normalizeDrafts(drafts){
  return Object.fromEntries(Object.entries(drafts || {}).map(([id,d])=>[id,{sig:d.sig,date:d.date,notes:d.notes || "",ex:(d.ex || []).map(e=>({name:e.name,...templateFields(e),unit:e.unit || DEFAULT_UNIT,sets:e.sets})),extra:(d.extra || []).map(e=>({name:e.name,...measureFields(e),unit:e.unit || DEFAULT_UNIT,sets:e.sets}))}]));
}
function migrateLegacy(j){
  const normalizeUnit = u => u == null ? DEFAULT_UNIT : u;
  const bodyUnit = ["kg","lb"].includes(j.preferences?.bodyUnit) ? j.preferences.bodyUnit : DEFAULT_UNIT;
  return {app:"ppl-tracker",version:4,exportedAt:j.exportedAt || null,
    calendarEvents:j.calendarEvents||[],sessions:(j.sessions || []).map(s=>({id:s.id,...Object.fromEntries(["betweenExercisesRest","supersetTransitionRest","supersetRoundRest"].filter(k=>s[k]!=null).map(k=>[k,s[k]])),...(s.cardio&&typeof s.cardio==="object"?{cardio:s.cardio}:{}),dayId:s.dayId || "legacy",dayName:s.dayName || "Workout",type:s.type || "other",date:s.date,notes:s.notes || "",createdAt:s.createdAt ?? 0,exercises:(s.exercises || []).map(e=>({name:e.name,...(e.supersetNext?{supersetNext:true}:{}),...measureFields(e),...(e.exerciseId ? {exerciseId:e.exerciseId} : {}),unit:normalizeUnit(e.unit || s.unit),sets:Array.isArray(e.sets) ? e.sets.map(x=>({...Object.fromEntries(["id","type","completed","completedAt","rir","restSeconds","toFailure","prAttempt"].filter(k=>x[k]!==undefined).map(k=>[k,x[k]])),w:x.w == null ? 0 : Number(x.w),r:Number(x.r)})) : e.sets}))})),
    body:(j.body || []).map(b=>({id:b.id,date:b.date,weight:b.weight == null ? null : Number(b.weight),waist:b.waist == null ? null : Number(b.waist),...Object.fromEntries(["chest","arm","thigh"].filter(k=>b[k]!=null).map(k=>[k,Number(b[k])])),unit:b.unit == null ? bodyUnit : b.unit,createdAt:b.createdAt ?? 0})),
    custom:(j.custom || []).map(c=>({id:c.id,name:c.name,type:c.type || "other",unit:normalizeUnit(c.unit),ex:(c.ex || []).map(e=>({n:e.n,s:e.s,lo:e.lo,hi:e.hi,alt:e.alt || [],...templateFields(e),...(e.exerciseId ? {exerciseId:e.exerciseId} : {})}))})),
    drafts:normalizeDrafts(j.drafts),schedules:j.schedules || [starterSchedule(j.sessions || [])],preferences:{...preferences(),...(j.preferences || {}),activeScheduleId:Object.hasOwn(j.preferences||{},"activeScheduleId")?j.preferences.activeScheduleId:(j.schedules?.[0]?.id || "starter-ppl")}};
}
// Repairs the draft fields that a half-typed workout can leave invalid, so they don't block a backup.
function sanitizeDraftsForExport(drafts){
  const copy=JSON.parse(JSON.stringify(drafts||{}));
  for(const d of Object.values(copy)){
    if(!d || typeof d!=="object")continue;
    if(!validDataDate(d.date))d.date=today();
    for(const e of [...(Array.isArray(d.ex)?d.ex:[]),...(Array.isArray(d.extra)?d.extra:[])]){
      for(const s of Array.isArray(e?.sets)?e.sets:[]){
        if(!s || typeof s!=="object")continue;
        if(s.rir!==undefined && s.rir!==null && !(Number.isInteger(s.rir) && s.rir>=0 && s.rir<=10))delete s.rir;
        if(s.completedAt!==undefined && !validDataDateTime(s.completedAt))delete s.completedAt;
      }
    }
  }
  return copy;
}
// skippedDrafts collects the ids of in-progress workouts that still don't validate and were left out.
function buildAppData(skippedDrafts=[]){
  const normalized=migrateLegacy({exportedAt:new Date().toISOString(),sessions:S.sessions,body:S.body,custom:S.custom,drafts:{},schedules:S.schedules,preferences:preferences()});
  normalized.calendarEvents=JSON.parse(JSON.stringify(S.calendarEvents));
  const drafts=sanitizeDraftsForExport(S.drafts);
  normalized.drafts=drafts;
  try {return validateAppData(normalized);} catch {}
  // Something still fails: check the rest of the data alone, then keep only the drafts that pass on their own.
  normalized.drafts={};validateAppData(normalized);
  const shell={...normalized,sessions:[],body:[],calendarEvents:[]};
  for(const [id,d] of Object.entries(drafts)){
    try {validateAppData({...shell,drafts:{[id]:d}});normalized.drafts[id]=d;} catch {skippedDrafts.push(id);}
  }
  return validateAppData(normalized);
}
function importFeedback(message, failed=false){
  const el = $("#importResult"); if(el){el.hidden=false;el.textContent=message;el.style.color=failed ? "#aa413b" : "var(--ok)";}
  toast(message);
}
async function exportJSON(){
  let json;const skipped=[];
  try {json = JSON.stringify(buildAppData(skipped),null,2);} catch(err){toast(t("Cannot export: {error}",{error:err.message}));return;}
  const leftOut=skipped.length?t("{n} in-progress workouts couldn't be included.",{n:skipped.length}):"";
  const ta = $("#exportOut"); ta.hidden=false;ta.value=json;$("#copyBtn").hidden=false;
  try {
    const url = URL.createObjectURL(new Blob([json],{type:"application/json"}));
    const a = document.createElement("a");a.href=url;a.download=`ppl-tracker-data-${today()}.json`;document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
    try{localStorage.setItem("gt-last-export",String(Date.now()));localStorage.removeItem("gt-backup-snooze");}catch{}
    {const html=backupStatus();document.querySelectorAll(".backup-export-status").forEach(el=>{el.outerHTML=html;});}
    toast(leftOut?t("Exported. {details}",{details:leftOut}):t("App data export started"));
  } catch {toast(leftOut?t("Download unavailable. Copy the JSON below. {details}",{details:leftOut}):t("Download unavailable. Copy the JSON below."));}
}
async function importJSON(){
  let incoming,legacy=false,importedPreferenceKeys=[];
  try {
    const raw=String($("#importText").value||"").trim();
    if(!raw){const d=document.querySelector?.("details.paste-backup");if(d)d.open=true;throw new Error(t("Choose a backup file above, or paste the backup text first."));}
    let j;try{j=JSON.parse(raw);}catch{throw new Error(t("That text isn't a Gym Tracker backup. Paste the whole file, from the first { to the last }."));}
    if(!j || typeof j!=="object" || Array.isArray(j))throw new Error(t("Expected a tracker backup object"));
    if(j.workouts)throw new Error(t("This is a default workout program. Use Load program JSON instead."));
    if(j.app!=="ppl-tracker")throw new Error(t("Expected app: ppl-tracker"));
    if(![1,2,3,4].includes(j.version))throw new Error(t("Unsupported backup version"));
    importedPreferenceKeys=Object.keys(j.preferences||{});
    legacy=j.version<3;incoming=validateAppData(j.version<4 ? migrateLegacy(j) : j);
  } catch(err){importFeedback(t("Import cancelled: {error}",{error:err.message}),true);return;}
  const replace=$("#importMode")?.value==="replace";
  const previous={sessions:S.sessions,calendarEvents:S.calendarEvents,body:S.body,custom:S.custom,drafts:S.drafts,dayId:S.dayId,defaultUnit:S.defaultUnit,bodyUnit:S.bodyUnit,progressEx:S.progressEx,schedules:S.schedules,activeScheduleId:S.activeScheduleId,exerciseDefaults:S.exerciseDefaults,globalRestSeconds:S.globalRestSeconds,progressionEnabled:S.progressionEnabled,workoutColours:S.workoutColours,trainingBlock:S.trainingBlock,volumeTarget:S.volumeTarget};
  const merge=(current,added)=>[...new Map([...current,...added].map(x=>[x.id,x])).values()];
  try {
    S.sessions=sortSessions(replace ? incoming.sessions : merge(S.sessions,incoming.sessions));
    S.body=sortBody(replace ? incoming.body : merge(S.body,incoming.body));
    S.calendarEvents=validateCalendarEvents(replace ? (incoming.calendarEvents||[]) : merge(S.calendarEvents,incoming.calendarEvents||[]));
    S.custom=withCurrentIds(replace ? incoming.custom : merge(S.custom,incoming.custom));
    S.schedules=replace ? incoming.schedules : legacy ? S.schedules : merge(S.schedules,incoming.schedules);
    validateSchedules(S.schedules,S.custom);
    S.activeScheduleId=legacy && !replace ? S.activeScheduleId : incoming.preferences.activeScheduleId ?? null;
    S.drafts=replace ? incoming.drafts : {...S.drafts,...incoming.drafts};
    S.bodyUnit=incoming.preferences.bodyUnit;S.progressEx=incoming.preferences.progressExercise;
    // Replace takes backed-up settings (defaults for older backups); merge
    // preserves current keys absent from incoming and prefers incoming keys.
    const p=incoming.preferences;
    S.defaultUnit=replace?p.defaultUnit:(p.defaultUnit||S.defaultUnit);
    S.globalRestSeconds=replace?(importedPreferenceKeys.includes("globalRestSeconds")?p.globalRestSeconds:90):(importedPreferenceKeys.includes("globalRestSeconds")?p.globalRestSeconds:S.globalRestSeconds||90);
    S.exerciseDefaults=replace ? {...(importedPreferenceKeys.includes("exerciseDefaults") ? p.exerciseDefaults||{} : {})} : {...(S.exerciseDefaults||{}),...(importedPreferenceKeys.includes("exerciseDefaults")?p.exerciseDefaults||{}:{})};
    S.progressionEnabled=replace ? (!importedPreferenceKeys.includes("progressionEnabled") || p.progressionEnabled!==false) : (importedPreferenceKeys.includes("progressionEnabled") ? p.progressionEnabled : S.progressionEnabled!==false);
    const colours=importedPreferenceKeys.includes("workoutColours")?cleanColours(p.workoutColours):{};
    S.workoutColours=replace?colours:{...(S.workoutColours||{}),...colours};
    // A block and a volume target in the backup win; replace without them clears them, merge keeps yours.
    if(replace||importedPreferenceKeys.includes("trainingBlock"))S.trainingBlock=importedPreferenceKeys.includes("trainingBlock")?cleanBlock(p.trainingBlock):undefined;
    if(replace||importedPreferenceKeys.includes("volumeTarget"))S.volumeTarget=importedPreferenceKeys.includes("volumeTarget")?cleanVolumeTarget(p.volumeTarget):undefined;
    S.dayId=getDay(incoming.preferences.selectedWorkoutId)?.id || nextDayId();
    // All collections and drafts commit together in one atomic localStorage write.
    if(!await writeLocal())throw new Error(t("Browser storage is full or unavailable"));
    clearTimeout(draftTimer);

    S.editing=null;S.scheduleEditing=null;S.manageSchedules=false;S.armedDelete=null;render();
    const counts={sessions:incoming.sessions.length,body:incoming.body.length,workouts:incoming.custom.length,drafts:Object.keys(incoming.drafts).length,schedules:legacy ? 0 : incoming.schedules.length};importFeedback(replace ? t("Replaced local data: {sessions} sessions, {body} body entries, {workouts} workouts, {drafts} drafts, {schedules} schedules.",counts) : t("Imported app data: {sessions} sessions, {body} body entries, {workouts} workouts, {drafts} drafts, {schedules} schedules.",counts));
  } catch(err){Object.assign(S,previous);importFeedback(t("Import failed; existing data kept. {error}",{error:err.message}),true);}
}

initApp();
})();
