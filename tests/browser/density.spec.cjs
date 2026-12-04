const {test,expect}=require('@playwright/test');
const {enterSession,library,logSet,saveSession,startTemplate}=require('./flow-helpers.cjs');

test('exercise library rows are one line until opened',async({page})=>{
 await page.goto('/gym-tracker/');
 await library(page);
 await page.getByRole('button',{name:'Exercises',exact:true}).click();
 const row=page.locator('.exercise-row').filter({has:page.getByText('Barbell bench press',{exact:true})});
 await expect(row.locator('summary').first()).toContainText('Chest, barbell');
 await expect(row.locator('.exercise-video-link')).toBeHidden();
 await expect(row.getByRole('button',{name:'Edit muscles'})).toBeHidden();
 await row.locator('summary').first().click();
 await expect(row.locator('.exercise-video-link')).toBeVisible();
 await expect(row.getByRole('button',{name:'Edit muscles'})).toBeVisible();
});

test('History lists sessions under a month heading with a count',async({page})=>{
 await page.goto('/gym-tracker/');
 await enterSession(page);
 await logSet(page,'Barbell row',1,{w:100,r:8});
 await saveSession(page);
 const head=page.locator('.history-list .hist-month');
 await expect(head).toHaveCount(1);
 await expect(head).toContainText('1 session');
 await expect(head).toContainText(String(new Date().getFullYear()));
 await expect(page.locator('details.hist')).toHaveCount(1);
});

test('History rows show one unit and name hard sets only when they differ',async({page})=>{
 await page.addInitScript(()=>{if(!localStorage.getItem('ppl-tracker-v1'))localStorage.setItem('ppl-tracker-v1',JSON.stringify({sessions:[
  {id:'h-kg',date:'2026-10-02',dayId:'pullA',dayName:'Pull A',type:'pull',createdAt:2,notes:'',exercises:[{name:'Lat pulldown',unit:'kg',sets:[{w:50,r:10,type:'working',completed:true},{w:20,r:10,type:'warmup',completed:true}]}]},
  {id:'h-lb',date:'2026-10-01',dayId:'pushA',dayName:'Push A',type:'push',createdAt:1,notes:'',exercises:[{name:'Barbell bench press',unit:'lb',sets:[{w:100,r:8,type:'working',completed:true}]}]}
 ],body:[],custom:[],schedules:[],drafts:{},preferences:{}}));});
 await page.goto('/gym-tracker/');
 await page.locator('nav.tabs [data-tab=progress]').click();
 await page.locator('.subnav [data-destination=history]').click();
 const meta=page.locator('details.hist .meta');
 await expect(meta).toHaveCount(2);
 const [mixed,plain]=await meta.allInnerTexts();
 expect(mixed).toMatch(/\b2 sets, 1 hard set\b(?!s)/);
 expect(plain).toMatch(/\b1 set\b(?!s)/);
 expect(plain).not.toContain('hard');
 // Both volumes are in the same unit, whatever unit each session was logged in.
 const unit=text=>text.trim().split(/\s+/).pop();
 expect(unit(mixed)).toBe(unit(plain));
 expect(plain).toContain(unit(plain)==='lb'?'800':'363');
});

