const {test,expect}=require('@playwright/test');
const {enterSession,openNested,saveSession,openExerciseOptions,openSetOptions,closeSheet}=require('./flow-helpers.cjs');
test('superset alternates exercises, rests after a round, and backs up failure tracking',async({page})=>{
 await page.goto('/gym-tracker/');await enterSession(page);
 await page.getByRole('button',{name:'Workout options',exact:true}).click();await page.locator('.training-rest>summary').click();await page.locator('[data-f=supersetRoundRest]').selectOption('45');await closeSheet(page);
 await openExerciseOptions(page,0);await page.locator('[data-act=supersetpair][data-i="0"]').check();await closeSheet(page);
 await page.getByRole('spinbutton',{name:'Barbell row set 1 reps',exact:true}).fill('8');
 await openSetOptions(page,'Barbell row',1);await page.locator('.sheet [data-disclosure=set-more]>summary').click();await page.locator('[data-act=setfailure][data-i="0"][data-j="0"]').check();await closeSheet(page);
 await page.getByRole('button',{name:'Barbell row set 1 mark complete',exact:true}).click();
 await expect(page.locator('[data-exercise-id=base-1]')).toHaveAttribute('open','');
 await expect(page.locator('.rest-bar')).toHaveCount(0);
 await page.getByRole('spinbutton',{name:'Lat pulldown set 1 reps',exact:true}).fill('8');
 await page.getByRole('button',{name:'Lat pulldown set 1 mark complete',exact:true}).click();
 await expect(page.locator('[data-exercise-id=base-0]')).toHaveAttribute('open','');
 await expect(page.locator('[data-timer=rest]')).toHaveText(/00:4/);
 await openNested(page,'data');await page.locator('[data-act=export]').click();
 const backup=JSON.parse(await page.locator('#exportOut').inputValue());
 expect(backup.drafts.pullA.ex[0].supersetNext).toBe(true);expect(backup.drafts.pullA.ex[0].sets[0].toFailure).toBe(true);expect(backup.drafts.pullA.ex[0].sets[0].rir).toBe(0);expect(backup.drafts.pullA.supersetRoundRest).toBe(45);
 await enterSession(page);await saveSession(page);await openNested(page,'data');await page.locator('[data-act=export]').click();const saved=JSON.parse(await page.locator('#exportOut').inputValue()).sessions[0];expect(saved.exercises[0].sets[0].toFailure).toBe(true);expect(saved.supersetRoundRest).toBe(45);
});
test('a three-exercise superset runs each round in order, then rests',async({page})=>{
 await page.goto('/gym-tracker/');await enterSession(page);
 await openExerciseOptions(page,0);await page.locator('[data-act=supersetpair][data-i="0"]').check();await closeSheet(page);
 await openExerciseOptions(page,1);await page.locator('[data-act=supersetpair][data-i="1"]').check();await closeSheet(page);
 const block=page.locator('.superset-block');
 await expect(block).toHaveCount(1);await expect(block.locator('details.ex')).toHaveCount(3);await expect(block).toContainText('Round 1 of 3');
 for(const [name,next] of [['Barbell row','base-1'],['Lat pulldown','base-2']]){
  await page.getByRole('spinbutton',{name:`${name} set 1 reps`,exact:true}).fill('8');
  await page.getByRole('button',{name:`${name} set 1 mark complete`,exact:true}).click();
  await expect(page.locator(`[data-exercise-id=${next}]`)).toHaveAttribute('open','');
  await expect(page.locator('.rest-bar')).toHaveCount(0);
 }
 await page.getByRole('spinbutton',{name:'Seated cable row set 1 reps',exact:true}).fill('10');
 await page.getByRole('button',{name:'Seated cable row set 1 mark complete',exact:true}).click();
 await expect(page.locator('[data-exercise-id=base-0]')).toHaveAttribute('open','');
 await expect(page.locator('[data-timer=rest]')).toHaveText(/01:[23]/);
 await expect(block).toContainText('Round 2 of 3');
});
test('a drop chain uses the chosen percentage and count',async({page})=>{
 await page.goto('/gym-tracker/');await enterSession(page);
 await page.getByRole('textbox',{name:'Barbell row set 1 weight in pounds',exact:true}).fill('100');
 await openSetOptions(page,'Barbell row',1);
 await page.locator('.drop-chain>summary').click();
 await page.locator('[data-act=droppercent][data-i="0"][data-j="0"]').selectOption('25');
 await page.locator('[data-act=dropcount][data-i="0"][data-j="0"]').selectOption('2');
 await expect(page.locator('.drop-preview')).toHaveText('100 → 75 → 56.5 lb');
 await page.locator('[data-act=chainset][data-kind=drop][data-i="0"][data-j="0"]').click();await closeSheet(page);
 await expect(page.getByRole('textbox',{name:'Barbell row set 2 weight in pounds',exact:true})).toHaveValue('75');
 await expect(page.getByRole('textbox',{name:'Barbell row set 3 weight in pounds',exact:true})).toHaveValue('56.5');
 await openNested(page,'data');await page.locator('[data-act=export]').click();const b=JSON.parse(await page.locator('#exportOut').inputValue());
 const sets=b.drafts.pullA.ex[0].sets;expect(sets.slice(0,3).map(s=>s.restSeconds)).toEqual([0,0,undefined]);
 expect(Object.values(b.preferences.exerciseDefaults).some(v=>v.dropPercent===25&&v.dropCount===2)).toBe(true);
});
test('drop and reverse drop sequences suggest different weights without recording reps',async({page})=>{
 await page.goto('/gym-tracker/');await enterSession(page);
 await page.getByRole('textbox',{name:'Barbell row set 1 weight in pounds',exact:true}).fill('100');
 await openSetOptions(page,'Barbell row',1);if(!await page.locator('.drop-chain[open]').count())await page.locator('.drop-chain>summary').click();await page.locator('[data-act=chainset][data-kind=drop][data-i="0"][data-j="0"]').click();await closeSheet(page);
 await expect(page.getByRole('textbox',{name:'Barbell row set 2 weight in pounds',exact:true})).toHaveValue('80');
 await expect(page.getByRole('spinbutton',{name:'Barbell row set 2 reps',exact:true})).toHaveValue('');
 await openSetOptions(page,'Barbell row',1);if(!await page.locator('.drop-chain[open]').count())await page.locator('.drop-chain>summary').click();await page.locator('[data-act=chainset][data-kind=reverse-drop][data-i="0"][data-j="0"]').click();await closeSheet(page);
 await expect(page.getByRole('textbox',{name:'Barbell row set 2 weight in pounds',exact:true})).toHaveValue('110');
 await openNested(page,'data');await page.locator('[data-act=export]').click();const b=JSON.parse(await page.locator('#exportOut').inputValue());
 expect(b.drafts.pullA.ex[0].sets[1].type).toBe('reverse-drop');expect(b.drafts.pullA.ex[0].sets[0].restSeconds).toBe(0);
});
