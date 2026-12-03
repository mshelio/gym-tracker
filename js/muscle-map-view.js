import { MUSCLE_REGIONS, MUSCLE_HEADS } from "./muscle-map-data.js";
import { ANATOMY_PATHS, ANATOMY_VIEWBOX, ANATOMY_OUTLINE } from "./anatomy-paths.js";
import { t, lang, listComma } from "./i18n.js";

// Body artwork is adapted from lilbuda/muscle-graph under MIT (see js/anatomy-paths.js).
// Every drawn region is one muscle head. The analytics still count work per muscle group,
// so a head maps to its group here; nothing is inferred for unknown exercises.
const sides=["front","back"];
const HEAD_GROUP=Object.fromEntries(Object.entries(MUSCLE_HEADS).flatMap(([group,heads])=>heads.map(head=>[head,group])));
// Names are looked up when drawn, so they follow the interface language.
const HEAD_NAMES={
 "chest-upper":()=>t("Upper chest"),"chest-lower":()=>t("Mid and lower chest"),"traps-upper":()=>t("Upper traps"),"traps-mid":()=>t("Middle traps"),"traps-lower":()=>t("Lower traps"),
 lats:()=>t("Lats"),"lower-back":()=>t("Lower back"),"deltoid-front":()=>t("Front delts"),"deltoid-side":()=>t("Side delts"),"deltoid-rear":()=>t("Rear delts"),
 "biceps-long":()=>t("Long head"),"biceps-short":()=>t("Short head"),"triceps-long":()=>t("Long head"),"triceps-lateral":()=>t("Lateral head"),"triceps-medial":()=>t("Medial head"),
 "forearm-flexors":()=>t("Flexors"),"forearm-extensors":()=>t("Extensors"),"abs-upper":()=>t("Upper abs"),"abs-lower":()=>t("Lower abs"),obliques:()=>t("Obliques"),
 "quads-rectus":()=>t("Rectus femoris"),"quads-outer":()=>t("Outer quad"),"quads-inner":()=>t("Inner quad"),"hamstrings-lateral":()=>t("Outer hamstring"),"hamstrings-medial":()=>t("Inner hamstring"),
 "gluteus-maximus":()=>t("Glute max"),"gluteus-medius":()=>t("Glute med"),"calves-gastroc-lateral":()=>t("Outer calf"),"calves-gastroc-medial":()=>t("Inner calf"),"calves-soleus":()=>t("Soleus"),adductors:()=>t("Inner thigh")
};
export const headLabel=head=>Object.hasOwn(HEAD_NAMES,head)?HEAD_NAMES[head]():head;
const MUSCLE_NAMES={
 chest:()=>t("Chest"),back:()=>t("Back"),shoulders:()=>t("Shoulders"),biceps:()=>t("Biceps"),triceps:()=>t("Triceps"),forearms:()=>t("Forearms"),
 quadriceps:()=>t("Quadriceps"),hamstrings:()=>t("Hamstrings"),glutes:()=>t("Glutes"),calves:()=>t("Calves"),core:()=>t("Core / abdominals"),adductors:()=>t("Adductors")
};
// "a and b and c", one pair at a time, so each language can phrase the join.
const joinAnd=list=>list.reduce((first,second)=>t("{first} and {second}",{first,second}));
const regionId=(side,p)=>{
 // Keep selectors used by existing smoke tests stable.
 if(side==="front"&&p.id==="chest-upper-left")return "front-chest-left";
 if(side==="back"&&p.id==="gluteus-maximus-left")return "back-glutes-left";
 if(side==="back"&&p.id==="triceps-long-left")return "back-triceps-left";
 return side+"-"+p.id;
};
// Region names come from the generated anatomy file in English ("Upper chest, left"). Other
// languages rebuild them from the translated head and group names.
const SPLIT_HEADS=/^(biceps|triceps)-/;
const regionName=p=>{
 if(lang()==="en")return p.name;
 const head=headLabel(p.head),group=HEAD_GROUP[p.head];
 const muscle=group&&SPLIT_HEADS.test(p.head)?t("{muscle} ({head})",{muscle:humanize(group),head}):head;
 const side=/, left$/.test(p.name)?"left":/, right$/.test(p.name)?"right":"";
 return side==="left"?t("{muscle}, left",{muscle}):side==="right"?t("{muscle}, right",{muscle}):muscle;
};
const humanize = name => Object.hasOwn(MUSCLE_NAMES,name)?MUSCLE_NAMES[name]():name[0].toUpperCase()+name.slice(1);
const escapeText = value => String(value).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
const clamp=n=>Math.max(0,Math.min(1,Number(n)||0));

