// Ready-made plans only use exercises the app knows, and "go easy on" swaps stay inside the catalog.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const strip=file=>fs.readFileSync(path.join(root,'js',file),'utf8').replace(/^import .*;\s*/gm,'').replace(/^export /gm,'');
const api=new Function(strip('exercise-db.js')+strip('exercise-catalog.js')+strip('plans.js')+'\nreturn {builtInExerciseMetadata,FOCUS_AREAS,READY_PLANS,AVOID_SWAPS,AVOID_AREAS,gentlerExercise,planWorkouts,planFit,planDays};')();
const program=JSON.parse(fs.readFileSync(path.join(root,'ppl-default-workouts.json'),'utf8'));
const builtIn=new Set(program.workouts.map(w=>w.id));
const known=name=>!!api.builtInExerciseMetadata(name);
assert.ok(api.READY_PLANS.length>=8,'at least eight ready-made plans');
assert.equal(new Set(api.READY_PLANS.map(p=>p.id)).size,api.READY_PLANS.length,'plan IDs are unique');
for(const plan of api.READY_PLANS){
 assert.ok(plan.name&&plan.blurb,plan.id+' has a name and a blurb');
 assert.ok([1,2,3].includes(plan.level),plan.id+' level');
 assert.ok(['gym','home','body','kettlebell'].includes(plan.place),plan.id+' place');
 for(const key of plan.seq)assert.ok(plan.workouts[key],`${plan.id}: ${key} is one of its workouts`);
 if(plan.cycle)assert.equal(plan.at,undefined,plan.id+': a cycle has no weekdays');
 else{
  assert.equal(plan.at.length,plan.seq.length,plan.id+': one weekday per workout');
  assert.equal(new Set(plan.at).size,plan.at.length,plan.id+': one workout a day');
  assert.ok(plan.at.every(d=>Number.isInteger(d)&&d>=0&&d<7),plan.id+': weekdays 0 to 6');
 }
 for(const [key,w] of Object.entries(plan.workouts)){
  if(w.ref){assert.ok(builtIn.has(w.ref),`${plan.id}/${key}: ${w.ref} is a built-in workout`);continue;}
  assert.ok(w.name&&w.ex.length>=3,`${plan.id}/${key} has a name and at least three exercises`);
  for(const [name,sets,lo,hi] of w.ex){
   assert.ok(known(name),`${plan.id}/${key}: ${name} is in the catalog`);
   assert.ok(sets>=1&&lo>=1&&hi>=lo,`${plan.id}/${key}: ${name} has sets and a rep range`);
  }
 }
}
for(const area of api.AVOID_AREAS){
 assert.ok(api.AVOID_SWAPS[area],area+' has swaps');
 for(const [from,to] of Object.entries(api.AVOID_SWAPS[area])){
  assert.ok(known(from),`${area}: ${from} is in the catalog`);
  if(to!==null)assert.ok(known(to),`${area}: ${to} is in the catalog`);
 }
}
// A swap never lands on something another chosen area avoids.
const all=api.AVOID_AREAS;
for(const area of all)for(const from of Object.keys(api.AVOID_SWAPS[area])){
 const result=api.gentlerExercise(from,all);
 if(result)for(const a of all)assert.ok(!Object.hasOwn(api.AVOID_SWAPS[a],result),`${from} with every area avoided became ${result}, which ${a} avoids`);
}
assert.equal(api.gentlerExercise('Back squat',['knees']),'Leg press');
assert.equal(api.gentlerExercise('Back squat',[]),'Back squat');
assert.equal(api.gentlerExercise('Lateral raise',['shoulders']),null);
// Swaps apply per workout and never repeat an exercise.
const ul=api.READY_PLANS.find(p=>p.id==='upper-lower');
const lower=api.planWorkouts(ul,['knees']).la.ex.map(e=>e.n);
assert.ok(!lower.includes('Back squat')&&lower.filter(n=>n==='Leg press').length===1,'knees: squat becomes leg press once');
assert.equal(api.planWorkouts(ul,['knees']).la.ex.find(e=>e.n==='Leg press').swapped,'Back squat');
// Fit: equipment first, then level, days and goal.
const home=api.READY_PLANS.find(p=>p.id==='home-dumbbell'),gym=api.READY_PLANS.find(p=>p.id==='start-full');
assert.equal(api.planFit(gym,{place:'home'}),0,'a gym plan does not fit a home setup');
assert.ok(api.planFit(home,{place:'home',level:1,days:3,goal:'muscle'})>api.planFit(ul,{place:'home',level:1,days:3,goal:'muscle'}));
assert.ok(api.planFit(gym,{place:'gym',level:1,days:3})>api.planFit(ul,{place:'gym',level:1,days:3}));
for(const [area,f] of Object.entries(api.FOCUS_AREAS))for(const slot of f.slots)for(const [,name] of slot)assert.ok(known(name),`focus ${area}: ${name} is in the catalog`);
console.log(`PASS: ${api.READY_PLANS.length} ready-made plans use catalog exercises, valid weeks and safe swaps`);
