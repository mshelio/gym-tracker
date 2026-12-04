// Recovery estimate: 24 hours plus 6 per hard set, capped at 72, per muscle head.
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const root=path.join(__dirname,"..");
const strip=file=>fs.readFileSync(path.join(root,"js",file),"utf8").replace(/^import .*;\s*/gm,"").replace(/export /g,"");
const api=new Function(strip("exercise-db.js")+strip("exercise-catalog.js")+strip("muscle-map-data.js")+strip("muscle-analytics.js")+"\nreturn {muscleRecovery,resolveExerciseMetadata,MUSCLE_HEADS};")();
const HOUR=3600000,now=new Date(2026,10,20,12,0,0).getTime();
const local=t=>{const d=new Date(t);return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");};
const session=(hoursAgo,name,sets,extra={})=>{const t=now-hoursAgo*HOUR;return {date:local(t),createdAt:t,exercises:[{name,unit:"kg",sets:Array.from({length:sets},()=>({w:50,r:8,completed:true,...extra}))}]};};

// Four sets need 48 hours: half recovered after 24.
let r=api.muscleRecovery([session(24,"Overhead triceps extension",4)],{now});
assert.equal(r.heads["triceps-long"].level,0.5);assert.equal(r.heads["triceps-long"].hoursLeft,24);
// The other heads of the same muscle count the work at half: 2 sets, 36 hours, 12 left.
assert.equal(r.heads["triceps-lateral"].hoursLeft,12);
assert.equal(r.muscles.triceps.hoursLeft,24,"a muscle reports its slowest head");
assert.equal(r.heads["biceps-long"],undefined,"untrained muscles are not recovering");

// Fully recovered work disappears, and the window never exceeds 72 hours.
assert.deepEqual(api.muscleRecovery([session(49,"Overhead triceps extension",4)],{now}).heads,{});
r=api.muscleRecovery([session(71,"Leg press",20)],{now});
assert.equal(r.muscles.quadriceps.hoursLeft,1);
assert.deepEqual(api.muscleRecovery([session(73,"Leg press",20)],{now}).muscles,{});

// A heavy older session outlasts a light recent one, so it decides the time left.
r=api.muscleRecovery([session(30,"Leg press",8),session(2,"Leg press",1)],{now});
assert.equal(r.heads["quads-outer"].hoursLeft,42);

// Secondary muscles get half credit; warm-ups, unticked sets and unknown exercises give none.
r=api.muscleRecovery([session(1,"Barbell bench press",4)],{now});
assert.equal(r.heads["triceps-long"].hoursLeft,35);
assert.deepEqual(api.muscleRecovery([session(1,"Leg press",3,{type:"warmup"}),session(1,"Leg press",3,{completed:false}),session(1,"Made-up lift",3)],{now}).heads,{});

// A session logged for another day has no clock time and is treated as ending at 18:00 that day.
r=api.muscleRecovery([{date:"2026-11-19",createdAt:now,exercises:[{name:"Leg press",unit:"kg",sets:[{w:50,r:8},{w:50,r:8},{w:50,r:8},{w:50,r:8}]}]}],{now});
assert.equal(r.muscles.quadriceps.hoursLeft,30);

// Every head an exercise names must exist under its primary muscle.
for(const name of ["Incline dumbbell curl","Preacher curl","Triceps pushdown","Y-raises","Farmer’s Carry","Wrist Curl (palms up)","Back squat"]){
 const meta=api.resolveExerciseMetadata(name);assert(meta,name+" should be classified");
 for(const head of meta.focus)assert(api.MUSCLE_HEADS[meta.primaryMuscle].includes(head),name+" names "+head);
}
// Muscles set by hand are cleaned up, count toward recovery, and override built-in values.

const links=new Function(strip("exercise-db.js")+strip("exercise-catalog.js")+strip("muscle-map-data.js")+strip("muscle-analytics.js")+"\nreturn {muscleRecovery,resolveExerciseMetadata,setUserExerciseMuscles};")();
links.setUserExerciseMuscles([["Zercher Carry",{primaryMuscle:"core",secondaryMuscles:["forearms","core","nonsense","forearms"]}],["Lat pulldown",{primaryMuscle:"calves"}],["Bad",{primaryMuscle:"wings"}]]);
assert.deepEqual({...links.resolveExerciseMetadata("zercher  carry")},{exerciseId:null,primaryMuscle:"core",secondaryMuscles:["forearms"],equipment:"other",focus:[],linked:true});
const lat=links.resolveExerciseMetadata("Lat pulldown");assert.equal(lat.primaryMuscle,"calves","an edit overrides the built-in value");assert.equal(lat.exerciseId,"catalog:lat-pulldown","an edited built-in keeps its identity");assert.equal(lat.edited,true);assert.deepEqual(lat.focus,[],"a new main muscle drops the old emphasis");
assert.equal(links.resolveExerciseMetadata("Bad"),null);
assert.equal(links.muscleRecovery([session(1,"Zercher carry",4)],{now}).muscles.core.hoursLeft,47);
// Full edit of a built-in exercise: it applies through aliases, keeps an explicit empty emphasis, and validates equipment.
links.setUserExerciseMuscles([["Overhead triceps extension",{primaryMuscle:"triceps",secondaryMuscles:["shoulders"],focus:[],equipment:"cable"}],["Preacher curl",{primaryMuscle:"biceps",equipment:"spaceship"}]]);
let ed=links.resolveExerciseMetadata("Overhead triceps extension");assert.deepEqual(ed.focus,[]);assert.equal(ed.equipment,"cable");assert.deepEqual(ed.secondaryMuscles,["shoulders"]);
ed=links.resolveExerciseMetadata("Preacher curl");assert.deepEqual(ed.focus,["biceps-short"],"an older link without emphasis keeps the built-in emphasis");assert.equal(ed.equipment,api.resolveExerciseMetadata("Preacher curl").equipment,"unknown equipment is ignored");
links.setUserExerciseMuscles([]);assert.equal(links.resolveExerciseMetadata("Zercher carry"),null);assert.equal(links.resolveExerciseMetadata("Lat pulldown").edited,undefined);
// Folded duplicates still resolve, under the entry that was kept.
assert.equal(api.resolveExerciseMetadata("Bayesian cable biceps curl").exerciseId,"catalog:bayesian-curl");
assert.equal(api.resolveExerciseMetadata("Standing machine calf raise").exerciseId,"catalog:calf-raise");
console.log("PASS: recovery windows, head emphasis, session precedence, exclusions and catalog head names");
assert.equal(api.resolveExerciseMetadata("45° back extension").exerciseId,"catalog:45-back-extension");assert.equal(api.resolveExerciseMetadata("45 degree back extension").exerciseId,"catalog:45-back-extension");
links.setUserExerciseMuscles([["45° back extension",{primaryMuscle:"back"}]]);assert.deepEqual(links.resolveExerciseMetadata("Lower back extensions").secondaryMuscles,["glutes","hamstrings"],"an old link that matches the built-in main muscle is ignored");links.setUserExerciseMuscles([]);

// An assist machine's counterweight is not weight lifted: hard sets count, volume doesn't.
{const mv=new Function(strip("exercise-db.js")+strip("exercise-catalog.js")+strip("muscle-map-data.js")+strip("muscle-analytics.js")+"\nreturn {muscleVolumeSummary};")();
 const out=mv.muscleVolumeSummary([{id:"a",date:"2026-11-02",exercises:[{name:"Assisted pull-up machine",unit:"kg",sets:[{w:50,r:8,type:"working",completed:true}]}]}],{unit:"kg",secondaryCredit:0.5});
 assert.equal(out.volume,0,"assist weight is not volume");assert.equal(out.hardSets,1,"the assisted set is still a hard set");
 console.log("PASS: assisted sets add hard sets but no volume");}
