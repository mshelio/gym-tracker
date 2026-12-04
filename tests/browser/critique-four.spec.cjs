const {test,expect}=require('@playwright/test');
const {library,leaveSession}=require('./flow-helpers.cjs');

const seed=v=>({sessions:[],body:[],custom:[],schedules:[],preferences:{},drafts:{},...v});
const withData=(page,data)=>page.addInitScript(d=>{if(!sessionStorage.getItem('seeded')){localStorage.setItem('ppl-tracker-v1',JSON.stringify(d));sessionStorage.setItem('seeded','1');}},data);

test('a new workout starts in the unit chosen in Settings',async({page})=>{
 await withData(page,seed({preferences:{defaultUnit:'kg'}}));
 await page.goto('/gym-tracker/');
 await library(page);
 await page.locator('[data-act=newworkout]').first().click();
 await expect(page.locator('input[name=edunit][value=kg]')).toBeChecked();
 // The preferred unit is listed first.
 await expect(page.locator('input[name=edunit]').first()).toHaveValue('kg');
});

test('a session with most sets still to do keeps that workout next unless counted',async({page})=>{
 await withData(page,seed({schedules:[{id:'starter-ppl',name:'PPL starter',mode:'cycle',days:['pushA','pullA','legsA','pushB','pullB','legsB'],cursor:0}],preferences:{activeScheduleId:'starter-ppl',defaultUnit:'kg'}}));
 await page.goto('/gym-tracker/');
 await page.locator('[data-act=homestart]').click();
 const row=page.locator('.focused-exercise[open] .setrow').first();
 await row.locator('[data-f=w]').fill('60');await row.locator('[data-f=r]').fill('8');
 await row.locator('.set-complete').click();
 await page.getByRole('button',{name:'Skip rest'}).click({timeout:1500}).catch(()=>{});
 await page.getByRole('button',{name:/^Finish/}).first().click();
 const count=page.getByRole('checkbox',{name:/Count Push A as done/});
 await expect(count).not.toBeChecked();
 await page.getByRole('button',{name:'Save session',exact:true}).click();
 await leaveSession(page);
 await page.locator('nav.tabs [data-tab=home]').click();
 await expect(page.locator('.today-workout h2')).toHaveText('Push A');
});
