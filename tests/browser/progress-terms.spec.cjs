const {test,expect}=require('@playwright/test');

// Ten weeks of push sessions with weights that give long decimals.
const seed=page=>page.addInitScript(()=>{
 if(localStorage.getItem('ppl-tracker-v1'))return;
 localStorage.setItem('gt-welcome-v1','done');
 const day=n=>new Date(Date.UTC(2026,11,3)-n*86400000).toISOString().slice(0,10);
 const sessions=Array.from({length:10},(_,w)=>({id:'s'+w,date:day(w*7+1),dayId:'pushA',dayName:'Push A',type:'push',createdAt:w,notes:'',exercises:[{name:'Barbell bench press',unit:'kg',sets:[{w:60+(10-w)*1.25+0.83,r:8,type:'working',completed:true},{w:60,r:7,type:'working',completed:true}]}]}));
 localStorage.setItem('ppl-tracker-v1',JSON.stringify({sessions,body:[],custom:[],drafts:{},schedules:[],preferences:{}}));
});

test('the date range is one menu above the sections it filters',async({page})=>{
 await page.clock.setFixedTime(new Date('2026-12-03T10:00:00'));
 await seed(page);
 await page.goto('/gym-tracker/');
 await page.locator('nav.tabs [data-tab=progress]').click();
 const card=page.locator('.analytics-dashboard');
 const range=page.locator('.progress-range').getByRole('combobox',{name:'Date range'});
 await expect(range).toHaveValue('all');
 await expect(page.getByRole('combobox',{name:'Date range'})).toHaveCount(1);
 await expect(page.locator('.filter-scope')).toHaveCount(0);
 await expect(page.locator('.range-chip')).toHaveCount(0);
 await range.selectOption('28');
 await expect(page.locator('.progress-range').getByRole('combobox',{name:'Date range'})).toHaveValue('28');
 await expect(card.locator('.stat').first()).toContainText('4');
 // Lifts keeps the range and the exercise picker in its card.
 await page.locator('.subnav [data-destination=lifts]').click();
 await expect(page.locator('.lift-hero').getByRole('combobox',{name:'Date range'})).toHaveValue('28');
 await expect(page.locator('.lift-hero').getByRole('combobox',{name:'Exercise'})).toBeVisible();
});

test('Progress defines its terms and rounds estimates consistently',async({page})=>{
 await page.clock.setFixedTime(new Date('2026-12-03T10:00:00'));
 await seed(page);
 await page.goto('/gym-tracker/');
 await page.locator('nav.tabs [data-tab=progress]').click();
 // One set of definitions for the page, in plain units.
 await expect(page.locator('.glossary')).toHaveCount(1);
 const terms=page.locator('.glossary');
 await terms.locator('summary').click();
 await expect(terms).toContainText('Hard sets');
 await expect(terms).toContainText('the total weight you moved, shown in kg');
 // Defined before the first number that uses them; Overview has no estimated 1RM to define.
 const before=await page.evaluate(()=>!!(document.querySelector('.glossary').compareDocumentPosition(document.querySelector('.analytics-dashboard'))&Node.DOCUMENT_POSITION_FOLLOWING));
 expect(before).toBe(true);
 await expect(terms).not.toContainText('Estimated one-rep max');
 await expect(page.locator('main')).not.toContainText('·reps');
 // Overview stays short: recent strength lives on Lifts.
 await expect(page.locator('.strength-highlights')).toHaveCount(0);
 await page.locator('.subnav [data-destination=lifts]').click();
 const strength=page.locator('.strength-highlights');
 await expect(strength.locator('.lift-change').first()).toBeVisible();
 await expect(page.locator('.glossary')).toHaveCount(1);
 await expect(page.locator('.glossary')).toContainText('Estimated one-rep max');
 await expect(page.locator('main')).not.toContainText('1RM');
 await expect(page.locator('main')).not.toContainText('est. 1RM');
 await expect(strength).toContainText('Estimated one-rep max vs previous');
 // No more than one decimal place in estimates and changes.
 const values=await strength.locator('.lift-change').allInnerTexts();
 for(const v of values)expect(v).not.toMatch(/\d\.\d\d/);
 await expect(strength).not.toContainText(' · best');
 await expect(page.locator('.lift-hero .eyebrow')).toHaveText('Best estimated one-rep max');
 await expect(page.locator('.lift-value b')).not.toHaveText(/\d\.\d\d/);
 await expect(page.locator('.pr-summary')).not.toContainText('Heaviest set in range');
});
