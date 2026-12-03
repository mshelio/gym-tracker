const {test,expect}=require('@playwright/test');
const {enterSession,openExerciseOptions,closeSheet,saveSession}=require('./flow-helpers.cjs');
const readSnapshot=page=>page.evaluate(()=>new Promise((ok,no)=>{const q=indexedDB.open('gym-tracker',1);q.onerror=()=>no(q.error);q.onsuccess=()=>{const db=q.result,r=db.transaction('snapshots','readonly').objectStore('snapshots').get('primary');r.onsuccess=()=>{db.close();ok(r.result)};r.onerror=()=>no(r.error);};}));

test('Settings offers metric or imperial units',async({page})=>{
 await page.goto('/gym-tracker/');
 await page.getByRole('button',{name:'Settings',exact:true}).click();
 const units=page.getByLabel('Units');
 await expect(units.locator('option')).toHaveText(['Metric (kg, m)','Imperial (lb, yd)']);
 await units.selectOption('kg');await expect(page.locator('#toast')).toHaveText('Preference saved');
 expect((await readSnapshot(page)).preferences.defaultUnit).toBe('kg');
});

test('a distance exercise can count yards, and the unit is saved with the session',async({page})=>{
 await page.goto('/gym-tracker/');await enterSession(page);
 await openExerciseOptions(page,0);
 const counts=page.getByRole('dialog').getByLabel('What Barbell row counts');
 // Imperial lists yards before metres.
 await expect(counts.locator('option')).toHaveText(['Reps','Time (seconds)','Distance (yards)','Distance (meters)']);
 await counts.selectOption('distance-yd');
 await closeSheet(page);
 const amount=page.getByRole('spinbutton',{name:'Barbell row set 1 yards',exact:true});
 await amount.fill('40');
 await page.getByRole('button',{name:'Barbell row set 1 mark complete',exact:true}).click();
 await expect(page.getByRole('button',{name:'Barbell row set 1 mark incomplete',exact:true})).toHaveAttribute('aria-pressed','true');
 await saveSession(page);
 const ex=(await readSnapshot(page)).sessions[0].exercises.find(e=>e.name==='Barbell row');
 expect(ex).toMatchObject({measure:'distance',distanceUnit:'yd'});
 expect(ex.sets[0].r).toBe(40);
});
