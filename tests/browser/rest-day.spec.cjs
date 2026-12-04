const {test,expect}=require('@playwright/test');

// A weekly plan where today is a rest day (one workout, on tomorrow), with or without a session logged today.
const seed=(page,withSession)=>page.addInitScript(withSession=>{
 if(localStorage.getItem('ppl-tracker-v1'))return;
 const d=new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
 const sessions=withSession?[{id:'today-bench',date:d,dayId:'pushA',dayName:'Push A',type:'push',createdAt:1,notes:'',exercises:[{name:'Barbell bench press',unit:'kg',sets:[1,2,3,4].map(()=>({w:60,r:8,type:'working',completed:true}))}]}]:[];
 localStorage.setItem('gt-welcome-v1','done');
 localStorage.setItem('ppl-tracker-v1',JSON.stringify({sessions,body:[],custom:[],drafts:{},schedules:[{id:'rest',name:'Rest today',mode:'weekly',days:Array.from({length:7},(_,i)=>i===(new Date().getDay()+7)%7?'pullA':null),cursor:0}],preferences:{activeScheduleId:'rest'}}));
},withSession);

test('a rest day keeps the recovery map and shows what is still recovering',async({page})=>{
 await seed(page,true);
 await page.goto('/gym-tracker/');
 // Trained today on a rest day: Today says the day is done, and the map still shows what is recovering.
 await expect(page.locator('.today-workout.is-done')).toBeVisible();
 const map=page.getByRole('region',{name:'Muscle recovery'});
 await expect(map).toBeVisible();
 await expect(map.locator('svg').first()).toBeVisible();
 await expect(map).toContainText('Still recovering');
 await expect(map).toContainText('chest');
 await expect(map.locator('.today-muscles__key .is-recovering')).toHaveCount(1);
});

test('a rest day shows the map even when everything has recovered',async({page})=>{
 await seed(page,false);
 await page.goto('/gym-tracker/');
 await expect(page.locator('.today-workout.is-rest')).toBeVisible();
 const map=page.getByRole('region',{name:'Muscle recovery'});
 await expect(map).toBeVisible();
 await expect(map.locator('svg').first()).toBeVisible();
 await expect(map).toContainText('Everything is recovered.');
 // No key entry for a state nothing is in.
 await expect(map.locator('.today-muscles__key .is-recovering')).toHaveCount(0);
});
