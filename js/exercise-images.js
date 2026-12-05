// Explicit name matches: substitutions must never inherit an unrelated photo.
import { esc } from "./workouts.js";
import { CURATED, LIBRARY } from "./exercise-db.js";
import { t } from "./i18n.js";
// How an exercise name reads on screen; the app sets it so link labels and photo alt text use the
// translated name. Photo lookups and video searches always use the stored English name.
let labelOf=name=>name;
export function setExerciseLabel(fn){labelOf=fn;}
// Photos come from free-exercise-db (public domain): two per exercise, the start and the end of the
// movement. Curated exercises are linked by hand in tools/exercise-photo-matches.json; a related
// movement says so in its alt text and note, and does not borrow that movement's instructions.
const key=name=>String(name||"").trim().toLowerCase().replace(/\s+/g," ");
export const exerciseImages=new Map();
for(const [name,[id,photoName,note,,,count]] of Object.entries(CURATED)){
 if(!id||!count)continue;
 exerciseImages.set(name,{id,name:photoName,count,related:!!note,note:note&&note!=="r"?note:"",relatedName:note==="r"?photoName:""});
}
for(const [,name,,,,,,,id,count] of LIBRARY)if(count&&!exerciseImages.has(key(name)))exerciseImages.set(key(name),{id,name,count,related:false,note:"",relatedName:""});
const photoSrc=(photo,n=0)=>`./assets/exercise-photos/${photo.id}/${n}.jpg`;

export function exerciseImageFor(name){return exerciseImages.get(key(name))||null;}
// The photo URLs of a set of exercises, for keeping a plan's photos on the device.
export function exercisePhotoUrls(names){
 const urls=new Set();
 for(const name of names){const photo=exerciseImageFor(name);if(photo)for(let n=0;n<photo.count;n++)urls.add(photoSrc(photo,n));}
 return [...urls];
}
// Step-by-step instructions load the first time someone opens them, from one shared file.
let steps=null;
export async function exerciseSteps(name){
 const photo=exerciseImageFor(name);
 if(!photo||photo.related)return [];
 try{steps||=fetch("./assets/exercise-photos/instructions.json").then(r=>r.ok?r.json():{});return (await steps)[photo.id]||[];}
 catch{steps=null;return [];}
}
// A photo's alt text: the translated exercise name when the interface language has one, otherwise
// the photo library's own English name. A related movement is marked as such in every language.
const photoAlt=(name,photo)=>{const label=labelOf(name),shown=label!==name?label:photo.name;return photo.related?t("{name} (related movement)",{name:esc(shown)}):esc(shown);};
export function exerciseThumbnail(name){
 const photo=exerciseImageFor(name);
 return photo?`<img class="exercise-thumbnail" src="${photoSrc(photo)}" alt="${photoAlt(name,photo)}" width="64" height="64" loading="lazy" decoding="async">`:`<span class="exercise-photo-unavailable" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6.5 6.5v11M3.5 9v6M17.5 6.5v11M20.5 9v6M6.5 12h11"/></svg></span>`;
}
export function exerciseVideoSearchUrl(name){
 const query=String(name||"").trim().replace(/\s+/g," ");
 return query?"https://www.youtube.com/results?search_query="+encodeURIComponent(query+" exercise proper form demonstration"):null;
}
export function exerciseVideoLink(name,note=true,compact=false){
 const url=exerciseVideoSearchUrl(name);
 if(url&&compact)return `<a class="link-btn exercise-video-link is-compact" href="${esc(url)}" target="_blank" rel="noopener noreferrer" aria-label="${t("Find video demonstration for {name} on YouTube (opens in a new tab)",{name:esc(labelOf(name))})}">${t("Video")}</a>`;
 return url?`<div class="exercise-video"><a class="btn exercise-video-link" href="${esc(url)}" target="_blank" rel="noopener noreferrer" aria-label="${t("Find video demonstration for {name} on YouTube (opens in a new tab)",{name:esc(labelOf(name))})}">▶ ${t("Find video demonstration")}</a>${note?`<small class="muted">${t("Opens a YouTube search in a new tab. Needs internet.")}</small>`:""}</div>`:"";
}
export function exercisePhotoDetail(name, expanded=false, note=true){
 const photo=exerciseImageFor(name);
 if(!photo)return exerciseVideoLink(name,note)+`<p class="muted">${t("No matching photo available for this exercise.")}</p>`;
 const alt=photoAlt(name,photo);
 const shots=Array.from({length:photo.count},(_,n)=>`<figure><img src="${photoSrc(photo,n)}" alt="${n?t("{name}, end of the movement",{name:alt}):t("{name}, start of the movement",{name:alt})}" width="320" height="213" loading="lazy" decoding="async"><figcaption>${n?t("End"):t("Start")}</figcaption></figure>`).join("");
 const why=photo.note?esc(t(photo.note)):photo.relatedName?t("Related movement: {name}.",{name:esc(photo.relatedName)}):"";
 return `<details class="exercise-photo-detail" ${expanded?"open":""}><summary>${t("How to do it")}</summary><div class="exercise-shots">${shots}</div>${why?`<p class="muted">${why}</p>`:""}${photo.related?"":`<ol class="exercise-steps" data-steps="${esc(name)}" hidden></ol>`}<p class="muted">${t("Photos:")} <a href="https://github.com/yuhonas/free-exercise-db/tree/main/exercises/${photo.id}" target="_blank" rel="noopener noreferrer">Free Exercise DB</a></p></details>${exerciseVideoLink(name,note)}`;
}
// Fills in the steps of any open photo detail. Safe to call after every render.
export function hydrateExerciseSteps(root=document){
 for(const list of root.querySelectorAll("ol.exercise-steps[data-steps]:not([data-ready])")){
  list.dataset.ready="1";
  exerciseSteps(list.dataset.steps).then(items=>{if(!items.length)return;list.innerHTML=items.map(x=>`<li>${esc(x)}</li>`).join("");list.hidden=false;});
 }
}