// One muscle drawn as a single shape can hold two or three heads. The first is drawn whole and
// takes the pointer; the others are clipped overlays on top of it, so the whole muscle stays
// one easy target while each head can carry its own colour.
function drawSide(side,prefix,draw){
 const clips=[];
 const shapes=ANATOMY_PATHS[side].map((p,i)=>{
  if(!p.clip)return draw(p,regionId(side,p),"",false);
  const first=ANATOMY_PATHS[side].findIndex(x=>x.clip&&x.path===p.path)===i;
  if(first)return draw(p,regionId(side,p),"",false);
  const clipId=prefix+"-"+side+"-clip-"+i;
  clips.push(`<clipPath id="${clipId}"><path d="${p.clip}"/></clipPath>`);
  return draw(p,regionId(side,p),` clip-path="url(#${clipId})"`,true);
 }).join("");
 return `${clips.length?`<defs>${clips.join("")}</defs>`:""}<path class="muscle-map__outline" d="${ANATOMY_OUTLINE[side]}" aria-hidden="true"/>${shapes}`;
}

export function renderMuscleMap(data,{selected="chest",contributors=[]}={}){
 if(!data||!Array.isArray(data.muscles))throw Error("Muscle-map data required");
 const chosen=data.muscles.find(m=>m.id===selected)||data.muscles[0];
 const byMuscle=new Map(data.muscles.map(m=>[m.id,m]));
 const renderSide=side=>{
  const reachable=new Set();
  const regions=drawSide(side,"map",(p,id,clip,overlay)=>{
   const muscle=HEAD_GROUP[p.head],m=byMuscle.get(muscle);
   if(!m)return `<path id="${id}" d="${p.path}" class="muscle-map__anatomy-base" aria-hidden="true"/>`;
   const intensity=clamp(data.heads?.[p.head]??m.intensity),active=m.id===chosen?.id;
   if(overlay)return `<path id="${id}" d="${p.path}"${clip} class="muscle-map__region muscle-map__head${active?" is-selected":""}" data-head="${p.head}" aria-hidden="true" style="--muscle-intensity:${intensity}"/>`;
   // One tab stop per muscle per view; the rest stay clickable and focusable by script.
   const stop=reachable.has(muscle)?-1:0;reachable.add(muscle);
   return `<path id="${id}" d="${p.path}" class="muscle-map__region${active?" is-selected":""}" data-muscle="${m.id}" data-head="${p.head}" role="button" tabindex="${stop}" aria-label="${t("{region}, {n} primary hard sets for {muscle}",{region:escapeText(regionName(p)),n:m.primaryHardSets,muscle:escapeText(humanize(m.id))})}" aria-pressed="${active}" style="--muscle-intensity:${intensity}"><title>${escapeText(regionName(p))}</title></path>`;
  });
  return `<figure class="muscle-map__view"><svg viewBox="${ANATOMY_VIEWBOX[side]}" role="group" aria-label="${side==="front"?t("Front muscle regions; use Tab and Enter or Space to select"):t("Back muscle regions; use Tab and Enter or Space to select")}" xmlns="http://www.w3.org/2000/svg">${regions}</svg><figcaption>${side==="front"?t("Front view"):t("Back view")}</figcaption></figure>`;
 };
 const contributionRows=(Array.isArray(contributors)?contributors:[]).filter(x=>x.muscle===chosen?.id).sort((a,b)=>a.name.localeCompare(b.name)||a.kind.localeCompare(b.kind));
 const contributing=chosen?`<details class="muscle-map__contributors"><summary>${t("Contributing exercises ({n})",{n:contributionRows.length})}</summary><table><caption>${t("Exercise contributions for {muscle}; secondary credits shown separately",{muscle:escapeText(humanize(chosen.id))})}</caption><thead><tr><th scope="col">${t("Exercise")}</th><th scope="col">${t("Credit")}</th><th scope="col">${t("Hard sets")}</th><th scope="col">${t("Volume ({unit})",{unit:escapeText(data.unit||"kg")})}</th></tr></thead><tbody>${contributionRows.map(x=>`<tr><th scope="row">${escapeText(x.name)}</th><td>${x.kind==="secondary"?t("Secondary (0.5)"):t("Primary")}</td><td>${x.hardSets}</td><td>${x.volume}</td></tr>`).join("")||`<tr><td colspan="4">${t("No classified exercise contributions in the selected range.")}</td></tr>`}</tbody></table></details>`:"";
 const headRows=chosen&&data.heads?(MUSCLE_HEADS[chosen.id]||[]).map(head=>`<li><span>${escapeText(headLabel(head))}</span><span class="muscle-map__meter" aria-hidden="true"><span style="width:${Math.round(clamp(data.heads[head])*100)}%"></span></span><b>${Math.round(clamp(data.heads[head])*100)}%</b></li>`).join(""):"";
 const details=chosen?`<section class="muscle-map__details" aria-live="polite"><h4>${escapeText(humanize(chosen.id))}</h4><dl><div><dt>${t("Primary hard sets")}</dt><dd>${chosen.primaryHardSets}</dd></div><div><dt>${t("Secondary credited sets")}</dt><dd>${chosen.secondaryHardSets}</dd></div><div><dt>${t("Primary volume")}</dt><dd>${chosen.primaryVolume} ${escapeText(data.unit||"kg")}</dd></div><div><dt>${t("Secondary credited volume")}</dt><dd>${chosen.secondaryVolume} ${escapeText(data.unit||"kg")}</dd></div></dl>${headRows?`<p class="muscle-map__heads-title">${t("Emphasis by head, relative to your most trained muscle")}</p><ul class="muscle-map__heads">${headRows}</ul>`:""}</section>`:"";
 const rows=data.muscles.map(m=>`<tr><th scope="row"><button type="button" data-muscle="${m.id}" aria-pressed="${m.id===chosen?.id}">${escapeText(humanize(m.id))}</button></th><td>${m.primaryHardSets}</td><td>${m.secondaryHardSets}</td><td>${m.primaryVolume}</td></tr>`).join("");
 return `<section class="muscle-map" aria-label="${t("Muscle activity map")}"><p class="muscle-map__notice">${data.metric==="volume"?t("Schematic training workload only, not muscle growth or recovery. Colors show relative primary volume in this date range; secondary contributions are shown separately."):t("Schematic training workload only, not muscle growth or recovery. Colors show relative primary hard sets in this date range; secondary contributions are shown separately.")}</p><p class="muscle-map__instructions">${t("Select a muscle using the diagram or the accessible muscle table below. Small regions can be selected by name in the table.")}</p><div class="muscle-map__diagrams">${sides.map(renderSide).join("")}</div><div class="muscle-map__legend"><span>${t("No recorded primary activity")}</span><div aria-hidden="true" class="muscle-map__scale"></div><span>${t("Highest relative activity ({max})",{max:data.scaleMax})}</span></div>${details}${contributing}<details class="muscle-map__table"><summary>${t("View exact muscle values")}</summary><table><thead><tr><th>${t("Muscle")}</th><th>${t("Primary sets")}</th><th>${t("Secondary sets")}</th><th>${t("Primary volume")}</th></tr></thead><tbody>${rows}</tbody></table><p>${t("Unknown exercises: {n} hard sets, {volume} {unit} volume.",{n:data.unknown?.hardSets||0,volume:data.unknown?.volume||0,unit:escapeText(data.unit||"kg")})}</p></details></section>`;
}
// Bind to a stable container after rendering. Returns an unsubscribe function.
// onSelect updates external selection state and re-renders; no persistence writes.
export function bindMuscleMap(container,onSelect){
 if(!container||typeof onSelect!=="function")throw Error("Muscle map container and handler required");
 const select=event=>{
  const target=event.target?.closest?.("[data-muscle]");
  if(!target||!container.contains(target))return;
  if(event.type==="keydown"&&!["Enter"," "].includes(event.key))return;
  if(event.type==="keydown")event.preventDefault();
  onSelect(target.dataset.muscle);
 };
 container.addEventListener("click",select);
 container.addEventListener("keydown",select);
 return ()=>{container.removeEventListener("click",select);container.removeEventListener("keydown",select);};
}

