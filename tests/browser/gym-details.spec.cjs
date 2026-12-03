const {test,expect}=require('@playwright/test');
const {library,startTemplate,logSet}=require('./flow-helpers.cjs');

test('the session meter loads one plate per exercise and the finish shows the loaded bar',async({page})=>{
 await page.goto('/gym-tracker/');
 await library(page);
 await startTemplate(page,'Pull A');
 const plates=page.locator('.session-barbell i');
 await expect(plates).toHaveCount(5);
 await expect(page.locator('.session-barbell i.is-done')).toHaveCount(0);
 await expect(plates.first()).toHaveClass(/is-now/);
 await logSet(page,'Barbell row',1,{w:100,r:8});
 await expect(plates.first()).toHaveClass(/is-part/);
 await logSet(page,'Barbell row',2,{w:100,r:7});
 await logSet(page,'Barbell row',3,{w:100,r:6});
 await expect(plates.first()).toHaveClass(/is-done/);
 await expect(page.locator('.session-barbell b')).not.toHaveClass(/is-on/);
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
