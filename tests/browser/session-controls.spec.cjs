const {test,expect}=require('@playwright/test');
const {library,startTemplate,logSet,closeSheet}=require('./flow-helpers.cjs');

test('session menus are told apart and only sets keep the dots menu',async({page})=>{
 await page.goto('/gym-tracker/');
 await library(page);
 await startTemplate(page,'Pull A');
 // The exercise menu says what it is on screen.
 const options=page.getByRole('button',{name:'Exercise options for Barbell row',exact:true});
 await expect(options).toContainText('Options');
 await options.click();
 await expect(page.getByRole('dialog')).toContainText('Exercise options');
 await closeSheet(page);
 await expect(page.locator('.ex-options svg circle')).not.toHaveCount(0);
 // The clock shows what tapping it does.
 const clock=page.locator('.session-clock');
 await expect(clock.locator('.clock-icon svg')).toHaveCount(1);
 if(!/state-running/.test(await clock.getAttribute('class')||''))await clock.click();
 await expect(clock).toHaveClass(/state-running/);
 // Running shows pause (two bars); paused shows a filled play triangle.
 await expect(clock.locator('.clock-icon path')).not.toHaveAttribute('fill','currentColor');
 await clock.click();
 await expect(clock).toHaveClass(/state-paused/);
 await expect(clock.locator('.clock-icon path')).toHaveAttribute('fill','currentColor');
});

test('sheets have a visible Close, the session menu is ⋯, and Settings marks itself as the current page',async({page})=>{
 await page.goto('/gym-tracker/');
 await library(page);
 await startTemplate(page,'Pull A');
 // Horizontal dots for the session menu, unlike the vertical set menus and the labelled exercise Options.
 const menu=page.getByRole('button',{name:'Session options',exact:true});
 const cy=await menu.locator('svg circle').evaluateAll(cs=>cs.map(c=>c.getAttribute('cy')));
 expect(new Set(cy).size).toBe(1);
 await menu.click();
 await page.getByRole('dialog').getByRole('button',{name:'Close',exact:true}).click();
 await expect(page.getByRole('dialog')).toHaveCount(0);
 await page.getByRole('button',{name:'Minimize workout',exact:true}).click();
 const settings=page.locator('.settings-launch');
 await expect(settings).toHaveAttribute('aria-current','false');
 await settings.click();
 await expect(settings).toHaveAttribute('aria-current','page');
});

test('closed exercises show a chevron and a started count stands out',async({page})=>{
 await page.goto('/gym-tracker/');
 await library(page);
 await startTemplate(page,'Pull A');
 await logSet(page,'Barbell row',1,{w:100,r:8});
 await expect(page.locator('.focused-exercise>summary .ex-chevron')).toHaveCount(5);
 await expect(page.locator('.focused-exercise').first().locator('.set-count')).toHaveClass(/is-part/);
 await expect(page.locator('.focused-exercise').nth(1).locator('.set-count')).not.toHaveClass(/is-part/);
});

test('a second Finish appears under the last exercise once every set is done',async({page})=>{
 await page.goto('/gym-tracker/');
 await library(page);
 await startTemplate(page,'Pull A');
 await expect(page.locator('.finish-bottom')).toHaveCount(0);
 for(let k=0;k<40;k++){
  if(!await page.locator('.setrow:not(.is-complete)').count())break;
  let row=page.locator('.focused-exercise[open] .setrow:not(.is-complete)').first();
  if(!await row.count()){await page.locator('.focused-exercise:not(.is-done)>summary').first().click();row=page.locator('.focused-exercise[open] .setrow:not(.is-complete)').first();}
  await row.locator('[data-f=r]').fill('8');
  await row.locator('.set-complete').click();
  await page.getByRole('button',{name:'Skip rest'}).click({timeout:800}).catch(()=>{});
 }
 await expect(page.locator('.session-progress')).toContainText('Exercise 5 of 5');
 const bottom=page.getByRole('button',{name:'Finish and review',exact:true});
 await expect(bottom).toBeVisible();
 await bottom.click();
 await expect(page.getByRole('button',{name:'Save session',exact:true})).toBeVisible();
});
