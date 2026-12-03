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
