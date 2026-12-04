const fs = require('fs'), vm = require('vm'), assert = require('assert/strict');
const path=require('path');
const root=path.join(__dirname,'..');
const html = fs.readFileSync(path.join(root,'index.html'),'utf8');
const workerSource=fs.readFileSync(path.join(root,'sw.js'),'utf8');
assert.match(workerSource,/const VERSION='gt-shell-[a-f0-9]{8}';/);
assert.match(workerSource,/ppl-default-workouts.json/);
assert.match(workerSource,/SKIP_WAITING/);
assert(!workerSource.includes('indexedDB.deleteDatabase'));
const canonical = JSON.parse(fs.readFileSync(path.join(root,'ppl-default-workouts.json'),'utf8'));

const pwaManifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.webmanifest'),'utf8'));
assert.equal(pwaManifest.start_url,'./');
assert.equal(pwaManifest.scope,'./');
assert.equal(pwaManifest.display,'standalone');
assert.equal(pwaManifest.id,'./');
assert(pwaManifest.icons.some(icon=>icon.purpose==='maskable'&&icon.sizes==='512x512'));
for(const icon of pwaManifest.icons){
  assert(icon.src.startsWith('./')&&!icon.src.startsWith('//'));
  const bytes=fs.readFileSync(path.join(root,icon.src));
  assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  const dimensions=icon.sizes.split('x').map(Number);
  assert.equal(bytes.readUInt32BE(16),dimensions[0]);
  assert.equal(bytes.readUInt32BE(20),dimensions[1]);
}
assert.match(html,/rel="manifest" href="\.\/manifest\.webmanifest"/);

