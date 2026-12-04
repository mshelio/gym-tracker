import { resolveExerciseIdentity } from "./exercise-catalog.js";
import { t } from "./i18n.js";
// Reasons are shown to the user as is, so they are written in the interface language.
// Pure, explainable double-progression: history is never modified.
const eligible = s => s && s.type !== "warmup" && s.type !== "drop" && s.type !== "reverse-drop" && s.completed !== false && Number.isInteger(Number(s.r)) && Number(s.r)>0 && Number.isFinite(Number(s.w)) && Number(s.w)>=0;
// Assisted exercises log the counterweight, so progress means removing weight.
export function recommendProgression({sessions=[],exerciseName,exerciseId,minimum=6,maximum=12,unit="kg",increment=2.5,incrementUnit=unit,enabled=true,assisted=false}={}){
 if(!enabled)return {kind:"disabled",reason:t("Progression suggestions are disabled.")};
 if(!exerciseName || !Number.isInteger(minimum)||!Number.isInteger(maximum)||minimum<1||maximum<minimum||!Number.isFinite(increment)||increment<=0)return {kind:"unavailable",reason:t("Valid exercise, rep range and load increment are required.")};
 const convert=(n,from,to)=>from===to?n:to==="kg"?n*0.45359237:n/0.45359237;
 const history=sessions.slice().sort((a,b)=>(b.date||"").localeCompare(a.date||"")||(b.createdAt||0)-(a.createdAt||0));
 // Older records may carry a shared catalog ID, so compare resolved identities.
 const target=resolveExerciseIdentity(exerciseName,exerciseId);
 const same=e=>{const id=resolveExerciseIdentity(e.name,e.exerciseId);return target&&id?id===target:e.name===exerciseName;};
 for(const session of history){
  const exercise=(session.exercises||[]).find(same);
  if(!exercise||(exercise.measure&&exercise.measure!=="reps"))continue;
  const sets=(exercise.sets||[]).filter(eligible);
  if(!sets.length)continue;
  const from=exercise.unit||session.unit||"lb";
  if(!["kg","lb"].includes(from)||!["kg","lb"].includes(unit)||!["kg","lb"].includes(incrementUnit))return {kind:"unavailable",reason:t("Weight units are unknown.")};
  const weights=sets.map(s=>convert(Number(s.w),from,unit));
  // History logged in the other unit converts to odd loads (80 kg is 176.37 lb), so snap to a load the bar can make.
  const step=incrementUnit===unit?increment:unit==="kg"?2.5:5;
  const load=n=>from===unit?Math.round(n*100)/100:Math.round(Math.round(n/step)*step*100)/100;
  const reference=weights[0],consistent=weights.every(w=>Math.abs(w-reference)<0.011);
  if(!consistent)return {kind:"hold",weight:load(reference),unit,reason:t("Working sets used mixed weights; repeat a consistent load before increasing.")};
  const high=sets.every(s=>Number(s.r)>=maximum);
  const low=sets.some(s=>Number(s.r)<minimum);
  const effortKnown=sets.every(s=>s.rir!=null&&Number.isFinite(Number(s.rir)));
  const effortAllows=!effortKnown||sets.every(s=>Number(s.rir)>=1);
  if(high&&effortAllows){
   const jump=convert(increment,incrementUnit,unit),v={n:sets.length,max:maximum,increment,unit:incrementUnit};
   if(assisted)return reference<=0.011?{kind:"increase",weight:0,unit,reason:effortKnown?t("All {n} working sets reached {max} reps with at least 1 RIR with no assistance; switch to the unassisted version.",v):t("All {n} working sets reached {max} reps with no assistance; switch to the unassisted version.",v)}:{kind:"increase",weight:Math.max(0,load(reference-jump)),unit,reason:effortKnown?t("All {n} working sets reached {max} reps with at least 1 RIR; lower the assistance by {increment} {unit}.",v):t("All {n} working sets reached {max} reps; lower the assistance by {increment} {unit}.",v)};
   return {kind:"increase",weight:load(reference+jump),unit,reason:effortKnown?t("All {n} working sets reached {max} reps with at least 1 RIR; add {increment} {unit}.",v):t("All {n} working sets reached {max} reps; add {increment} {unit}.",v)};
  }
  return {kind:"hold",weight:load(reference),unit,reason:low?t("At least one working set was below {min} reps; keep the load.",{min:minimum}):high?t("Recent working sets reached the rep target but RIR was 0; maintain the load."):t("Build every working set toward {max} reps before increasing weight.",{max:maximum})};
 }
 return {kind:"unavailable",reason:t("No completed working sets in workout history yet.")};
}
