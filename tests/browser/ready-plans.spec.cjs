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

 // Back in the library, the plan in use is marked rather than offered again.
 await page.locator('[data-act=openplans]').first().click();
 await expect(ul.locator('.plan-current')).toHaveText('Your plan now');
 await expect(ul.locator('[data-act=usereadyplan]')).toHaveCount(0);
 // Switching to another plan can be undone from the toast, and the old plan comes back.
 // Plans that don't suit the answers wait under "More plans".
 await page.locator('.plan-more>summary').click();
 await page.locator('.plan-row').filter({hasText:'Full body for beginners'}).locator('[data-act=usereadyplan]').click();
 await expect(page.locator('#toast')).toContainText('Upper and lower, 4 days is still in Your plans.');
 await page.locator('#toast button').click();
 await expect(page.locator('#toast')).toHaveText('Upper and lower, 4 days is your plan again');
 await expect(page.getByText('Upper A',{exact:true}).first()).toBeVisible();
 await expect(page.getByText('Full body A',{exact:true})).toHaveCount(0);

 await page.getByRole('button',{name:'Settings',exact:true}).click();
 await expect(page.locator('.data-summary')).toContainText(/1 body entr/);
 await expect(page.locator('.settings-profile [data-profile-field=name]')).toHaveValue('Sam');
});
});

// The muscle counts follow the type filter, so every number matches the rows it shows; and any
// exercise can be added to one of your own workouts.
test('library counts follow the filters, and an exercise can go into a workout',async({page})=>{
 await page.goto('/gym-tracker/');
 await page.locator('nav.tabs [data-tab=plan]').click();
 await page.locator('.subnav [data-destination=exercises]').click();
 await page.locator('[data-act=filterkind][data-kind=stretching]').click();
 const chest=page.locator('[data-act=filtergroup][data-group=chest]');
 const n=Number(await chest.locator('span').innerText());
 await expect(page.locator('[data-exercise-group=chest] [data-exercise-search-item]:visible')).toHaveCount(n);
 await expect(page.locator('[data-exercise-group=chest] h3 .muted')).toHaveText(String(n));
 await expect(page.locator('.exercise-library-intro')).toBeHidden();
 await page.locator('[data-act=filterkind][data-kind=""]').click();
 await page.getByRole('searchbox',{name:'Search exercises'}).fill('Face pull');
 const row=page.locator('.exercise-row:visible').filter({hasText:/^Face pull/}).first();
 await row.locator('summary').click();
 await row.getByRole('button',{name:'Add to a workout'}).click();
 await expect(page.locator('.sheet-addto')).toBeVisible();
 const first=page.locator('.sheet-addto [data-act=addtoworkout]:not([disabled])').first();
 if(await first.count()){const name=(await first.locator('strong').innerText());await first.click();await expect(page.locator('#toast')).toHaveText(`Added to ${name}`);}
 else await expect(page.locator('.sheet-addto')).toContainText('Only your own workouts can change.');
});