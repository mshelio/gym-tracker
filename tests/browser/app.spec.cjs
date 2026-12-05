const {enterSession,leaveSession,library,startTemplate,saveSession,logSet,openDetails,openNested,openExerciseOptions,openSetOptions,closeSheet,seedSession}=require('./flow-helpers.cjs');
async function openAnalyticsFilters(page){await openDetails(page,'[data-disclosure=analytics]');await openDetails(page,'.analytics-filters');}
async function openRestTimer(page){await page.getByRole('button',{name:'Open rest timer',exact:true}).click();return page.getByRole('dialog',{name:'Rest timer'});}
const {test,expect} = require('@playwright/test');
// Exercise options folds unit, counting and defaults under one line.
async function openSetup(page){const d=page.locator('details[data-disclosure="exercise-setup"]');if(await d.count()&&!(await d.evaluate(el=>el.open)))await d.locator('summary').click();}
test('boots native ES modules at GitHub Pages project subpath and persists drafts', async ({page}) => {
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/gym-tracker/');
  await expect(page.getByRole('heading',{name:'Today',exact:true})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Choose how you train'})).toBeVisible();
  await openNested(page,'history');
  await expect(page.getByRole('heading',{name:'Workout history',exact:true})).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading',{name:'Today',exact:true})).toBeVisible();
  expect(errors).toEqual([]);
});
test('missing program provides recovery interface',async ({page})=>{
  await page.route('**/ppl-default-workouts.json',route=>route.abort());
  await page.goto('/gym-tracker/');
  await expect(page.getByText('Let’s load your program.')).toBeVisible();
});


test('migrates legacy history and schedules once without removing localStorage',async ({page})=>{
  const legacy={
    sessions:[{id:'s-migrated',dayId:'pullA',dayName:'Pull A',type:'pull',date:'2026-10-01',notes:'legacy',createdAt:1,
      exercises:[{name:'Lat pulldown',unit:'lb',sets:[{w:60,r:10}]}]}],
    body:[],custom:[],schedules:[{id:'starter-ppl',name:'PPL starter',mode:'cycle',days:['pullA','pushA','legsA'],cursor:1}],
    preferences:{bodyUnit:'kg',activeScheduleId:'starter-ppl'},drafts:{}
  };
  await page.addInitScript(v=>localStorage.setItem('ppl-tracker-v1',JSON.stringify(v)),legacy);
  await page.goto('/gym-tracker/');
  await expect(page.getByRole('heading',{name:'Today',exact:true})).toBeVisible();
  await expect(page.locator('#status')).toHaveAttribute('data-storage','idb');
  await expect(page.locator('#app')).toContainText('1');
  const original=await page.evaluate(()=>localStorage.getItem('ppl-tracker-v1'));
  await page.reload();
  await expect(page.locator('#status')).toHaveAttribute('data-storage','idb');
  expect(await page.evaluate(()=>localStorage.getItem('ppl-tracker-v1'))).toBe(original);
  const stored=await page.evaluate(async()=>{
    const req=indexedDB.open('gym-tracker',1);
    const db=await new Promise((ok,no)=>{req.onsuccess=()=>ok(req.result);req.onerror=()=>no(req.error);});
    const tx=db.transaction('snapshots','readonly'),get=tx.objectStore('snapshots').get('primary');
    return await new Promise((ok,no)=>{get.onsuccess=()=>ok(get.result);get.onerror=()=>no(get.error);});
  });
  expect(stored.sessions[0].id).toBe('s-migrated');
  expect(stored.schedules[0].cursor).toBe(1);
});
test('idempotent startup does not reimport stale localStorage over IndexedDB',async ({page})=>{
  await page.addInitScript(()=>localStorage.setItem('ppl-tracker-v1',JSON.stringify({sessions:[],body:[],custom:[],schedules:[],preferences:{},drafts:{}})));
  await page.goto('/gym-tracker/');
  await expect(page.locator('#status')).toHaveAttribute('data-storage','idb');
  await page.evaluate(async()=>{
    const req=indexedDB.open('gym-tracker',1),db=await new Promise(ok=>req.onsuccess=()=>ok(req.result));
    await new Promise((ok,no)=>{const tx=db.transaction('snapshots','readwrite');tx.objectStore('snapshots').put({sessions:[],body:[{id:'body-test',date:'2026-10-01',weight:55,waist:null,unit:'kg',createdAt:1}],custom:[],schedules:[],preferences:{},drafts:{}},'primary');tx.oncomplete=ok;tx.onabort=()=>no(tx.error);});
  });
  await page.reload();
  const found=await page.evaluate(async()=>new Promise((ok,no)=>{const q=indexedDB.open('gym-tracker',1);q.onsuccess=()=>{const t=q.result.transaction('snapshots','readonly').objectStore('snapshots').get('primary');t.onsuccess=()=>ok(t.result.body[0].id);t.onerror=()=>no(t.error);};}));
  expect(found).toBe('body-test');
});
test('malformed localStorage prevents automatic migration rather than overwriting data',async ({page})=>{
  await page.addInitScript(()=>localStorage.setItem('ppl-tracker-v1','{malformed'));
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/gym-tracker/');
  await expect.poll(()=>errors.length).toBeGreaterThan(0);
  expect(errors.join(' ')).toContain('Legacy data is malformed');
  expect(await page.evaluate(()=>localStorage.getItem('ppl-tracker-v1'))).toBe('{malformed');
});

test('set completion survives reload and retains metadata when saved', async ({page})=>{
  await page.goto('/gym-tracker/');await enterSession(page);
  const weight=page.getByRole('textbox',{name:/Barbell row set 1 weight/}).first();
  const reps=page.getByRole('spinbutton',{name:/Barbell row set 1 reps/}).first();
  await weight.fill('70');await reps.fill('10');
  const done=page.getByRole('button',{name:/Barbell row set 1 mark complete/});
  await done.click();
  await expect(page.getByRole('button',{name:/Barbell row set 1 mark incomplete/})).toHaveAttribute('aria-pressed','true');
  await page.waitForTimeout(500); // Allow debounced draft write to commit before reload.
  await page.reload();await enterSession(page);
  await expect(page.getByRole('button',{name:/Barbell row set 1 mark incomplete/})).toHaveAttribute('aria-pressed','true');
  await saveSession(page);
  await expect(page.getByRole('heading',{name:'Workout history',exact:true})).toBeVisible();
  const data=await page.evaluate(async()=>{const q=indexedDB.open('gym-tracker',1);return await new Promise((ok,no)=>{q.onsuccess=()=>{const t=q.result.transaction('snapshots','readonly').objectStore('snapshots').get('primary');t.onsuccess=()=>ok(t.result);t.onerror=()=>no(t.error);};q.onerror=()=>no(q.error);});});
  expect(data.sessions).toHaveLength(1);
  expect(data.sessions[0].exercises[0].sets[0].completed).toBe(true);
  expect(data.sessions[0].exercises[0].sets[0].completedAt).toBeTruthy();
});

test('rest and workout timers recover from reload and support controls',async({page})=>{
 await page.goto('/gym-tracker/');await enterSession(page);
 await page.getByRole('spinbutton',{name:/Barbell row set 1 reps/}).first().fill('8');
 await page.getByRole('button',{name:/Barbell row set 1 mark complete/}).click();
 await expect(page.locator('[data-timer="rest"]')).toContainText(':');
 let dialog=await openRestTimer(page);
 await dialog.getByRole('button',{name:'Pause rest',exact:true}).click();
 await expect(dialog.getByRole('button',{name:'Resume rest',exact:true})).toBeEnabled();
 await page.waitForTimeout(500);
 await page.reload();await enterSession(page);
 await expect(page.locator('.rest-bar')).toContainText('Rest paused');
 dialog=await openRestTimer(page);
 await expect(dialog.getByRole('button',{name:'Resume rest',exact:true})).toBeEnabled();
 await dialog.getByRole('button',{name:'Resume rest',exact:true}).click();
 await dialog.locator('[data-act="timerskip"]').click();
 await expect(page.locator('[data-timer="rest"]')).toHaveCount(0);
 await page.getByRole('button',{name:'Workout options',exact:true}).click();
 await page.locator('.sheet [data-act="clockreset"]').click();await closeSheet(page);
 await expect(page.locator('[data-timer="workout"]')).toHaveText('00:00');
});

test('set types, RIR, and exercise rest survive autosave and session export',async({page})=>{
 await page.goto('/gym-tracker/');await enterSession(page);
 await openSetOptions(page,'Barbell row',1);
 await page.getByRole('dialog').getByRole('button',{name:'Warm-up',exact:true}).click();
 await page.getByRole('spinbutton',{name:/Barbell row set 1 RIR/}).fill('3');
 await closeSheet(page);
 await page.getByRole('spinbutton',{name:/Barbell row set 1 reps/}).fill('8');
 await openExerciseOptions(page,0);
 await openSetup(page);
 await page.locator('[data-f="exrest"]').first().fill('120');
 await closeSheet(page);
 await page.getByRole('button',{name:/Barbell row set 1 mark complete/}).click();
 await expect(page.locator('[data-timer="rest"]')).toContainText('02:');
 await page.waitForTimeout(500);
 await page.reload();await enterSession(page);
 await openSetOptions(page,'Barbell row',1);
 await expect(page.getByRole('dialog').getByRole('button',{name:'Warm-up',exact:true})).toHaveAttribute('aria-pressed','true');
 await expect(page.getByRole('spinbutton',{name:/Barbell row set 1 RIR/})).toHaveValue('3');
 await closeSheet(page);
 await saveSession(page);
 const data=await page.evaluate(async()=>new Promise((ok,no)=>{const req=indexedDB.open('gym-tracker',1);req.onsuccess=()=>{const get=req.result.transaction('snapshots','readonly').objectStore('snapshots').get('primary');get.onsuccess=()=>ok(get.result);get.onerror=()=>no(get.error);};req.onerror=()=>no(req.error);}));
 expect(data.sessions[0].exercises[0].sets[0].type).toBe('warmup');
 expect(data.sessions[0].exercises[0].sets[0].rir).toBe(3);
});

test('exercise default survives reload and hard-set count excludes warmups', async ({page})=>{
 await page.goto('/gym-tracker/');await enterSession(page);
 await openExerciseOptions(page,0);
 await openSetup(page);
 await page.locator('[data-f="exrest"]').first().fill('135');
 await openSetup(page);
 await page.locator('[data-f="increment"]').first().fill('2.5');
 await openSetup(page);
 await page.locator('[data-act="incrementunit"]').first().selectOption('kg');
 await page.locator('[data-act="savedefault"]').first().click();
 await page.waitForTimeout(400);
 await page.reload();await enterSession(page);
 await openExerciseOptions(page,0);
 await expect(page.locator('[data-f="exrest"]').first()).toHaveValue('135');
 await expect(page.locator('[data-f="increment"]').first()).toHaveValue('2.5');
 await closeSheet(page);
 await openSetOptions(page,'Barbell row',1);
 await page.getByRole('dialog').getByRole('button',{name:'Warm-up',exact:true}).click();
 await closeSheet(page);
 await logSet(page,'Barbell row',1,{r:8});
 await saveSession(page);
 await expect(page.locator('#app')).toContainText('0 hard sets');
});

test('invalid exercise increment cannot replace a saved default', async ({page})=>{
 await page.goto('/gym-tracker/');await enterSession(page);
 await openExerciseOptions(page,0);
 await openSetup(page);
 await page.locator('[data-f="exrest"]').first().fill('120');
 await openSetup(page);
 await page.locator('[data-f="increment"]').first().fill('2.5');
 await page.locator('[data-act="savedefault"]').first().click();
 await expect(page.getByText('Exercise defaults saved')).toBeVisible();
 await openSetup(page);
 await page.locator('[data-f="increment"]').first().fill('101');
 await page.locator('[data-act="savedefault"]').first().click();
 await expect(page.getByText(/Load increment must be/)).toBeVisible();
 await page.reload();await enterSession(page);
 await openExerciseOptions(page,0);
 await expect(page.locator('[data-f="increment"]').first()).toHaveValue('2.5');
});

test('global rest default persists and restores for future drafts', async ({page})=>{
 // The default rest time lives only in Settings; session options adjust the current draft.
 await page.goto('/gym-tracker/');
 await page.getByRole('button',{name:'Settings',exact:true}).click();
 await page.getByLabel('Rest between sets').selectOption('120');
 await expect(page.locator('#toast')).toHaveText('Preference saved');
 await page.reload();await enterSession(page);
 await page.getByRole('button',{name:'Workout options',exact:true}).click();
 await expect(page.getByRole('combobox',{name:'Rest between sets'})).toHaveValue('120');
 const snapshot=await page.evaluate(async()=>new Promise((resolve,reject)=>{
  const open=indexedDB.open('gym-tracker',1);
  open.onsuccess=()=>{const req=open.result.transaction('snapshots','readonly').objectStore('snapshots').get('primary');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);};
  open.onerror=()=>reject(open.error);
 }));
 expect(snapshot.preferences.globalRestSeconds).toBe(120);
});