const moduleFiles = ['i18n.js','config.js','state.js','workouts.js','render.js','schedules.js','storage.js','timers.js','exercise-settings.js','exercise-db.js','exercise-catalog.js','plans.js','exercise-images.js','progression.js','records.js','analytics.js','calendar.js','muscle-analytics.js','muscle-map-data.js','anatomy-paths.js','muscle-map-view.js','app.js'];
const sources = Object.fromEntries(moduleFiles.map(f => [f, fs.readFileSync(path.join(root,'js',f),'utf8')]));
const moduleCode = sources['app.js'];
const combined = moduleFiles.map(f => sources[f].replace(/^\s*import\s+[^;]+;\s*/gm, '').replace(/^export\s+\{[^}]+\};?\s*/gm, '').replace(/^export\s+(?=(?:async\s+)?function|const|class)/gm, '')).join('\n');
assert.match(html, /type="module" src="\.\/js\/app\.js"/);
const hook = /initApp\(\);\r?\n\}\)\(\);/;
if (!hook.test(combined)) throw new Error('test hook not installed: app.js no longer ends with initApp(); })();');
const code = combined.replace(hook, 'globalThis.test = {S, parseProgram, applyProgram, initApp, getDay, getDraft, nextDayId, saveSession, saveWorkout, saveCalendarEvent, deleteCalendarEvent, addBody, viewLog, viewHistory, viewCalendar, viewProgress, viewLifts, viewBody, sheetMarkup, viewData, render, importJSON, exportJSON, putSession, removeSession, updateSessionMeter, backupInfo, useProgramFile, flushDrafts, buildAppData, validateAppData, activeSchedule, nextSlot, scheduleIndex, saveScheduleList, skipScheduleDay, useSchedule, validateSchedules, scheduleAction, viewScheduleEditor, viewScheduleManager, isLocalDate,validateCalendarEvents,upsertCalendarEvent,removeCalendarEvent,projectWeeklyCalendar,shiftCalendarMonth,calendarPeriod,calendarDays,calendarAdherence,hardSetCount,normalizeExerciseSetting,convertIncrement,resolveRestSeconds,exerciseKey,resolveExerciseMetadata,resolveExerciseIdentity,muscleVolumeSummary,muscleMapData,renderMuscleMap,recommendProgression,calculateRecords,analyticsSummary,analyticsRange,sampleChartPoints,chartSVG};\ninitApp();\n})();');
function setup({fetchFail=false, storage={}, rejectWrites=false, navigatorStorage}={}){
  const nodes = new Map();
  const node = (id) => {
    if(!nodes.has(id)) nodes.set(id,{value:'',textContent:'',innerHTML:'',hidden:true,style:{},dataset:{},listeners:{},classList:{add(){},remove(){}},addEventListener(type,fn){this.listeners[type]=fn},querySelector(){return null},setAttribute(){},select(){},focus(){}});
    return nodes.get(id);
  };
  const tabs = ['log','history','calendar','progress','data'].map(tab=>({dataset:{tab},setAttribute(){}}));
  const downloads=[]; let requested='',aiResponder;
  const document = {baseURI:'https://user.github.io/ppl-tracker/index.html',activeElement:null,visibilityState:'visible',querySelector:node,querySelectorAll:()=>tabs,addEventListener(){},createElement:()=>({click(){downloads.push(this.download)},remove(){}}),body:{appendChild(){}}};
  const context = {document,window:{addEventListener(){},scrollTo(){}},localStorage:{getItem:k=>storage[k]||null,setItem(k,v){if(rejectWrites) throw Error('Full');storage[k]=v}},CSS:{escape:x=>x},fetch:async (url,options)=>{if(options?.method==='POST')return aiResponder(url,options);requested=url.href;if(fetchFail)throw Error('Offline');return {ok:true,json:async()=>canonical}},URL,Blob,AbortController,Date,Math,console,setTimeout:()=>1,clearTimeout(){},navigator:{clipboard:{writeText:async()=>{}},...(navigatorStorage?{storage:navigatorStorage}:{})}};
  vm.createContext(context); vm.runInContext(code,context);
  if (!context.test) throw new Error('test hook not installed: globalThis.test was not set');
  return {context,api:context.test,node,storage,downloads,requested:()=>requested,setRejectWrites(value){rejectWrites=value},setAIResponder(fn){aiResponder=fn}};
}
async function settle(){for(let i=0;i<10;i++) await Promise.resolve()}
(async()=>{
  const c=setup(); await settle(); const {api:a,node}=c;
  assert.equal(a.resolveExerciseMetadata("  Lat    PULLDOWN ")?.primaryMuscle,"back");
  assert.equal(a.resolveExerciseMetadata("bench press")?.exerciseId,"catalog:bench-press");
  assert.equal(a.resolveExerciseIdentity("Unknown made-up exercise"),null);
  assert.equal(a.resolveExerciseMetadata("Unknown made-up exercise"),null);
  assert.equal(a.resolveExerciseIdentity("Barbell bench press","ex-custom-1"),"ex-custom-1");
  assert.equal(a.resolveExerciseMetadata("Machine chest press")?.primaryMuscle,"chest");
  assert.notEqual(a.resolveExerciseMetadata("Leg press")?.exerciseId,a.resolveExerciseMetadata("Barbell bench press")?.exerciseId);
  // Each day opens with its heavy main lift; Pull A's barbell row now precedes the pulldown.
  assert.deepEqual(a.parseProgram(canonical).workouts.find(w=>w.id==="pullA").ex.slice(0,2).map(e=>e.exerciseId),["catalog:barbell-row","catalog:lat-pulldown"]);
  assert.deepEqual(a.parseProgram(canonical).workouts.map(w=>[w.id,w.ex[0].n,w.ex[0].lo,w.ex[0].hi]),[["pullA","Barbell row",6,8],["pushA","Barbell bench press",5,8],["legsA","Back squat",5,8],["pullB","Assisted pull-up machine",5,8],["pushB","Standing overhead press",5,8],["legsB","Romanian deadlift",6,8]]);
  // A barbell press must not borrow dumbbell history, and assisted pull-ups are not bodyweight pull-ups.
  assert.equal(a.resolveExerciseMetadata("Standing overhead press").exerciseId,"catalog:overhead-press");
  assert.notEqual(a.resolveExerciseMetadata("Seated dumbbell shoulder press").exerciseId,"catalog:overhead-press");
  assert.equal(a.resolveExerciseMetadata("Assisted pull-up machine").equipment,"assisted");
  assert.notEqual(a.resolveExerciseMetadata("Pull-ups").exerciseId,a.resolveExerciseMetadata("Assisted pull-up machine").exerciseId);
  const assistedHistory=[{date:"2026-10-01",exercises:[{name:"Assisted pull-up machine",unit:"kg",sets:[{w:30,r:8},{w:30,r:8},{w:30,r:8}]}]}];
  assert.equal(a.recommendProgression({sessions:assistedHistory,exerciseName:"Assisted pull-up machine",minimum:5,maximum:8,unit:"kg",increment:5,assisted:true}).weight,25);
  assert.equal(a.recommendProgression({sessions:assistedHistory,exerciseName:"Assisted pull-up machine",minimum:5,maximum:8,unit:"kg",increment:5}).weight,35);
  for(const workout of canonical.workouts)for(const exercise of workout.exercises)assert(a.resolveExerciseMetadata(exercise.name),`Missing catalog metadata: ${exercise.name}`);
  // Different implements or movements are separate lifts; true synonyms share an id.
  assert.notEqual(a.resolveExerciseMetadata("Dumbbell bench press").exerciseId,a.resolveExerciseMetadata("Barbell bench press").exerciseId);
  assert.notEqual(a.resolveExerciseMetadata("Straight-arm cable pulldown").exerciseId,a.resolveExerciseMetadata("Lat pulldown").exerciseId);
  assert.equal(a.resolveExerciseMetadata("Neutral-grip pulldown").exerciseId,"catalog:lat-pulldown");
  assert.equal(a.resolveExerciseMetadata("Seated machine row").exerciseId,a.resolveExerciseMetadata("Machine row").exerciseId);
  assert.equal(a.resolveExerciseMetadata("Dumbbell RDL").exerciseId,a.resolveExerciseMetadata("Dumbbell Romanian deadlift").exerciseId);
  assert.notEqual(a.resolveExerciseMetadata("Dumbbell RDL").exerciseId,"catalog:rdl");
  assert.equal(a.resolveExerciseMetadata("Band-assisted pull-up").equipment,"bodyweight");
  assert.equal(a.resolveExerciseMetadata("Assisted chin-up").equipment,"assisted");
  assert.equal(a.resolveExerciseMetadata("Face pull").exerciseId,"catalog:face-pull");
  // Old records that stored a shared catalog id re-derive it from the name.
  assert.equal(a.resolveExerciseIdentity("Dumbbell bench press","catalog:bench-press"),"catalog:dumbbell-bench-press");
  assert.equal(a.resolveExerciseIdentity("Dumbbell bench press","ex-custom-2"),"ex-custom-2");
  assert.equal(a.resolveExerciseIdentity("My paused bench","catalog:bench-press"),"catalog:bench-press");
  // A newer straight-arm session stored under the old shared id must not steer the pulldown suggestion.
  const pulldownHistory=[
   {date:"2026-10-01",exercises:[{name:"Lat pulldown",exerciseId:"catalog:lat-pulldown",unit:"lb",sets:[{w:140,r:10,completed:true},{w:140,r:10,completed:true},{w:140,r:10,completed:true}]}]},
   {date:"2026-10-05",exercises:[{name:"Straight-arm cable pulldown",exerciseId:"catalog:lat-pulldown",unit:"lb",sets:[{w:30,r:12,completed:true},{w:30,r:12,completed:true}]}]}
  ];
  const pulldownSuggestion=a.recommendProgression({sessions:pulldownHistory,exerciseName:"Lat pulldown",exerciseId:"catalog:lat-pulldown",minimum:8,maximum:12,unit:"lb",increment:5});
  assert.equal(pulldownSuggestion.kind,"hold");
  assert.equal(pulldownSuggestion.weight,140);
  assert.equal(a.recommendProgression({sessions:pulldownHistory,exerciseName:"Straight-arm cable pulldown",exerciseId:"catalog:straight-arm-pulldown",minimum:8,maximum:12,unit:"lb",increment:5}).weight,35);
  const muscleSessions=[{date:"2026-03-29",dayId:"pushA",exercises:[
   {name:"Barbell bench press",unit:"kg",sets:[{w:100,r:10,type:"working",completed:true},{w:40,r:10,type:"warmup",completed:true},{w:60,r:10,type:"drop",completed:true},{w:100,r:9,completed:false}]},
   {name:"Mystery lift",unit:"kg",sets:[{w:30,r:10,type:"working",completed:true}]}
  ]},{date:"2026-03-30",dayId:"pushA",exercises:[{name:"Barbell bench press",unit:"kg",sets:[{w:90,r:5,type:"working",completed:true}]}]}];
  const muscleResult=a.muscleVolumeSummary(muscleSessions,{unit:"kg"});
  const map=a.muscleMapData(muscleResult);
  assert.match(a.renderMuscleMap(map),/Front view/);
  assert.equal(map.muscles.find(m=>m.id==="chest").primaryHardSets,2);
  assert.equal(map.muscles.find(m=>m.id==="triceps").secondaryHardSets,1);
  assert.equal(muscleResult.hardSets,3);
  assert.equal(a.muscleVolumeSummary(muscleSessions,{exercise:"Barbell bench press"}).hardSets,2);
  assert.equal(a.muscleVolumeSummary(muscleSessions,{exercise:"Barbell bench press"}).unknown.hardSets,0);
  assert.equal(muscleResult.volume,2350);
  assert.equal(muscleResult.primary.find(x=>x.muscle==="chest").hardSets,2);
  assert.equal(muscleResult.primary.find(x=>x.muscle==="chest").volume,2050);
  assert.equal(muscleResult.secondary.find(x=>x.muscle==="triceps").hardSets,1);
  assert.equal(muscleResult.unknown.hardSets,1);
  assert.equal(muscleResult.weekly.length,2);
  const deletedSet=JSON.parse(JSON.stringify(muscleSessions));
  deletedSet[0].exercises[0].sets.splice(0,1);
  assert.equal(a.muscleVolumeSummary(deletedSet).hardSets,2);
  const corrected=JSON.parse(JSON.stringify(muscleSessions));
  corrected[0].exercises[0].sets[0].w=120;
  assert.equal(a.muscleVolumeSummary(corrected).volume,2550);
  assert.equal(a.muscleVolumeSummary([{date:"2026-03-30",exercises:[{name:"New Custom",unit:"kg",sets:[{w:1,r:5}]}]}]).unknown.hardSets,1);
  assert.equal(a.isLocalDate("2026-03-29"),true);
  assert.equal(a.isLocalDate("2026-02-30"),false);
  const calendarWeekPlan={mode:"weekly",days:["pullA",null,"pushA",null,"legsA",null,null],cursor:0};
  const projections=a.projectWeeklyCalendar(calendarWeekPlan,"2026-03-28","2026-04-04");
  assert.equal(projections.length,8);
  assert.equal(projections.find(x=>x.date==="2026-03-30").workoutId,"pullA");
  assert.equal(projections.find(x=>x.date==="2026-03-29").type,"rest");
  assert.equal(a.projectWeeklyCalendar({mode:"cycle",days:["pullA"],cursor:0},"2026-03-28","2026-04-04").length,0);
  const skipped={id:"event-1",date:"2026-03-30",type:"skipped",workoutId:"pullA",updatedAt:"2026-03-30T15:00:00Z"};
  assert.equal(a.projectWeeklyCalendar(calendarWeekPlan,"2026-03-30","2026-03-30",[skipped]).length,0);
  assert.equal(a.upsertCalendarEvent([],skipped).length,1);
  assert.equal(a.removeCalendarEvent([skipped],"event-1").length,0);
  assert.throws(()=>a.validateCalendarEvents([skipped,skipped]),/unique/);
  assert.throws(()=>a.validateCalendarEvents([{...skipped,type:"completed"}]),/session/);
  assert.equal(a.shiftCalendarMonth("2026-12",1),"2027-01");
  assert.equal(a.shiftCalendarMonth("2027-01",-1),"2026-12");
  assert.equal(a.calendarPeriod("2024-02").to,"2024-02-29");
  const sampleSessions=[{id:"training-1",date:"2026-03-29",dayId:"pullA",exercises:[]}];
  const aprilDays=a.calendarDays("2026-03-28","2026-04-04",sampleSessions,[skipped],calendarWeekPlan);
  assert.equal(aprilDays.length,8);
  assert.equal(aprilDays.find(d=>d.date==="2026-03-29").type,"completed");
  assert.equal(aprilDays.find(d=>d.date==="2026-03-30").type,"skipped");
  assert.equal(aprilDays.find(d=>d.date==="2026-03-31").type,"rest");
  const compliance=a.calendarAdherence(aprilDays);
  assert.equal(compliance.completed,1);
  assert.equal(compliance.skipped,1);
  assert.equal(compliance.scheduled,2);
  assert.equal(compliance.percent,50);
  assert.equal(a.calendarAdherence([]).percent,null);
  assert.equal(a.calendarDays("2026-03-28","2026-04-04",[],[],{mode:"cycle",days:["pullA"],cursor:0}).every(d=>d.type==="none"),true);
  assert.match(a.viewCalendar(),/Training calendar/);
  // V4 round trip carries optional events, while older backups remain valid.
  a.S.calendarEvents=[skipped];
  const calendarBackup=a.buildAppData();
  assert.equal(calendarBackup.version,4);
  assert.equal(calendarBackup.calendarEvents[0].id,"event-1");
  const olderV4=JSON.parse(JSON.stringify(calendarBackup));
  delete olderV4.calendarEvents;
  assert.doesNotThrow(()=>a.validateAppData(olderV4));
  const malformed=JSON.parse(JSON.stringify(calendarBackup));
  malformed.calendarEvents=[{...skipped,date:"2026-02-30"}];
  assert.throws(()=>a.validateAppData(malformed),/calendarEvents/);
  a.S.calendarEvents=[];
  await a.saveCalendarEvent(skipped);
  assert.equal(a.S.calendarEvents.length,1);
  c.setRejectWrites(true);
  await assert.rejects(()=>a.deleteCalendarEvent("event-1"),/storage/);
  c.setRejectWrites(false);
  assert.equal(a.S.calendarEvents.length,1);
  await a.deleteCalendarEvent("event-1");
  assert.equal(a.S.calendarEvents.length,0);
  assert.equal(a.S.ready,true); assert.equal(c.requested(),'https://user.github.io/ppl-tracker/ppl-default-workouts.json');
  assert.equal(a.nextDayId(),'pullA');
  assert.equal(a.activeSchedule(),null);assert.equal(a.nextSlot(),null);
  const unselected=a.buildAppData();assert.equal(unselected.preferences.activeScheduleId,null);
  const blankRestore=setup();await settle();blankRestore.node('#importMode').value='replace';blankRestore.node('#importText').value=JSON.stringify(unselected);await blankRestore.api.importJSON();assert.equal(blankRestore.api.activeSchedule(),null);
  await a.useSchedule('starter-ppl');
  // Import preference contract: merge overlays keys, replace clears missing keys.
  const fixture=a.buildAppData();
  fixture.preferences.exerciseDefaults={"name:bench":{restSeconds:150,loadIncrement:2.5,incrementUnit:"kg"}};
  fixture.preferences.progressionEnabled=false;
  a.S.exerciseDefaults={"name:row":{restSeconds:90}};a.S.progressionEnabled=true;
  node('#importText').value=JSON.stringify(fixture);node('#importMode').value="merge";
  await a.importJSON();
  assert.equal(a.S.exerciseDefaults["name:bench"].restSeconds,150);
  assert.equal(a.S.exerciseDefaults["name:row"].restSeconds,90);
  assert.equal(a.S.progressionEnabled,false);
  const beforeFailed=a.S.exerciseDefaults,enabledBefore=a.S.progressionEnabled;
  const failing=JSON.parse(JSON.stringify(fixture));failing.preferences.exerciseDefaults={"name:bench":{restSeconds:300}};
  node('#importText').value=JSON.stringify(failing);
  c.setRejectWrites(true);await a.importJSON();c.setRejectWrites(false);
  assert.equal(a.S.exerciseDefaults,beforeFailed);
  assert.equal(a.S.progressionEnabled,enabledBefore);
  node('#importMode').value="replace";
  await a.importJSON();
  assert.equal(a.S.exerciseDefaults["name:row"],undefined);
  assert.equal(a.S.exerciseDefaults["name:bench"].restSeconds,300);
  assert.equal(a.S.progressionEnabled,false);
  const withoutOptional=JSON.parse(JSON.stringify(fixture));delete withoutOptional.preferences.exerciseDefaults;delete withoutOptional.preferences.progressionEnabled;
  node('#importText').value=JSON.stringify(withoutOptional);node('#importMode').value="replace";await a.importJSON();
  assert.equal(Object.keys(a.S.exerciseDefaults).length,0);
  assert.equal(a.S.progressionEnabled,true);

  for(const w of canonical.workouts){
    const mapped=a.getDay(w.id);assert.equal(mapped.name,w.name);assert.equal(mapped.type,w.type);
    w.exercises.forEach((e,i)=>{assert.equal(mapped.ex[i].n,e.name);assert.equal(mapped.ex[i].s,e.sets);assert.equal(mapped.ex[i].lo,e.repsMin);assert.equal(mapped.ex[i].hi,e.repsMax);assert.deepEqual(Array.from(mapped.ex[i].alt),e.alternatives)});
  }
  assert(a.viewLog().includes('data-act="completeset"'));
  const big=Array.from({length:10000},(_,i)=>({id:String(i),date:"2026-10-12",dayId:"pullA",exercises:[{name:"Lat pulldown",unit:"kg",sets:[{w:50+i%20,r:10}]}]}));
  // >100k chart points previously overflowed function argument limits in
  // Math.min(...xs)/Math.max(...ys), despite rendering being downsampled.
  const hugePoints=Array.from({length:120000},(_,i)=>({x:Date.UTC(2026,0,1)+i*60000,y:i%91}));
  const hugeChart=a.chartSVG(hugePoints,'red','kg');
  assert(hugeChart.includes('with 120,000 points'));
  assert((hugeChart.match(/<circle /g)||[]).length<=240);
  assert(hugeChart.length<50000);
  // The chart is drawn at phone width, so its 12px labels are not scaled below 12px there,
  // and the latest value is written next to the last point.
  assert(Number(hugeChart.match(/viewBox="0 0 (\d+) /)[1])<=300);
  assert(!/font-size="(?:[0-9]|1[01])"/.test(hugeChart));
  assert(hugeChart.includes('class="chart-latest"'));
  // Dashboard can skip materializing individual set points without changing totals.
  const fullAnalytics=a.analyticsSummary(big,{unit:"kg"});
  const aggregateAnalytics=a.analyticsSummary(big,{unit:"kg",includeExercisePoints:false});
  assert.deepEqual(aggregateAnalytics.weekly,fullAnalytics.weekly);
  assert.equal(aggregateAnalytics.sessions,fullAnalytics.sessions);
  assert.equal(aggregateAnalytics.volume,fullAnalytics.volume);
  assert.equal(aggregateAnalytics.hardSets,fullAnalytics.hardSets);
  assert.equal(aggregateAnalytics.exercisePoints.length,0);
  assert.equal(fullAnalytics.exercisePoints.length,10000);
  const start=Date.now();const metrics=a.analyticsSummary(big,{unit:"kg"});
  assert.equal(metrics.sessions,10000);assert.equal(metrics.hardSets,10000);
  assert.equal(metrics.weekly.length,1);
  const largePR=a.calculateRecords(big,"Lat pulldown","kg");assert.equal(largePR.heaviest.value,69);
  assert.equal(largePR.sampleCount,10000);
  const points=Array.from({length:10000},(_,i)=>({x:i,y:i%127}));
  const reduced=a.sampleChartPoints(points);
  assert(reduced.length<=240);assert.equal(reduced[0].x,0);assert.equal(reduced[reduced.length-1].x,9999);
  assert(a.chartSVG(points,"red","kg").match(/<circle/g).length<=240);
  assert(Date.now()-start<12000,"Large dataset regression exceeded 12 seconds");
  assert(a.viewLog().includes('data-save-status'));
  assert(a.viewLog().includes('data-act="recoverbackup"'));
  assert(a.viewLog().includes('Draft saved on this device'));
  const scopedSessions=[
    {id:"mixed",dayId:"pushA",date:"2026-10-12",createdAt:1,exercises:[{name:"Bench",unit:"kg",sets:[{w:50,r:10,type:"working"},{w:20,r:12,type:"warmup"},{w:30,r:8,type:"drop"}]},{name:"Row",unit:"lb",sets:[{w:220.462262,r:5}]}]},
    {id:"outside",dayId:"pullA",date:"2026-09-30",createdAt:2,exercises:[{name:"Bench",unit:"lb",sets:[{w:220.462262,r:6}]}]}
  ];
  assert.equal(a.analyticsSummary(scopedSessions,{from:"2026-10-01",to:"2026-10-31",workout:"pushA",exercise:"Bench",unit:"kg"}).volume,740);
  assert.equal(a.analyticsSummary(scopedSessions,{from:"2026-10-01",to:"2026-10-31",workout:"pushA",exercise:"Bench",unit:"kg"}).hardSets,1);
  assert.equal(a.analyticsSummary(scopedSessions,{from:"2026-10-01",to:"2026-10-31",workout:"pushA",exercise:"Bench",unit:"kg"}).sessions,1);
  assert.equal(a.calculateRecords(a.analyticsRange(scopedSessions,{from:"2026-10-01",workout:"pushA",exercise:"Bench"}),"Bench","kg").sessionVolume.value,740);
  assert.equal(a.calculateRecords(a.analyticsRange(scopedSessions,{from:"2026-10-01",workout:"pushA",exercise:"Bench"}),"Bench","lb").sessionVolume.value,1631.42);
  assert.equal(a.calculateRecords(a.analyticsRange(scopedSessions,{from:"2026-10-20",exercise:"Bench"}),"Bench").sessionVolume,null);
  assert.equal(a.analyticsSummary(scopedSessions,{unit:"kg"}).sessions,2);

  const analyticsFixture=[{id:"one",dayId:"pullA",date:"2026-10-12",exercises:[{name:"Row",unit:"kg",sets:[{w:50,r:10,type:"working"},{w:20,r:15,type:"warmup"},{w:30,r:8,type:"drop"}]}]},{id:"two",dayId:"pushA",date:"2026-10-13",exercises:[{name:"Press",unit:"lb",sets:[{w:100,r:8}]}]}];
  assert.equal(a.analyticsSummary(analyticsFixture,{workout:"pullA"}).hardSets,1);
  assert.equal(a.analyticsSummary(analyticsFixture,{workout:"pullA"}).volume,740);
  assert.equal(a.analyticsSummary(analyticsFixture,{from:"2026-10-14"}).sessions,0);
  assert.equal(a.analyticsSummary(analyticsFixture,{exercise:"Row"}).weekly.length,1);
  assert.equal(a.analyticsSummary([]).weekly.length,0);
  const samplePR={id:"r1",date:"2026-10-01",exercises:[{name:"Bench",unit:"lb",sets:[{w:100,r:8},{w:200,r:20,type:"warmup"}]}]};
  const pr=a.calculateRecords([samplePR], "Bench","kg");
  assert.equal(pr.heaviest.value,45.36);
  assert.equal(pr.mostReps.value,8);
  assert.equal(pr.sampleCount,1);
  assert.equal(a.calculateRecords([samplePR,samplePR],"Bench","kg").heaviest.tieCount,2);
  assert.equal(a.calculateRecords([],"Bench","kg").heaviest,null);
  assert.equal(a.recommendProgression({sessions:[],exerciseName:"Bench"}).kind,"unavailable");
  const sample={date:"2026-10-10",exercises:[{name:"Bench",unit:"kg",sets:[{w:50,r:12,type:"working",completed:true,rir:2},{w:50,r:12,type:"working",completed:true,rir:2},{w:25,r:20,type:"warmup"}]}]};
  assert.equal(a.recommendProgression({sessions:[sample],exerciseName:"Bench",unit:"kg",minimum:8,maximum:12,increment:2.5}).weight,52.5);
  assert.equal(a.recommendProgression({sessions:[sample],exerciseName:"Bench",unit:"kg",minimum:8,maximum:12,increment:5,incrementUnit:"lb"}).weight,52.27);
  // kg history read in lb lands on a load the bar can make: 50 kg + 5 lb is about 115.2 lb, so 115.
  assert.equal(a.recommendProgression({sessions:[sample],exerciseName:"Bench",unit:"lb",minimum:8,maximum:12,increment:5,incrementUnit:"lb"}).weight,115);
  assert.equal(a.recommendProgression({sessions:[{...sample,exercises:[{...sample.exercises[0],sets:[{w:80,r:8,type:"working",completed:true}]}]}],exerciseName:"Bench",unit:"lb",minimum:8,maximum:12,increment:5}).weight,175);
  assert.equal(a.recommendProgression({sessions:[sample],exerciseName:"Bench",enabled:false}).kind,"disabled");
  assert(a.viewLog().includes('data-act="copyforward"'));
  // Exercise IDs from custom workout definitions must survive draft creation and reload.
  const identityWorkout={id:'identity-test',name:'Identity test',type:'other',unit:'kg',ex:[{n:'Row',exerciseId:'unique-row-1',s:2,lo:8,hi:12,alt:[]},{n:'Row',exerciseId:'unique-row-2',s:2,lo:8,hi:12,alt:[]}]};
  a.S.custom.push(identityWorkout);
  a.S.exerciseDefaults={'id:unique-row-1':{restSeconds:180},'id:unique-row-2':{restSeconds:75}};
  const identityDraft=a.getDraft('identity-test');
  assert.equal(identityDraft.ex[0].exerciseId,'unique-row-1');
  assert.equal(identityDraft.ex[1].exerciseId,'unique-row-2');
  assert.equal(a.getDraft('identity-test').ex[0].exerciseId,'unique-row-1');
  assert.equal(identityDraft.ex[0].restSeconds,180);
  assert.equal(identityDraft.ex[1].restSeconds,75);
  delete identityDraft.ex[1].exerciseId; // Older v4 draft: recover ID from unchanged definition.
  assert.equal(a.getDraft('identity-test').ex[1].exerciseId,'unique-row-2');
  a.S.custom.pop();a.S.exerciseDefaults={};delete a.S.drafts['identity-test'];
  // A draft saved while dumbbell bench shared the barbell id gets its own id back.
  const priorPushB=a.S.drafts.pushB;assert.equal(priorPushB,undefined);
  a.S.drafts.pushB={...a.getDraft('pushB')};a.S.drafts.pushB.ex=a.S.drafts.pushB.ex.map(e=>e.name==='Dumbbell bench press'?{...e,exerciseId:'catalog:bench-press'}:e);
  assert.equal(a.getDraft('pushB').ex.find(e=>e.name==='Dumbbell bench press').exerciseId,'catalog:dumbbell-bench-press');
  delete a.S.drafts.pushB;
  // Custom workouts saved with the old shared id are re-derived when loaded.
  const sharedIdBackup=a.buildAppData();sharedIdBackup.custom=[{id:'shared-id-day',name:'Shared id day',type:'push',unit:'kg',ex:[{n:'Dumbbell bench press',exerciseId:'catalog:bench-press',s:3,lo:8,hi:12,alt:[]},{n:'Custom press',exerciseId:'ex-custom-9',s:3,lo:8,hi:12,alt:[]}]}];
  const sharedIdRestore=setup();await settle();sharedIdRestore.node('#importMode').value='replace';sharedIdRestore.node('#importText').value=JSON.stringify(sharedIdBackup);await sharedIdRestore.api.importJSON();
  assert.deepEqual([...sharedIdRestore.api.getDay('shared-id-day').ex.map(e=>e.exerciseId)],['catalog:dumbbell-bench-press','ex-custom-9'],sharedIdRestore.node('#toast').textContent);
  const sharedIdReload=setup({storage:sharedIdRestore.storage});await settle();
  assert.equal(sharedIdReload.api.getDay('shared-id-day').ex[0].exerciseId,'catalog:dumbbell-bench-press');
  assert(a.viewLog().includes('data-sheet="exercise"'));
  assert(a.sheetMarkup({kind:'exercise',g:'',i:0}).includes('data-act="savedefault"'));
  assert.equal(a.hardSetCount([{exercises:[{sets:[{r:8,type:"working",completed:true},{r:10,type:"warmup",completed:true},{r:9,type:"drop",completed:true},{r:6}]}]}]),2);
  assert.equal(a.hardSetCount([{exercises:[{sets:[{r:12,type:"working",completed:false}]}]}]),0);
  assert.equal(a.normalizeExerciseSetting({restSeconds:14}).restSeconds,undefined);
  assert.equal(a.normalizeExerciseSetting({restSeconds:135}).restSeconds,135);
  assert.equal(a.convertIncrement(2.20462262,"lb","kg"),1);
  assert.equal(a.convertIncrement(1,"kg","lb"),2.2);
  assert.equal(a.resolveRestSeconds({set:{restSeconds:45},exercise:{restSeconds:90},defaults:{restSeconds:120},draft:{restSeconds:180}}),45);
  assert.equal(a.resolveRestSeconds({set:{restSeconds:999},exercise:{restSeconds:80},defaults:{restSeconds:120},draft:{restSeconds:180}}),80);
  assert.equal(a.resolveRestSeconds({defaults:{restSeconds:120},draft:{restSeconds:180}}),120);
  assert.equal(a.resolveRestSeconds({draft:{restSeconds:180}}),180);
  assert.equal(a.resolveRestSeconds({set:{restSeconds:0}}),0);
  assert.notEqual(a.exerciseKey("Row","row-id-1"),a.exerciseKey("Row","row-id-2"));


  assert(a.viewHistory().includes('hard sets') || a.S.sessions.length===0);
  assert.equal(a.getDraft(a.S.dayId).workoutTimer.state,'idle');
  assert.equal(a.getDraft(a.S.dayId).startedAt,undefined);
  const clockBackup=JSON.parse(JSON.stringify(a.buildAppData()));
  clockBackup.drafts[a.S.dayId].workoutTimer={state:'paused',elapsedMs:12000,startedAt:null};
  assert.doesNotThrow(()=>a.validateAppData(clockBackup));
  clockBackup.drafts[a.S.dayId].workoutTimer.state='running';
  assert.throws(()=>a.validateAppData(clockBackup),/workoutTimer/);
  delete clockBackup.drafts[a.S.dayId].workoutTimer;
  assert.doesNotThrow(()=>a.validateAppData(clockBackup));
  // Set type, RIR and exercise rest moved from every set row into the per-set and per-exercise sheets.
  assert(a.viewLog().includes('data-sheet="set"'));
  assert(a.sheetMarkup({kind:'set',g:'',i:0,j:0}).includes('data-act="settype"'));
  assert(a.sheetMarkup({kind:'set',g:'',i:0,j:0}).includes('data-f="rir"'));
  assert(a.sheetMarkup({kind:'exercise',g:'',i:0}).includes('data-f="exrest"'));
  assert(!node('#app').innerHTML.includes('data-act="clocktoggle"'));
  assert(a.viewLog().includes('Make every')===false);assert(node('#app').innerHTML.includes('<h1>Today</h1>'));
  a.S.tab='log';const d=a.getDraft('pullA');d.restSeconds=135;d.restTimer={durationSeconds:135,deadline:Date.now()+135000,pausedRemainingMs:90000};d.startedAt=Date.now()-40000;d.ex[0].restSeconds=120;d.ex[0].loadIncrement='2.5';d.ex[0].incrementUnit='kg';d.ex[0].sets[0]={w:'100',r:'8',type:'working',completed:true,completedAt:'2026-10-14T10:00:00Z',rir:2};assert.equal(a.buildAppData().drafts.pullA.restTimer.pausedRemainingMs,90000);assert.equal(a.buildAppData().drafts.pullA.ex[0].restSeconds,120);assert.equal(a.buildAppData().drafts.pullA.ex[0].sets[0].rir,2);a.updateSessionMeter();assert.equal(node('#loggedSets').textContent,1);
  d.ex[0].sets[0].w='7a';await a.saveSession({disabled:false,textContent:''});assert.equal(a.S.sessions.length,0,'a weight of "7a" must be rejected, not read as 7');d.ex[0].sets[0].w='100';
  await a.saveSession({disabled:false,textContent:''});assert.equal(a.S.sessions.length,1);assert.equal(a.nextDayId(),'pushA');assert.equal(a.S.tab,'summary');assert.equal(a.S.sessions[0].exercises[0].unit,'lb');assert.equal(a.S.sessions[0].exercises[0].sets[0].w,100);
  assert(JSON.parse(c.storage['ppl-tracker-v1']).sessions.length===1);assert.equal(JSON.parse(c.storage['ppl-tracker-v1']).drafts.pullA,undefined);assert.equal(JSON.parse(c.storage['ppl-tracker-v1']).schedules[0].cursor,1);assert.equal(JSON.parse(c.storage['ppl-tracker-v1']).preferences.selectedWorkoutId,'pushA');
  a.S.tab='data';a.render();await a.exportJSON();assert.equal(c.downloads.length,1);const backup=node('#exportOut').value;assert.equal(JSON.parse(backup).app,'ppl-tracker');
  const restored=setup();await settle();restored.node('#importText').value=backup;await restored.api.importJSON();assert.equal(restored.api.S.sessions.length,1);await restored.api.importJSON();assert.equal(restored.api.S.sessions.length,1);
  a.S.editing={id:'custom1',name:'Home workout',type:'other',unit:'kg',ex:[{n:'Goblet squat',s:3,lo:8,hi:12}]};await a.saveWorkout({});assert.equal(a.S.custom.length,1);assert.equal(a.nextDayId(),'pushA');assert.equal(a.S.dayId,'pushA');
  a.S.tab='progress';node('#bDate').value='2026-10-05';node('#bWeight').value='7a';node('#bUnit').value='kg';await a.addBody();assert.equal(a.S.body.length,0,'a body weight of "7a" must be rejected');node('#bWeight').value='80';node('#bWaist').value='90';node('#bUnit').value='kg';await a.addBody();assert.equal(a.S.body.length,1);assert(a.viewBody().includes('80 kg'));
  await a.putSession({id:'test-second',dayId:'pullA',dayName:'Pull A',date:'2026-10-06',createdAt:2,exercises:[{name:'Barbell row',unit:'kg',sets:[{w:50,r:8}]}]});a.S.progressEx='Barbell row';assert(a.viewLifts().includes('Trend chart'));assert(a.viewProgress().includes('Training analytics'));assert(a.viewHistory().includes('Pull A'));
  const reload=setup({storage:c.storage});await settle();assert.equal(reload.api.S.sessions.length,2);assert.equal(reload.api.S.custom.length,1);assert.equal(reload.api.S.body.length,1);
  a.S.tab='data';a.render();await a.exportJSON();assert(!node('#toast').textContent.includes('Cannot export'),node('#toast').textContent);const full=setup();await settle();full.node('#importText').value=node('#exportOut').value;await full.api.importJSON();assert.equal(full.api.S.sessions.length,2,full.node('#toast').textContent);assert.equal(full.api.S.body.length,1);assert.equal(full.api.S.custom.length,1);
  full.node('#importText').value=JSON.stringify({sessions:[{id:'bad',date:'2026-10-05',exercises:[{name:'Invalid',sets:null}]}],custom:[{id:'badc',name:'Invalid',ex:[null]}]});await full.api.importJSON();assert.equal(full.api.S.sessions.length,2);assert.equal(full.api.S.custom.length,1);assert(full.node('#toast').textContent.includes('Import cancelled'));
  full.node('#importText').value='null';await full.api.importJSON();assert(full.node('#toast').textContent.includes('tracker backup'));
  const rotation=setup();await settle();await rotation.api.useSchedule('starter-ppl');for(const expected of canonical.rotation){assert.equal(rotation.api.nextDayId(),expected);rotation.api.S.dayId=expected;rotation.api.getDraft(expected).ex[0].sets[0]={w:'20',r:'8',completed:true};await rotation.api.saveSession({})}assert.equal(rotation.api.nextDayId(),'pullA');
  // Only ticked sets are saved; the review offers the unticked sets that have reps behind an opt-in checkbox.
  const ticks=setup();await settle();const tk=ticks.api,savedBtn=()=>({disabled:false,textContent:''}),includeBox=/<input type="checkbox" id="review-include-unticked"[^>]*>/;
  tk.S.tab='log';tk.S.dayId='pullA';let tickDraft=tk.getDraft('pullA');tickDraft.ex[0].sets[0]={w:'50',r:'8',completed:true,completedAt:'2026-10-14T10:00:00Z'};tickDraft.ex[0].sets[1]={w:'50',r:'6'};
  ticks.node('#app').listeners.input({target:{dataset:{f:'w',g:'',i:'0',j:'0'},value:'52.5',matches:()=>false,hasAttribute:()=>false}});
  assert.equal(tickDraft.ex[0].sets[0].completed,true,'editing the weight of a ticked set keeps it ticked');
  ticks.node('#app').listeners.input({target:{dataset:{f:'r',g:'',i:'0',j:'0'},value:'9',matches:()=>false,hasAttribute:()=>false}});
  assert.equal(tickDraft.ex[0].sets[0].completed,true,'editing the reps of a ticked set keeps it ticked');
  tickDraft.ex[0].sets[2]={w:'50',r:'5',completed:true,completedAt:'2026-10-14T10:05:00Z'};
  ticks.node('#app').listeners.input({target:{dataset:{f:'r',g:'',i:'0',j:'2'},value:'',matches:()=>false,hasAttribute:()=>false}});
  assert.equal(tickDraft.ex[0].sets[2].completed,false,'clearing the reps unticks the set');assert.equal(tickDraft.ex[0].sets[2].completedAt,undefined);
  await tk.saveSession(null,{reviewOnly:true});assert.equal(tk.S.tab,'review');
  let reviewHtml=ticks.node('#app').innerHTML;assert(reviewHtml.includes("1 set has reps but isn't ticked"),reviewHtml);assert(includeBox.test(reviewHtml));assert(!/checked|disabled/.test(reviewHtml.match(includeBox)[0]));
  ticks.node('#review-workout-date').value=tickDraft.date;await tk.saveSession(savedBtn());
  assert.equal(JSON.stringify(tk.S.sessions[0].exercises.map(e=>e.sets.map(s=>[s.w,s.r]))),'[[[52.5,9]]]');
  tk.S.tab='log';tk.S.dayId='pullA';tickDraft=tk.getDraft('pullA');tickDraft.ex[0].sets[0]={w:'60',r:'8',completed:true};tickDraft.ex[0].sets[1]={w:'60',r:'7'};
  await tk.saveSession(null,{reviewOnly:true});ticks.node('#review-notes').value='Included';
  await ticks.node('#app').listeners.change({target:{dataset:{act:'reviewinclude'},checked:true}});
  assert.equal(tk.S.tab,'review');assert(/checked/.test(ticks.node('#app').innerHTML.match(includeBox)[0]));
  await tk.saveSession(savedBtn());const included=tk.S.sessions.find(s=>s.notes==='Included');
  assert.equal(JSON.stringify(included.exercises[0].sets.map(s=>[s.w,s.r])),'[[60,8],[60,7]]');
  tk.S.tab='log';tk.S.dayId='pullA';tickDraft=tk.getDraft('pullA');tickDraft.ex[0].sets[0]={w:'40',r:'5'};
  await tk.saveSession(null,{reviewOnly:true});reviewHtml=ticks.node('#app').innerHTML;
  assert.equal(tk.S.tab,'review','with nothing ticked the review still opens');assert(reviewHtml.includes("You didn't tick any sets"));assert(!includeBox.test(reviewHtml),'no locked checkbox when nothing is ticked');
  // A half-typed workout never blocks a backup: a cleared date, a fractional RIR and a bad tick time are repaired in the export.
  const exp=setup();await settle();const ex=exp.api,inputTarget=(dataset,value)=>({target:{dataset,value,matches:()=>false,hasAttribute:()=>false}});
  ex.S.tab='log';ex.S.dayId='pullA';const expDraft=ex.getDraft('pullA');const keptDate=expDraft.date;expDraft.ex[0].sets[0]={w:'60',r:'8',completed:true,completedAt:'not a time'};
  exp.node('#app').listeners.input(inputTarget({f:'date'},''));assert.equal(expDraft.date,keptDate,'clearing the date keeps the previous one');
  exp.node('#app').listeners.input(inputTarget({f:'date'},'2026-02-30'));assert.equal(expDraft.date,keptDate,'an impossible date is ignored');
  exp.node('#app').listeners.input(inputTarget({f:'rir',g:'',i:'0',j:'0'},'1.5'));assert.equal(expDraft.ex[0].sets[0].rir,2,'RIR is rounded');
  exp.node('#app').listeners.input(inputTarget({f:'rir',g:'',i:'0',j:'0'},'14'));assert.equal(expDraft.ex[0].sets[0].rir,10,'RIR is capped at 10');
  exp.node('#app').listeners.input(inputTarget({f:'rir',g:'',i:'0',j:'0'},''));assert.equal(expDraft.ex[0].sets[0].rir,null,'an empty RIR stays unrecorded');
  const rirBox={dataset:{f:'rir',g:'',i:'0',j:'0'},value:'1.5'};expDraft.ex[0].sets[0].rir=2;exp.node('#app').listeners.focusout({target:rirBox});assert.equal(rirBox.value,2,'the RIR field shows the kept value');
  const dateBox={dataset:{f:'date'},value:''};exp.node('#app').listeners.focusout({target:dateBox});assert.equal(dateBox.value,keptDate,'the date field shows the kept date');
  expDraft.date='';expDraft.ex[0].sets[0].rir=1.5;
  ex.S.tab='data';ex.render();await ex.exportJSON();
  assert.equal(exp.node('#toast').textContent,'App data export started');
  const repaired=JSON.parse(exp.node('#exportOut').value);ex.validateAppData(repaired);
  assert.match(repaired.drafts.pullA.date,/^\d{4}-\d{2}-\d{2}$/);assert.equal(repaired.drafts.pullA.ex[0].sets[0].rir,undefined);assert.equal(repaired.drafts.pullA.ex[0].sets[0].completedAt,undefined);
  assert.equal(expDraft.date,'','the export repairs a copy, not the live draft');assert.equal(expDraft.ex[0].sets[0].rir,1.5);
  const expBack=setup();await settle();expBack.node('#importText').value=exp.node('#exportOut').value;await expBack.api.importJSON();
  assert(!expBack.node('#toast').textContent.includes('Import cancelled'),expBack.node('#toast').textContent);assert.equal(expBack.api.S.drafts.pullA.ex[0].sets[0].w,'60');
  // A draft that can't be repaired is left out, and the rest of the backup still exports.
  ex.S.dayId='pushA';ex.getDraft('pushA').ex[0].sets[0]={w:'40',r:'8',type:'bogus'};
  await ex.exportJSON();assert.equal(exp.node('#toast').textContent,"Exported. 1 in-progress workout couldn't be included.");
  const partial=JSON.parse(exp.node('#exportOut').value);ex.validateAppData(partial);assert(partial.drafts.pullA);assert.equal(partial.drafts.pushA,undefined);
  ex.S.dayId='legsA';ex.getDraft('legsA').workoutTimer={state:'paused',elapsedMs:0,startedAt:5};
  await ex.exportJSON();assert.equal(exp.node('#toast').textContent,"Exported. 2 in-progress workouts couldn't be included.");
  const partialBack=setup();await settle();partialBack.node('#importText').value=exp.node('#exportOut').value;await partialBack.api.importJSON();
  assert(!partialBack.node('#toast').textContent.includes('Import cancelled'),partialBack.node('#toast').textContent);assert(partialBack.api.S.drafts.pullA);assert.equal(partialBack.api.S.drafts.legsA,undefined);
  const offline=setup({fetchFail:true,storage:c.storage});await settle();assert.equal(offline.api.S.ready,true);assert(offline.api.viewData().includes('file unavailable'));
  const missing=setup({fetchFail:true});await settle();assert.equal(missing.api.S.ready,false);assert(missing.node('#app').innerHTML.includes('Choose program JSON'));
  await missing.api.useProgramFile({text:async()=>JSON.stringify(canonical)});assert.equal(missing.api.S.ready,true);
  // Persistent storage: asked for at startup without blocking it; the default stub has no navigator.storage and must not throw.
  assert(!offline.api.viewData().includes('storage-status'));assert.equal(offline.api.backupInfo().days,30);
  let persistCalls=0;const granted=setup({navigatorStorage:{persisted:async()=>false,persist:async()=>{persistCalls++;return true;}}});await settle();await settle();
  assert.equal(persistCalls,1);assert(granted.api.viewData().includes('Storage: protected from automatic clearing'));assert.equal(granted.api.backupInfo().days,30);
  const gd=granted.api.getDraft(granted.api.S.dayId);gd.ex[0].sets[0]={w:'50',r:'10',completed:true};await granted.api.saveSession({});await settle();assert.equal(granted.api.S.sessions.length,1);assert.equal(persistCalls,1);
  let deniedCalls=0;const denied=setup({navigatorStorage:{persisted:async()=>false,persist:async()=>{deniedCalls++;return false;}}});await settle();await settle();
  assert.equal(deniedCalls,1);assert(denied.api.viewData().includes('Your browser may clear this data. Export backups regularly.'));assert.equal(denied.api.backupInfo().days,14);
  const dd=denied.api.getDraft(denied.api.S.dayId);dd.ex[0].sets[0]={w:'50',r:'10',completed:true};await denied.api.saveSession({});await settle();assert.equal(denied.api.S.sessions.length,1);assert.equal(deniedCalls,2);
  const dd2=denied.api.getDraft(denied.api.S.dayId);dd2.ex[0].sets[0]={w:'50',r:'10',completed:true};await denied.api.saveSession({});await settle();assert.equal(denied.api.S.sessions.length,2);assert.equal(deniedCalls,2);
  // The reminder waits for three sessions.
  denied.storage['gt-last-export']=String(Date.now()-20*86400000);assert.equal(denied.api.backupInfo().due,false);
  const dd3=denied.api.getDraft(denied.api.S.dayId);dd3.ex[0].sets[0]={w:'50',r:'10',completed:true};await denied.api.saveSession({});await settle();assert.equal(denied.api.S.sessions.length,3);
  denied.storage['gt-last-export']=granted.storage['gt-last-export']=String(Date.now()-20*86400000);assert.equal(denied.api.backupInfo().due,true);assert.equal(granted.api.backupInfo().due,false);
  let alreadyCalls=0;const already=setup({navigatorStorage:{persisted:async()=>true,persist:async()=>{alreadyCalls++;return true;}}});await settle();await settle();assert.equal(alreadyCalls,0);assert(already.api.viewData().includes('Storage: protected'));
  const throwingStorage=setup({navigatorStorage:{persisted(){throw Error('nope')},persist(){throw Error('nope')}}});await settle();assert.equal(throwingStorage.api.S.ready,true);assert(!throwingStorage.api.viewData().includes('storage-status'));
  const transfer=setup();await settle();transfer.api.S.dayId='pushA';const td=transfer.api.getDraft('pushA');td.ex[0].sets[0]={w:'60.5',r:'7'};td.notes='Unfinished session';transfer.api.S.defaultUnit='kg';transfer.api.S.bodyUnit='lb';transfer.api.S.progressEx='Barbell bench press';const complete=transfer.api.buildAppData();assert.equal(complete.version,4);assert.equal(complete.drafts.pushA.notes,'Unfinished session');
  const receiver=setup();await settle();receiver.node('#importText').value=JSON.stringify(complete);await receiver.api.importJSON();assert.equal(receiver.api.getDraft('pushA').ex[0].sets[0].w,'60.5');assert.equal(receiver.api.S.dayId,'pushA');assert.equal(receiver.api.S.bodyUnit,'lb');assert.equal(receiver.api.S.defaultUnit,'kg');
  const afterImportReload=setup({storage:receiver.storage});await settle();assert.equal(afterImportReload.api.S.dayId,'pushA');assert.equal(afterImportReload.api.getDraft('pushA').notes,'Unfinished session');
  const starter=JSON.parse(fs.readFileSync(path.join(root,'ppl-tracker-data.json'),'utf8'));receiver.api.validateAppData(starter);
  receiver.node('#importText').value=JSON.stringify(starter);receiver.node('#importMode').value='merge';await receiver.api.importJSON();assert(receiver.api.S.drafts.pushA);
  receiver.node('#importMode').value='replace';await receiver.api.importJSON();assert.equal(receiver.api.S.sessions.length,0);assert.equal(receiver.api.S.body.length,0);assert.equal(receiver.api.S.custom.length,0);assert.equal(Object.keys(JSON.parse(receiver.storage['ppl-tracker-v1']).drafts).length,0);assert.equal(receiver.api.S.drafts.pushA,undefined);
  const legacy=JSON.parse(backup);legacy.version=1;delete legacy.drafts;delete legacy.preferences;const old=setup();await settle();old.node('#importText').value=JSON.stringify(legacy);await old.api.importJSON();assert.equal(old.api.S.sessions.length,1);
  const safe=setup();await settle();safe.node('#importText').value=JSON.stringify(complete);safe.setRejectWrites(true);const before=JSON.stringify(safe.api.S);await safe.api.importJSON();assert.equal(JSON.stringify(safe.api.S),before);assert(safe.node('#importResult').textContent.includes('existing data kept'));
  const wrong=structuredClone(complete);wrong.sessions=[{...JSON.parse(backup).sessions[0],exercises:[{name:'Unsafe',unit:'stone',sets:[{w:10,r:8}]}]}];assert.throws(()=>transfer.api.validateAppData(wrong));
  const duplicate=JSON.parse(backup);duplicate.sessions.push(duplicate.sessions[0]);assert.throws(()=>transfer.api.validateAppData(duplicate));
  const malicious=JSON.parse(JSON.stringify(complete));Object.defineProperty(malicious.drafts,'__proto__',{value:complete.drafts.pushA,enumerable:true});assert.throws(()=>transfer.api.validateAppData(malicious));
  const badDate=structuredClone(complete);badDate.drafts.pushA.date='2026-02-30';assert.throws(()=>transfer.api.validateAppData(badDate));
  const failure=setup({rejectWrites:true});await settle();const fd=failure.api.getDraft('pullA');fd.ex[0].sets[0]={w:'50',r:'10',completed:true};await failure.api.saveSession({});assert.equal(failure.api.S.sessions.length,0);assert(failure.api.S.drafts.pullA);assert(failure.node('#toast').textContent.includes('storage'));
  assert.throws(()=>a.parseProgram({...canonical,rotation:['missing']}));assert.throws(()=>a.parseProgram({...canonical,workouts:[{...canonical.workouts[0],exercises:[{name:'Invalid',sets:0,repsMin:8,repsMax:12}]}]}));
  const changed=structuredClone(canonical);changed.defaultUnit='kg';changed.rotation.reverse();changed.workouts[0].exercises[0].sets=4;a.applyProgram(changed);assert.equal(a.getDay('pullA').ex[0].s,4);assert.equal(a.getDay('pullA').unit,'kg');assert.equal(a.nextDayId(),'pushA');
  // Flexible schedules, migrations, calendar plans and atomic persistence.
  const flex=setup();await settle();const f=flex.api;await f.useSchedule('starter-ppl');
  const custom={id:'upper',name:'Upper',type:'other',unit:'kg',ex:[{n:'Row',s:3,lo:8,hi:12,alt:[]}]};f.S.custom=[custom];
  const cycle={id:'own',name:'My split',mode:'cycle',days:['upper',null,'pullA','upper'],cursor:0};
  await f.saveScheduleList([f.activeSchedule(),cycle],'own');assert.equal(f.nextSlot(),'upper');
  await f.putSession({id:'off',dayId:'pushA',date:'2026-10-06',createdAt:1,exercises:[]},true);assert.equal(f.activeSchedule().cursor,0);
  f.S.dayId='upper';f.getDraft('upper').ex[0].sets[0]={w:'20',r:'8',completed:true};await f.saveSession({});assert.equal(f.nextSlot(),null);assert.equal(f.activeSchedule().cursor,1);
  const count=f.S.sessions.length;await f.skipScheduleDay();assert.equal(f.nextSlot(),'pullA');assert.equal(f.S.sessions.length,count);
  await f.useSchedule('starter-ppl');await f.useSchedule('own');assert.equal(f.activeSchedule().cursor,2);
  const replay=setup({storage:flex.storage});await settle();assert.equal(replay.api.nextSlot(),'pullA');
  f.S.scheduleEditing=JSON.parse(JSON.stringify(f.activeSchedule()));await f.scheduleAction({dataset:{act:'movescheduleday',i:'2',dir:'-1'}});assert.equal(f.S.scheduleEditing.days[1],'pullA');assert(f.viewScheduleEditor().includes('Next step after saving'));
  const weekly={id:'week',name:'Weekly',mode:'weekly',days:['upper',null,'pullA',null,'upper',null,null],cursor:0};await f.saveScheduleList([...f.S.schedules,weekly],'week');
  assert.equal(f.scheduleIndex(),(new Date().getDay()+6)%7);assert.equal(f.nextSlot(),weekly.days[f.scheduleIndex()]);await f.skipScheduleDay();assert.equal(f.activeSchedule().cursor,0);
  assert.throws(()=>f.validateSchedules([{...cycle,days:[null]}]));assert.throws(()=>f.validateSchedules([{...cycle,days:['missing']}]));assert.throws(()=>f.validateSchedules([{...weekly,days:['upper']}]));
  await f.useSchedule('own');flex.setRejectWrites(true);const snap=JSON.stringify({sessions:f.S.sessions,schedules:f.S.schedules});await assert.rejects(f.putSession({id:'failed',dayId:'pullA',date:'2026-10-06',exercises:[]},true));assert.equal(JSON.stringify({sessions:f.S.sessions,schedules:f.S.schedules}),snap);flex.setRejectWrites(false);
  // Remove synthetic session before validating the full backup.
  await f.removeSession('off');const packageData=f.buildAppData();const target=setup();await settle();target.node('#importText').value=JSON.stringify(packageData);await target.api.importJSON();assert.equal(target.api.activeSchedule().id,'own');assert.equal(target.api.activeSchedule().cursor,2);assert.equal(target.api.S.custom[0].id,'upper');
  for(const version of [1,2]){target.node('#importMode').value='replace';target.node('#importText').value=JSON.stringify(packageData);await target.api.importJSON();const oldBackup=JSON.parse(backup);oldBackup.version=version;delete oldBackup.schedules;delete oldBackup.preferences.activeScheduleId;target.node('#importMode').value='merge';target.node('#importText').value=JSON.stringify(oldBackup);await target.api.importJSON();assert.equal(target.api.activeSchedule().id,'own');target.node('#importMode').value='replace';await target.api.importJSON();assert.equal(target.api.activeSchedule().id,'starter-ppl');assert.equal(target.api.nextSlot(),'pushA');}
  const legacyLocal=setup({storage:{'ppl-tracker-v1':JSON.stringify({sessions:JSON.parse(backup).sessions,custom:[],body:[]})}});await settle();assert.equal(legacyLocal.api.nextSlot(),'pushA');
  const broken=JSON.parse(JSON.stringify(packageData));broken.schedules[0].days=['missing'];const stable=JSON.stringify(target.api.S);target.node('#importText').value=JSON.stringify(broken);await target.api.importJSON();assert.equal(JSON.stringify(target.api.S),stable);
  // Version 3 backups must migrate to v4 without losing sessions or schedules.
  const v3=JSON.parse(JSON.stringify(packageData));v3.version=3;
  const v3Target=setup();await settle();v3Target.node('#importText').value=JSON.stringify(v3);await v3Target.api.importJSON();
  assert.equal(v3Target.api.S.sessions.length,packageData.sessions.length);
  assert.equal(v3Target.api.activeSchedule().id,packageData.preferences.activeScheduleId);
  assert.equal(v3Target.api.buildAppData().version,4);
  // Explicit v4 optional fields must survive backup normalization.
  const meta=JSON.parse(JSON.stringify(packageData));meta.sessions[0].exercises[0].sets[0].rir=2;
  meta.sessions[0].exercises[0].sets[0].type='working';
  const metaTarget=setup();await settle();metaTarget.node('#importText').value=JSON.stringify(meta);await metaTarget.api.importJSON();
  assert.equal(metaTarget.api.buildAppData().sessions.find(x=>x.id===meta.sessions[0].id).exercises[0].sets[0].rir,2);
  assert.deepEqual(JSON.parse(moduleCode.match(/const DATA_SCHEMA = ([^\n]+);/)[1]),JSON.parse(fs.readFileSync(path.join(root,'ppl-tracker-data.schema.json'),'utf8')));
  console.log('PASS: flexible repeating/weekly schedules, reorder, rest, independent progress, v1/v2 migration, v4 round trips, rollback;  JSON schema and exact defaults, project-relative URL, sessions, rotation, units, progress, custom workouts, body log, persistence, backup download/import/deduplication, cached program, missing-file recovery, storage-failure rollback and modified program.');
})().catch(e=>{console.error(e);process.exitCode=1});