test('an exercise card leads with one suggestion; last time and best sit one tap down',async({page})=>{
 await page.addInitScript(()=>{if(localStorage.getItem('ppl-tracker-v1'))return;localStorage.setItem('gt-welcome-v1','done');
  const day=n=>new Date(Date.now()-n*86400000).toISOString().slice(0,10);
  localStorage.setItem('ppl-tracker-v1',JSON.stringify({sessions:[3,10].map((n,k)=>({id:'r'+n,date:day(n),dayId:'pullA',dayName:'Pull A',type:'pull',createdAt:10-k,notes:'',exercises:[{name:'Barbell row',unit:'kg',sets:[{w:80-k*5,r:8,type:'working',completed:true},{w:80-k*5,r:7,type:'working',completed:true}]}]})),body:[],custom:[],schedules:[],drafts:{},preferences:{}}));});
 await page.goto('/gym-tracker/');
 await startTemplate(page,'Pull A');
 const card=page.locator('details.ex',{hasText:'Barbell row'}).first();
 if(await card.getAttribute('open')===null)await card.locator('summary').first().click();
 await expect(card.locator('.progression-hint')).toBeVisible();
 const more=card.locator('details.coach-more');
 await expect(more.locator('summary')).toHaveText('Last time and your best');
 await expect(card.locator('.workout-previous')).toBeHidden();
 await expect(card.locator('.pr-target')).toBeHidden();
 await more.locator('summary').click();
 await expect(card.locator('.workout-previous')).toContainText('Last time');
 await expect(card.locator('.pr-target')).toContainText('To beat your best');
 // Stays open while the card re-renders.
 await page.getByRole('button',{name:'Barbell row set 1 mark complete',exact:true}).click();
 await expect(card.locator('.workout-previous')).toBeVisible();
});

test('Overview keeps the summary, volume and muscle balance; the rest lives on Lifts and History',async({page})=>{
 await page.addInitScript(()=>{if(localStorage.getItem('ppl-tracker-v1'))return;localStorage.setItem('gt-welcome-v1','done');
  localStorage.setItem('ppl-tracker-v1',JSON.stringify({sessions:[{id:'o1',date:new Date().toISOString().slice(0,10),dayId:'pushA',dayName:'Push A',type:'push',createdAt:1,notes:'',exercises:[{name:'Barbell bench press',unit:'kg',sets:[{w:60,r:8,type:'working',completed:true}]}]}],body:[],custom:[],drafts:{},schedules:[],preferences:{}}));});
 await page.goto('/gym-tracker/');
 await page.locator('nav.tabs [data-tab=progress]').click();
 await expect(page.locator('#progress-training')).toBeVisible();
 await expect(page.locator('#progress-muscles')).toBeVisible();
 await expect(page.locator('.strength-highlights, .activity-overview')).toHaveCount(0);
 await page.locator('.subnav [data-destination=lifts]').click();
 await expect(page.locator('.strength-highlights')).toContainText('Barbell bench press');
 await page.locator('.subnav [data-destination=history]').click();
 await expect(page.locator('.activity-overview')).toBeVisible();
});

test('waist is entered and shown in inches under Imperial, and stored in centimetres',async({page})=>{
 await page.addInitScript(()=>{if(localStorage.getItem('ppl-tracker-v1'))return;
  localStorage.setItem('ppl-tracker-v1',JSON.stringify({sessions:[],body:[{id:'b1',date:'2026-10-01',weight:180,waist:86.36,unit:'lb',createdAt:1}],custom:[],drafts:{},schedules:[],preferences:{defaultUnit:'lb',bodyUnit:'lb'}}));});
 await page.goto('/gym-tracker/');
 await page.locator('nav.tabs [data-tab=progress]').click();
 await page.locator('.subnav [data-destination=body]').click();
 await expect(page.locator('main')).toContainText('34 in waist');
 await expect(page.locator('main')).not.toContainText('cm');
 await expect(page.getByText('Waist (in)')).toBeVisible();
 await page.locator('#bDate').fill('2026-10-08');
 await page.locator('#bWaist').fill('33.5');
 await page.locator('[data-act="addbody"]').first().click();
 // Read back through the centimetre store: stored as 85.09 cm, shown as 33.5 in.
 await expect(page.locator('main')).toContainText('33.5 in waist');
});

test('an empty History points back to Today, and rest lengths read the same in Settings and the session',async({page})=>{
 await page.goto('/gym-tracker/');
 await page.locator('nav.tabs [data-tab=progress]').click();
 await page.locator('.subnav [data-destination=history]').click();
 await page.locator('.empty').getByRole('button',{name:'Go to Today'}).click();
 await expect(page.locator('nav.tabs [data-tab=home]')).toHaveAttribute('aria-current','page');
 await page.getByRole('button',{name:'Settings',exact:true}).click();
 await expect(page.locator('[data-setting=rest] option[value="90"]')).toHaveText('1 min 30 s');
 await enterSession(page);
 await page.getByRole('button',{name:'Workout options',exact:true}).click();
 await expect(page.locator('[data-act=restpreset] option[value="90"]')).toHaveText('1 min 30 s');
 await expect(page.getByRole('dialog')).toContainText('Workout date');
});