test('exercise defaults stay isolated for same-name rows in a custom workout', async ({page})=>{
 await page.goto('/gym-tracker/');await enterSession(page);
 await library(page);
 await page.locator('[data-act="newworkout"]').click();
 await page.locator('[data-ed="name"]').fill('Two same names');
 await page.getByLabel('Exercise 1 name').fill('Row');
 await page.locator('[data-act="edaddex"]').click();
 await page.getByLabel('Exercise 2 name').fill('Row');
 await page.locator('[data-act="edsave"]').click();
 await expect(page.locator('.template-detail h2')).toHaveText('Two same names');await page.getByRole('button',{name:'Start workout'}).click();
 await openExerciseOptions(page,0);
 await openSetup(page);
 await page.locator('[data-f="exrest"]').fill('180');
 await page.locator('[data-act="savedefault"]').click();
 await expect(page.getByText('Exercise defaults saved')).toBeVisible();
 await closeSheet(page);
 await openExerciseOptions(page,1);
 await openSetup(page);
 await page.locator('[data-f="exrest"]').fill('75');
 await page.locator('[data-act="savedefault"]').click();
 await closeSheet(page);
 // The previous success toast may still be visible. Wait for BOTH saved
 // identities to reach the same durable IndexedDB snapshot before reloading.
 await expect.poll(async()=>page.evaluate(async()=>{
   const open=indexedDB.open('gym-tracker',1);
   return await new Promise((resolve,reject)=>{
     open.onsuccess=()=>{
       const db=open.result,req=db.transaction('snapshots','readonly').objectStore('snapshots').get('primary');
       req.onsuccess=()=>{const values=Object.values(req.result?.preferences?.exerciseDefaults||{}).map(e=>e.restSeconds);db.close();resolve([values.includes(180),values.includes(75)]);};
       req.onerror=()=>reject(req.error);
     };
     open.onerror=()=>reject(open.error);
   });
 })).toEqual([true,true]);
 await page.reload();await enterSession(page);
 await openExerciseOptions(page,0);
 await expect(page.locator('[data-f="exrest"]')).toHaveValue('180');
 await closeSheet(page);
 await openExerciseOptions(page,1);
 await expect(page.locator('[data-f="exrest"]')).toHaveValue('75');
});

