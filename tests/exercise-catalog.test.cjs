const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
// The catalog imports its generated library data; load both as one script.
const db=fs.readFileSync(path.join(root,'js/exercise-db.js'),'utf8').replace(/^export /gm,'');
const source=db+fs.readFileSync(path.join(root,'js/exercise-catalog.js'),'utf8').replace(/^import .*;$/gm,'').replace(/^export /gm,'');
const context=vm.createContext({});
vm.runInContext(source,context);
const catalog=vm.runInContext('getExerciseCatalog()',context);
assert.ok(catalog.length>=900,'catalog should contain the curated exercises and the library');
const curated=vm.runInContext('getExerciseCatalog({curatedOnly:true})',context);
assert.ok(curated.length>=200,'at least 200 curated exercises');
assert.ok(catalog.every(e=>[1,2,3].includes(e.level)&&e.kind),'every exercise has a level and a kind');
assert.equal(new Set(catalog.map(e=>e.exerciseId)).size,catalog.length,'exercise IDs must be unique');
assert.equal(new Set(catalog.map(e=>e.name.toLowerCase())).size,catalog.length,'exercise names must be unique');
for(const exercise of catalog){
 const metadata=vm.runInContext(`resolveExerciseMetadata(${JSON.stringify(exercise.name)})`,context);
 assert.ok(metadata,exercise.name+' should resolve metadata');
 assert.equal(metadata.exerciseId,exercise.exerciseId);
 assert.ok(metadata.primaryMuscle,exercise.name+' should have a primary target');
 assert.ok(Array.isArray(metadata.secondaryMuscles));
 assert.ok(metadata.equipment);
 assert.doesNotThrow(()=>vm.runInContext(`validateExerciseMetadata(${JSON.stringify(metadata)})`,context),exercise.name+' metadata should validate');
}
for(const name of ['Barbell bench press','Lat pulldown','Romanian deadlift','Hip abduction machine','Pallof press','Kettlebell swing'])assert.ok(catalog.some(e=>e.name===name),name+' should be catalogued');
assert.ok(catalog.some(e=>e.primaryMuscle==='adductors'),'adductors should be represented');
console.log(`PASS: ${catalog.length} curated exercises have unique IDs and valid primary/secondary muscle and equipment metadata`);
// Every curated name has a French and an Arabic display name, registered apart from the interface text.
// Library exercises show their English name in every language for now.
for(const code of ['fr','ar']){
 const localeSource=fs.readFileSync(path.join(root,`js/locales/${code}.js`),'utf8');
 const block=localeSource.slice(localeSource.indexOf('registerExerciseNames('));
 const keys=[...block.matchAll(/^ ("(?:[^"\\]|\\.)*"):/gm)].map(m=>JSON.parse(m[1]));
 assert.equal(new Set(keys).size,keys.length,`${code}: exercise names must not repeat a key`);
 const tables={};
 new Function('registerLanguage','registerExerciseNames',localeSource.replace(/^import .*;\s*/m,''))(()=>{},(lang,table)=>{tables[lang]=Object.assign(tables[lang]||{},table);});
 const table=tables[code];
 assert.ok(table,`${code}: registerExerciseNames("${code}", …) is missing`);
 const missing=Array.from(curated,e=>e).map(e=>e.name).filter(name=>!Object.hasOwn(table,name)||!String(table[name]).trim());
 assert.deepEqual(missing,[],`${code}: catalog names without a translation`);
 const extra=Array.from(Object.keys(table)).filter(name=>!curated.some(e=>e.name===name));
 assert.deepEqual(extra,[],`${code}: translations for names not in the catalog`);
 const shown=curated.map(e=>table[e.name].toLocaleLowerCase(code));
 assert.equal(new Set(shown).size,shown.length,`${code}: two exercises would show the same name`);
 if(code==='ar')for(const e of curated)assert.match(table[e.name],/[؀-ۿ]/,`ar: ${e.name} should be written in Arabic`);
}
console.log(`PASS: all ${curated.length} curated exercises have French and Arabic names`);