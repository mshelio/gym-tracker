// Explicit name matches: substitutions must never inherit an unrelated photo.
import { esc } from "./workouts.js";
import { t } from "./i18n.js";
// How an exercise name reads on screen; the app sets it so link labels and photo alt text use the
// translated name. Photo lookups and video searches always use the stored English name.
let labelOf=name=>name;
export function setExerciseLabel(fn){labelOf=fn;}
export const exerciseImages = {
  "lat pulldown": {
    "id": "Wide-Grip_Lat_Pulldown",
    "name": "Wide-Grip Lat Pulldown"
  },
  "barbell row": {
    "id": "Bent_Over_Barbell_Row",
    "name": "Bent Over Barbell Row"
  },
  "seated cable row": {
    "id": "Seated_Cable_Rows",
    "name": "Seated Cable Rows"
  },
  "rear delt fly": {
    "id": "Seated_Bent-Over_Rear_Delt_Raise",
    "name": "Seated Bent-Over Rear Delt Raise"
  },
  "ez-bar curl": {
    "id": "EZ-Bar_Curl",
    "name": "EZ-Bar Curl"
  },
  "barbell bench press": {
    "id": "Barbell_Bench_Press_-_Medium_Grip",
    "name": "Barbell Bench Press - Medium Grip"
  },
  "seated dumbbell shoulder press": {
    "id": "Dumbbell_Shoulder_Press",
    "name": "Dumbbell Shoulder Press"
  },
  "incline dumbbell press": {
    "id": "Incline_Dumbbell_Press",
    "name": "Incline Dumbbell Press"
  },
  "lateral raise": {
    "id": "Side_Lateral_Raise",
    "name": "Side Lateral Raise"
  },
  "triceps pushdown": {
    "id": "Triceps_Pushdown",
    "name": "Triceps Pushdown"
  },
  "back squat": {
    "id": "Barbell_Squat",
    "name": "Barbell Squat"
  },
  "leg press": {
    "id": "Leg_Press",
    "name": "Leg Press"
  },
  "leg extension": {
    "id": "Leg_Extensions",
    "name": "Leg Extensions"
  },
  "lying leg curl": {
    "id": "Lying_Leg_Curls",
    "name": "Lying Leg Curls"
  },
  "standing calf raise": {
    "id": "Standing_Calf_Raises",
    "name": "Standing Calf Raises"
  },
  "hanging knee raise": {
    "id": "Hanging_Leg_Raise",
    "name": "Hanging Leg Raise",
    "note": "Related movement: hanging leg raise. Keep your knees bent for knee raises."
  },
  "hammer curl": {
    "id": "Hammer_Curls",
    "name": "Hammer Curls"
  },
  "close-grip pulldown": {
    "id": "Close-Grip_Front_Lat_Pulldown",
    "name": "Close-Grip Front Lat Pulldown"
  },
  "incline dumbbell curl": {
    "id": "Incline_Dumbbell_Curl",
    "name": "Incline Dumbbell Curl"
  },
  "chest-supported dumbbell row": {
    "id": "Dumbbell_Incline_Row",
    "name": "Dumbbell Incline Row"
  },
  "face pull": {
    "id": "Face_Pull",
    "name": "Face Pull"
  },
  "straight-arm cable pulldown": {
    "id": "Straight-Arm_Pulldown",
    "name": "Straight-Arm Pulldown"
  },
  "dumbbell bench press": {
    "id": "Dumbbell_Bench_Press",
    "name": "Dumbbell Bench Press"
  },
  "incline barbell press": {
    "id": "Barbell_Incline_Bench_Press_-_Medium_Grip",
    "name": "Barbell Incline Bench Press - Medium Grip"
  },
  "cable chest fly": {
    "id": "Cable_Crossover",
    "name": "Cable Crossover"
  },
  "cable lateral raise": {
    "id": "Standing_Low-Pulley_Deltoid_Raise",
    "name": "Standing Low-Pulley Deltoid Raise"
  },
  "overhead triceps extension": {
    "id": "Seated_Triceps_Press",
    "name": "Seated Triceps Press"
  },
  "romanian deadlift": {
    "id": "Romanian_Deadlift",
    "name": "Romanian Deadlift"
  },
  "bulgarian split squat": {
    "id": "Split_Squat_with_Dumbbells",
    "name": "Split Squat with Dumbbells"
  },
  "seated leg curl": {
    "id": "Seated_Leg_Curl",
    "name": "Seated Leg Curl"
  },
  "hip thrust": {
    "id": "Barbell_Hip_Thrust",
    "name": "Barbell Hip Thrust"
  },
  "seated calf raise": {
    "id": "Seated_Calf_Raise",
    "name": "Seated Calf Raise"
  },
  "cable crunch": {
    "id": "Cable_Crunch",
    "name": "Cable Crunch"
  },
  "45-degree back extension": {
    "id": "Hyperextensions_Back_Extensions",
    "name": "Hyperextensions (Back Extensions)"
  },
  "45\u00b0 back extension": {
    "id": "Hyperextensions_Back_Extensions",
    "name": "Hyperextensions (Back Extensions)"
  },
  "band pull-apart": {
    "id": "Band_Pull_Apart",
    "name": "Band Pull Apart"
  },
  "cable curl": {
    "id": "Standing_Biceps_Cable_Curl",
    "name": "Standing Biceps Cable Curl"
  },
  "captain's chair knee raise": {
    "id": "Knee_Hip_Raise_On_Parallel_Bars",
    "name": "Knee/Hip Raise On Parallel Bars"
  },
  "chest-supported row": {
    "id": "Dumbbell_Incline_Row",
    "name": "Dumbbell Incline Row"
  },
  "cross-body curl": {
    "id": "Cross_Body_Hammer_Curl",
    "name": "Cross Body Hammer Curl"
  },
  "decline crunch": {
    "id": "Decline_Crunch",
    "name": "Decline Crunch"
  },
  "dips": {
    "id": "Dips_-_Chest_Version",
    "name": "Dips - Chest Version"
  },
  "dumbbell rdl": {
    "id": "Stiff-Legged_Dumbbell_Deadlift",
    "name": "Stiff-Legged Dumbbell Deadlift",
    "note": "Related movement: stiff-legged dumbbell deadlift."
  },
  "dumbbell curl": {
    "id": "Dumbbell_Bicep_Curl",
    "name": "Dumbbell Bicep Curl"
  },
  "dumbbell fly": {
    "id": "Dumbbell_Flyes",
    "name": "Dumbbell Flyes"
  },
  "dumbbell lateral raise": {
    "id": "Side_Lateral_Raise",
    "name": "Side Lateral Raise"
  },
  "dumbbell pullover": {
    "id": "Bent-Arm_Dumbbell_Pullover",
    "name": "Bent-Arm Dumbbell Pullover"
  },
  "ez-bar skull crusher": {
    "id": "EZ-Bar_Skullcrusher",
    "name": "EZ-Bar Skullcrusher"
  },
  "glute bridge": {
    "id": "Butt_Lift_Bridge",
    "name": "Butt Lift (Bridge)"
  },
  "goblet squat": {
    "id": "Goblet_Squat",
    "name": "Goblet Squat"
  },
  "hack squat": {
    "id": "Hack_Squat",
    "name": "Hack Squat"
  },
  "leg press calf raise": {
    "id": "Calf_Press_On_The_Leg_Press_Machine",
    "name": "Calf Press On The Leg Press Machine"
  },
  "machine chest press": {
    "id": "Machine_Bench_Press",
    "name": "Machine Bench Press"
  },
  "machine crunch": {
    "id": "Ab_Crunch_Machine",
    "name": "Ab Crunch Machine"
  },
  "machine row": {
    "id": "Leverage_Iso_Row",
    "name": "Leverage Iso Row"
  },
  "machine shoulder press": {
    "id": "Leverage_Shoulder_Press",
    "name": "Leverage Shoulder Press"
  },
  "neutral-grip pulldown": {
    "id": "V-Bar_Pulldown",
    "name": "V-Bar Pulldown"
  },
  "pec deck": {
    "id": "Butterfly",
    "name": "Butterfly"
  },
  "preacher curl": {
    "id": "Preacher_Curl",
    "name": "Preacher Curl"
  },
  "pull-ups": {
    "id": "Pullups",
    "name": "Pullups"
  },
  "assisted pull-up machine": {
    "id": "Pullups",
    "name": "Pullups",
    "note": "Related movement: pull-up. The machine's counterweight supports part of your bodyweight; lower it as you get stronger."
  },
  "reverse crunch": {
    "id": "Reverse_Crunch",
    "name": "Reverse Crunch"
  },
  "reverse lunge": {
    "id": "Dumbbell_Rear_Lunge",
    "name": "Dumbbell Rear Lunge"
  },
  "reverse pec deck": {
    "id": "Reverse_Machine_Flyes",
    "name": "Reverse Machine Flyes"
  },
  "rope cable hammer curl": {
    "id": "Cable_Hammer_Curls_-_Rope_Attachment",
    "name": "Cable Hammer Curls - Rope Attachment"
  },
  "rope pushdown": {
    "id": "Triceps_Pushdown_-_Rope_Attachment",
    "name": "Triceps Pushdown - Rope Attachment"
  },
  "seated machine row": {
    "id": "Leverage_Iso_Row",
    "name": "Leverage Iso Row"
  },
  "single-arm cable overhead extension": {
    "id": "Standing_Low-Pulley_One-Arm_Triceps_Extension",
    "name": "Standing Low-Pulley One-Arm Triceps Extension"
  },
  "single-arm cable pulldown": {
    "id": "One_Arm_Lat_Pulldown",
    "name": "One Arm Lat Pulldown"
  },
  "single-arm dumbbell row": {
    "id": "One-Arm_Dumbbell_Row",
    "name": "One-Arm Dumbbell Row"
  },
  "single-leg extension": {
    "id": "Single-Leg_Leg_Extension",
    "name": "Single-Leg Leg Extension"
  },
  "smith machine calf raise": {
    "id": "Smith_Machine_Calf_Raise",
    "name": "Smith Machine Calf Raise"
  },
  "smith machine incline press": {
    "id": "Smith_Machine_Incline_Bench_Press",
    "name": "Smith Machine Incline Bench Press"
  },
  "smith machine squat": {
    "id": "Smith_Machine_Squat",
    "name": "Smith Machine Squat"
  },
  "stability ball leg curl": {
    "id": "Ball_Leg_Curl",
    "name": "Ball Leg Curl"
  },
  "standing overhead press": {
    "id": "Barbell_Shoulder_Press",
    "name": "Barbell Shoulder Press"
  },
  "step-ups": {
    "id": "Dumbbell_Step_Ups",
    "name": "Dumbbell Step Ups"
  },
  "t-bar row": {
    "id": "T-Bar_Row_with_Handle",
    "name": "T-Bar Row with Handle"
  },
  "walking lunge": {
    "id": "Barbell_Walking_Lunge",
    "name": "Barbell Walking Lunge"
  }
};
export function exerciseImageFor(name){
 const key=String(name||"").trim().toLowerCase().replace(/\s+/g," ");
 return Object.hasOwn(exerciseImages,key)?exerciseImages[key]:null;
}
// A photo's alt text: the translated exercise name when the interface language has one, otherwise
// the photo library's own English name. A related movement is marked as such in every language.
const photoAlt=(name,photo)=>{const label=labelOf(name),shown=label!==name?label:photo.name;return photo.note?t("{name} (related movement)",{name:esc(shown)}):esc(shown);};
export function exerciseThumbnail(name){
 const photo=exerciseImageFor(name);
 return photo?`<img class="exercise-thumbnail" src="./assets/exercises/${photo.id}.jpg" alt="${photoAlt(name,photo)}" width="64" height="64" loading="lazy" decoding="async">`:`<span class="exercise-photo-unavailable" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6.5 6.5v11M3.5 9v6M17.5 6.5v11M20.5 9v6M6.5 12h11"/></svg></span>`;
}
export function exerciseVideoSearchUrl(name){
 const query=String(name||"").trim().replace(/\s+/g," ");
 return query?"https://www.youtube.com/results?search_query="+encodeURIComponent(query+" exercise proper form demonstration"):null;
}
export function exerciseVideoLink(name,note=true,compact=false){
 const url=exerciseVideoSearchUrl(name);
 if(url&&compact)return `<a class="link-btn exercise-video-link is-compact" href="${esc(url)}" target="_blank" rel="noopener noreferrer" aria-label="${t("Find video demonstration for {name} on YouTube (opens in a new tab)",{name:esc(labelOf(name))})}">${t("Video")}</a>`;
 return url?`<div class="exercise-video"><a class="btn exercise-video-link" href="${esc(url)}" target="_blank" rel="noopener noreferrer" aria-label="${t("Find video demonstration for {name} on YouTube (opens in a new tab)",{name:esc(labelOf(name))})}">▶ ${t("Find video demonstration")}</a>${note?`<small class="muted">${t("YouTube search · opens a new tab · internet required")}</small>`:""}</div>`:"";
}
export function exercisePhotoDetail(name, expanded=false, note=true){
 const photo=exerciseImageFor(name);
 if(!photo)return exerciseVideoLink(name,note)+`<p class="muted">${t("No matching photo available for this exercise.")}</p>`;
 return `${exerciseVideoLink(name,note)}<details class="exercise-photo-detail" ${expanded?"open":""}><summary>${t("Exercise photo")}</summary><img src="./assets/exercises/${photo.id}.jpg" alt="${photoAlt(name,photo)}" width="360" height="360" loading="lazy" decoding="async">${photo.note?`<p class="muted">${esc(t(photo.note))}</p>`:''}<p class="muted">${t("Photo:")} <a href="https://github.com/yuhonas/free-exercise-db/tree/f00c92c7dcf1216a928a52c3706c7ce8e2f71ed5/exercises/${photo.id}" target="_blank" rel="noopener noreferrer">Free Exercise DB</a></p></details>`;
}
