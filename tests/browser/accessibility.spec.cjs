const {test,expect}=require('@playwright/test');

// WCAG contrast ratio between two rgb()/rgba() colours as the browser reports them.
const ratio=(a,b)=>{
 const lum=c=>{const [r,g,bl]=c.match(/[\d.]+/g).slice(0,3).map(v=>{v=v/255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4;});return .2126*r+.7152*g+.0722*bl;};
 const [x,y]=[lum(a),lum(b)].sort((p,q)=>q-p);return (x+.05)/(y+.05);
};

test('pinch-zoom is allowed and form controls are large enough not to trigger focus zoom',async({page})=>{
 await page.goto('/gym-tracker/');
 const viewport=await page.locator('meta[name=viewport]').getAttribute('content');
 expect(viewport).not.toMatch(/user-scalable|maximum-scale/);
 await page.getByRole('button',{name:'Settings',exact:true}).click();
 const sizes=await page.locator('#app select, #app input[type=text], #app input[type=number]').evaluateAll(els=>els.map(el=>parseFloat(getComputedStyle(el).fontSize)));
 expect(sizes.length).toBeGreaterThan(0);
 for(const size of sizes)expect(size).toBeGreaterThanOrEqual(16);
});

for(const scheme of ['light','dark'])test(`field outlines reach 3:1 against their surroundings in ${scheme}`,async({page})=>{
 await page.emulateMedia({colorScheme:scheme});
 await page.goto('/gym-tracker/');
 await page.getByRole('button',{name:'Settings',exact:true}).click();
 const select=page.locator('[data-setting=unit]');
 await expect(select).toBeVisible();
 const {border,inside,outside}=await select.evaluate(el=>{
  const solid=node=>{for(let n=node;n;n=n.parentElement){const c=getComputedStyle(n).backgroundColor;if(!/rgba\(.*,\s*0\)$|transparent/.test(c))return c;}return 'rgb(255, 255, 255)';};
  return {border:getComputedStyle(el).borderTopColor,inside:solid(el),outside:solid(el.parentElement)};
 });
 expect(ratio(border,inside)).toBeGreaterThanOrEqual(3);
 expect(ratio(border,outside)).toBeGreaterThanOrEqual(3);
});

for(const scheme of ['light','dark'])test(`an empty consistency day has an outline that reaches 3:1 in ${scheme}`,async({page})=>{
 await page.emulateMedia({colorScheme:scheme});
 await page.addInitScript(()=>{if(localStorage.getItem('ppl-tracker-v1'))return;localStorage.setItem('gt-welcome-v1','done');
  localStorage.setItem('ppl-tracker-v1',JSON.stringify({sessions:[{id:'a1',date:new Date(Date.now()-14*864e5).toISOString().slice(0,10),dayId:'pushA',dayName:'Push A',type:'push',createdAt:1,notes:'',exercises:[{name:'Barbell bench press',unit:'kg',sets:[{w:60,r:8,type:'working',completed:true}]}]}],body:[],custom:[],drafts:{},schedules:[],preferences:{}}));});
 await page.goto('/gym-tracker/');
 await page.locator('nav.tabs [data-tab=progress]').click();
 await page.locator('.subnav [data-destination=history]').click();
 const cell=page.locator('.activity-cell:not(.trained):not(.future):not(.before)').first();
 await expect(cell).toBeVisible();
 const {outline,behind}=await cell.evaluate(el=>{
  const solid=node=>{for(let n=node;n;n=n.parentElement){const c=getComputedStyle(n).backgroundColor;if(!/rgba\(.*,\s*0\)$|transparent/.test(c))return c;}return 'rgb(255, 255, 255)';};
  return {outline:getComputedStyle(el).boxShadow.match(/rgba?\([^)]+\)/)[0],behind:solid(el)};
 });
 expect(ratio(outline,behind)).toBeGreaterThanOrEqual(3);
});

test('asymmetric paddings mirror in a right-to-left layout',async({page})=>{
 await page.goto('/gym-tracker/');
 const pads=()=>page.locator('.template-card').first().evaluate(el=>{const s=getComputedStyle(el);return [s.paddingLeft,s.paddingRight];});
 await page.locator('nav.tabs [data-tab=plan]').click();
 await page.locator('.subnav [data-destination=library]').click();
 expect(await pads()).toEqual(['18px','14px']);
 await page.evaluate(()=>localStorage.setItem('gt-language','ar'));
 await page.reload();
 await expect(page.locator('html')).toHaveAttribute('dir','rtl');
 await page.locator('nav.tabs [data-tab=plan]').click();
 await page.locator('.subnav [data-destination=library]').click();
 expect(await pads()).toEqual(['14px','18px']);
});