test('second tab refuses stale draft overwrite', async ({browser})=>{
 const context=await browser.newContext();const a=await context.newPage(),b=await context.newPage();
 await a.goto('/gym-tracker/');await enterSession(a);await b.goto('/gym-tracker/');await enterSession(b);
 await a.getByRole('spinbutton',{name:/Barbell row set 1 reps/}).fill('8');
 await a.waitForTimeout(700);
 await b.getByRole('spinbutton',{name:/Barbell row set 1 reps/}).fill('12');
 await b.waitForTimeout(700);
 await expect(b.locator('#toast')).toContainText('Another tab');
 await a.reload();await enterSession(a);
 await expect(a.getByRole('spinbutton',{name:/Barbell row set 1 reps/})).toHaveValue('8');
 await context.close();
});
test('copying previous sets requires explicit action',async ({page})=>{
 await page.goto('/gym-tracker/');await enterSession(page);
 await logSet(page,'Barbell row',1,{w:100,r:8});
 await saveSession(page);
 await page.locator('nav.tabs [data-tab=home]').click();
 await library(page);
 await startTemplate(page,'Pull A');
 await expect(page.getByRole('textbox',{name:/Barbell row set 1 weight/})).toHaveValue('');
 await page.getByRole('button',{name:'Copy last time'}).first().click();
 await expect(page.getByRole('textbox',{name:/Barbell row set 1 weight/})).toHaveValue('100');
});
test('ticking an untouched set logs last time\'s numbers, and only when there are some',async({page})=>{
 await page.goto('/gym-tracker/');
 await library(page);
 await startTemplate(page,'Pull A');
 // No history yet: nothing to accept, so the tick asks for reps and the fill button is off.
 await expect(page.getByRole('button',{name:'Copy last time'}).first()).toBeDisabled();
 await page.getByRole('button',{name:'Barbell row set 1 mark complete',exact:true}).click();
 await expect(page.locator('.set-issue')).toHaveText(/Type the reps you did\. The target is \d+–\d+\.$/);
 await openSetOptions(page,'Barbell row',1);
 await page.getByRole('dialog').getByRole('button',{name:'Warm-up',exact:true}).click();
 await closeSheet(page);
 await logSet(page,'Barbell row',1,{w:100,r:8});
 await saveSession(page);
 await page.locator('nav.tabs [data-tab=home]').click();
 await library(page);
 await startTemplate(page,'Pull A');
 const weight=page.getByRole('textbox',{name:/Barbell row set 1 weight/}),reps=page.getByRole('spinbutton',{name:'Barbell row set 1 reps',exact:true});
 await expect(weight).toHaveValue('');await expect(weight).toHaveAttribute('placeholder','100');
 await page.getByRole('button',{name:'Barbell row set 1 mark complete',exact:true}).click();
 await expect(weight).toHaveValue('100');await expect(reps).toHaveValue('8');
 await expect(page.getByRole('button',{name:'Barbell row set 1 mark incomplete',exact:true})).toHaveAttribute('aria-pressed','true');
 // Last time's warm-up stays a warm-up.
 await expect(page.getByRole('group',{name:'Barbell row set 1',exact:true}).locator('.set-badge')).toHaveText('W');
 // A row someone has started typing in is never filled for them.
 await page.getByRole('textbox',{name:/Barbell row set 2 weight/}).fill('90');
 await page.getByRole('button',{name:'Barbell row set 2 mark complete',exact:true}).click();
 await expect(page.locator('.set-issue')).toHaveText(/Type the reps you did\. The target is \d+–\d+\.$/);
});

const readSnapshot=page=>page.evaluate(()=>new Promise((ok,no)=>{const q=indexedDB.open('gym-tracker',1);q.onerror=()=>no(q.error);q.onsuccess=()=>{const db=q.result,r=db.transaction('snapshots','readonly').objectStore('snapshots').get('primary');r.onsuccess=()=>{db.close();ok(r.result)};r.onerror=()=>no(r.error);};}));
const setWeight=(page,set)=>page.getByLabel(new RegExp(`^Barbell row set ${set} weight in `));
const setReps=(page,set)=>page.getByLabel(`Barbell row set ${set} reps`,{exact:true});

test('an unticked set is left out by default',async({page})=>{
 await page.goto('/gym-tracker/');await enterSession(page);
 await logSet(page,'Barbell row',1,{w:60,r:8});
 await setWeight(page,2).fill('60');await setReps(page,2).fill('6');
 await page.getByRole('button',{name:'Finish workout',exact:true}).click();
 const review=page.locator('.session-review');
 await expect(review).toContainText("1 set has reps but isn't ticked.");
 await expect(review).toContainText('13 empty sets will be left out.');
 const include=page.getByRole('checkbox',{name:'Include them'});
 await expect(include).not.toBeChecked();await expect(include).toBeEnabled();
 await expect(review.locator('.stat').first()).toContainText('1');
 await page.getByRole('button',{name:'Save session',exact:true}).click();
 await expect(page.getByRole('heading',{name:/^Workout (complete|saved)$/})).toBeVisible();
 const data=await readSnapshot(page);
 expect(data.sessions[0].exercises[0].sets.map(s=>[s.w,s.r])).toEqual([[60,8]]);
});

test('the review checkbox includes sets that have reps but no tick',async({page})=>{
 await page.goto('/gym-tracker/');await enterSession(page);
 await logSet(page,'Barbell row',1,{w:60,r:8});
 await setWeight(page,2).fill('60');await setReps(page,2).fill('6');
 await page.getByRole('button',{name:'Finish workout',exact:true}).click();
 await page.locator('#review-notes').fill('Felt strong');
 const include=page.getByRole('checkbox',{name:'Include them'});
 await include.check();
 await expect(include).toBeChecked();await expect(include).toBeFocused();
 await expect(page.locator('.session-review .stat').first()).toContainText('2');
 await expect(page.locator('.session-review-list')).toContainText('60 × 8, 60 × 6');
 await expect(page.locator('#review-notes')).toHaveValue('Felt strong');
 await include.uncheck();await expect(page.locator('.session-review-list')).not.toContainText('60 × 6');
 await include.check();
 await page.getByRole('button',{name:'Save session',exact:true}).click();
 await expect(page.getByRole('heading',{name:/^Workout (complete|saved)$/})).toBeVisible();
 const data=await readSnapshot(page);
 expect(data.sessions[0].exercises[0].sets.map(s=>[s.w,s.r,s.completed])).toEqual([[60,8,true],[60,6,true]]);
 expect(data.sessions[0].notes).toBe('Felt strong');
});

