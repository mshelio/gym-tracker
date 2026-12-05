const {test,expect}=require('@playwright/test');

// Editing a built-in workout that the active plan uses: the plan follows the edit, and the copy keeps the person's units.
test('an edited built-in replaces it in the active plan and keeps metric units',async({page})=>{
 await page.addInitScript(()=>{if(!sessionStorage.getItem('seeded')){sessionStorage.setItem('seeded','1');localStorage.setItem('gt-welcome-v1','done');
  localStorage.setItem('ppl-tracker-v1',JSON.stringify({sessions:[],body:[],custom:[],drafts:{},calendarEvents:[],schedules:[{id:'plan',name:'My week',mode:'cycle',days:['pushA','pullA','legsA'],cursor:0}],preferences:{activeScheduleId:'plan',defaultUnit:'kg'}}));}});
 await page.goto('/gym-tracker/');
 await page.locator('nav.tabs [data-tab=plan]').click();
 await page.locator('.subnav').getByText('Workouts',{exact:true}).click();
 await page.locator('.template-card').filter({hasText:'Push A'}).first().click();
 await page.getByRole('button',{name:'Edit workout'}).click();
 await expect(page.getByRole('heading',{name:'Edit Push A'})).toBeVisible();
 await expect(page.locator('[data-ed=name]')).toHaveValue('Push A');
 await expect(page.locator('input[name=edunit][value=kg]')).toBeChecked();
 await expect(page.locator('.workout-editor')).toContainText('Your plan will use this version from now on.');
 await page.locator('[data-ed=name]').fill('My push');
 await page.getByRole('button',{name:'Save workout',exact:true}).click();
 await expect(page.locator('#toast')).toHaveText('Workout saved');
 // Today offers the plan's next workout: the edited copy, not the built-in.
 await page.locator('nav.tabs [data-tab=home]').click();
 await expect(page.locator('.today-workout h2')).toHaveText('My push');
});
