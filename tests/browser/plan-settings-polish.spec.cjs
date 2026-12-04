const {test,expect}=require('@playwright/test');

const seed=page=>page.addInitScript(()=>{
 if(localStorage.getItem('ppl-tracker-v1'))return;
 localStorage.setItem('gt-welcome-v1','done');
 localStorage.setItem('ppl-tracker-v1',JSON.stringify({sessions:[],body:[],custom:[],drafts:{},schedules:[{id:'p',name:'Push pull legs, upper lower',mode:'weekly',cursor:0,days:['pushA',null,'pullA',null,'legsA','pullB',null]}],preferences:{activeScheduleId:'p'}}));
});

test('schedule rows open the week editor and Manage schedules sits under the plan',async({page})=>{
 await seed(page);
 await page.goto('/gym-tracker/');
 await page.locator('nav.tabs [data-tab=plan]').click();
 await expect(page.locator('.plan-overview-head [data-act=manageschedules]')).toHaveCount(0);
 await expect(page.locator('.plan-overview .plan-manage')).toHaveText('Manage schedules');
 await expect(page.locator('.plan-step__open .plan-step__go')).toHaveCount(7);
 await page.locator('.plan-step__open').first().click();
 await expect(page.getByRole('button',{name:/Save/}).first()).toBeVisible();
});

test('workouts are one list: type stripe, name, length and when it was last done',async({page})=>{
 await seed(page);
 await page.goto('/gym-tracker/');
 await page.locator('nav.tabs [data-tab=plan]').click();
 await page.locator('.subnav button').nth(1).click();
 const card=page.locator('.template-card').first();
 await expect(card.locator('.eyebrow')).toHaveCount(0);
 expect(await card.locator('.stripe').evaluate(el=>getComputedStyle(el).width)).toBe('4px');
 await expect(card.locator('.muted')).toHaveText(/^\d+ exercises, about \d+ min$/);
 await expect(card.locator('.template-last')).toHaveText(/^(Last done .+|Not done yet)$/);
 // One surface for the whole list; rows inside it carry no corners of their own.
 expect(await card.evaluate(el=>getComputedStyle(el).borderTopLeftRadius)).toBe('0px');
});

test('Settings shows a plain version and no cards inside cards',async({page})=>{
 await seed(page);
 await page.goto('/gym-tracker/');
 await page.getByRole('button',{name:'Settings'}).first().click();
 await expect(page.locator('[data-app-version]')).toContainText(/^Version \d+\.\d+\.\d+/);
 await expect(page.locator('.settings-data')).not.toContainText(' · ');
 const bg=await page.locator('.settings-form .setting-row').first().evaluate(el=>getComputedStyle(el).backgroundColor);
 expect(bg).toBe('rgba(0, 0, 0, 0)');
});

test.describe('first run',()=>{
// The shared config starts past the welcome; this one needs it.
test.use({storageState:{cookies:[],origins:[]},locale:'en-GB'});
test('the welcome lines Arabic up with the other languages, and the tour clears the tab bar',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto('/gym-tracker/');
 const x=async code=>(await page.locator(`.welcome-lang[data-welcome-lang=${code}] span`).boundingBox()).x;
 expect(Math.abs(await x('ar')-await x('en'))).toBeLessThan(6);
 // Unchosen languages are readable, not greyed out.
 const colour=await page.locator('.welcome-lang[data-welcome-lang=fr]').evaluate(el=>getComputedStyle(el).color);
 expect(colour).not.toBe('rgb(108, 117, 126)');
 for(let k=0;k<12&&!(await page.locator('[data-welcome=tour]').count());k++)await page.locator('[data-welcome=next]').click();
 await page.locator('[data-welcome=tour]').click();
 const card=await page.locator('#tour-layer .tour-card').boundingBox(),nav=await page.locator('nav.tabs').boundingBox();
 expect(card.y+card.height).toBeLessThanOrEqual(nav.y+1);
});
});