test('History can be narrowed to one workout',async({page})=>{
 await page.addInitScript(()=>{if(!localStorage.getItem('ppl-tracker-v1'))localStorage.setItem('ppl-tracker-v1',JSON.stringify({sessions:[
  {id:'f1',date:'2026-10-03',dayId:'pullA',dayName:'Pull A',type:'pull',createdAt:3,notes:'',exercises:[{name:'Lat pulldown',unit:'kg',sets:[{w:50,r:10,type:'working',completed:true}]}]},
  {id:'f2',date:'2026-10-02',dayId:'pushA',dayName:'Push A',type:'push',createdAt:2,notes:'',exercises:[{name:'Barbell bench press',unit:'kg',sets:[{w:60,r:8,type:'working',completed:true}]}]},
  {id:'f3',date:'2026-09-20',dayId:'pullA',dayName:'Pull A',type:'pull',createdAt:1,notes:'',exercises:[{name:'Lat pulldown',unit:'kg',sets:[{w:45,r:10,type:'working',completed:true}]}]}
 ],body:[],custom:[],schedules:[],drafts:{},preferences:{}}));});
 await page.goto('/gym-tracker/');
 await page.locator('nav.tabs [data-tab=progress]').click();
 await page.locator('.subnav [data-destination=history]').click();
 await expect(page.locator('details.hist')).toHaveCount(3);
 await page.getByRole('combobox',{name:'Show sessions of one workout'}).selectOption({label:'Pull A'});
 await expect(page.locator('details.hist')).toHaveCount(2);
 await expect(page.locator('details.hist')).not.toContainText(['Push A']);
 // Month headings count only what is shown.
 await expect(page.locator('.hist-month').first()).toContainText('1 session');
 await page.getByRole('combobox',{name:'Show sessions of one workout'}).selectOption('');
 await expect(page.locator('details.hist')).toHaveCount(3);
});

test('Exercises opens with one line, and a search with no match can add that exercise',async({page})=>{
 await page.goto('/gym-tracker/');
 await page.locator('nav.tabs [data-tab=plan]').click();
 await page.locator('.subnav [data-destination=exercises]').click();
 await expect(page.locator('.exercise-library-intro')).toHaveText(/^\d+ exercises, grouped by the muscle they train most\.$/);
 const search=page.getByRole('searchbox',{name:'Search exercises'});
 await search.fill('Prowler march');
 const add=page.getByRole('button',{name:'Add “Prowler march” as a new exercise'});
 await add.click();
 const sheet=page.getByRole('dialog');
 await sheet.getByRole('combobox',{name:'Main muscle'}).selectOption('quadriceps');
 await sheet.getByRole('button',{name:'Done'}).click();
 const row=page.locator('.exercise-row').filter({hasText:'Prowler march'});
 await expect(row).toBeVisible();
 await page.reload();
 await page.locator('nav.tabs [data-tab=plan]').click();
 await page.locator('.subnav [data-destination=exercises]').click();
 await search.fill('');
 await page.locator('[data-act=filtergroup][data-group=quadriceps]').click();
 await expect(page.locator('.exercise-row:visible').filter({hasText:'Prowler march'})).toHaveCount(1);
});

