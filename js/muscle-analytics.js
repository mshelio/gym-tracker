import { resolveExerciseMetadata } from "./exercise-catalog.js";
import { MUSCLE_HEADS } from "./muscle-map-data.js";

// Recovery is an estimate from logged work, not a measurement of the body. A muscle head is
// taken to need 24 hours plus 6 hours per hard set it did in a session, up to 72 hours
// (about 2 days after 4 sets, 3 days after 8 or more). Work that emphasises other heads of the
// same muscle, and secondary involvement, count at half. The level runs from 1 just after
// training to 0 when recovered; with several recent sessions the least recovered one wins.
const RECOVERY_HOURS={base:24,perSet:6,max:72},HOUR_MS=3600000;
function sessionEndTime(session,now){
 const date=session?.date;
 if(typeof date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(date))return null;
 const stamp=Number(session.createdAt);
 if(Number.isFinite(stamp)&&stamp>0){
  const d=new Date(stamp),local=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
  if(local===date)return stamp;
 }
 // A session logged for another day has no clock time: assume early evening.
 const evening=new Date(date+"T18:00:00").getTime();
 return Number.isFinite(evening)?Math.min(evening,now):null;
}
export function muscleRecovery(sessions=[],{now=Date.now()}={}){
 const heads={};
 for(const session of sessions){
  const end=sessionEndTime(session,now);
  if(end==null)continue;
  const elapsed=(now-end)/HOUR_MS;
  if(elapsed<0||elapsed>=RECOVERY_HOURS.max)continue;
  const work=new Map(),add=(head,sets)=>work.set(head,(work.get(head)||0)+sets);
  for(const item of session.exercises||[]){
   const meta=resolveExerciseMetadata(item.name);
   if(!meta)continue;
   let hard=0;
   for(const set of item.sets||[]){
    const weight=Number(set.w),reps=Number(set.r);
    if(set.completed===false||set.type==="warmup"||!Number.isFinite(weight)||weight<0||!Number.isInteger(reps)||reps<=0)continue;
    if(!["drop","reverse-drop"].includes(set.type))hard++;
   }
   if(!hard)continue;
   for(const head of MUSCLE_HEADS[meta.primaryMuscle]||[])add(head,hard*(!meta.focus?.length||meta.focus.includes(head)?1:.5));
   for(const muscle of new Set(meta.secondaryMuscles||[]))if(muscle!==meta.primaryMuscle)for(const head of MUSCLE_HEADS[muscle]||[])add(head,hard*.5);
  }
  for(const [head,sets] of work){
   const needed=Math.min(RECOVERY_HOURS.max,RECOVERY_HOURS.base+RECOVERY_HOURS.perSet*sets),level=1-elapsed/needed;
   // The session with the most time still to go decides: a heavier, older one can outlast a light, recent one.
   const left=needed-elapsed;
   if(left>0&&left>(heads[head]?.left||0))heads[head]={level:muscleRounded(level),hoursLeft:Math.max(1,Math.ceil(left)),left};
  }
 }
 for(const head of Object.keys(heads))delete heads[head].left;
 const muscles={};
 for(const [muscle,list] of Object.entries(MUSCLE_HEADS)){
  let worst=null;
  for(const head of list)if(heads[head]&&(!worst||heads[head].hoursLeft>worst.hoursLeft))worst=heads[head];
  if(worst)muscles[muscle]={level:worst.level,hoursLeft:worst.hoursLeft};
 }
 return {heads,muscles};
}

const MUSCLE_KG=0.45359237;
const muscleRounded=n=>Math.round(n*100)/100;
const muscleWeekOf=date=>{
 if(typeof date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(date))return null;
 const day=new Date(date+"T12:00:00Z");
 if(!Number.isFinite(day.getTime())||day.toISOString().slice(0,10)!==date)return null;
 day.setUTCDate(day.getUTCDate()-(day.getUTCDay()+6)%7);
 return day.toISOString().slice(0,10);
};
// Primary hard sets are exclusive. Secondary credits are a separately reported
// dimension; they must never be added to primary totals as if they were sets.
export function muscleVolumeSummary(sessions=[],{from="",to="",workout="",exercise="",unit="kg",secondaryCredit=0.5}={}){
 if(!Number.isFinite(secondaryCredit)||secondaryCredit<0||secondaryCredit>1)throw Error("Invalid secondary credit");
 // focus: work from exercises that emphasise a head, keyed by head. focused: the same work keyed by muscle.
 const weeks=new Map(),primary=new Map(),secondary=new Map(),unknown=new Map(),focus=new Map(),focused=new Map();
 const add=(map,key,sets,volume)=>{const x=map.get(key)||{hardSets:0,volume:0};x.hardSets+=sets;x.volume+=volume;map.set(key,x);};
 let hardSets=0,volume=0;
 for(const session of sessions){
  const date=session.date,week=muscleWeekOf(date);
  if(!week||(from&&date<from)||(to&&date>to)||(workout&&session.dayId!==workout))continue;
  let row=weeks.get(week);if(!row){row={week,primary:new Map(),secondary:new Map(),unknown:{hardSets:0,volume:0}};weeks.set(week,row);}
  for(const item of session.exercises||[]){
   if(exercise&&item.name!==exercise)continue;
   const meta=resolveExerciseMetadata(item.name);
   const source=item.unit||session.unit||"lb";
   if(source!=="kg"&&source!=="lb")continue;
   for(const set of item.sets||[]){
    const weight=Number(set.w),reps=Number(set.r);
    if(set.completed===false||set.type==="warmup"||!Number.isFinite(weight)||weight<0||!Number.isInteger(reps)||reps<=0)continue;
    // An assist machine logs the counterweight, which is not weight lifted.
    const load=(item.measure&&item.measure!=="reps")||meta?.equipment==="assisted"?0:weight*(source===unit?1:source==="lb"?MUSCLE_KG:1/MUSCLE_KG)*reps;
    const hard=["drop","reverse-drop"].includes(set.type)?0:1;
    hardSets+=hard;volume+=load;
    if(!meta){add(unknown,"unknown",hard,load);row.unknown.hardSets+=hard;row.unknown.volume+=load;continue;}
    add(primary,meta.primaryMuscle,hard,load);add(row.primary,meta.primaryMuscle,hard,load);
    if(meta.focus?.length){add(focused,meta.primaryMuscle,hard,load);for(const head of new Set(meta.focus))add(focus,head,hard,load);}
    for(const muscle of new Set(meta.secondaryMuscles||[])){
     if(muscle===meta.primaryMuscle)continue;
     add(secondary,muscle,hard*secondaryCredit,load*secondaryCredit);
     add(row.secondary,muscle,hard*secondaryCredit,load*secondaryCredit);
    }
   }
  }
 }
 const records=map=>[...map].sort(([a],[b])=>a.localeCompare(b)).map(([muscle,x])=>({muscle,hardSets:muscleRounded(x.hardSets),volume:muscleRounded(x.volume)}));
 return {unit,secondaryCredit,hardSets,volume:muscleRounded(volume),primary:records(primary),secondary:records(secondary),focus:records(focus),focused:records(focused),unknown:records(unknown)[0]||{muscle:"unknown",hardSets:0,volume:0},
  weekly:[...weeks.values()].sort((a,b)=>a.week.localeCompare(b.week)).map(w=>({week:w.week,primary:records(w.primary),secondary:records(w.secondary),unknown:{hardSets:muscleRounded(w.unknown.hardSets),volume:muscleRounded(w.unknown.volume)}}))};
}
