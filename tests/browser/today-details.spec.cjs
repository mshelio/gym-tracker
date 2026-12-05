const {test,expect}=require('@playwright/test');
const {library,startTemplate}=require('./flow-helpers.cjs');

// A weekly plan with workouts on alternate days and nothing logged, so past workout days are unlogged.
const seed=(page,schedule)=>page.addInitScript(schedule=>{
 if(localStorage.getItem('ppl-tracker-v1'))return;
 localStorage.setItem('gt-welcome-v1','done');
 localStorage.setItem('ppl-tracker-v1',JSON.stringify({sessions:[],body:[],custom:[],drafts:{},schedules:[{id:'p',cursor:0,...schedule}],preferences:{activeScheduleId:'p'}}));
},schedule);

test('the week strip tells unlogged days from days still to come',async({page})=>{
 await page.clock.setFixedTime(new Date('2026-12-03T10:00:00'));
 await seed(page,{name:'Every day, upper',mode:'weekly',days:['pullA','pushA','legsA','pullB','pushB','legsB','pullA']});
 await page.goto('/gym-tracker/');
 // Monday to Wednesday have passed unlogged; Friday is still to come.
 await expect(page.locator('.week-day.is-unlogged')).toHaveCount(3);
 await expect(page.locator('.week-day').nth(0)).toHaveAttribute('aria-label',/planned, not logged/);
 await expect(page.locator('.week-day').nth(4)).toHaveAttribute('aria-label',/: planned$/);
 await expect(page.locator('.week-note')).toContainText('Planned but not logged');
 // Days before this device started using the app were never missed.
 await page.evaluate(()=>localStorage.setItem('gt-started','2026-12-02'));
 await page.reload();
 await expect(page.locator('.week-day.is-unlogged')).toHaveCount(1);
 await expect(page.locator('.week-day').nth(0)).toHaveAttribute('aria-label',/: planned$/);
 // Workouts have no colour until the person picks one; then the dot carries it.
 await expect(page.locator('.week-day').nth(4).locator('.week-dot')).toHaveClass(/plate-none/);
 await page.evaluate(()=>localStorage.setItem('gt-colours',JSON.stringify({pushB:'blue'})));
 await page.reload();
 await expect(page.locator('.week-day').nth(4).locator('.week-dot')).toHaveClass(/plate-blue/);
 // The session count is not styled like a link.
 const colours=await page.evaluate(()=>[getComputedStyle(document.querySelector('.week-heading p b')).color,getComputedStyle(document.querySelector('.week-heading h2')).color]);
 expect(colours[0]).toBe(colours[1]);
 // The plan name stands alone, without the weekday the header already gives.
 await expect(page.locator('.hero-plan')).toHaveText('Up next in Every day, upper');
});

test('Today keeps its secondary choices on one row with their own icons',async({page})=>{
 await page.clock.setFixedTime(new Date('2026-12-03T10:00:00'));
 await seed(page,{name:'Alternate',mode:'weekly',days:[null,'pushA',null,'pushA',null,'pushA',null]});
 await page.goto('/gym-tracker/');
 const row=page.locator('.today-workout .hero-more');
 const swap=row.getByRole('button',{name:'Switch workout',exact:true}),rest=row.getByRole('button',{name:'Rest today',exact:true});
 await expect(swap).toBeVisible();
 await expect(rest).toBeVisible();
 const [a,b]=await Promise.all([swap.boundingBox(),rest.boundingBox()]);
 expect(Math.abs(a.y-b.y)).toBeLessThan(2);
 expect(await swap.locator('svg').innerHTML()).not.toBe(await rest.locator('svg').innerHTML());
});

test('a cycle step reads before the plan name on a rest day',async({page})=>{
 await seed(page,{name:'Push, pull, legs',mode:'cycle',days:['pushA',null,'pullA','legsA'],cursor:1});
 await page.goto('/gym-tracker/');
 await expect(page.locator('.hero-plan')).toHaveText('Recovery day, step 2 of 4 in Push, pull, legs');
 await expect(page.locator('.hero-more').getByRole('button',{name:'Mark rest complete'})).toBeVisible();
});

test('an exercise without a photo gets a quiet tile, not words',async({page})=>{
 await page.goto('/gym-tracker/');
 await library(page);
 await startTemplate(page,'Pull A');
 await page.getByRole('button',{name:'Add an exercise'}).click();
 const tile=page.locator('.exercise-photo-unavailable').first();
 await expect(tile).toBeVisible();
 await expect(tile).toHaveText('');
 await expect(tile).toHaveAttribute('aria-hidden','true');
});
