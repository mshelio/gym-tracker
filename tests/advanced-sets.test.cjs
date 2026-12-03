// Timed and distance sets stay out of weight × reps maths, drop settings persist, and the schema accepts the new fields.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const load=file=>{const c=vm.createContext({});vm.runInContext(fs.readFileSync(path.join(__dirname,'../js',file),'utf8').replace(/^import .*$/gm,'').replace(/export /g,''),c);return c;};
const records=load('records.js'),analytics=load('analytics.js'),settings=load('exercise-settings.js');

const sessions=[
 {id:'a',date:'2026-11-02',createdAt:1,exercises:[{name:'Plank',unit:'kg',measure:'time',sets:[{w:0,r:60},{w:10,r:45}]},{name:'Bench press',unit:'kg',sets:[{w:100,r:5}]}]},
 {id:'b',date:'2026-11-04',createdAt:2,exercises:[{name:"Farmer's carry",unit:'kg',measure:'distance',sets:[{w:40,r:40}]}]}
];
const plank=records.calculateRecords(sessions,'Plank','kg');
assert.equal(plank.estimated1RM,null,'seconds never become an estimated 1RM');
assert.equal(plank.sessionVolume,null,'seconds never become load volume');
assert.equal(records.calculateRecords(sessions,'Bench press','kg').estimated1RM.value,116.67);

const summary=analytics.analyticsSummary(sessions,{unit:'kg'});
assert.equal(summary.volume,500,'only the bench press set counts toward volume');
assert.equal(summary.hardSets,4,'timed and distance sets still count as hard sets');
assert.ok(summary.exercisePoints.every(p=>p.exercise==='Bench press'),'strength points come from rep sets only');
// An assist machine's counterweight is not weight lifted: no volume, but the set is still a hard set.
const assisted=[{id:'p',date:'2026-11-03',createdAt:3,exercises:[{name:'Assisted pull-up machine',unit:'kg',sets:[{w:50,r:8}]},{name:'Bench press',unit:'kg',sets:[{w:100,r:5}]}]}];
const assistedSummary=analytics.analyticsSummary(assisted,{unit:'kg',excludeVolume:n=>n==='Assisted pull-up machine'});
assert.equal(assistedSummary.volume,500,'assist weight stays out of volume');
assert.equal(assistedSummary.hardSets,2,'assisted sets still count as hard sets');
assert.equal(analytics.analyticsSummary(assisted,{unit:'kg'}).volume,900,'without the option every rep set counts, as before');

assert.deepEqual({...settings.normalizeExerciseSetting({restSeconds:120,dropPercent:25,dropCount:2})},{restSeconds:120,dropPercent:25,dropCount:2});
assert.deepEqual({...settings.normalizeExerciseSetting({dropPercent:3,dropCount:4})},{},'out-of-range drop settings are dropped');
assert.deepEqual({...settings.normalizeExerciseSetting({dropPercent:20.5})},{},'drop percent is a whole number');

const schema=JSON.parse(fs.readFileSync(path.join(__dirname,'../ppl-tracker-data.schema.json'),'utf8')).$defs;
assert.deepEqual(schema.customExercise.properties.measure.enum,['reps','time','distance']);
assert.equal(schema.customExercise.properties.supersetNext.type,'boolean');
assert.equal(schema.customExercise.properties.hi.maximum,10000,'distance templates can go past 100 meters');
assert.ok(schema.exercise.properties.measure&&schema.draftExercise.properties.measure);
assert.ok(schema.set.properties.prAttempt&&schema.draftSet.properties.prAttempt);
const defaults=schema.preferences.properties.exerciseDefaults.additionalProperties.properties;
assert.deepEqual([defaults.dropPercent.minimum,defaults.dropPercent.maximum,defaults.dropCount.maximum],[5,50,3]);

// The schema embedded in the app must match the published file for the new fields.
const app=fs.readFileSync(path.join(__dirname,'../js/app.js'),'utf8'),start=app.indexOf('const DATA_SCHEMA = ')+'const DATA_SCHEMA = '.length;
const embedded=JSON.parse(app.slice(start,app.indexOf(';\n',start))).$defs;
for(const def of ['customExercise','exercise','draftExercise','set','draftSet'])assert.deepEqual(embedded[def],schema[def],`embedded ${def} schema matches the file`);
console.log('PASS: timed/distance sets excluded from load maths, drop settings, superset/measure/PR schema fields');