test('with nothing ticked the review includes the sets that have reps',async({page})=>{
 await page.goto('/gym-tracker/');await enterSession(page);
 await setReps(page,1).fill('8');
 await page.getByRole('button',{name:'Finish workout',exact:true}).click();
 await expect(page.locator('.session-review')).toContainText("You didn't tick any sets, so every set with reps will be saved.");
 // One sentence, and no checkbox that looks like a choice but can't be changed.
 await expect(page.getByRole('checkbox',{name:'Include them'})).toHaveCount(0);
 await page.getByRole('button',{name:'Save session',exact:true}).click();
 await expect(page.getByRole('heading',{name:/^Workout (complete|saved)$/})).toBeVisible();
 expect((await readSnapshot(page)).sessions[0].exercises[0].sets.map(s=>s.r)).toEqual([8]);
});

test('an edited ticked set stays ticked and is saved',async({page})=>{
 await page.goto('/gym-tracker/');await enterSession(page);
 await logSet(page,'Barbell row',1,{w:60,r:8});
 await setWeight(page,1).fill('62.5');await setReps(page,1).fill('10');
 const done=page.getByRole('button',{name:'Barbell row set 1 mark incomplete',exact:true});
 await expect(done).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('[data-save-status]')).toHaveAttribute('data-state','saved');
 await page.reload();await enterSession(page);
 await expect(done).toHaveAttribute('aria-pressed','true');
 await setReps(page,1).fill('');
 await expect(page.getByRole('button',{name:'Barbell row set 1 mark complete',exact:true})).toHaveAttribute('aria-pressed','false');
 await setReps(page,1).fill('10');await page.getByRole('button',{name:'Barbell row set 1 mark complete',exact:true}).click();
 await saveSession(page);
 const set=(await readSnapshot(page)).sessions[0].exercises[0].sets[0];
 expect([set.w,set.r,set.completed]).toEqual([62.5,10,true]);
});

test('copy last sets keeps ticked sets and warm-up types',async({page})=>{
 await page.goto('/gym-tracker/');await enterSession(page);
 await openSetOptions(page,'Barbell row',1);
 await page.getByRole('dialog').getByRole('button',{name:'Warm-up',exact:true}).click();
 await closeSheet(page);
 await logSet(page,'Barbell row',1,{w:40,r:10});
 await logSet(page,'Barbell row',2,{w:80,r:8});
 await logSet(page,'Barbell row',3,{w:80,r:7});
 await saveSession(page);
 await startTemplate(page,'Pull A');
 await logSet(page,'Barbell row',2,{w:85,r:6});
 await page.getByRole('button',{name:'Copy last time'}).first().click();
 await expect(page.locator('#toast')).toHaveText('Copied 2 sets from last time');
 await expect(setWeight(page,1)).toHaveValue('40');await expect(setReps(page,1)).toHaveValue('10');
 await expect(page.getByRole('group',{name:'Barbell row set 1',exact:true}).locator('.set-badge')).toHaveText('W');
 await expect(setWeight(page,2)).toHaveValue('85');await expect(setReps(page,2)).toHaveValue('6');
 await expect(page.getByRole('button',{name:'Barbell row set 2 mark incomplete',exact:true})).toHaveAttribute('aria-pressed','true');
 await expect(setWeight(page,3)).toHaveValue('80');await expect(setReps(page,3)).toHaveValue('7');
 await expect(page.getByRole('button',{name:'Barbell row set 3 mark complete',exact:true})).toHaveAttribute('aria-pressed','false');
 await page.getByRole('button',{name:'Copy last time'}).first().click();
 await expect(page.locator('#toast')).toHaveText('No empty sets to fill');
});

test('progression hints can be disabled without changing draft',async({page})=>{
 await page.goto('/gym-tracker/');await enterSession(page);
 // No history: one line per card, not a "no suggestion" panel as well.
 const card=page.locator('details.ex').first();
 await expect(card.locator('.workout-previous')).toContainText('No history yet');
 await expect(card.locator('.progression-hint')).toHaveCount(0);
 await leaveSession(page);await page.getByRole('button',{name:'Settings',exact:true}).click();
 const toggle=page.locator('[data-act="progressiontoggle"]');
 await toggle.uncheck();
 await enterSession(page);await expect(page.locator('.progression-hint')).toHaveCount(0);
 await page.waitForTimeout(500);await page.reload();await enterSession(page);
 await leaveSession(page);await page.getByRole('button',{name:'Settings',exact:true}).click();await expect(page.locator('[data-act="progressiontoggle"]')).not.toBeChecked();
});

test('historical personal records appear without modifying sessions',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('ppl-tracker-v1',JSON.stringify({sessions:[{id:'pr1',date:'2026-10-01',dayId:'pullA',dayName:'Pull A',type:'pull',createdAt:1,notes:'',exercises:[{name:'Lat pulldown',unit:'lb',sets:[{w:100,r:8,completed:true,type:'working'}]}]}],body:[],custom:[],schedules:[],drafts:{},preferences:{}})));
 await page.goto('/gym-tracker/');
 await page.getByRole('button',{name:/progress/i}).first().click();await openDetails(page,'[data-disclosure=analytics]');await openDetails(page,'[data-disclosure=muscles]');
 await page.locator('.subnav [data-destination="lifts"]').click();
 await expect(page.getByRole('heading',{name:'Personal records',exact:true})).toBeVisible();
 await expect(page.locator('.pr-summary')).toContainText('Heaviest');
});

test('dashboard filters training data and displays empty states',async({page})=>{
 await seedSession(page);
 await page.goto('/gym-tracker/');
 await expect(page.getByRole('heading',{name:'Today',exact:true})).toBeVisible();
 await page.getByRole('button',{name:/progress/i}).first().click();await openDetails(page,'[data-disclosure=analytics]');await openDetails(page,'[data-disclosure=muscles]');
 await expect(page.getByText('Training analytics')).toBeVisible({timeout:15000});
 await expect(page.getByText('No training sessions match these filters.')).toHaveCount(0);
 await openAnalyticsFilters(page);
 // A range with nothing in it says so; the one logged session is from 2026.
 await page.locator('[data-analytics="from"]').fill('2099-01-01');
 await expect(page.locator('[data-analytics="from"]')).toHaveValue('2099-01-01');
 await expect(page.getByText('No training sessions match these filters.')).toBeVisible();
});

test('v4 backup round trip preserves paused timer and exercise settings',async({page})=>{
 await page.goto('/gym-tracker/');await enterSession(page);
 await openExerciseOptions(page,0);
 await openSetup(page);
 await page.locator('[data-f="exrest"]').first().fill('125');
 await openSetup(page);
 await page.locator('[data-f="increment"]').first().fill('2.5');
 await closeSheet(page);
 await page.getByRole('spinbutton',{name:/Barbell row set 1 reps/}).fill('8');
 await openSetOptions(page,'Barbell row',1);
 await page.getByRole('spinbutton',{name:/Barbell row set 1 RIR/}).fill('2');
 await closeSheet(page);
 await page.getByRole('button',{name:/Barbell row set 1 mark complete/}).click();
 const dialog=await openRestTimer(page);
 await dialog.locator('[data-act="timerpause"]').click();
 await page.getByRole('button',{name:'Close rest timer'}).click();
 await openNested(page,'data');
 await page.locator('[data-act="export"]').click();
 const backup=JSON.parse(await page.locator('#exportOut').inputValue());
 expect(backup.drafts.pullA.restTimer.pausedRemainingMs).toBeGreaterThan(0);
 expect(backup.drafts.pullA.ex[0].restSeconds).toBe(125);
 expect(backup.drafts.pullA.ex[0].sets[0].rir).toBe(2);
});

