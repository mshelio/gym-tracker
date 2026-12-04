// Builds js/exercise-db.js and assets/exercise-photos/instructions.json from free-exercise-db
// (https://github.com/yuhonas/free-exercise-db, public domain under the Unlicense).
// Usage: node tools/build-exercise-db.mjs <path to dist/exercises.json>
// The app's curated exercises keep their names, IDs and translations. tools/exercise-photo-matches.json
// links each one to a dataset photo by hand: a plain ID is the same movement, ["ID","r"] a related one.
// Every other dataset exercise joins the catalog as a library exercise under its own name.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = process.argv[2];
if (!source) throw Error("Pass the path to free-exercise-db dist/exercises.json");
const data = JSON.parse(fs.readFileSync(source, "utf8"));
const byId = new Map(data.map(e => [e.id, e]));

// The curated catalog and its hand-made photo links.
const catalogSource = fs.readFileSync(path.join(root, "js/exercise-catalog.js"), "utf8");
const known = eval(catalogSource.slice(catalogSource.indexOf("const known=[") + 12, catalogSource.indexOf("];", catalogSource.indexOf("const known=[")) + 1));
const reviewed = JSON.parse(fs.readFileSync(path.join(root, "tools/exercise-photo-matches.json"), "utf8"));

const normalize = name => String(name || "").trim().toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, " ");
const MUSCLE = { abdominals: "core", abductors: "glutes", adductors: "adductors", biceps: "biceps", calves: "calves", chest: "chest", forearms: "forearms", glutes: "glutes", hamstrings: "hamstrings", lats: "back", "lower back": "back", "middle back": "back", neck: "back", quadriceps: "quadriceps", shoulders: "shoulders", traps: "back", triceps: "triceps" };
const HEAD = { lats: "lats", "lower back": "lower-back", "middle back": "traps-mid", neck: "traps-upper", traps: "traps-upper", abductors: "gluteus-medius" };
const EQUIP = { barbell: "barbell", "e-z curl bar": "barbell", dumbbell: "dumbbell", cable: "cable", machine: "machine", kettlebells: "kettlebell", bands: "band", "body only": "bodyweight" };
const LEVEL = { beginner: 1, intermediate: 2, expert: 3 };
const CATEGORY = { strength: "s", powerlifting: "p", "olympic weightlifting": "o", strongman: "m", plyometrics: "y", cardio: "c", stretching: "t" };
const equipmentOf = e => EQUIP[e.equipment] || (e.equipment == null && e.category === "stretching" ? "bodyweight" : "other");
// Sentence case, keeping short all-capital words (EZ, JM, SMR, IT); "A - B" reads "A, b".
const label = name => {
  const words = name.replace(/\s+-\s*/g, ", ").replace(/\s+/g, " ").trim().split(" ");
  const out = words.map((w, i) => /^[A-Z0-9]{2,4}[,]?$/.test(w) && !/^\d+$/.test(w.replace(",", "")) ? w : w.toLowerCase());
  const text = out.join(" ").replace(/\bez\b/g, "EZ");
  return text.charAt(0).toUpperCase() + text.slice(1);
};

// Curated: their photo, and level and category when the photo shows the same movement.
// A match is "ID" (same movement), ["ID","r"] (a related movement) or ["ID","A sentence saying how it differs."].
const curated = {};
const usedExact = new Set();
const linkOf = name => { const r = reviewed[name]; return r == null ? [null, ""] : Array.isArray(r) ? r : [r, ""]; };
for (const [, name, , , equipment] of known) {
  const key = normalize(name);
  const [photo, note] = linkOf(name);
  const match = photo && byId.get(photo);
  if (photo && !match) throw Error(`${name}: dataset has no ${photo}`);
  if (match && !note) usedExact.add(photo);
  const level = match ? LEVEL[match.level] : (equipment === "machine" || equipment === "cable" ? 1 : 2);
  const category = match ? CATEGORY[match.category] : "s";
  curated[key] = match ? [photo, match.name, note, level, category, match.images.length] : [null, null, "", level, category, 0];
}
// Aliases with a photo of their own keep it (Neutral-grip pulldown is not a lat pulldown photo).
for (const name of Object.keys(reviewed)) {
  if (curated[normalize(name)]) continue;
  const [photo, note] = linkOf(name), match = byId.get(photo);
  if (!match) throw Error(`${name}: dataset has no ${photo}`);
  curated[normalize(name)] = [photo, match.name, note, LEVEL[match.level], CATEGORY[match.category], match.images.length];
}
const curatedNames = new Set(known.flatMap(([, name, , , , aliases]) => [name, ...(aliases || [])].map(normalize)));

// Library: every dataset exercise that is not already a curated one.
const library = [];
const names = new Set(curatedNames);
const instructions = {};
for (const e of data) {
  if (e.instructions?.length) instructions[e.id] = e.instructions.map(s => s.trim()).filter(Boolean);
  if (usedExact.has(e.id)) continue;
  let name = label(e.name);
  if (names.has(normalize(name))) continue; // a curated exercise already has this name
  names.add(normalize(name));
  const muscles = [...e.primaryMuscles, ...e.secondaryMuscles];
  const primary = MUSCLE[e.primaryMuscles[0]] || "core";
  const secondary = [...new Set(e.secondaryMuscles.map(m => MUSCLE[m]).filter(m => m && m !== primary))];
  const focus = [...new Set(e.primaryMuscles.map(m => HEAD[m]).filter(Boolean))];
  library.push([e.id.toLowerCase().replace(/_/g, "-"), name, primary, secondary, equipmentOf(e), focus, LEVEL[e.level] || 1, CATEGORY[e.category] || "s", e.id, e.images.length, e.mechanic === "compound" ? 1 : 0]);
  void muscles;
}
// Instructions apply to the dataset movement itself: curated related photos do not get them.
const out = `// Generated by tools/build-exercise-db.mjs from free-exercise-db (public domain, Unlicense).
// Do not edit by hand: change tools/exercise-photo-matches.json or the script and run it again.
// LEVEL: 1 beginner, 2 intermediate, 3 expert. CATEGORY: s strength, p powerlifting, o olympic weightlifting,
// m strongman, y plyometrics, c cardio, t stretching.
// CURATED: name -> [photo id, photo name, note ("" same movement, "r" related movement, or a sentence), level, category, photo count]
export const CURATED=${JSON.stringify(curated)};
// LIBRARY: [id, name, primary muscle, secondary muscles, equipment, emphasis, level, category, photo id, photo count, compound]
export const LIBRARY=[
${library.map(r => JSON.stringify(r)).join(",\n")}
];
`;
fs.writeFileSync(path.join(root, "js/exercise-db.js"), out);
fs.mkdirSync(path.join(root, "assets/exercise-photos"), { recursive: true });
fs.writeFileSync(path.join(root, "assets/exercise-photos/instructions.json"), JSON.stringify(instructions));
const withPhoto = Object.values(curated).filter(c => c[0]).length;
console.log(`curated ${known.length}, with photo ${withPhoto}; library ${library.length}; catalog ${known.length + library.length}; instructions ${Object.keys(instructions).length}`);
