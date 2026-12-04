const {test,expect}=require('@playwright/test');

test('empty Today names its recommended action',async({page})=>{
 await page.goto('/gym-tracker/');
 const hero=page.locator('.today-workout.is-choose');
 await expect(hero.locator('.start-pick')).toContainText('Full body');
 // The description is not a button; the action has its own label.
 await expect(hero.locator('button.pick.is-recommended')).toHaveCount(0);
 await hero.getByRole('button',{name:'Start with Full body',exact:true}).click();
 await expect(page.locator('.template-detail h2')).toHaveText('Full body');
});

test('empty Plan offers a ready-made plan, your own schedule, or browsing workouts',async({page})=>{
 await page.goto('/gym-tracker/');
 await page.locator('nav.tabs [data-tab=plan]').click();
 const empty=page.locator('.plan-overview.is-empty');
 await expect(empty.getByRole('button',{name:'Make your own schedule',exact:true})).toBeVisible();
 await empty.getByRole('button',{name:'Browse workouts',exact:true}).click();
 await expect(page.locator('.template-card').first()).toBeVisible();
});

test('empty Progress gives one message and a way to Today, with no filters',async({page})=>{
 await page.goto('/gym-tracker/');
 await page.locator('nav.tabs [data-tab=progress]').click();
 await expect(page.getByRole('heading',{name:'Nothing to chart yet'})).toBeVisible();
 await expect(page.getByText('No training sessions match these filters.')).toHaveCount(0);
 await expect(page.locator('.filter-bar')).toHaveCount(0);
 await page.locator('.subnav [data-destination=lifts]').click();
 await expect(page.locator('.filter-bar')).toHaveCount(0);
 await page.locator('.empty-start').getByRole('button',{name:'Go to Today',exact:true}).click();
 await expect(page.locator('.page-intro h1')).toHaveText('Today');
});