test('v4 import restores preferences, merge and replace obey defaults',async({page})=>{
 await page.goto('/gym-tracker/');await enterSession(page);
 await openNested(page,'data');
 await page.locator('[data-act="export"]').click();
 const original=JSON.parse(await page.locator('#exportOut').inputValue());
 original.preferences.exerciseDefaults={"name:barbell row":{restSeconds:145,loadIncrement:2.5,incrementUnit:"kg"}};
 original.preferences.progressionEnabled=false;
 await page.locator('[data-disclosure=paste-backup]>summary').click();await page.locator('#importText').fill(JSON.stringify(original));
 await page.locator('#importMode').selectOption('replace');
 await page.locator('[data-act="import"]').click();
 await expect(page.locator('#importResult')).toContainText('Replacing deletes what is on this device now');
 await page.getByRole('button',{name:'Replace all data',exact:true}).click();
 await expect(page.locator('#importResult')).toContainText('Replaced local data');
 await page.reload();await enterSession(page);
 await leaveSession(page);
 await page.getByRole('button',{name:'Settings',exact:true}).click();await expect(page.locator('[data-act="progressiontoggle"]')).not.toBeChecked();await enterSession(page);await openExerciseOptions(page,0);
 await expect(page.locator('[data-f="exrest"]').first()).toHaveValue('145');
});

test('date, workout and exercise filters scope both PR and volume metrics',async({page})=>{
 test.setTimeout(75000);
 const fixture={sessions:[{id:'mixed',dayId:'pushA',dayName:'Push A',type:'push',date:'2026-10-12',createdAt:1,notes:'',exercises:[{name:'Bench',unit:'kg',sets:[{w:50,r:10,type:'working',completed:true}]},{name:'Row',unit:'kg',sets:[{w:100,r:10,type:'working',completed:true}]}]},{id:'old',dayId:'pullA',dayName:'Pull A',type:'pull',date:'2026-09-01',createdAt:2,notes:'',exercises:[{name:'Bench',unit:'kg',sets:[{w:200,r:10,type:'working',completed:true}]}]}],body:[],custom:[],drafts:{},schedules:[],preferences:{}};
 await page.addInitScript(v=>localStorage.setItem('ppl-tracker-v1',JSON.stringify(v)),fixture);
 await page.goto('/gym-tracker/');
 await expect(page.locator('#status')).toHaveAttribute('data-storage','idb',{timeout:20000});
 await page.getByRole('button',{name:/progress/i}).first().click();await openDetails(page,'[data-disclosure=analytics]');await openDetails(page,'[data-disclosure=muscles]');
 await openAnalyticsFilters(page);
 await page.locator('[data-analytics="from"]').fill('2026-10-01');
 await openAnalyticsFilters(page);
 await page.locator('[data-analytics="workout"]').selectOption('pushA');
 await openAnalyticsFilters(page);
 await page.locator('[data-analytics="exercise"]').selectOption('Bench');
 await expect(page.locator('.analytics-dashboard')).toContainText('500');
 // Lifts shares the same filters; its records follow the selected range, workout and exercise.
 await page.locator('.subnav [data-destination="lifts"]').click();
 await expect(page.locator('.pr-summary')).toContainText('500');
 await expect(page.locator('.pr-summary')).not.toContainText('1000');
 await page.locator('.subnav [data-destination="progress"]').click();
 await openAnalyticsFilters(page);
 await page.locator('[data-analytics="exercise"]').selectOption('');
 await expect(page.locator('.analytics-dashboard')).toContainText('1500');
});

test('autosave displays confirmed state and offers recovery on cross-tab conflict',async({browser})=>{
 const context=await browser.newContext();
 const a=await context.newPage(), b=await context.newPage();
 await a.goto('/gym-tracker/');await enterSession(a);await b.goto('/gym-tracker/');await enterSession(b);
 await a.getByRole('spinbutton',{name:/Barbell row set 1 reps/}).fill('9');
 await expect(a.locator('[data-save-status]')).toHaveAttribute('data-state','saved');
 await b.getByRole('spinbutton',{name:/Barbell row set 1 reps/}).fill('10');
 await expect(b.locator('[data-save-status]')).toHaveAttribute('data-state','conflict');
 await expect(b.locator('[data-act="recoverbackup"]')).toBeVisible();
 await b.locator('[data-act="recoverbackup"]').click();
 await expect(b.locator('#exportOut')).not.toBeEmpty();
 await context.close();
});

test('large history renders bounded accessible chart elements',async({page})=>{
 test.setTimeout(75000);
 const fixture={sessions:Array.from({length:1200},(_,i)=>({id:'large-'+i,dayId:'pullA',dayName:'Pull A',type:'pull',date:'2026-10-12',createdAt:i,exercises:[{name:'Lat pulldown',unit:'kg',sets:[{w:50+i%20,r:10}]}]})),body:[],custom:[],drafts:{},preferences:{},schedules:[]};
 await page.addInitScript(v=>localStorage.setItem('ppl-tracker-v1',JSON.stringify(v)),fixture);
 await page.goto('/gym-tracker/');
 await expect(page.locator('#status')).toHaveAttribute('data-storage','idb',{timeout:20000});
 const started=Date.now();
 await page.getByRole('button',{name:/progress/i}).first().click();await openDetails(page,'[data-disclosure=analytics]');await openDetails(page,'[data-disclosure=muscles]');
 await expect(page.getByText('Training analytics')).toBeVisible({timeout:20000});
 // Every session shares one date, so the per-session lift trend carries the large chart.
 await page.locator('.subnav [data-destination="lifts"]').click();
 const count=await page.locator('.chart circle').count();
 expect(count).toBeLessThanOrEqual(720);
 await expect(page.locator('.chart svg').first()).toHaveAttribute('tabindex','0');
 expect(Date.now()-started).toBeLessThan(15000);
});