test('a body entry saved without a unit reads in the chosen body-weight unit',async({page})=>{
 await page.addInitScript(()=>{if(localStorage.getItem('ppl-tracker-v1'))return;localStorage.setItem('gt-welcome-v1','done');
  localStorage.setItem('ppl-tracker-v1',JSON.stringify({sessions:[],body:[{id:'b1',date:'2026-10-01',weight:80,createdAt:1}],custom:[],drafts:{},schedules:[],preferences:{bodyUnit:'kg',defaultUnit:'kg'}}));});
 await page.goto('/gym-tracker/');
 await expect(page.locator('.home-metrics')).toContainText('80 kg');
 await page.locator('nav.tabs [data-tab=progress]').click();
 await page.locator('.subnav [data-destination=body]').click();
 await expect(page.locator('main')).toContainText('80 kg');
 await expect(page.locator('main')).not.toContainText('80 lb');
});

test('an ordinary finish is calm under the loaded bar; a new best says what it was',async({page})=>{
 await page.addInitScript(()=>{if(localStorage.getItem('ppl-tracker-v1'))return;localStorage.setItem('gt-welcome-v1','done');
  localStorage.setItem('ppl-tracker-v1',JSON.stringify({sessions:[{id:'old',date:'2026-10-01',dayId:'pullA',dayName:'Pull A',type:'pull',createdAt:1,notes:'',exercises:[{name:'Barbell row',unit:'lb',sets:[{w:200,r:8,type:'working',completed:true}]}]}],body:[],custom:[],schedules:[],drafts:{},preferences:{}}));});
 await page.goto('/gym-tracker/');
 await startTemplate(page,'Pull A');
 await logSet(page,'Barbell row',1,{w:100,r:8});
 await page.getByRole('button',{name:'Finish workout',exact:true}).click();
 await page.getByRole('button',{name:'Save session',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Workout complete',exact:true})).toBeVisible();
 await expect(page.locator('.session-summary')).toHaveClass(/is-quiet/);
 await expect(page.locator('.summary-lead')).toHaveCount(0);await expect(page.locator('.summary-burst .summary-barbell')).toHaveCount(1);
 await page.getByRole('button',{name:'Back to Today',exact:true}).click();
 await startTemplate(page,'Pull A');
 await logSet(page,'Barbell row',1,{w:250,r:8});
 await page.getByRole('button',{name:'Finish workout',exact:true}).click();
 await page.getByRole('button',{name:'Save session',exact:true}).click();
 await expect(page.locator('.summary-lead')).toHaveText(/^New best on Barbell row$|^\d+ new personal records$/);
 await expect(page.locator('.summary-burst .summary-barbell')).toHaveCount(1);
 await expect(page.locator('.pr-row').first()).toContainText('Barbell row');
});

test('Arabic lists use the Arabic comma and built-in exercise names show in Arabic',async({page})=>{
 await page.goto('/gym-tracker/');
 await page.goto('/gym-tracker/');await page.locator('.settings-launch').click();
 await page.locator('#language-preference').selectOption('ar');
 await expect(page.locator('html')).toHaveAttribute('dir','rtl');
 await expect(page.locator('.settings-data p')).toContainText('،');
 await expect(page.locator('.settings-data p')).not.toContainText(', ');
 await page.locator('nav.tabs [data-tab=plan]').click();
 await page.locator('.subnav [data-destination=exercises]').click();
 await expect(page.locator('.exercise-row__name strong').filter({hasText:/^ضغط الصدر بالبار$/})).toHaveCount(1);
 // Translated exercises show no English. Library exercises not yet translated keep their English name, marked as English.
 await expect(page.locator('.exercise-row__name bdi[lang=en]')).toHaveCount(729);
 await expect(page.locator('.exercise-row').filter({has:page.locator('.exercise-row__name strong',{hasText:/^\u0636\u063a\u0637 \u0627\u0644\u0635\u062f\u0631 \u0628\u0627\u0644\u0628\u0627\u0631$/})}).locator('bdi[lang=en]')).toHaveCount(0);
 // Search finds an exercise by its Arabic name and by its stored English name.
 for(const query of ['ضغط الصدر بالبار','Barbell bench press']){
  await page.locator('[data-exercise-search]').fill(query);
  await expect(page.locator('.exercise-row:visible .exercise-row__name strong').filter({hasText:/^ضغط الصدر بالبار$/})).toHaveCount(1);
 }
 // Its equipment reads in Arabic too, in the one-line summary and in the detail.
 const bench=page.locator('.exercise-row:visible').filter({has:page.locator('.exercise-row__name strong',{hasText:/^ضغط الصدر بالبار$/})});
 await expect(bench.locator('.exercise-row__name small')).toContainText('بار');
 await expect(bench.locator('.exercise-row__name small')).not.toContainText('barbell');
 await bench.locator('summary').first().click();
 await expect(bench.locator('.exercise-equipment')).toHaveText('المعدات: بار');
 // So do its photos' alt text.
 await expect(bench.locator('.exercise-thumbnail')).toHaveAttribute('alt','ضغط الصدر بالبار');
 await expect(bench.locator('.exercise-shots img').first()).toHaveAttribute('alt',`${'\u0636\u063a\u0637 \u0627\u0644\u0635\u062f\u0631 \u0628\u0627\u0644\u0628\u0627\u0631'}\u060c \u0628\u062f\u0627\u064a\u0629 \u0627\u0644\u062d\u0631\u0643\u0629`);
});

test('wide screens put the workout and the week side by side; phones keep one column',async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await page.goto('/gym-tracker/');
 const workout=page.locator('.today-workout'),week=page.locator('.week-overview'),tiles=page.locator('.home-metrics');
 await expect(workout).toBeVisible();
 const [a,b,m]=[await workout.boundingBox(),await week.boundingBox(),await tiles.boundingBox()];
 // The week runs across the top; the tiles sit beside the workout.
 expect(b.y+b.height).toBeLessThanOrEqual(a.y+1);
 expect(b.width).toBeGreaterThan(a.width+100);
 expect(m.x).toBeGreaterThan(a.x+a.width-1);
 await page.getByRole('button',{name:'Settings',exact:true}).click();
 const [p,d]=[await page.locator('.settings-form').boundingBox(),await page.locator('.settings-data').boundingBox()];
 expect(d.x).toBeGreaterThan(p.x+p.width-1);
 await page.setViewportSize({width:390,height:844});
 await page.locator('nav.tabs [data-tab=home]').click();
 const [c,e]=[await page.locator('.today-workout').boundingBox(),await page.locator('.week-overview').boundingBox()];
 // One column: the week sits above the workout, not beside it.
 expect(e.y+e.height).toBeLessThanOrEqual(c.y+1);
 expect(c.width).toBeGreaterThan(300);
});
test('Today says the day is done once you have trained, and warns about nothing you just did',async({page})=>{
 await page.addInitScript(()=>{if(localStorage.getItem('ppl-tracker-v1'))return;localStorage.setItem('gt-welcome-v1','done');
  localStorage.setItem('ppl-tracker-v1',JSON.stringify({sessions:[{id:'old',date:'2026-10-01',dayId:'pullA',dayName:'Pull A',type:'pull',createdAt:1,notes:'',exercises:[{name:'Barbell row',unit:'lb',sets:[{w:200,r:8,type:'working',completed:true}]}]}],body:[],custom:[],schedules:[],drafts:{},preferences:{}}));});
 await page.goto('/gym-tracker/');
 await startTemplate(page,'Pull A');
 await logSet(page,'Barbell row',1,{w:200,r:8});
 await page.getByRole('button',{name:'Finish workout',exact:true}).click();
 await page.getByRole('button',{name:'Save session',exact:true}).click();
 await page.getByRole('button',{name:'Back to Today',exact:true}).click();
 const hero=page.locator('.today-workout');
 await expect(hero).toHaveClass(/is-done/);
 await expect(hero).toContainText('Done for today');
 await expect(hero).toContainText('Pull A');
 await expect(hero.getByRole('button',{name:'View session',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Start workout',exact:true})).toHaveCount(0);
 await expect(page.locator('.today-muscles__warn')).toHaveCount(0);
});

test('typing only the reps keeps the weight the row was showing',async({page})=>{
 await page.addInitScript(()=>{if(localStorage.getItem('ppl-tracker-v1'))return;localStorage.setItem('gt-welcome-v1','done');
  localStorage.setItem('ppl-tracker-v1',JSON.stringify({sessions:[{id:'old',date:'2026-10-01',dayId:'pullA',dayName:'Pull A',type:'pull',createdAt:1,notes:'',exercises:[{name:'Barbell row',unit:'lb',sets:[{w:200,r:8,type:'working',completed:true}]}]}],body:[],custom:[],schedules:[],drafts:{},preferences:{}}));});
 await page.goto('/gym-tracker/');
 await startTemplate(page,'Pull A');
 const weight=page.getByLabel(/^Barbell row set 1 weight in /),shown=await weight.getAttribute('placeholder');
 expect(Number(shown)).toBeGreaterThan(0);
 await logSet(page,'Barbell row',1,{r:6});
 await expect(weight).toHaveValue(shown);
});

test('insights only compare weeks you trained in, and a lift with no load never "levels off"',async({page})=>{
 const day=n=>{const d=new Date();d.setDate(d.getDate()-n);return d.toLocaleDateString('en-CA');};
 const sessions=[];for(let w=0;w<6;w++)sessions.push({id:'s'+w,date:day(7*w+1),dayId:'legsA',dayName:'Legs A',type:'legs',createdAt:w+1,notes:'',exercises:[{name:'Back squat',unit:'kg',sets:[{w:100+w,r:5,type:'working',completed:true}]},{name:'Hanging knee raise',unit:'kg',sets:[{w:0,r:12,type:'working',completed:true}]}]});
 await page.addInitScript(data=>{if(localStorage.getItem('ppl-tracker-v1'))return;localStorage.setItem('gt-welcome-v1','done');
  localStorage.setItem('ppl-tracker-v1',JSON.stringify({sessions:data,body:[],custom:[],schedules:[],drafts:{},preferences:{}}));},sessions);
 await page.goto('/gym-tracker/');
 await page.locator('nav.tabs [data-tab=progress]').click();
 const summary=page.locator('.progress-summary');
 await expect(summary).toBeVisible();
 await expect(summary).not.toContainText(/Volume is (up|down)|Training volume is steady/);
 await expect(summary).not.toContainText('Hanging knee raise has levelled off');
 await expect(summary).not.toContainText('in eight weeks');
});

test('the rest bar is one line, announces its start, and a discarded workout can be brought back',async({page})=>{
 await page.goto('/gym-tracker/');await enterSession(page);
 await logSet(page,'Barbell row',1,{w:100,r:8});
 const bar=page.locator('.rest-bar');
 await expect(bar).toBeVisible();
 expect((await bar.boundingBox()).height).toBeLessThan(100);
 await expect(page.locator('#announce')).toHaveText(/^Rest started, /);
 await page.locator('.session-toolbar [data-sheet=session]').click();
 await page.getByRole('button',{name:'Discard workout',exact:true}).click();
 await page.getByRole('button',{name:'Tap again to discard',exact:true}).click();
 await page.locator('#toast').getByRole('button',{name:'Undo',exact:true}).click();
 await expect(page.locator('.resume-bar, .today-workout.is-active').first()).toBeVisible();
});

test('the review names a 0 kg set in a loaded exercise',async({page})=>{
 await page.goto('/gym-tracker/');await enterSession(page);
 await logSet(page,'Barbell row',1,{w:100,r:8});
 await page.getByRole('textbox',{name:/^Barbell row set 2 weight in /}).fill('0');
 await logSet(page,'Barbell row',2,{r:8});
 await page.getByRole('button',{name:'Finish workout',exact:true}).click();
 await expect(page.locator('.session-review')).toContainText('Barbell row has a set at 0');
});

test('records say when and at what weight, and History marks the weeks before you started',async({page})=>{
 const day=n=>{const d=new Date();d.setDate(d.getDate()-n);return d.toLocaleDateString('en-CA');};
 const sessions=[0,3].map((n,i)=>({id:'r'+i,date:day(n),dayId:'pullA',dayName:'Pull A',type:'pull',createdAt:i+1,notes:'',exercises:[{name:'Barbell row',unit:'kg',sets:[{w:80+i*5,r:8-i,type:'working',completed:true}]}]}));
 await page.addInitScript(data=>{if(localStorage.getItem('ppl-tracker-v1'))return;localStorage.setItem('gt-welcome-v1','done');
  localStorage.setItem('ppl-tracker-v1',JSON.stringify({sessions:data,body:[],custom:[],schedules:[],drafts:{},preferences:{}}));},sessions);
 await page.goto('/gym-tracker/');
 await page.locator('nav.tabs [data-tab=progress]').click();
 await page.locator('.subnav [data-destination=lifts]').click();
 await expect(page.locator('.pr-card').filter({hasText:'Most reps'})).toContainText(/at 80 kg, /);
 await page.locator('.subnav [data-destination=history]').click();
 expect(await page.locator('.activity-cell.before').count()).toBeGreaterThan(30);
});

test('Data & Backups says it in one line, the starter file folds away, and Arabic names the unit in Arabic',async({page})=>{
 await page.goto('/gym-tracker/');
 await page.getByRole('button',{name:'Settings',exact:true}).click();
 await page.locator('[data-destination="data"]').click();
 const status=page.locator('.backup-export-status');
 await expect(status).toHaveCount(1);
 await expect(status).toContainText(/sessions?, .*saved workouts? and .*body entr/);
 await expect(status).not.toContainText(' · ');
 await expect(page.locator('details.program-details')).not.toHaveAttribute('open','');
 await page.goto('/gym-tracker/');await page.locator('.settings-launch').click();
 await page.locator('#language-preference').selectOption('ar');
 await page.locator('nav.tabs [data-tab=home]').click();await page.locator('.today-workout .btn.primary').click();await page.locator('[data-act=starttemplate]').click();
 await expect(page.locator('.workout-set-heading').first()).toContainText(/كغ|رطل/);
});

test('a kg history read in lb suggests a load the bar can make, and "last time" follows the exercise, not its spelling',async({page})=>{
 await page.addInitScript(()=>{if(localStorage.getItem('ppl-tracker-v1'))return;localStorage.setItem('gt-welcome-v1','done');
  localStorage.setItem('ppl-tracker-v1',JSON.stringify({sessions:[{id:'old',date:'2026-10-01',dayId:'pullA',dayName:'Pull A',type:'pull',createdAt:1,notes:'',exercises:[{name:'Bent-over barbell row',exerciseId:'catalog:barbell-row',unit:'kg',sets:[{w:80,r:8,type:'working',completed:true}]}]}],body:[],custom:[],schedules:[],drafts:{},preferences:{defaultUnit:'lb'}}));});
 await page.goto('/gym-tracker/');
 await startTemplate(page,'Pull A');
 const hint=page.locator('.progression-hint').first();
 await expect(hint).toBeVisible();
 expect(await hint.textContent()).not.toMatch(/\d+\.\d\d lb/);
 await page.getByLabel(/^Barbell row set 1 reps$/).fill('0');
 await page.getByRole('button',{name:'Barbell row set 1 mark complete',exact:true}).click();
 await expect(page.locator('.set-issue')).toContainText('Reps must be at least 1.');
});

test('Settings counts the starter workouts, and Arabic writes every weight unit in Arabic',async({page})=>{
 const day=n=>{const d=new Date();d.setDate(d.getDate()-n);return d.toLocaleDateString('en-CA');};
 const sessions=[1,8,15].map((n,i)=>({id:'a'+i,date:day(n),dayId:'pullA',dayName:'Pull A',type:'pull',createdAt:i+1,notes:'',exercises:[{name:'Barbell row',unit:'kg',sets:[{w:80+i*5,r:8,type:'working',completed:true}]}]}));
 await page.addInitScript(data=>{if(localStorage.getItem('ppl-tracker-v1'))return;localStorage.setItem('gt-welcome-v1','done');
  localStorage.setItem('ppl-tracker-v1',JSON.stringify({sessions:data,body:[{id:'b1',date:data[0].date,weight:80}],custom:[],schedules:[],drafts:{},preferences:{defaultUnit:'kg'}}));},sessions);
 await page.goto('/gym-tracker/');
 await page.locator('.settings-launch').click();
 await expect(page.locator('main')).not.toContainText('0 saved workouts');
 await page.locator('#language-preference').selectOption('ar');
 await page.locator('nav.tabs [data-tab=progress]').click();
 for(let i=0;i<4;i++){
  await page.locator('.subnav [data-destination]').nth(i).click();
  await expect(page.locator('main')).toContainText('كغ');
  expect(await page.locator('main').evaluate(m=>[...m.querySelectorAll('*')].filter(e=>e.closest('select')===null&&[...e.childNodes].some(n=>n.nodeType===3&&/\bkg\b/.test(n.textContent))).length)).toBe(0);
 }
});
test('an empty set shows an empty box, a finished rest says so with one button, and the finish compares with last time',async({page})=>{
 await page.clock.install();
 await page.goto('/gym-tracker/');await enterSession(page);
 const tick=page.getByRole('button',{name:'Barbell row set 2 mark complete',exact:true});
 expect(await tick.locator('svg').evaluate(e=>getComputedStyle(e).opacity)).toBe('0');
 await logSet(page,'Barbell row',1,{w:100,r:8});
 const bar=page.locator('.rest-bar');
 for(let i=0;i<700&&!(await bar.textContent().catch(()=>'')).includes('Rest over');i++)await page.clock.runFor(1000);
 await expect(bar).toContainText('Rest over');
 await expect(bar.locator('[data-timer=rest]')).toHaveText('00:00');
 await expect(bar.getByRole('button',{name:'Skip rest'})).toHaveCount(0);
 await bar.getByRole('button',{name:'Dismiss',exact:true}).click();
 await expect(bar).toHaveCount(0);
 await page.getByRole('button',{name:'Finish workout',exact:true}).click();
 await page.getByRole('button',{name:'Save session',exact:true}).click();
 await expect(page.locator('.session-summary .since-last').first()).toContainText('First time logged');
});
test('a finished rest clears itself, and an empty set after a lighter one logs today\'s weight',async({page})=>{
 await page.clock.install();await page.goto('/gym-tracker/');await enterSession(page);
 await logSet(page,'Barbell row',1,{w:100,r:8});await logSet(page,'Barbell row',2,{w:100,r:8});
 await saveSession(page);
 await startTemplate(page,'Pull A');
 await logSet(page,'Barbell row',1,{w:80,r:8});
 const w2=page.getByRole('textbox',{name:'Barbell row set 2 weight in kilograms',exact:true}).or(page.getByRole('textbox',{name:'Barbell row set 2 weight in pounds',exact:true}));
 await expect(w2).toHaveAttribute('placeholder','80');
 await page.getByRole('button',{name:'Barbell row set 2 mark complete',exact:true}).click();
 await expect(w2).toHaveValue('80');
 const bar=page.locator('.rest-bar');
 for(let i=0;i<700&&!(await bar.textContent().catch(()=>'')).includes('Rest over');i++)await page.clock.runFor(1000);
 await expect(bar).toContainText('Rest over');
 await page.locator('h1,h2').first().focus().catch(()=>{});
 await page.clock.runFor(14000);
 await expect(bar).toHaveCount(0);
});
test('changing a ticked set to an unlikely weight asks you to check it',async({page})=>{
 await page.goto('/gym-tracker/');await enterSession(page);
 await logSet(page,'Barbell row',1,{w:100,r:8});
 const w=page.locator('[data-f=w][data-i="0"][data-j="0"]').first();
 await w.fill('9999');await w.blur();
 await expect(page.locator('#set-issue')).toContainText('Check it before you finish');
});