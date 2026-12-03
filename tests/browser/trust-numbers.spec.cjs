const {test,expect}=require('@playwright/test');
const {enterSession,seedSession,logSet}=require('./flow-helpers.cjs');

test('a bad set is explained under its row and clears when corrected',async({page})=>{
 await page.goto('/gym-tracker/');await enterSession(page);
 const reps=page.getByRole('spinbutton',{name:'Barbell row set 1 reps',exact:true});
 await page.getByRole('textbox',{name:/Barbell row set 1 weight/}).fill('100');await reps.fill('-5');
 await page.getByRole('button',{name:'Barbell row set 1 mark complete',exact:true}).click();
 await expect(page.locator('.set-issue')).toHaveText('Reps must be a whole number, 1 or more.');
 await expect(reps).toHaveAttribute('aria-invalid','true');await expect(reps).toBeFocused();
 await reps.fill('8');
 await expect(page.locator('.set-issue')).toHaveCount(0);await expect(reps).not.toHaveAttribute('aria-invalid','true');
 await page.getByRole('button',{name:'Barbell row set 1 mark complete',exact:true}).click();
 await expect(page.getByRole('button',{name:'Barbell row set 1 mark incomplete',exact:true})).toHaveAttribute('aria-pressed','true');
});

test('an unlikely weight is questioned once, then logged on a second tick',async({page})=>{
 await page.goto('/gym-tracker/');await enterSession(page);
 await page.getByRole('textbox',{name:/Barbell row set 1 weight/}).fill('9999');
 await page.getByRole('spinbutton',{name:'Barbell row set 1 reps',exact:true}).fill('5');
 const tick=page.getByRole('button',{name:'Barbell row set 1 mark complete',exact:true});
 await tick.click();
 await expect(page.locator('.set-issue')).toContainText('9,999 lb is far heavier than anything you');
 await expect(tick).toHaveAttribute('aria-pressed','false');
 await tick.click();
 await expect(page.getByRole('button',{name:'Barbell row set 1 mark incomplete',exact:true})).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('.set-issue')).toHaveCount(0);
});

test('an unticked set saved from the review gets the same heavy-weight check',async({page})=>{
 await page.goto('/gym-tracker/');await enterSession(page);
 await page.getByRole('textbox',{name:/Barbell row set 1 weight/}).fill('9999');
 await page.getByRole('spinbutton',{name:'Barbell row set 1 reps',exact:true}).fill('5');
 // Nothing ticked: Finish would include this set, so it is questioned first.
 await page.getByRole('button',{name:'Finish workout',exact:true}).click();
 await expect(page.locator('.set-issue')).toContainText('9,999 lb is far heavier than anything you');
 await expect(page.locator('#session-validation')).toContainText('Check Barbell row set 1:');
 await expect(page.locator('.session-review')).toHaveCount(0);
 // One tick logs it, as a second tick does.
 await page.getByRole('button',{name:'Barbell row set 1 mark complete',exact:true}).click();
 await expect(page.getByRole('button',{name:'Barbell row set 1 mark incomplete',exact:true})).toHaveAttribute('aria-pressed','true');
 await page.getByRole('button',{name:'Finish workout',exact:true}).click();
 await expect(page.locator('.session-review')).toBeVisible();
});

test('one set and one exercise are counted in the singular',async({page})=>{
 await page.goto('/gym-tracker/');await enterSession(page);
 await logSet(page,'Barbell row',1,{w:100,r:8});
 await page.getByRole('button',{name:'Finish workout',exact:true}).click();
 const stats=page.locator('.session-review .stats');
 await expect(stats).toContainText('set logged');await expect(stats).not.toContainText('sets logged');
 await expect(stats).toContainText('exercise');await expect(stats).not.toContainText('exercises');
 await expect(page.locator('[data-act=reviewtoday]')).toHaveCount(0);
});

test('History uses the unit most sets were logged in until one is chosen',async({page})=>{
 await seedSession(page);await page.goto('/gym-tracker/');
 await page.locator('nav.tabs [data-tab=progress]').click();
 await page.locator('.subnav [data-destination=history]').click();
 await expect(page.locator('.hist-vol').first()).toHaveText('200 kg');
});