// A static front-and-back figure. kindOf(head) returns "primary", "secondary" or anything else for inactive.
// It may also return {kind:"recovering" or "heat",level,target}: level (0 to 1) sets how strong the
// colour is, and target outlines the head as part of the workout being previewed.
// It is one image to assistive tech, described by label, and has no tab stops.
export function renderMuscleFigure(kindOf,{label="",prefix="figure"}={}){
 const diagrams=sides.map(side=>{
  const regions=drawSide(side,prefix,(p,id,clip)=>{
   const group=HEAD_GROUP[p.head];
   if(!group)return `<path d="${p.path}" class="muscle-map__anatomy-base"/>`;
   const result=kindOf(p.head,group),kind=typeof result==="object"&&result?result.kind:result;
   const name=["primary","secondary","recovering","heat"].includes(kind)?kind:"inactive";
   const target=typeof result==="object"&&result?.target?" is-target":"";
   const level=name==="recovering"||name==="heat"?` style="--level:${clamp(result.level)}"`:"";
   return `<path id="${prefix}-${id}" d="${p.path}"${clip} class="muscle-map__activation muscle-map__activation--${name}${target}"${level}/>`;
  });
  return `<svg viewBox="${ANATOMY_VIEWBOX[side]}" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">${regions}</svg>`;
 }).join("");
 return `<div class="muscle-map__exercise-figures" role="img" aria-label="${escapeText(label)}">${diagrams}</div>`;
}

