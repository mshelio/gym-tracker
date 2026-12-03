const {test,expect}=require('@playwright/test');
const {enterSession,library,logSet,saveSession}=require('./flow-helpers.cjs');

test('exercise library rows are one line until opened',async({page})=>{
 await page.goto('/gym-tracker/');
 await library(page);
 await page.getByRole('button',{name:'Exercises',exact:true}).click();
 const row=page.locator('.exercise-row').filter({has:page.getByText('Barbell bench press',{exact:true})});
 await expect(row.locator('summary').first()).toContainText('Chest, barbell');
 await expect(row.locator('.exercise-video-link')).toBeHidden();
 await expect(row.getByRole('button',{name:'Edit muscles'})).toBeHidden();
 await row.locator('summary').first().click();
 await expect(row.locator('.exercise-video-link')).toBeVisible();
 await expect(row.getByRole('button',{name:'Edit muscles'})).toBeVisible();
});

test('History lists sessions under a month heading with a count',async({page})=>{
 await page.goto('/gym-tracker/');
 await enterSession(page);
 await logSet(page,'Barbell row',1,{w:100,r:8});
 await saveSession(page);
 const head=page.locator('.history-list .hist-month');
 await expect(head).toHaveCount(1);
 await expect(head).toContainText('1 session');
 await expect(head).toContainText(String(new Date().getFullYear()));
 await expect(page.locator('details.hist')).toHaveCount(1);
});

test('History rows show one unit and name hard sets only when they differ',async({page})=>{
 await page.addInitScript(()=>{if(!localStorage.getItem('ppl-tracker-v1'))localStorage.setItem('ppl-tracker-v1',JSON.stringify({sessions:[
  {id:'h-kg',date:'2026-10-02',dayId:'pullA',dayName:'Pull A',type:'pull',createdAt:2,notes:'',exercises:[{name:'Lat pulldown',unit:'kg',sets:[{w:50,r:10,type:'working',completed:true},{w:20,r:10,type:'warmup',completed:true}]}]},
  {id:'h-lb',date:'2026-10-01',dayId:'pushA',dayName:'Push A',type:'push',createdAt:1,notes:'',exercises:[{name:'Barbell bench press',unit:'lb',sets:[{w:100,r:8,type:'working',completed:true}]}]}
 ],body:[],custom:[],schedules:[],drafts:{},preferences:{}}));});
 await page.goto('/gym-tracker/');
 await page.locator('nav.tabs [data-tab=progress]').click();
 await page.locator('.subnav [data-destination=history]').click();
 const meta=page.locator('details.hist .meta');
 await expect(meta).toHaveCount(2);
 const [mixed,plain]=await meta.allInnerTexts();
 expect(mixed).toContain('2 sets, 1 hard set');
 expect(plain).toContain('1 set');
 expect(plain).not.toContain('hard');
 // Both volumes are in the same unit, whatever unit each session was logged in.
 const unit=text=>text.trim().split(/\s+/).pop();
 expect(unit(mixed)).toBe(unit(plain));
 expect(plain).toContain(unit(plain)==='lb'?'800':'363');
});