// Browser performance budgets: actual Progress interaction and DOM size,
// including the IndexedDB migration path with representative exercise mixes.
// Each data size is reported in CI for longitudinal comparison.
for(const count of [1000,10000]){
 test('analytics remains accurate and bounded with '+count+' realistic sessions',async({page,browserName})=>{
  test.skip(count===10000&&browserName!=='chromium','10k stress profile runs in Chromium; 1k runs in every engine');
  test.setTimeout(120000);
  await page.addInitScript(n=>{
   const sessions=Array.from({length:n},(_,i)=>({
    id:'perf-'+i,dayId:i%2?'pushA':'pullA',dayName:i%2?'Push A':'Pull A',
    date:'2026-10-'+String(1+i%28).padStart(2,'0'),createdAt:i,
    exercises:[
     {name:'Lat pulldown',unit:'kg',sets:[{w:50,r:10,type:'working',completed:true},{w:20,r:10,type:'warmup',completed:true},{w:30,r:8,type:'drop',completed:true}]},
     {name:'Bench',unit:'kg',sets:[{w:40,r:5,type:'working',completed:true}]}
    ]
   }));
   localStorage.setItem('ppl-tracker-v1',JSON.stringify({sessions,body:[],custom:[],drafts:{},schedules:[],preferences:{}}));
  },count);
  const navigationStart=Date.now();
  await page.goto('/gym-tracker/');
  await expect(page.locator('#status')).toHaveAttribute('data-storage','idb',{timeout:90000});
  const hydratedMs=Date.now()-navigationStart;
  const renderStart=Date.now();
  await page.getByRole('button',{name:/progress/i}).first().click();await openDetails(page,'[data-disclosure=analytics]');await openDetails(page,'[data-disclosure=muscles]');
  await expect(page.locator('.analytics-dashboard')).toBeVisible({timeout:60000});
  const renderMs=Date.now()-renderStart;
  const stats=page.locator('.analytics-dashboard .stat b');
  await expect(stats.nth(0)).toHaveText(String(count));
  await expect(stats.nth(1)).toHaveText(String(count*2));
  await expect(stats.nth(2)).toHaveText((count*940).toLocaleString('en-US'));
  const circles=await page.locator('.chart circle').count();
  expect(circles).toBeLessThanOrEqual(720);
  await expect(page.locator('.chart svg').first()).toHaveAttribute('tabindex','0');
 await openAnalyticsFilters(page);
  await page.locator('[data-analytics="exercise"]').selectOption('Lat pulldown');
  await expect(stats.nth(1)).toHaveText(String(count));
  await expect(stats.nth(2)).toHaveText((count*740).toLocaleString('en-US'));
  console.log('analytics-benchmark',JSON.stringify({browser:browserName,sessions:count,hydratedMs,renderMs,circles}));
  expect(renderMs).toBeLessThan(count===10000?30000:15000);
 });
}

test('calendar events migrate to IndexedDB and survive reload without inferred missed days',async({page})=>{
 const event={id:'skip-1',date:'2026-03-30',type:'skipped',workoutId:'pullA',updatedAt:'2026-03-30T12:00:00Z'};
 await page.addInitScript(e=>localStorage.setItem('ppl-tracker-v1',JSON.stringify({sessions:[],body:[],custom:[],drafts:{},schedules:[],preferences:{},calendarEvents:[e]})),event);
 await page.goto('/gym-tracker/');
 await expect(page.locator('#status')).toHaveAttribute('data-storage','idb',{timeout:20000});
 const snapshot=()=>page.evaluate(async()=>new Promise((resolve,reject)=>{
  const r=indexedDB.open('gym-tracker',1);
  r.onerror=()=>reject(r.error);
  r.onsuccess=()=>{const db=r.result,tx=db.transaction('snapshots','readonly'),q=tx.objectStore('snapshots').get('primary');
   q.onsuccess=()=>{db.close();resolve(q.result)};
   q.onerror=()=>reject(q.error);
  };
 }));
 await expect.poll(async()=>(await snapshot()).calendarEvents?.length).toBe(1);
 expect((await snapshot()).calendarEvents[0]).toEqual(event);
 await page.reload();
 await expect(page.locator('#status')).toHaveAttribute('data-storage','idb');
 expect((await snapshot()).calendarEvents).toEqual([event]);
 await expect(page.getByRole('heading',{name:'Choose how you train'})).toBeVisible();
});

test('navigation clicked during startup is honored after IndexedDB hydration', async ({page})=>{
 let unblockProgram,programRequested;
 const requested=new Promise(resolve=>{programRequested=resolve;});
 const unblock=new Promise(resolve=>{unblockProgram=resolve;});
 await page.route('**/ppl-default-workouts.json',async route=>{
   programRequested();
   await unblock;
   await route.continue();
 });
 await page.goto('/gym-tracker/',{waitUntil:'domcontentloaded'});
 await requested;
 await page.locator('nav.tabs button[data-tab="progress"]').click();
 await expect(page.locator('nav.tabs button[data-tab="progress"]')).toHaveAttribute('aria-current','page');
 unblockProgram();
 await expect(page.locator('.page-intro')).toBeVisible();
 await page.locator('#app .subnav button[data-destination="history"]').click();
 await expect(page.locator('nav.tabs button[data-tab="progress"]')).toHaveAttribute('aria-current','page');
 await expect(page.locator('#app')).toContainText('No sessions yet');
});

test('completed session, draft cleanup and cursor survive immediate reload atomically',async({page})=>{
 await page.goto('/gym-tracker/');
 await page.locator('nav.tabs [data-tab=plan]').click();
 await page.locator('[data-act=manageschedules]').click();
 await page.locator('[data-act=activateschedule][data-id=starter-ppl]').click();
 await enterSession(page);
 await logSet(page,'Barbell row',1,{r:8});
 // One set of fifteen: the plan moves on only when they say the session counts.
 await page.getByRole('button',{name:'Finish workout',exact:true}).click();
 await page.getByRole('checkbox',{name:/as done and move the plan on/}).check();
 await page.getByRole('button',{name:'Save session',exact:true}).click();
 await expect(page.getByText('Session saved')).toBeVisible();
 // Confirm the atomic IndexedDB snapshot, rather than assuming a toast also
 // guarantees the newly opened page has hydrated the same persisted revision.
 const readSnapshot=()=>page.evaluate(async()=>new Promise((resolve,reject)=>{
   const open=indexedDB.open('gym-tracker',1);
   open.onsuccess=()=>{const db=open.result,tx=db.transaction('snapshots','readonly');
     const request=tx.objectStore('snapshots').get('primary');
     request.onsuccess=()=>{const value=request.result;db.close();resolve(value);};
     request.onerror=()=>reject(request.error);
   };
   open.onerror=()=>reject(open.error);
 }));
 await expect.poll(async()=>{const snapshot=await readSnapshot();return snapshot?.sessions?.length??0;}).toBe(1);
 const saved=await readSnapshot();
 expect(saved.drafts?.pullA).toBeUndefined();
 await page.reload();await expect(page.locator('#status')).toContainText(/Saved/);
 await expect.poll(async()=>{const snapshot=await readSnapshot();return snapshot?.sessions?.length??0;}).toBe(1);
 await openNested(page,'history');
 await expect(page.locator('details.hist')).toHaveCount(1);
 await page.locator('nav.tabs [data-tab=home]').click();
 await expect(page.locator('.today-workout')).toContainText('Next up: Push A');
});

test('PWA metadata and all icons resolve under GitHub Pages subpath',async({page})=>{
 await page.goto('/gym-tracker/');
 const url=await page.locator('link[rel="manifest"]').getAttribute('href');
 expect(url).toBe('./manifest.webmanifest');
 const response=await page.request.get(new URL(url,page.url()).toString());
 expect(response.ok()).toBeTruthy();
 const manifest=await response.json();
 expect(manifest.start_url).toBe('./');
 expect(manifest.scope).toBe('./');
 expect(manifest.display).toBe('standalone');
 expect(manifest.icons.some(x=>x.purpose==='maskable')).toBeTruthy();
 for(const icon of manifest.icons){
   const asset=await page.request.get(new URL(icon.src,response.url()).toString());
   expect(asset.ok()).toBeTruthy();
   expect(asset.headers()['content-type']).toMatch(/image\/png/);
   const bytes=await asset.body();
   expect(bytes.subarray(0,8).toString('hex')).toBe('89504e470d0a1a0a');
   const [width,height]=icon.sizes.split('x').map(Number);
   expect(bytes.readUInt32BE(16)).toBe(width);
   expect(bytes.readUInt32BE(20)).toBe(height);
 }
 await expect(page.getByRole('heading',{name:'Today',exact:true})).toBeVisible();
});

