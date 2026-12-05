const {test,expect}=require('@playwright/test');
const {library,startTemplate,logSet}=require('./flow-helpers.cjs');

test('the session meter loads one plate per exercise and the finish shows the loaded bar',async({page})=>{
 await page.goto('/gym-tracker/');
 await library(page);
 await startTemplate(page,'Pull A');
 const plates=page.locator('.session-barbell .sleeve.right i');
 await expect(plates).toHaveCount(5);
 await expect(page.locator('.session-barbell .sleeve.left i')).toHaveCount(5);
 await expect(page.locator('.session-barbell i.is-done')).toHaveCount(0);
 await expect(plates.first()).toHaveClass(/is-now/);
 await logSet(page,'Barbell row',1,{w:100,r:8});
 await expect(plates.first()).toHaveClass(/is-part/);
 await logSet(page,'Barbell row',2,{w:100,r:7});
 await logSet(page,'Barbell row',3,{w:100,r:6});
 await expect(plates.first()).toHaveClass(/is-done/);
 await expect(page.locator('.session-barbell .collar').first()).not.toHaveClass(/is-on/);
 // The real progress element is still there for assistive technology.
 await expect(page.locator('[data-session-meter]')).toHaveJSProperty('value',3);
 await page.getByRole('button',{name:'Finish workout',exact:true}).click();
 await page.getByRole('button',{name:'Save session',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Workout complete',exact:true})).toBeVisible();
 await expect(page.locator('.summary-barbell .bb-plate')).toHaveCount(6);
 // Minimised or not, the Today card for a workout carries its plate.
 await page.getByRole('button',{name:'Back to Today',exact:true}).click();
 await library(page);
 await startTemplate(page,'Pull A');
 await page.getByRole('button',{name:'Minimize workout',exact:true}).click();
 await expect(page.locator('.today-workout .hero-plate')).toHaveCount(1);
});

test('a finish with a new record shows the record before the totals',async({page})=>{
 await page.addInitScript(()=>{if(!localStorage.getItem('ppl-tracker-v1'))localStorage.setItem('ppl-tracker-v1',JSON.stringify({sessions:[{id:'old',date:'2026-10-01',dayId:'pullA',dayName:'Pull A',type:'pull',createdAt:1,notes:'',exercises:[{name:'Barbell row',unit:'lb',sets:[{w:100,r:8,type:'working',completed:true}]}]}],body:[],custom:[],schedules:[],drafts:{},preferences:{}}));});
 await page.goto('/gym-tracker/');
 await library(page);
 await startTemplate(page,'Pull A');
 await logSet(page,'Barbell row',1,{w:110,r:8});
 await page.getByRole('button',{name:'Finish workout',exact:true}).click();
 await page.getByRole('button',{name:'Save session',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Workout complete',exact:true})).toBeVisible();
 const order=await page.locator('.session-summary').evaluate(el=>{const pr=el.querySelector('.pr-list'),stats=el.querySelector('.summary-stats');return pr&&stats?pr.compareDocumentPosition(stats)&Node.DOCUMENT_POSITION_FOLLOWING:0;});
 expect(order).toBeTruthy();
 await expect(page.locator('.summary-burst .summary-barbell')).toHaveCount(1);
});
