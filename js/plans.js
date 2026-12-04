// Ready-made plans, and what "go easy on" an area changes. Pure data and functions: no DOM, no storage.
// A plan names its workouts and the weekdays they fall on (0 is Monday). A workout is either built in
// (ref: the ID of one of the six Push/Pull/Legs workouts) or listed here as [exercise, sets, low reps, high reps].
// Every exercise name must exist in the exercise catalog; tests/plans.test.cjs checks this.
export const READY_PLANS=[
 {id:"start-full",name:"Full body for beginners",blurb:"Two alternating full-body workouts on machines and cables, three days a week. The easiest way to learn the main movements.",
  goal:"muscle",level:1,place:"gym",minutes:45,at:[0,2,4],seq:["a","b","a"],
  workouts:{
   a:{name:"Full body A",type:"other",ex:[["Leg press",3,10,12],["Machine chest press",3,8,12],["Lat pulldown",3,8,12],["Seated leg curl",2,10,15],["Cable crunch",2,12,15]]},
   b:{name:"Full body B",type:"other",ex:[["Goblet squat",3,8,12],["Seated cable row",3,8,12],["Machine shoulder press",3,8,12],["Dumbbell Romanian deadlift",2,10,12],["Dead bug",2,8,12]]}}},
 {id:"home-dumbbell",name:"Dumbbells at home",blurb:"Full body with a pair of dumbbells and a bench or a sturdy chair, three days a week.",
  goal:"muscle",level:1,place:"home",minutes:45,at:[0,2,4],seq:["a","b","a"],
  workouts:{
   a:{name:"Dumbbell full body A",type:"other",ex:[["Goblet squat",3,10,12],["Dumbbell bench press",3,8,12],["Single-arm dumbbell row",3,8,12],["Dumbbell Romanian deadlift",3,10,12],["Dumbbell curl",2,10,12]]},
   b:{name:"Dumbbell full body B",type:"other",ex:[["Bulgarian split squat",3,8,10],["Seated dumbbell shoulder press",3,8,12],["Chest-supported dumbbell row",3,8,12],["Lateral raise",2,12,15],["Overhead triceps extension",2,10,12],["Dead bug",2,8,12]]}}},
 {id:"no-equipment",name:"No equipment",blurb:"Body-weight moves you can do in a living room or a hotel room, three days a week.",
  goal:"fitness",level:1,place:"body",minutes:30,at:[0,2,4],seq:["a","b","a"],
  workouts:{
   a:{name:"Body weight A",type:"other",ex:[["Bodyweight squat",3,12,20],["Push-up",3,6,15],["Glute bridge",3,12,20],["Split squat",2,8,12],["Dead bug",2,8,12]]},
   b:{name:"Body weight B",type:"other",ex:[["Step-up",3,8,12],["Incline push-up",3,8,15],["Single-leg glute bridge",2,8,12],["Lateral lunge",2,8,12],["Superman",2,10,15],["Crunch",2,12,20]]}}},
 {id:"kettlebell",name:"One kettlebell",blurb:"Swings, squats, presses and rows with a single kettlebell, three days a week.",
  goal:"fitness",level:2,place:"kettlebell",minutes:30,at:[0,2,4],seq:["a","b","a"],
  workouts:{
   a:{name:"Kettlebell A",type:"other",ex:[["Kettlebell goblet squat",3,8,12],["Kettlebell swing",3,12,15],["One-arm kettlebell row",3,8,12],["Alternating floor press",3,8,12],["Dead bug",2,8,12]]},
   b:{name:"Kettlebell B",type:"other",ex:[["Kettlebell one-legged deadlift",3,8,10],["Kettlebell thruster",3,8,10],["Alternating kettlebell row",3,8,12],["Kettlebell halo",2,8,10],["Kettlebell clean",3,6,8]]}}},
 {id:"upper-lower",name:"Upper and lower, 4 days",blurb:"Upper body and lower body twice a week each, with a heavier and a lighter version of each.",
  goal:"muscle",level:2,place:"gym",minutes:60,at:[0,1,3,4],seq:["ua","la","ub","lb"],
  workouts:{
   ua:{name:"Upper A",type:"push",ex:[["Barbell bench press",3,6,10],["Barbell row",3,6,10],["Seated dumbbell shoulder press",3,8,12],["Lat pulldown",3,8,12],["EZ-bar curl",2,10,12],["Triceps pushdown",2,10,12]]},
   la:{name:"Lower A",type:"legs",ex:[["Back squat",3,5,8],["Romanian deadlift",3,6,10],["Leg press",2,10,12],["Lying leg curl",3,10,12],["Standing calf raise",3,10,15]]},
   ub:{name:"Upper B",type:"pull",ex:[["Incline dumbbell press",3,8,12],["Chest-supported dumbbell row",3,8,12],["Pull-ups",3,5,10],["Lateral raise",3,12,15],["Hammer curl",2,10,12],["Overhead triceps extension",2,10,12]]},
   lb:{name:"Lower B",type:"legs",ex:[["Conventional deadlift",3,4,6],["Bulgarian split squat",3,8,10],["Leg extension",2,12,15],["Seated leg curl",2,10,12],["Seated calf raise",3,12,15],["Hanging knee raise",2,10,15]]}}},
 {id:"ppl-3",name:"Push, pull, legs, 3 days",blurb:"The built-in Push A, Pull A and Legs A workouts, once each a week.",
  goal:"muscle",level:2,place:"gym",minutes:60,at:[0,2,4],seq:["push","pull","legs"],
  workouts:{push:{ref:"pushA"},pull:{ref:"pullA"},legs:{ref:"legsA"}}},
 {id:"ppl-6",name:"Push, pull, legs, 6 days",blurb:"All six built-in workouts in a row, then the cycle starts again. For people who train most days.",
  goal:"muscle",level:3,place:"gym",minutes:60,cycle:true,seq:["pullA","pushA","legsA","pullB","pushB","legsB"],
  workouts:{pullA:{ref:"pullA"},pushA:{ref:"pushA"},legsA:{ref:"legsA"},pullB:{ref:"pullB"},pushB:{ref:"pushB"},legsB:{ref:"legsB"}}},
 {id:"barbell-strength",name:"Barbell strength",blurb:"Five sets of five on the squat, bench, row, press and deadlift, three days a week. Add a little weight each time all five sets go well.",
  goal:"strength",level:2,place:"gym",minutes:60,at:[0,2,4],seq:["a","b","a"],
  workouts:{
   a:{name:"Strength A",type:"other",ex:[["Back squat",5,5,5],["Barbell bench press",5,5,5],["Barbell row",5,5,5]]},
   b:{name:"Strength B",type:"other",ex:[["Back squat",5,5,5],["Standing overhead press",5,5,5],["Conventional deadlift",1,5,5]]}}},
 {id:"glutes-legs",name:"Glutes and legs, 4 days",blurb:"Two lower-body days built around hip thrusts and squats, and two lighter upper-body days.",
  goal:"muscle",level:2,place:"gym",minutes:60,at:[0,1,3,4],seq:["ga","up","gb","up"],
  workouts:{
   ga:{name:"Glutes A",type:"legs",ex:[["Hip thrust",4,8,12],["Romanian deadlift",3,8,10],["Bulgarian split squat",3,8,12],["Hip abduction machine",3,12,15],["Cable glute kickback",2,12,15]]},
   gb:{name:"Glutes B",type:"legs",ex:[["Back squat",3,6,10],["Hip thrust",3,10,12],["Seated leg curl",3,10,12],["Cable pull-through",3,12,15],["Hip abduction machine",3,15,20]]},
   up:{name:"Upper body",type:"other",ex:[["Dumbbell bench press",3,8,12],["Lat pulldown",3,8,12],["Seated cable row",3,10,12],["Lateral raise",3,12,15],["Triceps pushdown",2,10,12]]}}},
 {id:"arms-shoulders",name:"Shoulders and arms, 4 days",blurb:"An upper/lower week with a third upper day just for shoulders, biceps and triceps.",
  goal:"muscle",level:2,place:"gym",minutes:60,at:[0,1,3,5],seq:["up","lo","arms","lo"],
  workouts:{
   up:{name:"Chest and back",type:"push",ex:[["Barbell bench press",3,6,10],["Lat pulldown",3,8,12],["Incline dumbbell press",3,8,12],["Seated cable row",3,8,12]]},
   lo:{name:"Legs",type:"legs",ex:[["Back squat",3,6,10],["Romanian deadlift",3,8,10],["Leg extension",2,12,15],["Lying leg curl",2,10,12],["Standing calf raise",3,10,15]]},
   arms:{name:"Shoulders and arms",type:"pull",ex:[["Seated dumbbell shoulder press",3,8,12],["Lateral raise",4,12,15],["Face pull",3,12,15],["EZ-bar curl",3,8,12],["Incline dumbbell curl",2,10,12],["Overhead triceps extension",3,10,12],["Triceps pushdown",2,12,15]]}}}
];
// "Go easy on" an area: these exercises load it hard. Each is swapped for a gentler one that trains the
// same muscles, or left out (null) when nothing fits. This is a sensible default, not medical advice.
export const AVOID_AREAS=["knees","back","shoulders","wrists"];
export const AVOID_SWAPS={
 knees:{"Back squat":"Leg press","Front squat":"Leg press","Goblet squat":"Glute bridge","Kettlebell goblet squat":"Glute bridge","Bodyweight squat":"Glute bridge","Bulgarian split squat":"Hip thrust","Split squat":"Single-leg glute bridge","Step-up":"Glute bridge","Lateral lunge":"Glute bridge","Leg extension":"Lying leg curl","Kettlebell thruster":"Kettlebell swing"},
 back:{"Back squat":"Leg press","Conventional deadlift":"Hip thrust","Romanian deadlift":"Seated leg curl","Dumbbell Romanian deadlift":"Seated leg curl","Kettlebell one-legged deadlift":"Glute bridge","Barbell row":"Chest-supported dumbbell row","Single-arm dumbbell row":"Chest-supported dumbbell row","Standing overhead press":"Seated dumbbell shoulder press","Kettlebell swing":"Glute bridge","Kettlebell clean":"Glute bridge","Cable pull-through":"Glute bridge","Superman":"Dead bug"},
 shoulders:{"Barbell bench press":"Machine chest press","Standing overhead press":null,"Seated dumbbell shoulder press":null,"Machine shoulder press":null,"Kettlebell thruster":"Kettlebell goblet squat","Kettlebell halo":null,"Pull-ups":"Lat pulldown","Lateral raise":null,"Push-up":"Incline push-up","Overhead triceps extension":"Triceps pushdown"},
 wrists:{"Push-up":"Machine chest press","Incline push-up":null,"Barbell bench press":"Machine chest press","EZ-bar curl":"Hammer curl","Kettlebell clean":"Kettlebell swing","Alternating floor press":"Dumbbell bench press"}
};
// The exercise to do instead of `name` when going easy on these areas: itself, a swap, or null to leave it out.
// A swap is checked against every area, so swapping into another avoided exercise is never the result.
export function gentlerExercise(name,avoid=[]){
 let current=name;
 for(let guard=0;guard<6&&current;guard++){
  const area=avoid.find(a=>AVOID_SWAPS[a]&&Object.hasOwn(AVOID_SWAPS[a],current));
  if(!area)return current;
  current=AVOID_SWAPS[area][current];
 }
 return current||null;
}
// A plan's own workouts with the swaps applied; the same exercise twice in one workout keeps the first.
export function planWorkouts(plan,avoid=[]){
 const out={};
 for(const [key,w] of Object.entries(plan.workouts)){
  if(w.ref){out[key]={ref:w.ref};continue;}
  const seen=new Set(),ex=[];
  for(const [name,sets,lo,hi] of w.ex){const n=gentlerExercise(name,avoid);if(n&&!seen.has(n)){seen.add(n);ex.push({n,s:sets,lo,hi,swapped:n!==name?name:null});}}
  out[key]={name:w.name,type:w.type,ex};
 }
 return out;
}
// How well a plan fits someone's answers: the place they train, their level, and how many days they chose.
// Higher is better; 0 means it needs equipment they said they don't have.
const PLACE_FITS={gym:["gym","home","body","kettlebell"],home:["home","body"],body:["body"],kettlebell:["kettlebell","body"]};
export function planFit(plan,profile={}){
 if(profile.place&&!(PLACE_FITS[profile.place]||[]).includes(plan.place))return 0;
 const days=plan.cycle?plan.seq.length:plan.at.length;
 let score=1;
 if(profile.level)score+=plan.level===profile.level?2:plan.level<profile.level?1:0;
 if(profile.days)score+=days===profile.days?2:Math.abs(days-profile.days)===1?1:0;
 if(profile.goal&&plan.goal===profile.goal)score+=1;
 return score;
}
export const planDays=plan=>plan.cycle?plan.seq.length:plan.at.length;

