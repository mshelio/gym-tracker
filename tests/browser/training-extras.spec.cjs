const {test,expect}=require('@playwright/test');
const {startTemplate,enterSession,openExerciseOptions,openSetOptions,closeSheet,openNested}=require('./flow-helpers.cjs');

function seed(page){return page.addInitScript(()=>{if(!sessionStorage.getItem('seeded')){sessionStorage.setItem('seeded','1');localStorage.setItem('gt-welcome-v1','done');
 localStorage.setItem('ppl-tracker-v1',JSON.stringify({sessions:[],body:[],custom:[],drafts:{},calendarEvents:[],schedules:[],preferences:{defaultUnit:'kg'}}));}});}

test('the cardio shortcut opens the cardio sheet and saves a cardio session',async({page})=>{
 await seed(page);
 await page.goto('/gym-tracker/#cardio');
 await expect(page.getByRole('dialog')).toContainText('Log cardio');
 await page.locator('#cdMin').fill('30');
 await page.locator('#cdDist').fill('5.2');
 await page.getByRole('button',{name:'Save cardio'}).click();
 await expect(page.locator('#toast')).toHaveText('Cardio logged');
 await openNested(page,'history');
 await expect(page.locator('main')).toContainText('Running');
 await expect(page.locator('main')).toContainText('5.2 km');
});

test('barbell lifts show plates, warm-ups and your own note',async({page})=>{
 await seed(page);
 await page.goto('/gym-tracker/');
 await startTemplate(page,'Push A');
 await enterSession(page);
 await page.getByLabel(/^Barbell bench press set 1 weight in /).fill('60');
 await openSetOptions(page,'Barbell bench press',1);
 await expect(page.locator('.sheet .plate-line')).toContainText('Each side of a 20 kg bar');
 await expect(page.locator('.sheet .plate-chip')).toHaveText(['20']);
 await closeSheet(page);
 await page.getByRole('button',{name:'Add warm-up sets'}).click();
 await expect(page.locator('#toast')).toContainText('warm-up sets added');
 await openExerciseOptions(page,0);
 await page.locator('[data-f=exnote]').fill('Seat on hole 4');
 await closeSheet(page);
 await expect(page.locator('.exercise-note').first()).toHaveText('Seat on hole 4');
});
