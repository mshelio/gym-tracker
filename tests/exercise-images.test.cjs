const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const source=fs.readFileSync(path.join(root,'js/exercise-db.js'),'utf8').replace(/export /g,'')+fs.readFileSync(path.join(root,'js/exercise-images.js'),'utf8').replace(/^import .*;$/gm,'').replace(/export /g,'');
const context=vm.createContext({});
vm.runInContext(source,context);
const resolve=name=>vm.runInContext(`exerciseImageFor(${JSON.stringify(name)})`,context);
for(const name of ['__proto__','constructor','My custom lift',''])assert.equal(resolve(name),null);
assert.equal(resolve('  LAT   PULLDOWN ').id,'Wide-Grip_Lat_Pulldown');
assert.notEqual(resolve('Lat pulldown').id,resolve('Neutral-grip pulldown').id);
const program=JSON.parse(fs.readFileSync(path.join(root,'ppl-default-workouts.json')));
for(const workout of program.workouts)for(const exercise of workout.exercises){
 const photo=resolve(exercise.name);assert.ok(photo,exercise.name);
 for(let n=0;n<photo.count;n++){
  const bytes=fs.readFileSync(path.join(root,'assets/exercise-photos',photo.id,n+'.jpg'));
  assert.equal(bytes.readUInt16BE(0),0xffd8,exercise.name+' must have a real JPEG');
 }
}
console.log('PASS: default exercise photo coverage, explicit variants, and unknown custom names');

const videoUrl=name=>vm.runInContext(`exerciseVideoSearchUrl(${JSON.stringify(name)})`,context);
for(const name of ['Lat pulldown','Neutral-grip pulldown','My custom lift','Pull-ups & dips #1']){
 const url=new URL(videoUrl(name));
 assert.equal(url.origin,'https://www.youtube.com');
 assert.equal(url.searchParams.get('search_query'),name+' exercise proper form demonstration');
 assert.equal(url.hash,'');
}
assert.equal(videoUrl('   '),null);
console.log('PASS: demonstration searches preserve exercise variants and encode custom names');

// Photo alt text: the photo's own name until the app supplies a translated label, then the label.
// The photo itself is still found by the English name.
const altContext=vm.createContext({esc:s=>String(s).replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`),t:(key,vars)=>key.replace(/\{(\w+)\}/g,(m,k)=>vars[k])});
vm.runInContext(source,altContext);
const alt=html=>html.match(/alt="([^"]*)"/)[1];
const thumb=name=>alt(vm.runInContext(`exerciseThumbnail(${JSON.stringify(name)})`,altContext));
assert.equal(thumb('Barbell bench press'),'Barbell Bench Press - Medium Grip');
vm.runInContext(`setExerciseLabel(name=>({"Barbell bench press":"Développé couché à la barre","Hanging knee raise":"Relevé de genoux suspendu"})[name]||name)`,altContext);
assert.equal(thumb('Barbell bench press'),'Développé couché à la barre');
// The detail shows the start and the end of the movement, each described by the translated name.
 const detail=vm.runInContext('exercisePhotoDetail("Barbell bench press",true)',altContext);
assert.deepEqual([...detail.matchAll(/alt="([^"]*)"/g)].map(m=>m[1]),['Développé couché à la barre, start of the movement','Développé couché à la barre, end of the movement']);
assert.match(detail,/Barbell_Bench_Press_-_Medium_Grip\/1\.jpg/);
assert.equal(thumb('Hanging knee raise'),'Relevé de genoux suspendu (related movement)');
assert.equal(thumb('Lat pulldown'),'Wide-Grip Lat Pulldown','an untranslated name keeps the photo name');
assert.match(vm.runInContext('exerciseThumbnail("Barbell bench press")',altContext),/Barbell_Bench_Press_-_Medium_Grip\/0\.jpg/);
console.log('PASS: photo alt text follows the translated exercise name');
