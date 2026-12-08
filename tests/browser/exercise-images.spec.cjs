const {test,expect}=require('@playwright/test');
const {enterSession,library,openExerciseOptions,closeSheet}=require('./flow-helpers.cjs');
test('exercise photos follow substitutions and remain available offline',async({page,context})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto('/gym-tracker/');
 await enterSession(page);
 const thumb=page.locator('.focused-exercise-summary .exercise-thumbnail').first();
 await expect(thumb).toBeVisible();
 await expect.poll(()=>thumb.evaluate(img=>img.naturalWidth)).toBeGreaterThan(0);
 await enterSession(page);
 // Lat pulldown is Pull A's second exercise, after the barbell row main lift.
 const first=page.locator('[data-exercise-id="base-1"]');
 await expect(first.locator('.exercise-thumbnail')).toHaveAttribute('src',/Wide-Grip_Lat_Pulldown/);
 await openExerciseOptions(page,1);
 await page.getByRole('dialog').getByRole('button',{name:'Swap exercise'}).click();
 await page.getByRole('dialog').locator('[data-act="swappick"][data-name="Neutral-grip pulldown"]').click();
 await expect(page.locator('.sheet')).toHaveCount(0);
 await expect(first.locator('.exercise-thumbnail')).toHaveAttribute('src',/V-Bar_Pulldown/);
 // The video link and photo sit behind one line, so they don't crowd the sets mid-workout.
 await expect(first.locator('.exercise-video-link')).toBeHidden();
 await first.locator('.exercise-media>summary').click();
 const video=first.locator('.exercise-video-link');
 await expect(video).toHaveAttribute('href',/search_query=Neutral-grip%20pulldown/);
 await expect(video).toHaveAttribute('target','_blank');
 await expect(video).toHaveAttribute('rel','noopener noreferrer');
 await expect(first.locator('.exercise-photo-detail')).toHaveAttribute('open','');
 // The start and the end of the movement, side by side.
 const photos=first.locator('.exercise-photo-detail .exercise-shots img');
 await expect(photos).toHaveCount(2);
 const photo=photos.first();
 await expect(photo).toBeVisible();
 expect((await photo.boundingBox()).width).toBeGreaterThan(110);
 await expect.poll(()=>photo.evaluate(img=>img.naturalWidth)).toBeGreaterThan(0);
 await page.evaluate(()=>navigator.serviceWorker.ready);
 await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
 // Photos are not part of the app download: the app asks for the plan's photos (alternatives too) once it is installed.
 await expect.poll(()=>page.evaluate(async()=>!!(await caches.match(new URL('assets/exercise-photos/V-Bar_Pulldown/0.jpg',location.href).href))),{timeout:20000}).toBe(true);
 await expect(page.locator('[data-save-status]')).toHaveAttribute('data-state','saved');
 await context.setOffline(true);
 await page.reload();
 await enterSession(page);
 await expect(first.locator('.exercise-thumbnail')).toHaveAttribute('src',/V-Bar_Pulldown/);
 await expect.poll(()=>first.locator('.exercise-thumbnail').evaluate(img=>img.naturalWidth)).toBeGreaterThan(0);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
});
test('template preview photographs load for every default exercise',async({page})=>{
 await page.goto('/gym-tracker/');await library(page);
 for(const name of ['Pull A','Push A','Legs A','Pull B','Push B','Legs B']){
  await page.locator('.template-card').filter({has:page.getByText(name,{exact:true})}).click();
  const images=page.locator('.template-exercises .exercise-thumbnail');
  expect(await images.count()).toBeGreaterThan(0);
  await expect(page.locator('.template-exercises .exercise-photo-unavailable')).toHaveCount(0);
  for(const img of await images.all()){
   await img.scrollIntoViewIfNeeded();
   await expect.poll(()=>img.evaluate(el=>el.naturalWidth)).toBeGreaterThan(0);
  }
  await page.locator('[data-act="closetemplate"]').click();
 }
});

test('exercise encyclopedia searches by name, target muscle, and equipment',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto('/gym-tracker/');
 await library(page);
 await page.getByRole('button',{name:'Exercises',exact:true}).click();
 await expect(page.locator('.exercise-library-intro')).toHaveText(/^\d+ exercises, grouped/);
 const rows=page.locator('[data-exercise-search-item]');
 const bench=rows.filter({has:page.getByText('Barbell bench press',{exact:true})});
 // A row's detail is built when it opens.
 await bench.locator('summary').first().click();
 await expect(bench).toContainText('Primary: Chest');
 await expect(bench).toContainText('Secondary: Triceps, Shoulders');
 await page.locator('[data-exercise-search]').fill('hamstrings');
 await expect(page.locator('[data-exercise-search-count]')).toContainText('exercises shown');
 const visible=page.locator('[data-exercise-search-item]:visible');
 await expect(visible.first()).toBeVisible();
 await expect(page.locator('[data-exercise-search-empty]')).toBeHidden();
 await page.locator('[data-exercise-search]').fill('kettlebell');
 await expect(visible.first()).toBeVisible();
 await visible.first().locator('summary').first().click();
 await expect(visible.first()).toContainText('Equipment: Kettlebell');
 // Each exercise shows how to do it: two photos and numbered steps.
 await expect(visible.first().locator('.exercise-shots img')).toHaveCount(2);
 await expect(visible.first().locator('.exercise-steps li').first()).toBeVisible();
});
