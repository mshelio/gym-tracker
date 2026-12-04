const {enterSession,saveSession,logSet}=require('./flow-helpers.cjs');
const {test,expect}=require('@playwright/test');
const fs=require('node:fs'),path=require('node:path');
const workerSource=fs.readFileSync(path.join(__dirname,'../../sw.js'),'utf8');
const currentShell=workerSource.match(/const VERSION='(gt-shell-[a-f0-9]{8})';/)?.[1];
if(!currentShell)throw Error('Service worker version missing or malformed');
test.skip(({browserName})=>browserName!=='chromium','Service-worker lifecycle checks run in Chromium; browser matrix covers remaining engines.');

async function controlled(page){
 await page.goto('/gym-tracker/');
 await page.evaluate(()=>navigator.serviceWorker.ready);
 await page.reload();
 await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
}
test('installability metadata and shell cache are repository scoped',async({page})=>{
 await controlled(page);
 const info=await page.evaluate(async(currentShell)=>{
  const manifest=await (await fetch('./manifest.webmanifest')).json();
  const cache=await caches.open(currentShell);
  return {manifest,keys:(await cache.keys()).map(x=>x.url),scope:(await navigator.serviceWorker.ready).scope};
 },currentShell);
 expect(info.manifest.start_url).toBe('./');
 expect(info.manifest.scope).toBe('./');
 expect(info.manifest.icons.some(x=>x.purpose==='maskable')).toBe(true);
 expect(info.keys.some(x=>x.endsWith('/gym-tracker/ppl-default-workouts.json'))).toBe(true);
 expect(info.scope).toMatch(/\/gym-tracker\/$/);
});
test('offline logging, draft persistence and session completion survive reload',async({page,context,isMobile})=>{
 test.skip(isMobile,'Full offline workout session is covered on desktop Chromium; mobile offline startup is tested separately.');
 await controlled(page);
 await context.setOffline(true);
 await page.reload();
 await expect(page.getByRole('heading',{name:'Today',exact:true})).toBeVisible();
 await enterSession(page);await logSet(page,'Barbell row',1,{r:9});
 await expect(page.locator('[data-save-status]')).toHaveAttribute('data-state','saved');
 await page.reload();
 await enterSession(page);await expect(page.getByRole('spinbutton',{name:/Barbell row set 1 reps/})).toHaveValue('9');await expect(page.getByRole('button',{name:'Barbell row set 1 mark incomplete',exact:true})).toHaveAttribute('aria-pressed','true');
 await saveSession(page);
 await expect(page.getByText('Session saved')).toBeVisible();
 await page.reload();
 await page.locator('nav.tabs button[data-tab="progress"]').click();
 await page.locator('#app .subnav button[data-destination="history"]').click();
 await expect(page.locator('details.hist')).toHaveCount(1);
 await context.setOffline(false);
});
test('program fetch failure does not discard cached workout configuration',async({page})=>{
 await controlled(page);
 await page.route('**/ppl-default-workouts.json',route=>route.abort());
 await page.reload();
 await expect(page.getByRole('heading',{name:'Today',exact:true})).toBeVisible();
 await enterSession(page);
 await expect(page.getByRole('spinbutton',{name:'Barbell row set 1 reps',exact:true})).toBeVisible();
});
test('old worker remains active until an explicit update and drafts survive',async({page})=>{
 await controlled(page);
 await enterSession(page);await page.getByRole('spinbutton',{name:/Barbell row set 1 reps/}).fill('7');
 await expect(page.locator('[data-save-status]')).toHaveAttribute('data-state','saved');
 const before=await page.evaluate(()=>navigator.serviceWorker.controller.scriptURL);
 const reg=await page.evaluate(()=>navigator.serviceWorker.getRegistration());
 expect(reg).toBeTruthy();
 expect(before).toMatch(/\/gym-tracker\/sw\.js$/);
 const preserved=await page.evaluate(async(currentShell)=>{const cache=await caches.open(currentShell);return !!(await cache.match(new URL('./js/app.js',location.href).href))},currentShell);
 expect(preserved).toBe(true);
 await page.reload();
 await enterSession(page);await expect(page.getByRole('spinbutton',{name:/Barbell row set 1 reps/})).toHaveValue('7');
});
test('mobile PWA viewport and offline startup',async({page,context,isMobile})=>{
 test.skip(!isMobile,'Mobile profile only');
 await controlled(page);
 await context.setOffline(true);
 await page.reload();
 await expect(page.getByRole('heading',{name:'Today',exact:true})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)).toBeLessThanOrEqual(2);
 await context.setOffline(false);
});

