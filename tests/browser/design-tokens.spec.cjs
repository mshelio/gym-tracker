const {test,expect}=require('@playwright/test');
const {library,startTemplate,logSet}=require('./flow-helpers.cjs');

test('type sizes and corners come from the token scales',async({page})=>{
 const res=await page.request.get('/gym-tracker/css/styles.css');
 const css=(await res.text()).replace(/:root\{[^}]*\}/g,'');
 // Font sizes are tokens, or fluid clamp() titles.
 const sizes=[...css.matchAll(/font-size:([^;}]+)/g)].map(m=>m[1].trim()).filter(v=>/\d+px/.test(v)&&!v.startsWith('clamp('));
 expect(sizes).toEqual([]);
 const fonts=[...css.matchAll(/font:([^;}]+)/g)].map(m=>m[1]).filter(v=>/\b\d+px\b/.test(v)&&!/clamp\(/.test(v));
 expect(fonts).toEqual([]);
 // Four corners: 6, 12, 22 and pill, plus 0, 50% and inherit.
 const radii=[...css.matchAll(/border(?:-[a-z]+)*-radius:([^;}]+)/g)].map(m=>m[1]).filter(v=>/\d+px/.test(v));
 expect(radii).toEqual([]);
});

test('Workout complete says what happened in one sentence',async({page})=>{
 await page.goto('/gym-tracker/');
 await library(page);
 await startTemplate(page,'Pull A');
 await logSet(page,'Barbell row',1,{w:100,r:8});
 await logSet(page,'Barbell row',2,{w:100,r:7});
 await page.getByRole('button',{name:'Finish workout',exact:true}).click();
 const count=page.locator('[data-act=reviewcount]');
 if(await count.count()&&!(await count.isChecked()))await count.check();
 await page.getByRole('button',{name:'Save session',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Workout complete',exact:true})).toBeVisible();
 await expect(page.locator('.summary-sentence')).toHaveText(/^2 sets logged across 1 exercise in \S+, [\d,]+ (kg|lb) moved\.$/);
 await expect(page.locator('.summary-stats > div')).toHaveCount(0);
});