// Setup's "focus on" areas: one extra exercise each (arms gets a curl and a triceps move), taking the
// first option the person's equipment allows. kinds: the workout kinds the extra joins.
// An option is [equipment needed or null for none, exercise].
export const FOCUS_AREAS={
 chest:{kinds:["full","upper"],slots:[[["cable","Cable chest fly"],["dumbbell","Incline dumbbell press"],["machine","Machine chest press"],[null,"Incline push-up"]]]},
 back:{kinds:["full","upper"],slots:[[["cable","Seated cable row"],["dumbbell","Chest-supported dumbbell row"],["machine","Machine row"],["bar","Pull-ups"],[null,"Inverted row"]]]},
 shoulders:{kinds:["full","upper"],slots:[[["dumbbell","Lateral raise"],["cable","Cable lateral raise"],["machine","Machine lateral raise"]]]},
 arms:{kinds:["full","upper"],slots:[[["dumbbell","Hammer curl"],["cable","Cable curl"],["barbell","EZ-bar curl"]],[["cable","Triceps pushdown"],["dumbbell","Overhead triceps extension"],[null,"Bench dip"]]]},
 legs:{kinds:["full","lower"],slots:[[["machine","Leg extension"],["dumbbell","Bulgarian split squat"],["barbell","Front squat"],[null,"Split squat"]]]},
 glutes:{kinds:["full","lower"],slots:[[["barbell","Hip thrust"],["machine","Hip abduction machine"],["cable","Cable glute kickback"],[null,"Single-leg glute bridge"]]]},
 core:{kinds:["full","upper","lower"],slots:[[["cable","Cable crunch"],["bar","Hanging knee raise"],[null,"Dead bug"]]]}
};