test('service worker caches app shell and preserves draft on offline reload',async({page,context})=>{
 await page.goto('/gym-tracker/');await enterSession(page);
 await expect(page.getByRole('heading',{name:'Pull A',exact:true})).toBeVisible();
 await page.evaluate(()=>navigator.serviceWorker.ready);
 await page.reload();await enterSession(page);
 await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBeTruthy();
 await page.getByRole('spinbutton',{name:/Barbell row set 1 reps/}).fill('9');
 await expect(page.locator('[data-save-status]')).toHaveAttribute('data-state','saved');
 await context.setOffline(true);
 await page.reload();await enterSession(page);
 await expect(page.getByRole('heading',{name:'Pull A',exact:true})).toBeVisible();
 await expect(page.getByRole('spinbutton',{name:/Barbell row set 1 reps/})).toHaveValue('9');
 await expect(page.locator('#pwa-status')).toContainText(/offline/i);
 await context.setOffline(false);
});


test('edit completed workout atomically without advancing schedule or losing metadata',async({page})=>{
 await page.goto('/gym-tracker/');await enterSession(page);
 await expect(page.locator('.session-toolbar')).toBeVisible();
 await logSet(page,'Barbell row',1,{r:9});
 await expect(page.locator('[data-save-status]')).toHaveAttribute('data-state','saved');
 await saveSession(page);
 await expect(page.getByText('Session saved')).toBeVisible();
 const snapshot=await page.evaluate(async()=>{
  const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('gym-tracker');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
  return await new Promise((resolve,reject)=>{const tx=db.transaction('snapshots');const r=tx.objectStore('snapshots').get('primary');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
 });
 await page.locator('details.hist').first().evaluate(el=>el.open=true);
 await page.getByRole('button',{name:'Edit session'}).click();
 await page.getByRole('spinbutton',{name:/Barbell row set 1 reps/}).fill('12');
 await page.getByRole('button',{name:'Cancel'}).click();
 await page.locator('details.hist').first().evaluate(el=>el.open=true);
 await page.getByRole('button',{name:'Edit session'}).click();
 await expect(page.getByRole('spinbutton',{name:/Barbell row set 1 reps/})).toHaveValue('9');
 await page.getByRole('spinbutton',{name:/Barbell row set 1 reps/}).fill('12');
 await page.getByRole('textbox',{name:'Saved session notes'}).fill('Corrected session');
 await page.getByRole('button',{name:'Save changes'}).click();
 await page.locator('details.hist').first().evaluate(el=>el.open=true);
 await expect(page.getByText('Corrected session')).toBeVisible();
 await page.reload();await enterSession(page);
 await openNested(page,'history');
 await page.locator('details.hist').first().evaluate(el=>el.open=true);
 await page.getByRole('button',{name:'Edit session'}).click();
 await expect(page.getByRole('spinbutton',{name:/Barbell row set 1 reps/})).toHaveValue('12');
 const after=await page.evaluate(async()=>{
  const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('gym-tracker');r.onsuccess=()=>resolve(r.result)});
  return await new Promise(resolve=>{const tx=db.transaction('snapshots');const r=tx.objectStore('snapshots').get('primary');r.onsuccess=()=>resolve(r.result)});
 });
 expect(after.sessions[0].id).toBe(snapshot.sessions[0].id);
 expect(after.sessions[0].createdAt).toBe(snapshot.sessions[0].createdAt);
 expect(after.schedules).toEqual(snapshot.schedules);
 expect(after.sessions[0].exercises[0].sets[0].r).toBe(12);
});


test('concurrent saved-session edits reject stale commits without data loss',async({browser})=>{
 const context=await browser.newContext();
 try{
  const a=await context.newPage();
  await a.goto('/gym-tracker/');await enterSession(a);
  await logSet(a,'Barbell row',1,{r:8});
  await expect(a.locator('[data-save-status]')).toHaveAttribute('data-state','saved');
  await saveSession(a);
  await expect(a.getByText('Session saved')).toBeVisible();
  const b=await context.newPage();
  await b.goto('/gym-tracker/');
  await openNested(b,'history');
  await b.locator('details.hist').first().evaluate(el=>el.open=true);
 await b.getByRole('button',{name:'Edit session'}).click();
  await b.getByRole('spinbutton',{name:/Barbell row set 1 reps/}).fill('10');
  await a.locator('details.hist').first().evaluate(el=>el.open=true);
 await a.getByRole('button',{name:'Edit session'}).click();
  await a.getByRole('spinbutton',{name:/Barbell row set 1 reps/}).fill('12');
  await a.getByRole('button',{name:'Save changes'}).click();
  await expect(a.getByText('Session updated')).toBeVisible();
  await b.getByRole('button',{name:'Save changes'}).click();
  await expect(b.getByText(/Could not save changes/)).toBeVisible();
  // Read the persisted snapshot after the accepted write, rather than
  // inferring persistence from a transient toast in either tab.
  const persisted=async()=>b.evaluate(async()=>new Promise((resolve,reject)=>{
    const open=indexedDB.open('gym-tracker',1);
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>{
      const db=open.result,tx=db.transaction('snapshots','readonly');
      const request=tx.objectStore('snapshots').get('primary');
      request.onsuccess=()=>{const result=request.result;db.close();resolve(result);};
      request.onerror=()=>reject(request.error);
    };
  }));
  await expect.poll(async()=>{
    const saved=await persisted();
    return saved?.sessions?.[0]?.exercises?.[0]?.sets?.[0]?.r;
  }).toBe(12);
  await b.reload();
  // Firefox may complete navigation before async IndexedDB hydration. Verify
  // a completed app render before looking for the historical session.
  await expect(b.locator('.today-workout')).toBeVisible();
  await openNested(b,'history');
  await expect(b.locator('details.hist')).toHaveCount(1);
  await b.locator('details.hist').first().evaluate(el=>el.open=true);
  await b.getByRole('button',{name:'Edit session'}).click();
  await expect(b.getByRole('spinbutton',{name:/Barbell row set 1 reps/})).toHaveValue('12');
 }finally{await context.close();}
});


test('exercise search filters default workouts without modifying saved drafts',async({page})=>{
 await page.goto('/gym-tracker/');await enterSession(page);await page.getByRole('spinbutton',{name:/Barbell row set 1 reps/}).fill('9');await library(page);await page.locator('.subnav [data-destination="exercises"]').click();
 const search=page.getByRole('searchbox',{name:'Search exercises'});
 await search.fill('Lat pulldown');
 // Grip variations also contain "lat pulldown", so check the count matches the visible rows.
 await expect(page.locator('[data-exercise-search-count]')).toContainText(/^\d+ of \d+ exercises shown$/);
 const shown=Number((await page.locator('[data-exercise-search-count]').innerText()).split(' ')[0]);
 expect(shown).toBeLessThan(10);
 await expect(page.locator('.exercise-library li:visible')).toHaveCount(shown);
 await expect(page.locator('.exercise-library li:visible').filter({has:page.getByText('Lat pulldown',{exact:true})})).not.toHaveCount(0);
 await search.fill('unmatched exercise xyz');
 await expect(page.getByText('No matching exercises.')).toBeVisible();
 await search.fill('');
 await enterSession(page);
 await expect(page.locator('[data-save-status]')).toHaveAttribute('data-state','saved');
 await page.reload();await enterSession(page);
 await expect(page.getByRole('spinbutton',{name:/Barbell row set 1 reps/})).toHaveValue('9');
});
test('workout editor supports searchable rows and exercise suggestions',async({page})=>{
 await page.goto('/gym-tracker/');
 await library(page);
 await page.locator('[data-act="newworkout"]').click();
 const exercise=page.getByLabel('Exercise 1 name');
 await exercise.fill('Lat pulldown');
 const matches=await page.locator('#exercise-name-suggestions option').evaluateAll(opts=>opts.map(o=>o.value));
 expect(matches).toContain('Lat pulldown');
 const search=page.getByRole('searchbox',{name:'Search exercises'});
 await search.fill('unmatched');
 await expect(page.getByText('No matching exercises.')).toBeVisible();
 await page.getByRole('button',{name:'Clear search'}).click();
 await expect(exercise).toHaveValue('Lat pulldown');
});

