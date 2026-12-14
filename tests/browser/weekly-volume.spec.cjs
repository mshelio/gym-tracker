const {test,expect}=require('@playwright/test');

// Twelve working sets of bench press on Tuesday of the clock's week: chest 12, triceps and shoulders 6 each.
function seed(page){return page.addInitScript(()=>{if(!sessionStorage.getItem('seeded')){sessionStorage.setItem('seeded','1');localStorage.setItem('gt-welcome-v1','done');
 const sets=Array.from({length:12},()=>({w:60,r:8,completed:true,type:'working'}));
 localStorage.setItem('ppl-tracker-v1',JSON.stringify({sessions:[{id:'s1',date:'2026-12-01',dayId:'pushA',dayName:'Push A',type:'push',createdAt:1,notes:'',exercises:[{name:'Barbell bench press',unit:'kg',sets}]}],body:[],custom:[],drafts:{},calendarEvents:[],schedules:[],preferences:{defaultUnit:'kg'}}));}});}

test('sets per muscle compare each muscle with a weekly target',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.clock.install({time:new Date('2026-12-03T12:00:00')});
 await seed(page);
 await page.goto('/gym-tracker/');
 await page.locator('[data-destination="progress"]:visible').first().click();
 const panel=page.locator('#progress-volume');
 await expect(panel).toContainText('Sets per muscle');
 await expect(panel.locator('.weekly-volume__summary')).toHaveText('1 of 10 muscles in range. Lowest: back, biceps and quadriceps.');
 const chest=panel.locator('.volume-row').filter({hasText:'Chest'});
 await expect(chest).toHaveClass(/is-in/);
 await expect(chest.locator('b')).toHaveText('12');
 await expect(panel.locator('.volume-row').filter({hasText:'Triceps'}).locator('b')).toHaveText('6');
 await expect(panel).toContainText('Target 10–20 hard sets a week.');
 await panel.locator('[data-act="volweek"][data-week="last"]').click();
 await expect(page.locator('#progress-volume .weekly-volume__summary')).toHaveText('No hard sets last week.');
 await page.locator('#progress-volume [data-act="volweek"][data-week="this"]').click();
 // A higher target is kept for next time.
 await page.locator('[data-volume-target]').selectOption('high');
 await expect(page.locator('#progress-volume .volume-row').filter({hasText:'Chest'})).toHaveClass(/is-under/);
 await page.reload();
 await page.locator('[data-destination="progress"]:visible').first().click();
 await expect(page.locator('#progress-volume')).toContainText('Target 15–25 hard sets a week.');
});