// Training-plan anatomical preview. Illustrative only: it does not invent hard sets
// or infer exercise identity and never replaces the saved-session analytics.
export function renderExerciseMusclePreview(metadata) {
 if(!metadata||!metadata.primaryMuscle||!Object.hasOwn(MUSCLE_REGIONS,metadata.primaryMuscle))return `<p class="muted">${t("Muscle classification unavailable for this exercise.")}</p>`;
 const secondary=new Set((metadata.secondaryMuscles||[]).filter(m=>Object.hasOwn(MUSCLE_REGIONS,m)&&m!==metadata.primaryMuscle));
 const focus=new Set((metadata.focus||[]).filter(head=>HEAD_GROUP[head]===metadata.primaryMuscle));
 const primaryName=humanize(metadata.primaryMuscle),secondaryNames=[...secondary].map(humanize).join(listComma());
 const emphasis=focus.size?joinAnd([...focus].map(headLabel)).toLowerCase():"";
 // With an emphasis, the named heads are drawn as primary and the rest of that muscle as secondary.
 const kindOf=(head,group)=>group===metadata.primaryMuscle?(!focus.size||focus.has(head)?"primary":"secondary"):secondary.has(group)?"secondary":"inactive";
 const label=emphasis?(secondaryNames?t("Front and back: primary {primary}, emphasis on {emphasis}; secondary {secondary}",{primary:primaryName,emphasis,secondary:secondaryNames}):t("Front and back: primary {primary}, emphasis on {emphasis}; secondary none",{primary:primaryName,emphasis})):(secondaryNames?t("Front and back: primary {primary}; secondary {secondary}",{primary:primaryName,secondary:secondaryNames}):t("Front and back: primary {primary}; secondary none",{primary:primaryName}));
 const figure=renderMuscleFigure(kindOf,{prefix:"activation",label});
 const vars={primary:escapeText(primaryName),emphasis:escapeText(emphasis),secondary:escapeText(secondaryNames)};
 const summary=emphasis?(secondaryNames?t("<strong>Primary:</strong> {primary}, with emphasis on the {emphasis}. <strong>Secondary:</strong> {secondary}.",vars):t("<strong>Primary:</strong> {primary}, with emphasis on the {emphasis}. <strong>Secondary:</strong> None recorded.",vars)):(secondaryNames?t("<strong>Primary:</strong> {primary}. <strong>Secondary:</strong> {secondary}.",vars):t("<strong>Primary:</strong> {primary}. <strong>Secondary:</strong> None recorded.",vars));
 return `<div class="muscle-map__exercise"><p>${summary}</p>${figure}<p class="muted">${t("Illustrative muscle involvement, not measured activation or recovery.")}</p></div>`;
}