test('service-worker upgrade waits for approval and removes stale shell caches',async({page})=>{
 await controlled(page);
 await enterSession(page);await page.getByRole('spinbutton',{name:/Barbell row set 1 reps/}).fill('11');
 await expect(page.locator('[data-save-status]')).toHaveAttribute('data-state','saved');
 await page.evaluate(async()=>{
  const stale=await caches.open('gt-shell-stale');
  await stale.put(new URL('./old-script.js',location.href).href,new Response('outdated'));
  await navigator.serviceWorker.register('./sw-update-fixture.js',{scope:'./',updateViaCache:'none'});
 });
 await expect(page.locator('#pwa-status')).toContainText('App update ready.');
 const before=await page.evaluate(async()=>({
  waiting:!!(await navigator.serviceWorker.getRegistration()).waiting,
  controller:navigator.serviceWorker.controller.scriptURL,
  oldCache:await caches.has('gt-shell-stale')
 }));
 expect(before.waiting).toBe(true);
 expect(before.controller.endsWith('/sw.js')).toBe(true);
 expect(before.oldCache).toBe(true);
 await page.locator('#pwa-status .pwa-status-action').click();
 await expect.poll(async()=>{try{return await page.evaluate(async()=>!(await caches.has('gt-shell-stale')))}catch{return false}},{timeout:15000}).toBe(true);
 await enterSession(page);await expect(page.getByRole('spinbutton',{name:/Barbell row set 1 reps/})).toHaveValue('11');
});

test('v4 backup restores saved draft into a separate browser profile',async({page,browser})=>{
 // Two profiles each load, import and reload the app, which can outrun the default timeout.
 test.slow();
 await page.goto('/gym-tracker/');
 await enterSession(page);const reps=page.getByRole('spinbutton',{name:/Barbell row set 1 reps/});
 await reps.fill('13');
 await expect(page.locator('[data-save-status]')).toHaveAttribute('data-state','saved');
 await page.getByRole('button',{name:'Minimize workout',exact:true}).click();
 await page.getByRole('button',{name:'Settings',exact:true}).click();
 await page.getByRole('button',{name:/Data and backups/}).click();
 await page.locator('[data-act="export"]').click();
 const json=await page.locator('#exportOut').inputValue();
 const backup=JSON.parse(json);
 expect(backup.version).toBe(4);
 expect(backup.app).toBe('ppl-tracker');
 const exportedDraft=JSON.stringify(backup.drafts);
 expect(exportedDraft).toContain('"r":"13"');
 const profile=await browser.newContext();
 try{
  const restored=await profile.newPage();
  await restored.goto('/gym-tracker/');
  await restored.getByRole('button',{name:'Settings',exact:true}).click();
  await restored.getByRole('button',{name:/Data and backups/}).click();
  await restored.locator('[data-disclosure=paste-backup]>summary').click();await restored.locator('#importText').fill(json);
  await restored.locator('#importMode').selectOption('replace');
  // Replacing is confirmed by a second press on the same button.
  await restored.locator('[data-act="import"]').click();
  await restored.getByRole('button',{name:'Replace all data',exact:true}).click();
  // Import commits asynchronously. Reloading before the success status races the IndexedDB write.
  await expect(restored.locator('#importResult')).toContainText('Replaced local data');
  await restored.locator('[data-act="export"]').click();
  const immediateBackup=JSON.parse(await restored.locator('#exportOut').inputValue());
  expect(immediateBackup.drafts).toEqual(backup.drafts);
  await restored.reload();
  await restored.getByRole('button',{name:'Settings',exact:true}).click();
  await restored.getByRole('button',{name:/Data and backups/}).click();
  await restored.locator('[data-act="export"]').click();
  const restoredBackup=JSON.parse(await restored.locator('#exportOut').inputValue());
  expect(restoredBackup.version).toBe(4);
  expect(restoredBackup.drafts).toEqual(backup.drafts);
  expect(restoredBackup.preferences.selectedWorkoutId).toBe(backup.preferences.selectedWorkoutId);
 }finally{await profile.close();}
});
