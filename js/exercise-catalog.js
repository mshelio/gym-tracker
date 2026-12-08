import { CURATED, LIBRARY } from "./exercise-db.js";
// Stable semantic IDs are assigned only to known names; unknown user names
// stay uncategorized. Never infer identity from workout position.
// Aliases are true synonyms only (same implement and movement). A different
// implement or movement is its own entry, so its history and suggestions stay apart.
const known=[
 ["lat-pulldown","Lat pulldown","back",["biceps"],"cable",["Neutral-grip pulldown"],["lats"]],
 ["close-grip-pulldown","Close-grip pulldown","back",["biceps"],"cable",[],["lats"]],
 ["straight-arm-pulldown","Straight-arm cable pulldown","back",["triceps","core"],"cable",[],["lats"]],
 ["barbell-row","Barbell row","back",["biceps","shoulders","forearms"],"barbell",[],["lats","traps-mid"]],
 ["t-bar-row","T-bar row","back",["biceps","shoulders","forearms"],"barbell",[],["lats","traps-mid"]],
 ["cable-row","Seated cable row","back",["biceps","shoulders"],"cable",[],["lats","traps-mid"]],
 ["machine-row","Machine row","back",["biceps","shoulders"],"machine",["Seated machine row"],["lats","traps-mid"]],
 ["rear-delt-fly","Rear delt fly","shoulders",["back"],"dumbbell",[],["deltoid-rear"]],
 ["reverse-pec-deck","Reverse pec deck","shoulders",["back"],"machine",[],["deltoid-rear"]],
 ["ez-curl","EZ-bar curl","biceps",["forearms"],"barbell",[]],
 ["dumbbell-curl","Dumbbell curl","biceps",[],"dumbbell",[]],
 ["cable-curl","Cable curl","biceps",[],"cable",[]],
 ["bench-press","Barbell bench press","chest",["triceps","shoulders"],"barbell",["Bench press"],["chest-lower"]],
 ["dumbbell-bench-press","Dumbbell bench press","chest",["triceps","shoulders"],"dumbbell",[],["chest-lower"]],
 ["machine-chest-press","Machine chest press","chest",["triceps","shoulders"],"machine",[],["chest-lower"]],
 ["shoulder-press","Seated dumbbell shoulder press","shoulders",["triceps"],"dumbbell",[],["deltoid-front","deltoid-side"]],
 ["machine-shoulder-press","Machine shoulder press","shoulders",["triceps"],"machine",[],["deltoid-front","deltoid-side"]],
 ["overhead-press","Standing overhead press","shoulders",["triceps","core"],"barbell",["Overhead press","Barbell overhead press","Military press"],["deltoid-front","deltoid-side"]],
 ["incline-press","Incline dumbbell press","chest",["triceps","shoulders"],"dumbbell",[],["chest-upper"]],
 ["incline-barbell-press","Incline barbell press","chest",["triceps","shoulders"],"barbell",[],["chest-upper"]],
 ["incline-machine-press","Incline machine press","chest",["triceps","shoulders"],"machine",["Incline chest press machine"],["chest-upper"]],
 ["lateral-raise","Lateral raise","shoulders",["back"],"dumbbell",["Dumbbell lateral raise"],["deltoid-side"]],
 ["cable-lateral-raise","Cable lateral raise","shoulders",["back"],"cable",[],["deltoid-side"]],
 ["machine-lateral-raise","Machine lateral raise","shoulders",[],"machine",[],["deltoid-side"]],
 ["triceps-pushdown","Triceps pushdown","triceps",[],"cable",["Rope pushdown"],["triceps-lateral","triceps-medial"]],
 ["back-squat","Back squat","quadriceps",["glutes","adductors","core"],"barbell",[],["quads-outer","quads-inner"]],
 ["goblet-squat","Goblet squat","quadriceps",["glutes"],"dumbbell",[],["quads-outer","quads-inner"]],
 ["smith-machine-squat","Smith machine squat","quadriceps",["glutes"],"machine",[],["quads-outer","quads-inner"]],
 ["leg-press","Leg press","quadriceps",["glutes","adductors"],"machine",[],["quads-outer","quads-inner"]],
 ["hack-squat","Hack squat","quadriceps",["glutes","adductors"],"machine",[],["quads-outer","quads-inner"]],
 ["leg-extension","Leg extension","quadriceps",[],"machine",[],["quads-rectus"]],
 ["single-leg-extension","Single-leg extension","quadriceps",[],"machine",["Single-leg machine leg extension"],["quads-rectus"]],
 ["leg-curl","Lying leg curl","hamstrings",["calves"],"machine",[]],
 ["seated-leg-curl","Seated leg curl","hamstrings",["calves"],"machine",[]],
 ["ball-leg-curl","Stability ball leg curl","hamstrings",[],"bodyweight",[]],
 ["calf-raise","Standing calf raise","calves",[],"machine",["Standing machine calf raise"],["calves-gastroc-lateral","calves-gastroc-medial"]],
 ["leg-press-calf-raise","Leg press calf raise","calves",[],"machine",[],["calves-gastroc-lateral","calves-gastroc-medial"]],
 ["smith-calf-raise","Smith machine calf raise","calves",[],"machine",[],["calves-gastroc-lateral","calves-gastroc-medial"]],
 ["knee-raise","Hanging knee raise","core",["forearms"],"bodyweight",["Captain's chair knee raise"],["abs-lower"]],
 ["reverse-crunch","Reverse crunch","core",[],"bodyweight",[],["abs-lower"]],
 ["hammer-curl","Hammer curl","biceps",["forearms"],"dumbbell",[]],
 ["rope-hammer-curl","Rope cable hammer curl","biceps",["forearms"],"cable",[]],
 ["cross-body-curl","Cross-body curl","biceps",["forearms"],"dumbbell",[]],
 ["pull-up","Pull-ups","back",["biceps"],"bodyweight",["Pull-up"],["lats"]],
 ["chin-up","Chin-ups","back",["biceps"],"bodyweight",[],["lats"]],
 // Assisted equipment logs the counterweight: less weight means a stronger lift.
 ["assisted-pull-up","Assisted pull-up machine","back",["biceps"],"assisted",["Assisted pull-up","Assisted pull-ups","Assisted chin-up"],["lats"]],
 ["band-assisted-pull-up","Band-assisted pull-up","back",["biceps"],"bodyweight",[],["lats"]],
 ["incline-curl","Incline dumbbell curl","biceps",[],"dumbbell",[],["biceps-long"]],
 ["bayesian-curl","Bayesian cable curl","biceps",[],"cable",["Bayesian cable biceps curl"],["biceps-long"]],
 ["preacher-curl","Preacher curl","biceps",[],"barbell",[],["biceps-short"]],
 ["chest-supported-row","Chest-supported dumbbell row","back",["biceps","shoulders"],"dumbbell",["Chest-supported row"],["lats","traps-mid"]],
 ["single-arm-dumbbell-row","Single-arm dumbbell row","back",["biceps","shoulders"],"dumbbell",[],["lats"]],
 ["face-pull","Face pull","shoulders",["back"],"cable",[],["deltoid-rear"]],
 ["band-pull-apart","Band pull-apart","shoulders",["back"],"bodyweight",[],["deltoid-rear"]],
 ["chest-fly","Cable chest fly","chest",["shoulders"],"cable",[],["chest-lower"]],
 ["pec-deck","Pec deck","chest",["shoulders"],"machine",[],["chest-lower"]],
 ["dumbbell-fly","Dumbbell chest fly","chest",[],"dumbbell",["Dumbbell fly"],["chest-lower"]],
 ["overhead-triceps","Overhead triceps extension","triceps",[],"dumbbell",[],["triceps-long"]],
 ["cable-overhead-extension","Cable overhead extension","triceps",[],"cable",[],["triceps-long"]],
 ["rdl","Romanian deadlift","hamstrings",["glutes","back","adductors","forearms"],"barbell",[]],
 ["dumbbell-rdl","Dumbbell Romanian deadlift","hamstrings",["glutes","back"],"dumbbell",["Dumbbell RDL"]],
 ["split-squat","Bulgarian split squat","quadriceps",["glutes","adductors"],"dumbbell",[],["quads-outer","quads-inner"]],
 ["split-squat-regular","Split squat","quadriceps",["glutes"],"dumbbell",[],["quads-outer","quads-inner"]],
 ["hip-thrust","Hip thrust","glutes",["hamstrings","adductors"],"barbell",[],["gluteus-maximus"]],
 ["machine-hip-thrust","Machine hip thrust","glutes",["hamstrings"],"machine",[],["gluteus-maximus"]],
 ["seated-calf","Seated calf raise","calves",[],"machine",["Seated machine calf raise"],["calves-soleus"]],
 ["cable-crunch","Cable crunch","core",[],"cable",["Kneeling cable crunch"],["abs-upper"]],
 ["decline-bench-press","Decline barbell bench press","chest",["triceps","shoulders"],"barbell",[]],
 ["decline-dumbbell-press","Decline dumbbell press","chest",["triceps","shoulders"],"dumbbell",[]],
 ["close-grip-bench","Close-grip bench press","triceps",["chest","shoulders"],"barbell",[]],
 ["floor-press","Barbell floor press","chest",["triceps"],"barbell",[]],
 ["smith-bench","Smith machine bench press","chest",["triceps","shoulders"],"machine",[]],
 ["push-up","Push-up","chest",["triceps","shoulders"],"bodyweight",["Pushups"]],
 ["diamond-push-up","Diamond push-up","triceps",["chest","shoulders"],"bodyweight",[]],
 ["weighted-push-up","Weighted push-up","chest",["triceps","shoulders"],"bodyweight",[]],
 ["ring-push-up","Ring push-up","chest",["triceps","shoulders"],"bodyweight",[]],
 ["chest-dip","Chest dip","chest",["triceps","shoulders"],"bodyweight",[]],
 ["incline-push-up","Incline push-up","chest",["triceps","shoulders"],"bodyweight",[],["chest-lower"]],
 ["cable-low-to-high-fly","Low-to-high cable fly","chest",[],"cable",[]],
 ["cable-high-to-low-fly","High-to-low cable fly","chest",[],"cable",[]],
 ["single-arm-cable-fly","Single-arm cable fly","chest",[],"cable",[]],
 ["landmine-press","Landmine chest press","chest",["shoulders","triceps"],"barbell",[]],
 ["pullover-machine","Machine pullover","back",["chest"],"machine",[]],
 ["dumbbell-pullover","Dumbbell pullover","back",["chest"],"dumbbell",[]],
 ["wide-grip-pullup","Wide-grip pull-up","back",["biceps"],"bodyweight",[]],
 ["neutral-pullup","Neutral-grip pull-up","back",["biceps"],"bodyweight",[]],
 ["wide-grip-pulldown","Wide-grip lat pulldown","back",["biceps"],"cable",[]],
 ["reverse-grip-pulldown","Reverse-grip lat pulldown","back",["biceps"],"cable",[]],
 ["single-arm-cable-row","Single-arm cable row","back",["biceps"],"cable",[]],
 ["wide-cable-row","Wide-grip seated cable row","back",["biceps"],"cable",[]],
 ["underhand-row","Underhand barbell row","back",["biceps"],"barbell",[]],
 ["pendlay-row","Pendlay row","back",["biceps"],"barbell",[]],
 ["yates-row","Yates row","back",["biceps"],"barbell",[]],
 ["seal-row","Seal row","back",["biceps"],"barbell",[]],
 ["landmine-row","Landmine row","back",["biceps"],"barbell",[]],
 ["meadows-row","Meadows row","back",["biceps"],"barbell",[]],
 ["inverted-row","Inverted row","back",["biceps"],"bodyweight",[]],
 ["rack-pull","Rack pull","back",["glutes","hamstrings"],"barbell",[]],
 ["deadlift","Conventional deadlift","hamstrings",["glutes","back"],"barbell",[]],
 ["sumo-deadlift","Sumo deadlift","glutes",["quadriceps","hamstrings"],"barbell",[]],
 ["snatch-grip-deadlift","Snatch-grip deadlift","back",["hamstrings","glutes"],"barbell",[]],
 ["shrug","Barbell shrug","back",["forearms"],"barbell",[]],
 ["dumbbell-shrug","Dumbbell shrug","back",["forearms"],"dumbbell",[]],
 ["cable-shrug","Cable shrug","back",["forearms"],"cable",[]],
 ["reverse-grip-row","Reverse-grip cable row","back",["biceps"],"cable",[]],
 ["prone-y-raise","Prone Y raise","back",["shoulders"],"dumbbell",["Y-raise","Y-raises","Y raise","Y raises"],["traps-lower"]],
 ["front-raise","Dumbbell front raise","shoulders",[],"dumbbell",[]],
 ["cable-front-raise","Cable front raise","shoulders",[],"cable",[]],
 ["plate-front-raise","Plate front raise","shoulders",[],"plate",[]],
 ["arnold-press","Arnold press","shoulders",["triceps"],"dumbbell",[]],
 ["z-press","Z press","shoulders",["triceps","core"],"barbell",[]],
 ["push-press","Push press","shoulders",["triceps","quadriceps"],"barbell",[]],
 ["behind-neck-press","Behind-the-neck press","shoulders",["triceps"],"barbell",[]],
 ["cable-rear-delt-fly","Cable rear delt fly","shoulders",["back"],"cable",[]],
 ["dumbbell-rear-delt-row","Dumbbell rear delt row","shoulders",["back","biceps"],"dumbbell",[]],
 ["upright-row","Upright row","shoulders",["biceps"],"barbell",[]],
 ["lean-away-lateral-raise","Lean-away cable lateral raise","shoulders",[],"cable",[]],
 ["lu-raise","Lu raise","shoulders",[],"dumbbell",[]],
 ["spider-curl","Spider curl","biceps",[],"dumbbell",[]],
 ["zottman-curl","Zottman curl","biceps",["forearms"],"dumbbell",[]],
 ["reverse-curl","Reverse curl","forearms",["biceps"],"barbell",["Reverse-grip EZ-bar curl","Reverse EZ-bar curl","Reverse-grip curl"],["forearm-extensors"]],
 ["concentration-curl","Concentration curl","biceps",[],"dumbbell",[]],
 ["drag-curl","Drag curl","biceps",[],"barbell",[]],
 ["machine-preacher-curl","Machine preacher curl","biceps",[],"machine",[]],
 ["wrist-curl","Wrist curl","forearms",[],"barbell",["Wrist curl (palms up)","Palms-up wrist curl"],["forearm-flexors"]],
 ["reverse-wrist-curl","Reverse wrist curl","forearms",[],"barbell",["Wrist curl (palms down)","Wrist extension"],["forearm-extensors"]],
 ["wrist-roller","Wrist roller","forearms",[],"other",[]],
 ["farmer-carry","Farmer's carry","forearms",["back","core","glutes"],"dumbbell",["Farmers carry","Farmer's walk","Farmers walk"],["forearm-flexors"]],
 ["dead-hang","Dead hang","forearms",["back"],"bodyweight",[]],
 ["triceps-dip","Triceps dip","triceps",["chest","shoulders"],"bodyweight",[]],
 ["bench-dip","Bench dip","triceps",["chest","shoulders"],"bodyweight",[]],
 ["skullcrusher","Lying EZ-bar triceps extension","triceps",[],"barbell",[]],
 ["incline-skullcrusher","Incline dumbbell triceps extension","triceps",[],"dumbbell",[]],
 ["cable-kickback","Cable triceps kickback","triceps",[],"cable",[]],
 ["dumbbell-kickback","Dumbbell triceps kickback","triceps",[],"dumbbell",[]],
 ["reverse-grip-pushdown","Reverse-grip triceps pushdown","triceps",[],"cable",[]],
 ["single-arm-pushdown","Single-arm cable pushdown","triceps",[],"cable",[]],
 ["jm-press","JM press","triceps",["chest"],"barbell",[]],
 ["overhead-rope-extension","Rope overhead triceps extension","triceps",[],"cable",[]],
 ["front-squat","Front squat","quadriceps",["glutes","core"],"barbell",[]],
 ["zercher-squat","Zercher squat","quadriceps",["glutes","core"],"barbell",[]],
 ["safety-bar-squat","Safety bar squat","quadriceps",["glutes"],"barbell",[]],
 ["box-squat","Box squat","quadriceps",["glutes"],"barbell",[]],
 ["pause-squat","Pause squat","quadriceps",["glutes"],"barbell",[]],
 ["sissy-squat","Sissy squat","quadriceps",[],"bodyweight",[]],
 ["pendulum-squat","Pendulum squat","quadriceps",["glutes"],"machine",[]],
 ["belt-squat","Belt squat","quadriceps",["glutes"],"machine",[]],
 ["single-leg-press","Single-leg press","quadriceps",["glutes"],"machine",[]],
 ["reverse-lunge","Reverse lunge","quadriceps",["glutes"],"dumbbell",[]],
 ["walking-lunge","Walking lunge","quadriceps",["glutes"],"dumbbell",[]],
 ["forward-lunge","Forward lunge","quadriceps",["glutes"],"dumbbell",[]],
 ["lateral-lunge","Lateral lunge","quadriceps",["glutes"],"dumbbell",[]],
 ["step-up","Step-up","quadriceps",["glutes"],"bodyweight",[]],
 ["pistol-squat","Pistol squat","quadriceps",["glutes"],"bodyweight",[]],
 ["curtsy-lunge","Curtsy lunge","glutes",["quadriceps"],"bodyweight",[]],
 ["nordic-curl","Nordic hamstring curl","hamstrings",[],"bodyweight",[]],
 ["glute-ham-raise","Glute-ham raise","hamstrings",["glutes"],"machine",[]],
 ["good-morning","Barbell good morning","hamstrings",["glutes","back"],"barbell",[]],
 ["seated-good-morning","Seated good morning","hamstrings",["back"],"barbell",[]],
 ["single-leg-rdl","Single-leg Romanian deadlift","hamstrings",["glutes"],"dumbbell",[]],
 ["45-back-extension","45-degree back extension","back",["glutes","hamstrings"],"bodyweight",["Back extension","Back extensions","Lower back extension","Lower back extensions","Hyperextension","Hyperextensions"],["lower-back"]],
 ["reverse-hyper","Reverse hyperextension","glutes",["hamstrings","back"],"machine",[]],
 ["cable-pull-through","Cable pull-through","glutes",["hamstrings"],"cable",[]],
 ["glute-kickback","Cable glute kickback","glutes",[],"cable",[]],
 ["machine-glute-kickback","Glute kickback machine","glutes",[],"machine",[]],
 ["hip-abduction","Hip abduction machine","glutes",[],"machine",[]],
 ["hip-adduction","Hip adduction machine","adductors",[],"machine",[]],
 ["copenhagen-plank","Copenhagen plank","core",["adductors"],"bodyweight",[]],
 ["frog-pump","Frog pump","glutes",[],"bodyweight",[]],
 ["glute-bridge","Glute bridge","glutes",["hamstrings"],"bodyweight",[]],
 ["single-leg-glute-bridge","Single-leg glute bridge","glutes",["hamstrings"],"bodyweight",[]],
 ["donkey-kick","Donkey kick","glutes",[],"bodyweight",[]],
 ["fire-hydrant","Fire hydrant","glutes",[],"bodyweight",[]],
 ["donkey-calf-raise","Donkey calf raise","calves",[],"machine",[]],
 ["single-leg-calf-raise","Single-leg calf raise","calves",[],"bodyweight",[]],
 ["tibialis-raise","Tibialis raise","calves",[],"bodyweight",[]],
 ["toe-press","Toe press","calves",[],"machine",[]],
 ["crunch","Crunch","core",[],"bodyweight",[]],
 ["sit-up","Sit-up","core",[],"bodyweight",[]],
 ["decline-sit-up","Decline sit-up","core",[],"bodyweight",[]],
 ["ab-wheel","Ab wheel rollout","core",["shoulders"],"other",[]],
 ["plank","Plank","core",[],"bodyweight",[]],
 ["side-plank","Side plank","core",[],"bodyweight",[]],
 ["russian-twist","Russian twist","core",[],"bodyweight",[]],
 ["woodchop","Cable woodchop","core",["shoulders"],"cable",[]],
 ["pallof-press","Pallof press","core",[],"cable",[]],
 ["dead-bug","Dead bug","core",[],"bodyweight",[]],
 ["bird-dog","Bird dog","core",["back"],"bodyweight",[]],
 ["hollow-hold","Hollow body hold","core",[],"bodyweight",[]],
 ["toes-to-bar","Toes-to-bar","core",["back"],"bodyweight",[]],
 ["hanging-leg-raise","Hanging leg raise","core",[],"bodyweight",[]],
 ["captains-chair","Captain's chair leg raise","core",[],"machine",[]],
 ["ab-crunch-machine","Ab crunch machine","core",[],"machine",[]],
 ["banded-squat","Banded squat","quadriceps",["glutes"],"band",[]],
 ["band-row","Resistance band row","back",["biceps"],"band",[]],
 ["band-chest-press","Resistance band chest press","chest",["triceps"],"band",[]],
 ["band-lateral-raise","Resistance band lateral raise","shoulders",[],"band",[]],
 ["band-curl","Resistance band biceps curl","biceps",[],"band",[]],
 ["band-pushdown","Resistance band triceps pushdown","triceps",[],"band",[]],
 ["battle-rope","Battle ropes","shoulders",["core"],"other",[]],
 ["sled-push","Sled push","quadriceps",["glutes","calves"],"other",[]],
 ["sled-pull","Sled pull","back",["biceps","hamstrings"],"other",[]],
 ["kettlebell-swing","Kettlebell swing","glutes",["hamstrings","core"],"kettlebell",[]],
 ["kettlebell-goblet-squat","Kettlebell goblet squat","quadriceps",["glutes"],"kettlebell",[]],
 ["kettlebell-clean","Kettlebell clean","shoulders",["glutes","hamstrings"],"kettlebell",[]],
 ["kettlebell-snatch","Kettlebell snatch","shoulders",["glutes","hamstrings"],"kettlebell",[]]
];
// Typed apostrophes should match the catalog's plain ones.
const normalize=name=>String(name||"").trim().toLowerCase().replace(/[‘’]/g,"'").replace(/(\d)\s*-?\s*(?:°|º|degrees?\b|deg\b)/g,"$1-degree").replace(/\s+/g," ");
// Head emphasis. The optional seventh field of an entry lists the heads of its primary muscle that
// the exercise emphasises (for example the long head of the triceps for overhead work). Entries
// without one fall back to these naming rules, and to "the whole muscle" when none applies.
// It is an emphasis, never an exclusive target: the rest of the muscle still works.
const FOCUS_RULES={
 chest:[[/incline|low-to-high/,["chest-upper"]],[/decline|high-to-low|dip/,["chest-lower"]]],
 shoulders:[[/lateral raise|upright row/,["deltoid-side"]],[/rear|reverse fly|reverse pec|face pull|pull-apart/,["deltoid-rear"]],[/front raise|press|arnold/,["deltoid-front"]]],
 biceps:[[/preacher|spider|concentration/,["biceps-short"]],[/incline|bayesian|drag/,["biceps-long"]]],
 triceps:[[/overhead|skull|french|lying/,["triceps-long"]],[/pushdown|kickback/,["triceps-lateral","triceps-medial"]]],
 back:[[/pulldown|pull-up|pullup|chin-up|pullover|straight-arm/,["lats"]],[/shrug/,["traps-upper"]],[/row/,["lats","traps-mid"]],[/deadlift|rack pull|good morning|extension/,["lower-back"]]],
 quadriceps:[[/extension/,["quads-rectus"]],[/squat|press|lunge|step/,["quads-outer","quads-inner"]]],
 calves:[[/seated/,["calves-soleus"]],[/raise/,["calves-gastroc-lateral","calves-gastroc-medial"]]],
 core:[[/knee raise|leg raise|reverse crunch/,["abs-lower"]],[/twist|woodchop|side|pallof|oblique/,["obliques"]],[/crunch|sit-up/,["abs-upper"]]],
 glutes:[[/abduction|clam|side/,["gluteus-medius"]],[/thrust|bridge|kickback/,["gluteus-maximus"]]],
 forearms:[[/reverse|extension/,["forearm-extensors"]],[/wrist curl|carry|grip|hang/,["forearm-flexors"]]]
};
const focusFor=(name,primaryMuscle,explicit)=>explicit?.length?explicit:(FOCUS_RULES[primaryMuscle]||[]).find(([pattern])=>pattern.test(name.toLowerCase()))?.[1]||[];
// Level (1 beginner, 2 intermediate, 3 expert) and kind (s strength, p powerlifting, o olympic lifting,
// m strongman, y plyometrics, c cardio, t stretching) come from the exercise library; curated entries
// take them from their photo's exercise when it is the same movement.
const KINDS={s:"strength",p:"powerlifting",o:"olympic",m:"strongman",y:"plyometrics",c:"cardio",t:"stretching"};
// A curated exercise is compound when its photo's library exercise is the same movement and compound,
// or when it trains two or more other muscles, or is a pull that also works the biceps.
const libraryCompound=new Map(LIBRARY.map(x=>[x[8],!!x[10]]));
const curatedCompound=(c,primaryMuscle,secondaryMuscles)=>(c[2]===""&&libraryCompound.get(c[0])===true)||secondaryMuscles.length>=2||(primaryMuscle==="back"&&secondaryMuscles.includes("biceps"));
const entries=[
 ...known.map(([id,name,primaryMuscle,secondaryMuscles,equipment,aliases,focus])=>{const c=CURATED[normalize(name)]||[];return {id:"catalog:"+id,name,primaryMuscle,secondaryMuscles,equipment,aliases,focus:focusFor(name,primaryMuscle,focus),level:c[3]||2,kind:KINDS[c[4]]||"strength",compound:curatedCompound(c,primaryMuscle,secondaryMuscles),library:false};}),
 // Library exercises (from free-exercise-db) keep their own IDs, apart from the curated ones.
 ...LIBRARY.map(([id,name,primaryMuscle,secondaryMuscles,equipment,focus,level,kind,,,compound])=>({id:"catalog:lib-"+id,name,primaryMuscle,secondaryMuscles,equipment,aliases:[],focus:focusFor(name,primaryMuscle,focus),level,kind:KINDS[kind]||"strength",compound:!!compound,library:true}))
];
const lookup=new Map();
for(const value of entries)if(!lookup.has(normalize(value.name)))lookup.set(normalize(value.name),value);
for(const value of entries)for(const alias of value.aliases){const k=normalize(alias);if(!lookup.has(k))lookup.set(k,value);}
export const EQUIPMENT_TYPES=[...new Set([...entries.map(entry=>entry.equipment),"other"])].sort();
// Curated exercises first, then the library. curatedOnly leaves the library out.
export function getExerciseCatalog({curatedOnly=false}={}){
 return entries.filter(e=>!curatedOnly||!e.library).map(e=>({exerciseId:e.id,name:e.name,primaryMuscle:e.primaryMuscle,secondaryMuscles:[...e.secondaryMuscles],equipment:e.equipment,focus:[...e.focus],level:e.level,kind:e.kind,compound:!!e.compound,library:e.library}));
}
// The built-in values for a name, ignoring anything the user changed. Null for unknown names.
export function builtInExerciseMetadata(name){
 const item=lookup.get(normalize(name));
 return item?{exerciseId:item.id,name:item.name,primaryMuscle:item.primaryMuscle,secondaryMuscles:[...item.secondaryMuscles],equipment:item.equipment,focus:[...item.focus],level:item.level,kind:item.kind,library:item.library}:null;
}
// The user's own muscle settings for an exercise, by name: main muscle, the muscles that also work,
// which heads of the main muscle it emphasises, and equipment. They apply to the user's own
// exercises and also override the built-in values, because the user's choice is the one to count.
// An edit of a built-in exercise is stored under its built-in name so it covers every alias.
const MUSCLE_GROUPS=["chest","back","shoulders","biceps","triceps","forearms","quadriceps","hamstrings","glutes","calves","core","adductors"];
const HEAD_PATTERN=/^[a-z][a-z-]{1,40}$/;
const userLinks=new Map();
export function normalizeMuscleLink(raw){
 if(!raw||typeof raw!=="object"||!MUSCLE_GROUPS.includes(raw.primaryMuscle))return null;
 const link={primaryMuscle:raw.primaryMuscle};
 const secondary=[...new Set((Array.isArray(raw.secondaryMuscles)?raw.secondaryMuscles:[]).filter(m=>MUSCLE_GROUPS.includes(m)&&m!==raw.primaryMuscle))].slice(0,6);
 if(secondary.length)link.secondaryMuscles=secondary;
 const focus=[...new Set((Array.isArray(raw.focus)?raw.focus:[]).filter(h=>typeof h==="string"&&HEAD_PATTERN.test(h)))].slice(0,6);
 if(Array.isArray(raw.focus))link.focus=focus;
 if(typeof raw.equipment==="string"&&EQUIPMENT_TYPES.includes(raw.equipment))link.equipment=raw.equipment;
 return link;
}
export function muscleLinkName(name){
 const item=lookup.get(normalize(name));
 return item?item.name:String(name||"").trim();
}
export function setUserExerciseMuscles(entries=[]){
 userLinks.clear();
 for(const [name,raw] of entries){
  const key=normalize(name),link=normalizeMuscleLink(raw);
  if(key&&link)userLinks.set(key,link);
 }
}
export function resolveExerciseMetadata(name){
 const key=normalize(name),item=lookup.get(key);
 let link=userLinks.get(key)||(item?userLinks.get(normalize(item.name)):null);
 // A link saved before built-in exercises could be edited names only muscles. When it agrees with the
 // built-in main muscle it adds nothing, and applying it would drop the built-in helpers and emphasis.
 if(item&&link&&!("focus" in link)&&!("equipment" in link)&&link.primaryMuscle===item.primaryMuscle)link=null;
 if(item&&!link)return {exerciseId:item.id,primaryMuscle:item.primaryMuscle,secondaryMuscles:[...item.secondaryMuscles],equipment:item.equipment,focus:[...item.focus]};
 if(!link)return null;
 // A link from an older version names only muscles; it keeps the built-in emphasis when the main muscle is unchanged.
 const focus=link.focus??(item&&item.primaryMuscle===link.primaryMuscle?item.focus:[]);
 const result={exerciseId:item?item.id:null,primaryMuscle:link.primaryMuscle,secondaryMuscles:[...(link.secondaryMuscles||[])],equipment:link.equipment||item?.equipment||"other",focus:[...focus]};
 if(item)result.edited=true;else result.linked=true;
 return result;
}
export function resolveExerciseIdentity(name,existingId){
 // Explicit custom IDs remain stable, even when the user renames an exercise.
 if(existingId&&!String(existingId).startsWith("catalog:"))return existingId;
 // Catalog IDs are re-derived from a known name, so older records that stored a
 // shared ID (e.g. dumbbell bench under catalog:bench-press) resolve correctly.
 return resolveExerciseMetadata(name)?.exerciseId||existingId||null;
}
export function validateExerciseMetadata(value){
 if(!value||typeof value!=="object")return null;
 const muscles=["chest","back","shoulders","biceps","triceps","forearms","quadriceps","hamstrings","glutes","calves","core","adductors"];
 if(!muscles.includes(value.primaryMuscle)||!Array.isArray(value.secondaryMuscles)||value.secondaryMuscles.some(m=>!muscles.includes(m)||m===value.primaryMuscle)||new Set(value.secondaryMuscles).size!==value.secondaryMuscles.length||typeof value.equipment!=="string")throw Error("Invalid exercise metadata");
 return value;
}
