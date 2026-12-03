const {test,expect}=require('@playwright/test');
const seed=(page,n)=>page.addInitScript(n=>{if(localStorage.getItem('ppl-tracker-v1'))return;
 const day=k=>new Date(Date.now()-k*86400000).toISOString().slice(0,10);
 localStorage.setItem('ppl-tracker-v1',JSON.stringify({sessions:Array.from({length:n},(_,k)=>({id:'r'+k,date:day(k+1),dayId:'pushA',dayName:'Push A',type:'push',createdAt:k,notes:'',exercises:[{name:'Barbell bench press',unit:'kg',sets:[{w:60,r:8,type:'working',completed:true}]}]})),body:[{id:'b1',date:day(1),weight:80,unit:'kg'}],custom:[],drafts:{},schedules:[],preferences:{}}));},n);
test('no backup reminder until there are three sessions to keep',async({page})=>{
 await seed(page,2);
 await page.goto('/gym-tracker/');await expect(page.locator('.today-workout, .empty-start, .home-metrics').first()).toBeVisible();
 await expect(page.locator('.backup-reminder')).toHaveCount(0);
});
test('backup reminders snooze and exports record a local timestamp',async({page})=>{
 await seed(page,3);
 await page.goto('/gym-tracker/');
 await expect(page.locator('.backup-reminder')).toBeVisible();await page.getByRole('button',{name:'Remind me in a week'}).click();await page.reload();await expect(page.locator('.backup-reminder')).toHaveCount(0);
 await page.getByRole('button',{name:'Settings',exact:true}).click();await page.locator('[data-destination=data]').click();
 const download=page.waitForEvent('download');await page.locator('[data-act=export]').click();await download;
 await expect(page.locator('.backup-export-status')).toContainText('Last export started:');
 expect(await page.evaluate(()=>Number(localStorage.getItem('gt-last-export')))).toBeGreaterThan(0);
 await page.reload();await expect(page.locator('.backup-reminder')).toHaveCount(0);
});
