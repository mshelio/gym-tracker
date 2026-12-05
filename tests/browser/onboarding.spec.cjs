const {test,expect}=require('@playwright/test');
const {reloadPage}=require('./flow-helpers.cjs');

// The shared config starts every test past the welcome flow. These tests are about it, so they start clean.
test.use({storageState:{cookies:[],origins:[]},locale:'en-GB'});

const welcome=page=>page.locator('#welcome');
const title=page=>page.locator('#welcome-title');
const next=page=>welcome(page).getByRole('button',{name:'Continue',exact:true});
const tourCard=page=>page.locator('#tour-layer .tour-card');

test('the welcome Continue button reaches 4.5:1',async({page})=>{
 await page.goto('/gym-tracker/');
 const {fg,bg}=await next(page).evaluate(el=>({fg:getComputedStyle(el).color,bg:getComputedStyle(el).backgroundColor}));
 const lum=c=>{const [r,g,b]=c.match(/[\d.]+/g).slice(0,3).map(v=>{v=v/255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4;});return .2126*r+.7152*g+.0722*b;};
 const [x,y]=[lum(fg),lum(bg)].sort((p,q)=>q-p);
 expect((x+.05)/(y+.05)).toBeGreaterThanOrEqual(4.5);
});

test('first run: language, unit, goal, equipment and schedule, then the five-step tour', { tag: ['@cross-engine'] },async({page})=>{
 await page.goto('/gym-tracker/');
 await expect(welcome(page)).toBeVisible();
 await expect(title(page)).toHaveText('Choose your language');
 await expect(welcome(page)).toContainText('1 of 10');
 await expect(page.locator('nav.tabs')).toBeHidden();

 // Choosing a language translates the screen in place, and switching back works.
 await welcome(page).getByRole('button',{name:'Français'}).click();
 await expect(title(page)).toHaveText('Choisissez votre langue');
 await expect(page.locator('html')).toHaveAttribute('lang','fr');
 // In French the button that goes back a step is not the word for the back muscle.
 await welcome(page).getByRole('button',{name:'Continuer',exact:true}).click();
 await expect(welcome(page).getByRole('button',{name:'Retour',exact:true})).toBeVisible();
 await welcome(page).getByRole('button',{name:'Retour',exact:true}).click();
 await welcome(page).getByRole('button',{name:'English'}).click();
 await expect(title(page)).toHaveText('Choose your language');
 await next(page).click();

 await expect(title(page)).toHaveText('Metric or imperial?');
 await expect(welcome(page).getByRole('button',{name:'Metric'})).toHaveAttribute('aria-pressed','true');
 await welcome(page).getByRole('button',{name:'Imperial'}).click();
 await expect(welcome(page).getByRole('button',{name:'Imperial'})).toHaveAttribute('aria-pressed','true');
 await next(page).click();

 await expect(title(page)).toHaveText('Do you already have a plan?');
 await expect(welcome(page).getByRole('button',{name:/^New No, I'm new/i})).toHaveAttribute('aria-pressed','true');
 await welcome(page).getByRole('button',{name:'Back',exact:true}).click();
 await expect(welcome(page).getByRole('button',{name:'Imperial'})).toHaveAttribute('aria-pressed','true');
 await next(page).click();
 await next(page).click();

 // A name and a weight are optional.
 await expect(title(page)).toHaveText('A little about you');
 await expect(welcome(page)).toContainText('4 of 10');
 await expect(welcome(page)).toContainText('Body weight (lb)');
 await next(page).click();

 // The goal sets reps, sets and rest; building muscle is the default.
 await expect(title(page)).toHaveText('What are you training for?');
 await expect(welcome(page)).toContainText('5 of 10');
 await expect(welcome(page).getByRole('button',{name:/Build muscle/})).toHaveAttribute('aria-pressed','true');
 await next(page).click();

 await expect(title(page)).toHaveText('How much have you lifted before?');
 await expect(welcome(page)).toContainText('6 of 10');
 await next(page).click();

 // A full gym is ticked to start with, so the screen shows what will be built.
 await expect(title(page)).toHaveText('Where do you train?');
 await expect(welcome(page)).toContainText('7 of 10');
 await expect(welcome(page).getByRole('button',{name:/^Machines/})).toHaveAttribute('aria-pressed','true');
 await next(page).click();

 await expect(title(page)).toHaveText('How often can you train?');
 await expect(welcome(page)).toContainText('8 of 10');
 await expect(welcome(page).getByRole('button',{name:'3 days a week'})).toHaveAttribute('aria-pressed','true');
 await next(page).click();

 await expect(title(page)).toHaveText('Anything to focus on, or go easy on?');
 await expect(welcome(page)).toContainText('9 of 10');
 await next(page).click();

 await expect(title(page)).toHaveText('The bar is loaded');
 await expect(welcome(page)).toContainText('10 of 10');
 await expect(welcome(page)).toContainText('Full body, 3 days a week');
 await expect(welcome(page).locator('.welcome-week li')).toHaveCount(3);
 await welcome(page).getByRole('button',{name:'Show me around'}).click();
 await expect(welcome(page)).toHaveCount(0);

 // The plan starts on the day it was set up, so Today offers the workout, and no day before it counts as unlogged.
 await expect(page.locator('.today-workout h2')).toHaveText('Full body A');
 await expect(page.locator('.week-day.is-unlogged')).toHaveCount(0);
 await expect(page.locator('.backup-reminder')).toHaveCount(0);
 const card=tourCard(page);
 const steps=[
  ['home','Start from Today','.today-workout','Next: Schedule'],
  ['plan','Your week, planned','.plan-overview','Next: Progress'],
  ['progress',"See what's improving",'.empty-start','Next: Settings'],
  ['more','Make it yours','.settings-form','Next: Your first workout'],
  ['home','Your first workout','.today-workout','Got it'],
 ];
 for(const [i,[view,heading,target,label]] of steps.entries()){
  await expect(card).toContainText(`${i+1} of 5`);
  if(view==='plan')await expect(card).toContainText('Tap a day to change it.');
  if(view==='more')await expect(card).toContainText('only on this device');
  await expect(card.locator('.tally path.is-lit')).toHaveCount(i+1);
  await expect(card.locator('#tour-title')).toHaveText(heading);
  await expect(page.locator(`#app .view-${view}`)).toBeVisible();
  await expect(page.locator(target).first()).toBeVisible();
  await expect(page.locator('.tour-spot')).toBeVisible();
  await expect(card).toBeFocused();
  await card.getByRole('button',{name:label,exact:true}).click();
 }
 await expect(page.locator('#tour-layer')).toHaveCount(0);
 expect(await page.evaluate(()=>!!document.activeElement.closest('.today-workout'))).toBe(true);

 // The unit choice reached Settings, and nothing comes back on the next visit.
 await page.getByRole('button',{name:'Settings',exact:true}).click();
 await expect(page.locator('[data-setting=unit]')).toHaveValue('lb');
 await reloadPage(page);
 await expect(page.locator('#app .view')).toBeVisible();
 await expect(welcome(page)).toHaveCount(0);
 await expect(page.locator('#tour-layer')).toHaveCount(0);
});

test('Arabic chosen on the first screen carries through setup and the tour',async({page})=>{
 await page.goto('/gym-tracker/');
 await welcome(page).getByRole('button',{name:'العربية'}).click();
 await expect(page.locator('html')).toHaveAttribute('dir','rtl');
 await expect(title(page)).toHaveText('اختر لغتك');
 const go=welcome(page).getByRole('button',{name:'متابعة',exact:true});
 for(let i=0;i<9;i++)await go.click();
 await welcome(page).locator('[data-welcome=tour]').click();
 await expect(tourCard(page)).toBeVisible();
 await expect(page.locator('html')).toHaveAttribute('lang','ar');
 await expect(tourCard(page)).not.toContainText('Start from Today');
});

test('ticked equipment tailors the first workout, and a gym with machines gets no barbell lifts',async({page})=>{
 await page.goto('/gym-tracker/');
 for(let i=0;i<6;i++)await next(page).click();
 // A full gym starts ticked; untick everything but the machines.
 for(const name of [/^Cable station/,/^Dumbbells/,/^Barbell and rack/,/^Pull-up bar/])await welcome(page).getByRole('button',{name}).click();
 await expect(welcome(page).getByRole('button',{name:/^Machines/})).toHaveAttribute('aria-pressed','true');
 await expect(welcome(page).getByRole('button',{name:/^Dumbbells/})).toHaveAttribute('aria-pressed','false');
 await next(page).click();await next(page).click();await next(page).click();
 await expect(welcome(page).locator('.welcome-lineup').first().locator('li > span')).toHaveText(['Leg press','Machine chest press','Machine row','Assisted pull-up machine','Seated leg curl','Crunch']);
 await welcome(page).getByRole('button',{name:'Skip the tour'}).click();
 await expect(welcome(page)).toHaveCount(0);
 await expect(page.locator('.today-workout h2')).toHaveText('Full body A');
 // Today's card shows counts and photos, not names, so check the saved workout in Plan.
 await expect(page.locator('.today-workout')).toContainText('6exercises');
 await page.locator('nav.tabs [data-tab=plan]').click();
 await page.locator('.subnav [data-destination=library]').click();
 await page.locator('.template-card').filter({has:page.getByText('Full body A',{exact:true})}).click();
 await expect(page.locator('.template-exercises strong')).toHaveText(['Leg press','Machine chest press','Machine row','Assisted pull-up machine','Seated leg curl','Crunch']);
 await expect(page.locator('.template-exercises')).not.toContainText('Back squat');
});

test('four days at home with dumbbells builds an upper and lower plan with the goal\'s reps and rest',async({page})=>{
 await page.goto('/gym-tracker/');
 for(let i=0;i<4;i++)await next(page).click();
 await welcome(page).getByRole('button',{name:/Get stronger/}).click();
 await next(page).click();await next(page).click();
 await welcome(page).getByRole('button',{name:'At home with dumbbells'}).click();
 await expect(welcome(page).getByRole('button',{name:/^Dumbbells/})).toHaveAttribute('aria-pressed','true');
 await expect(welcome(page).getByRole('button',{name:/^Machines/})).toHaveAttribute('aria-pressed','false');
 await next(page).click();
 await welcome(page).getByRole('button',{name:'4 days a week'}).click();
 await welcome(page).getByRole('button',{name:'60 min'}).click();
 await next(page).click();await next(page).click();
 await expect(welcome(page)).toContainText('Upper and lower, 4 days a week');
 await expect(welcome(page)).toContainText('Rest 2 min 30 s between sets.');
 await expect(welcome(page).locator('.welcome-week li')).toHaveCount(4);
 await expect(welcome(page).locator('.welcome-workout h2')).toHaveText(['Upper body','Lower body']);
 const lineup=welcome(page).locator('.welcome-lineup li > span');
 await expect(lineup.first()).toHaveText('Dumbbell bench press');
 for(const name of await lineup.allTextContents())expect(name).not.toMatch(/Machine|Cable|Barbell|Lat pulldown|Leg press/);
 await expect(welcome(page).locator('.welcome-lineup small').first()).toHaveText('3 × 5–8');
 await welcome(page).getByRole('button',{name:'Skip the tour'}).click();
 await expect(page.locator('.today-workout h2')).toHaveText('Upper body');
 await expect(page.locator('.today-workout')).toContainText('Upper and lower, 4 days a week');
});

test('no equipment plans body-weight moves only',async({page})=>{
 await page.goto('/gym-tracker/');
 for(let i=0;i<6;i++)await next(page).click();
 await welcome(page).getByRole('button',{name:'No equipment'}).click();
 await expect(welcome(page)).toContainText('Your plan will use body-weight moves you can do anywhere.');
 await next(page).click();await next(page).click();await next(page).click();
 const lineup=welcome(page).locator('.welcome-lineup li > span');
 await expect(welcome(page).locator('.welcome-lineup').first().locator('li > span').filter({hasText:/^Push-up$/})).toHaveCount(1);
 for(const name of await lineup.allTextContents())expect(name).not.toMatch(/Machine|Cable|Barbell|Dumbbell|Lat pulldown|Leg press|Goblet/);
});

test('someone who already has a plan skips the equipment question and starts empty',async({page})=>{
 await page.goto('/gym-tracker/');
 await next(page).click();await next(page).click();
 await welcome(page).getByRole('button',{name:/^\+ Yes, I have a plan/}).click();
 await expect(welcome(page)).toContainText('3 of 5');
 await next(page).click();
 await expect(title(page)).toHaveText('A little about you');
 await next(page).click();
 await expect(title(page)).toHaveText('The bar is loaded');
 await expect(welcome(page)).toContainText('5 of 5');
 await expect(welcome(page).locator('.welcome-lineup')).toHaveCount(0);
 await welcome(page).getByRole('button',{name:'Skip the tour'}).click();
 await expect(page.getByRole('region',{name:'Choose how you train'})).toBeVisible();
 // They came with a plan, so entering it is the first thing offered.
 await expect(page.locator('.today-workout h2')).toHaveText('Enter your first workout');
 await expect(page.locator('.today-workout .btn.primary')).toContainText('Create my own workout');
});
test('Skip setup goes straight to the app and Settings can replay the tour',async({page})=>{
 await page.goto('/gym-tracker/');
 await welcome(page).getByRole('button',{name:'Skip setup'}).click();
 await expect(welcome(page)).toHaveCount(0);
 await expect(page.getByRole('region',{name:'Choose how you train'})).toBeVisible();
 await reloadPage(page);
 await expect(page.locator('#app .view')).toBeVisible();
 await expect(welcome(page)).toHaveCount(0);
 await page.getByRole('button',{name:'Settings',exact:true}).click();
 await expect(page.locator('.settings-help')).toContainText('five short steps');
 await page.getByRole('button',{name:/Take the tour/}).click();
 const card=tourCard(page);
 await expect(card.locator('#tour-title')).toHaveText('Start from Today');
 await card.getByRole('button',{name:'Next: Schedule'}).click();
 await expect(card).toContainText('Choose a plan here and Today will suggest a workout.');
 await card.getByRole('button',{name:'Back',exact:true}).click();
 await expect(card.locator('#tour-title')).toHaveText('Start from Today');
 await page.keyboard.press('Escape');
 await expect(page.locator('#tour-layer')).toHaveCount(0);
});

test('keyboard focus stays inside the welcome screen and the tour card',async({page})=>{
 await page.goto('/gym-tracker/');
 await expect(title(page)).toBeFocused();
 for(let i=0;i<8;i++){
  await page.keyboard.press('Tab');
  expect(await page.evaluate(()=>!!document.activeElement.closest('#welcome'))).toBe(true);
 }
 for(let i=0;i<9;i++)await next(page).click();
 await welcome(page).getByRole('button',{name:'Show me around'}).click();
 await tourCard(page).getByRole('button',{name:'Next: Schedule'}).click();
 for(let i=0;i<6;i++){
  await page.keyboard.press('Tab');
  expect(await page.evaluate(()=>!!document.activeElement.closest('.tour-card'))).toBe(true);
 }
});

const existing={
 'a custom workout':{custom:[{id:'c1',name:'Mine',type:'other',unit:'kg',ex:[{n:'Back squat',s:3,lo:5,hi:8}]}]},
 'a body-weight entry':{body:[{id:'b1',date:'2026-11-30',weight:80,unit:'kg'}]},
 'an active schedule':{schedules:[{id:'starter-ppl',name:'PPL starter',mode:'cycle',days:['pushA','pullA','legsA','pushB','pullB','legsB'],cursor:0}],preferences:{activeScheduleId:'starter-ppl'}},
};
for(const [what,data] of Object.entries(existing))test(`someone who already has ${what} never sees the welcome`,async({page})=>{
 await page.addInitScript(v=>localStorage.setItem('ppl-tracker-v1',JSON.stringify({sessions:[],body:[],custom:[],schedules:[],preferences:{},drafts:{},...v})),data);
 await page.goto('/gym-tracker/');
 await expect(page.locator('#app .view')).toBeVisible();
 await expect(welcome(page)).toHaveCount(0);
});
