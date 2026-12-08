const {test,expect}=require('@playwright/test');
const {startTemplate,openExerciseOptions,logSet}=require('./flow-helpers.cjs');

function seed(page,profile,custom=[]){return page.addInitScript(([profile,custom])=>{if(!sessionStorage.getItem('seeded')){sessionStorage.setItem('seeded','1');localStorage.setItem('gt-welcome-v1','done');
 if(profile)localStorage.setItem('gt-profile',JSON.stringify(profile));
 localStorage.setItem('ppl-tracker-v1',JSON.stringify({sessions:[],body:[],custom,drafts:{},calendarEvents:[],schedules:[],preferences:{defaultUnit:'kg'}}));}},[profile,custom]);}
async function openSwap(page,i){
 await openExerciseOptions(page,i);
 await page.getByRole('dialog').getByRole('button',{name:'Swap exercise'}).click();
 await expect(page.getByRole('dialog')).toContainText('Each exercise keeps its own history.');
}

test('swapping groups suggestions by emphasis and muscle, and keeps the workout targets',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await seed(page,{place:'gym',avoid:['shoulders']});
 await page.goto('/gym-tracker/');
 await startTemplate(page,'Pull A');
 // Lat pulldown is Pull A's second exercise.
 await openSwap(page,1);
 const dialog=page.getByRole('dialog');
 await expect(dialog.locator('.swap-group__title')).toHaveText(['Same emphasis','Same muscle','From this workout']);
 await expect(dialog.locator('[aria-labelledby="swap-alt"] [data-name="Neutral-grip pulldown"]')).toBeVisible();
 // Going easy on the shoulders leaves out pull-ups, which that profile swaps for the pulldown.
 await expect(dialog.locator('[aria-labelledby="swap-emphasis"] [data-name="Pull-ups"]')).toHaveCount(0);
 // Search looks past the suggestions and says what is hard on an area.
 await dialog.locator('[data-act="swapsearch"]').fill('pull-up');
 await expect(dialog.locator('.swap-group__title')).toHaveText(['Matching exercises']);
 await expect(dialog.locator('[data-name="Pull-ups"]')).toContainText('Hard on your shoulders');
 await dialog.locator('[data-act="swapsearch"]').fill('chin');
 await dialog.locator('[data-name="Chin-ups"]').click();
 await expect(page.locator('.sheet')).toHaveCount(0);
 await expect(page.locator('#toast')).toContainText('Swapped for today.');
 const card=page.locator('[data-exercise-id="base-1"]');
 await expect(card.locator('.focused-exercise-summary-title')).toContainText('Chin-ups');
 // The swap keeps the slot's sets and rep range, and the options say what it replaced.
 await expect(card.locator('.focused-exercise-summary-title small')).toContainText('reps');
 await openExerciseOptions(page,1);
 await expect(page.getByRole('dialog').getByRole('button',{name:/Swap exercise/})).toContainText('Instead of Lat pulldown');
});

test('ticked sets stay logged under the old exercise, and exercises already in the workout are not offered',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await seed(page,{place:'gym'});
 await page.goto('/gym-tracker/');
 await startTemplate(page,'Pull A');
 await page.locator('[data-exercise-id="base-1"]>summary').click();
 await logSet(page,'Lat pulldown',1,{w:50,r:10});
 await openSwap(page,1);
 const dialog=page.getByRole('dialog');
 await expect(dialog).toContainText('Your ticked sets stay logged as Lat pulldown.');
 // Barbell row is already in Pull A.
 await dialog.locator('[data-act="swapsearch"]').fill('row');
 await expect(dialog.locator('[data-name="Barbell row"]')).toHaveCount(0);
 await dialog.locator('[data-act="swapsearch"]').fill('');
 await dialog.locator('[data-name="Neutral-grip pulldown"]').click();
 await expect(page.locator('[data-exercise-id="extra-0"] .focused-exercise-summary-title')).toContainText('Lat pulldown');
 await expect(page.locator('[data-exercise-id="extra-0"] .set-count, [data-exercise-id="extra-0"] .done-badge')).toHaveCount(1);
 await expect(page.locator('[data-exercise-id="base-1"] .set-count')).toHaveText(/^0\//);
});

test('suggestions fit home equipment, and a custom workout can keep the swap',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await seed(page,{place:'home'},[{id:'cmine',name:'My push',type:'push',unit:'kg',ex:[{n:'Barbell bench press',s:3,lo:6,hi:10,alt:[]},{n:'Lateral raise',s:3,lo:10,hi:15,alt:[]}]}]);
 await page.goto('/gym-tracker/');
 await startTemplate(page,'My push');
 await openSwap(page,0);
 const dialog=page.getByRole('dialog');
 const kits=await dialog.locator('.swap-option small').allInnerTexts();
 expect(kits.length).toBeGreaterThan(0);
 for(const kit of kits)expect(['Dumbbell','Bodyweight','Band']).toContain(kit);
 await dialog.locator('#swap-keep').check();
 await dialog.locator('[data-name="Dumbbell bench press"]').click();
 await expect(page.locator('#toast')).toContainText('My push uses Dumbbell bench press from now on.');
 await page.reload();
 await startTemplate(page,'My push');
 await expect(page.locator('[data-exercise-id="base-0"] .focused-exercise-summary-title')).toContainText('Dumbbell bench press');
 await openSwap(page,0);
 await expect(page.getByRole('dialog').locator('[aria-labelledby="swap-alt"] [data-name="Barbell bench press"]')).toBeVisible();
});