test('calendar month/week navigation, status labels and exact adherence survive reload',async({page})=>{
 const sessions=[{id:'cal-training',date:'2026-03-29',dayId:'pullA',dayName:'Pull A',type:'pull',createdAt:1,notes:'',exercises:[{name:'Lat pulldown',unit:'kg',sets:[{w:50,r:10}]}]}];
 const calendarEvents=[{id:'cal-skipped',date:'2026-03-30',type:'skipped',workoutId:'pullA',updatedAt:'2026-03-30T12:00:00Z'}];
 await page.addInitScript(v=>localStorage.setItem('ppl-tracker-v1',JSON.stringify(v)),{sessions,calendarEvents,body:[],custom:[],drafts:{},schedules:[{id:'plan',name:'Weekly',mode:'weekly',days:['pullA',null,'pushA',null,'legsA',null,null],cursor:0}],preferences:{activeScheduleId:'plan'}});
 await page.goto('/gym-tracker/');
 await expect(page.locator('#status')).toHaveAttribute('data-storage','idb',{timeout:20000});
 await openNested(page,'history');await page.locator('[data-act="historymode"][data-mode="calendar"]').click();
 await expect(page.locator('.training-calendar')).toBeVisible();
 // Navigate to March 2026 without dependence on CI runner local date.
 for(let i=0;i<14;i++){
  const month=await page.locator('.training-calendar h2').innerText();
  if(month==='March 2026')break;
  const current=new Date(Date.parse(month+' 1, 12:00:00 UTC'));
  if(Number.isNaN(current.getTime()))throw Error('Invalid displayed month: '+month);
  const direction=current.getUTCFullYear()>2026||(current.getUTCFullYear()===2026&&current.getUTCMonth()>2)?'Previous month':'Next month';
  await page.getByRole('button',{name:direction}).click();
 }
 await expect(page.locator('.training-calendar h2')).toHaveText('March 2026');
 await expect(page.locator('[data-calendar-date="2026-03-29"]')).toContainText('completed');
 await expect(page.locator('[data-calendar-date="2026-03-30"]')).toContainText('skipped');
 await expect(page.locator('[data-calendar-date="2026-03-31"]')).toContainText('rest');
 await expect(page.locator('.training-calendar')).toContainText('Planned days done: 50%');
 await page.locator('[data-calendar-date="2026-03-29"]').click();
 await expect(page.locator('.calendar-detail')).toContainText('Pull A');
 await page.getByRole('combobox',{name:'Calendar view'}).selectOption('week');
 await expect(page.locator('.calendar-day')).toHaveCount(7);
 await page.getByRole('button',{name:'Next month'}).click();
 await expect(page.locator('.calendar-day')).toHaveCount(7);
 await page.reload();
 await openNested(page,'history');await page.locator('[data-act="historymode"][data-mode="calendar"]').click();
 await expect(page.locator('.training-calendar')).toBeVisible();
});

test('known exercises carry semantic IDs while custom names remain valid after reload',async({page})=>{
 await page.goto('/gym-tracker/');await enterSession(page);
 await expect(page.getByRole('heading',{name:'Pull A',exact:true})).toBeVisible();
 await logSet(page,'Barbell row',1,{r:8});
 await expect(page.locator('[data-save-status]')).toHaveAttribute('data-state','saved');
 await saveSession(page);
 await expect(page.getByText('Session saved')).toBeVisible();
 const snapshot=()=>page.evaluate(async()=>new Promise((resolve,reject)=>{
  const open=indexedDB.open('gym-tracker',1);
  open.onerror=()=>reject(open.error);
  open.onsuccess=()=>{const db=open.result,tx=db.transaction('snapshots','readonly'),request=tx.objectStore('snapshots').get('primary');
   request.onsuccess=()=>{db.close();resolve(request.result)};
   request.onerror=()=>reject(request.error);
  };
 }));
 const before=await snapshot();
 expect(before.sessions[0].exercises[0].exerciseId).toBe('catalog:barbell-row');
 await page.reload();await enterSession(page);
 await openNested(page,'history');
 await expect(page.locator('details.hist')).toHaveCount(1);
 expect((await snapshot()).sessions[0].exercises[0].exerciseId).toBe('catalog:barbell-row');
});

test('muscle analytics updates after session corrections and excludes warmups',async({page})=>{
 const fixture={sessions:[{id:'muscle-test',dayId:'pushA',dayName:'Push A',type:'push',date:'2026-03-30',createdAt:1,notes:'',exercises:[
  {name:'Barbell bench press',unit:'kg',sets:[{w:100,r:10,type:'working',completed:true},{w:40,r:8,type:'warmup',completed:true}]},
  {name:'Mystery lift',unit:'kg',sets:[{w:20,r:10,type:'working',completed:true}]}
 ]}],body:[],custom:[],drafts:{},preferences:{},schedules:[]};
 await page.addInitScript(v=>localStorage.setItem('ppl-tracker-v1',JSON.stringify(v)),fixture);
 await page.goto('/gym-tracker/');
 await expect(page.locator('#status')).toHaveAttribute('data-storage','idb',{timeout:20000});
 await page.getByRole('button',{name:/progress/i}).first().click();await openDetails(page,'[data-disclosure=analytics]');await openDetails(page,'[data-disclosure=muscles]');
 await expect(page.locator('.muscle-analytics')).toBeVisible();
 await expect(page.locator('.muscle-analytics')).toContainText('2');
 await expect(page.locator('.muscle-analytics')).toContainText('Primary');
 await expect(page.locator('.muscle-analytics')).toContainText('Secondary (0.5)');
 await expect(page.locator('.muscle-analytics')).toContainText('Unknown');
 await expect(page.locator('.muscle-analytics')).toContainText('Log this at least twice to see a trend line.');
 await openNested(page,'history');
 await page.locator('details.hist').first().evaluate(el=>el.open=true);
 await page.getByRole('button',{name:'Edit session'}).click();
 await page.getByRole('spinbutton',{name:/Barbell bench press set 1 reps/}).fill('12');
 await page.getByRole('button',{name:'Save changes'}).click();
 await page.getByRole('button',{name:/progress/i}).first().click();await openDetails(page,'[data-disclosure=analytics]');await openDetails(page,'[data-disclosure=muscles]');
 await expect(page.locator('.muscle-analytics')).toContainText('1200');
 await page.reload();
 await page.getByRole('button',{name:/progress/i}).first().click();await openDetails(page,'[data-disclosure=analytics]');await openDetails(page,'[data-disclosure=muscles]');
 await expect(page.locator('.muscle-analytics')).toContainText('1200');
});
