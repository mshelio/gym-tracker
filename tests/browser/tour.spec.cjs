const {test,expect}=require('@playwright/test');
const {reloadPage}=require('./flow-helpers.cjs');

const tourCard=page=>page.getByRole('dialog',{name:/./}).filter({has:page.locator('#tour-title')});

test('a first-time visitor is invited to a five-step tour across the app', { tag: ['@cross-engine'] },async({page})=>{
 await page.goto('/gym-tracker/');
 const invite=page.getByRole('region',{name:'New here?'});
 await expect(invite).toBeVisible();
 await invite.getByRole('button',{name:'Show me around'}).click();
 const card=tourCard(page);
 const steps=[
  ['home','Start from Today','.today-workout','Next: Plan'],
  ['plan','Plan how you train','#app .subnav','Next: Progress'],
  ['progress',"See what's improving",'#app .subnav','Next: Backups'],
  ['more','Keep a backup','.settings-data','Next: Your first workout'],
  ['home','Your first workout','.today-workout','Start training'],
 ];
 for(const [i,[view,title,target,next]] of steps.entries()){
  await expect(card).toContainText(`${i+1} of 5`);
  await expect(card.locator('#tour-title')).toHaveText(title);
  await expect(page.locator(`#app .view-${view}`)).toBeVisible();
  await expect(page.locator(target).first()).toBeVisible();
  await expect(page.locator('.tour-spot')).toBeVisible();
  await expect(card).toBeFocused();
  if(view!=='more')await expect(page.locator(`nav.tabs [data-tab=${view}]`)).toHaveAttribute('aria-current','page');
  await card.getByRole('button',{name:next,exact:true}).click();
 }
 await expect(page.locator('#tour-layer')).toHaveCount(0);
 await expect(page.locator('#app .view-home')).toBeVisible();
 expect(await page.evaluate(()=>!!document.activeElement.closest('.today-workout'))).toBe(true);
 await reloadPage(page);
 await expect(page.getByRole('region',{name:'New here?'})).toHaveCount(0);
});

test('Back returns to the previous step and Escape skips the tour',async({page})=>{
 await page.goto('/gym-tracker/');
 await page.getByRole('button',{name:'Show me around'}).click();
 const card=tourCard(page);
 await card.getByRole('button',{name:'Next: Plan'}).click();
 await expect(card.locator('#tour-title')).toHaveText('Plan how you train');
 await card.getByRole('button',{name:'Back',exact:true}).click();
 await expect(card.locator('#tour-title')).toHaveText('Start from Today');
 await expect(page.locator('#app .view-home')).toBeVisible();
 await page.keyboard.press('Escape');
 await expect(page.locator('#tour-layer')).toHaveCount(0);
 await expect(page.getByRole('region',{name:'New here?'})).toHaveCount(0);
});

test('Not now hides the invite for good, and Settings can replay the tour',async({page})=>{
 await page.goto('/gym-tracker/');
 await page.getByRole('button',{name:'Not now'}).click();
 await expect(page.getByRole('region',{name:'New here?'})).toHaveCount(0);
 await reloadPage(page);
 await expect(page.locator('#app .view-home')).toBeVisible();
 await expect(page.getByRole('region',{name:'New here?'})).toHaveCount(0);
 await page.getByRole('button',{name:'Settings',exact:true}).click();
 await page.getByRole('button',{name:/Take the tour/}).click();
 const card=tourCard(page);
 await expect(card.locator('#tour-title')).toHaveText('Start from Today');
 await card.getByRole('button',{name:'Skip tour'}).click();
 await expect(page.locator('#tour-layer')).toHaveCount(0);
});

test('the tour card keeps keyboard focus inside while it is open',async({page})=>{
 await page.goto('/gym-tracker/');
 await page.getByRole('button',{name:'Show me around'}).click();
 const card=tourCard(page);
 await card.getByRole('button',{name:'Next: Plan'}).click();
 for(let i=0;i<6;i++){
  await page.keyboard.press('Tab');
  expect(await page.evaluate(()=>!!document.activeElement.closest('.tour-card'))).toBe(true);
 }
});
