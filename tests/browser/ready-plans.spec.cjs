const {test,expect}=require('@playwright/test');

// Setup asks for a name, weight, experience, focus and areas to go easy on; Today greets by name,
// the weight starts the body log, and ready-made plans are ranked and swapped from those answers.
test.describe('personal setup',()=>{
test.use({storageState:{cookies:[],origins:[]},locale:'en-GB'});
test('answers shape the greeting, the body log and the ready-made plans',async({page})=>{
 await page.goto('/gym-tracker/');
 const next=()=>page.locator('#welcome [data-welcome=next]').click();
 await next();await next();await next();// language, units, a new plan
 await page.locator('[data-welcome-field=name]').fill('Sam');
 await page.locator('[data-welcome-field=weight]').fill('78.5');
 await next();await next();// about you, goal
 await page.locator('[data-welcome-level="3"]').click();await next();
 await page.locator('[data-welcome-place=gym]').click();await next();
 await page.locator('[data-welcome-days="4"]').click();await next();
 await page.locator('[data-welcome-focus=glutes]').click();
 await page.locator('[data-welcome-avoid=knees]').click();
 await next();
 await expect(page.locator('#welcome h1')).toContainText('Sam');
 await page.locator('#welcome [data-welcome=notour]').click();
 await expect(page.getByText(/^Hi Sam, it's /)).toBeVisible();
 const profile=await page.evaluate(()=>JSON.parse(localStorage.getItem('gt-profile')));
 expect(profile).toMatchObject({name:'Sam',level:3,place:'gym',days:4,focus:['glutes'],avoid:['knees']});

 await page.locator('nav.tabs [data-tab=plan]').click();
 await page.locator('[data-act=openplans]').first().click();
 await expect(page.locator('.plan-library h2')).toHaveText('Ready-made plans');
 await expect(page.locator('.plan-library .notice')).toContainText('knees');
 // Four gym days for someone experienced: the upper/lower week is suggested.
 const suggested=page.locator('.plan-list').first();
 await expect(suggested).toContainText('Upper and lower, 4 days');
 const ul=page.locator('.plan-row').filter({hasText:'Upper and lower, 4 days'});
 await ul.locator('.plan-inside summary').click();
 await expect(ul.locator('.plan-swap').first()).toContainText('instead of Back squat');
 await ul.locator('[data-act=usereadyplan]').click();
 await expect(page.locator('.plan-library')).toHaveCount(0);
 await expect(page.getByText('Upper A',{exact:true}).first()).toBeVisible();
 await expect(page.getByText('Lower B',{exact:true}).first()).toBeVisible();

 // Adding it again just switches back to it, with no duplicate workouts.
 await page.locator('[data-act=openplans]').first().click();
 await expect(ul.locator('[data-act=usereadyplan]')).toHaveText('Switch to this plan');

 await page.getByRole('button',{name:'Settings',exact:true}).click();
 await expect(page.locator('.data-summary')).toContainText(/1 body entr/);
 await expect(page.locator('.settings-profile [data-profile-field=name]')).toHaveValue('Sam');
});
});
