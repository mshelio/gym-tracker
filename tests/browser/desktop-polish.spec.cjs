const {test,expect}=require('@playwright/test');
const {library,startTemplate,seedSession}=require('./flow-helpers.cjs');

test.describe('wide window',()=>{
test.use({viewport:{width:1440,height:900}});

test('the rail uses the app mark and marks Settings like any active tab',async({page})=>{
 await page.goto('/gym-tracker/');
 await expect(page.locator('.brand .brand-name')).toHaveText('Gym Tracker');
 await expect(page.locator('.brand img.brand-mark')).toHaveAttribute('src',/icon\.svg$/);
 const active=await page.locator('nav.tabs button[aria-current=page]').evaluate(el=>getComputedStyle(el).backgroundColor);
 await page.locator('.settings-launch').click();
 await expect(page.locator('.settings-launch')).toHaveCSS('background-color',active);
});

test('History reads as a table and a workout uses two columns',async({page})=>{
 await seedSession(page);
 await page.goto('/gym-tracker/');
 await page.locator('nav.tabs [data-tab=progress]').click();
 await page.locator('.subnav [data-destination=history]').click();
 await expect(page.locator('.hist-head')).toBeVisible();
 await expect(page.locator('.hist-head span')).toHaveCount(5);
 await library(page);
 await startTemplate(page,'Pull A');
 expect(await page.locator('.workout-layout').evaluate(el=>getComputedStyle(el).columnCount)).toBe('2');
});
});

test('the author footer is only in Settings',async({page})=>{
 await page.goto('/gym-tracker/');
 await expect(page.locator('.site-footer')).toHaveCount(0);
 await page.locator('nav.tabs [data-tab=plan]').click();
 await expect(page.locator('.site-footer')).toHaveCount(0);
 await page.locator('.settings-launch').click();
 await expect(page.locator('.site-footer')).toHaveCount(1);
 await expect(page.locator('.site-footer')).toContainText('Source code');
});
