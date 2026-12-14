const {test,expect}=require('@playwright/test');
const {startTemplate,leaveSession}=require('./flow-helpers.cjs');

// One bench session at 80 kg, so the lighter week has a weight to take 90% of.
function seed(page){return page.addInitScript(()=>{if(!sessionStorage.getItem('seeded')){sessionStorage.setItem('seeded','1');localStorage.setItem('gt-welcome-v1','done');
 localStorage.setItem('ppl-tracker-v1',JSON.stringify({sessions:[{id:'s1',date:'2026-11-26',dayId:'pushA',dayName:'Push A',type:'push',createdAt:1,notes:'',exercises:[{name:'Barbell bench press',unit:'kg',sets:[{w:80,r:8,completed:true,type:'working'}]}]}],body:[],custom:[],drafts:{},calendarEvents:[],schedules:[],preferences:{defaultUnit:'kg'}}));}});}
const planTab=page=>page.locator('[data-tab="plan"]:visible').first().click();
const todayTab=page=>page.locator('[data-tab="home"]:visible').first().click();

test('a training block counts its weeks and ends with a lighter week',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.clock.install({time:new Date('2026-12-03T12:00:00')});
 await seed(page);
 await page.goto('/gym-tracker/');
 await planTab(page);
 const card=page.locator('.block-card');
 await expect(card).toContainText('Training block');
 await card.getByRole('button',{name:'5 weeks'}).click();
 await expect(page.locator('#toast')).toContainText('Block started: week 1 of 5.');
 await expect(card.locator('h2')).toHaveText('Week 1 of 5');
 await expect(card.locator('[aria-current="step"]')).toHaveText('1');
 await expect(card).toContainText('The lighter week starts Mon, Dec 28.');
 // The block is kept for next time.
 await page.reload();
 await todayTab(page);
 await expect(page.locator('.block-line')).toHaveText('Block week 1 of 5');
 await planTab(page);
 await page.getByRole('button',{name:'Take the lighter week now'}).click();
 await expect(page.locator('.block-card h2')).toHaveText('Lighter week');
 await expect(page.locator('.block-card')).toContainText('The next block starts Mon, Dec 7.');
 await todayTab(page);
 await expect(page.locator('.block-line')).toHaveText('Lighter week: weights at about 90%');
 // In the lighter week every lift with a working weight offers 90%.
 await startTemplate(page,'Push A');
 const bench=page.locator('[data-exercise-id="base-0"]');
 await expect(bench.locator('.coach-aside')).toContainText("It's your lighter week.");
 await bench.getByRole('button',{name:'Use 90% today'}).click();
 await expect(page.locator('#toast')).toContainText('Lighter day: 72.5 kg on every set');
 await leaveSession(page);
 await planTab(page);
 await page.getByRole('button',{name:'End block'}).click();
 await expect(page.locator('.block-card h2')).toHaveText('Training block');
});
