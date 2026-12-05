const {test,expect}=require('@playwright/test');

test.beforeEach(async({page})=>{
 await page.addInitScript(()=>{if(!localStorage.getItem('gt-welcome-v1'))localStorage.setItem('gt-welcome-v1','done');});
});

test('workouts start uncoloured, and a custom colour can be added and reused',async({page})=>{
 await page.goto('/gym-tracker/');
 await page.locator('nav.tabs [data-tab=plan]').click();
 await page.locator('.subnav').getByText('Workouts',{exact:true}).click();
 const card=name=>page.locator('.template-card').filter({hasText:name});
 await expect(card('Pull A')).toHaveClass(/type-none/);
 // Any colour, not only the presets.
 await card('Pull A').click();
 await page.locator('.template-detail .colour-pick>summary').click();
 await page.locator('.template-detail .colour-add input[type=color]').fill('#8a4fd8');
 await page.locator('[data-act=closetemplate]').click();
 await expect(card('Pull A')).toHaveClass(/type-c-8a4fd8/);
 await expect(card('Pull A').locator('.stripe')).toHaveCSS('background-color','rgb(138, 79, 216)');
 // The new colour is offered again on another workout.
 await card('Legs A').click();
 await page.locator('.template-detail .colour-pick>summary').click();
 const own=page.locator('.template-detail .colour-own input');
 await expect(own).toHaveCount(1);
 await own.check();
 await page.locator('[data-act=closetemplate]').click();
 await expect(card('Legs A')).toHaveClass(/type-c-8a4fd8/);
 // Presets still work, and no colour goes back to plain.
 await card('Legs A').click();
 await page.locator('.template-detail .colour-pick>summary').click();
 await page.locator('.template-detail input[value=none]').check();
 await page.locator('[data-act=closetemplate]').click();
 await expect(card('Legs A')).toHaveClass(/type-none/);
 // The choice survives a reload.
 await page.reload();
 await page.locator('nav.tabs [data-tab=plan]').click();
 await page.locator('.subnav').getByText('Workouts',{exact:true}).click();
 await expect(card('Pull A')).toHaveClass(/type-c-8a4fd8/);
});

test('colours go into backups and come back on restore',async({page})=>{
 await page.goto('/gym-tracker/');
 await page.locator('nav.tabs [data-tab=plan]').click();
 await page.locator('.subnav').getByText('Workouts',{exact:true}).click();
 const card=name=>page.locator('.template-card').filter({hasText:name});
 await card('Pull A').click();
 await page.locator('.template-detail .colour-pick>summary').click();
 await page.locator('.template-detail .colour-add input[type=color]').fill('#8a4fd8');
 await page.locator('[data-act=closetemplate]').click();
 // The backup carries it.
 await page.getByRole('button',{name:'Settings',exact:true}).click();
 await page.getByRole('button',{name:/Data and backups/}).click();
 await page.locator('[data-act="export"]').click();
 const backup=JSON.parse(await page.locator('#exportOut').inputValue());
 expect(backup.version).toBe(4);
 expect(backup.preferences.workoutColours).toEqual({pullA:'c-8a4fd8'});
 // Restore a backup whose colours differ, replacing everything here.
 await page.locator('[data-disclosure=paste-backup]>summary').click();
 const stripped={...backup,preferences:{...backup.preferences,workoutColours:{pullA:'c-123456',legsA:'blue'}}};
 await page.locator('#importText').fill(JSON.stringify(stripped));
 await page.locator('#importMode').selectOption('replace');
 await page.locator('[data-act="import"]').click();
 await page.getByRole('button',{name:'Replace all data',exact:true}).click();
 await expect(page.locator('#importResult')).toContainText('Replaced local data');
 await page.reload();
 await page.locator('nav.tabs [data-tab=plan]').click();
 await page.locator('.subnav').getByText('Workouts',{exact:true}).click();
 await expect(card('Pull A')).toHaveClass(/type-c-123456/);
 await expect(card('Legs A')).toHaveClass(/type-blue/);
});

test('colours kept on the device by an earlier version move into saved data',async({page})=>{
 await page.addInitScript(()=>{if(!sessionStorage.getItem('seeded')){sessionStorage.setItem('seeded','1');localStorage.setItem('gt-colours',JSON.stringify({pushA:'c-00a3a3',bad:'<script>'}));}});
 await page.goto('/gym-tracker/');
 await page.locator('nav.tabs [data-tab=plan]').click();
 await page.locator('.subnav').getByText('Workouts',{exact:true}).click();
 await expect(page.locator('.template-card').filter({hasText:'Push A'})).toHaveClass(/type-c-00a3a3/);
 await expect.poll(()=>page.evaluate(()=>localStorage.getItem('gt-colours'))).toBeNull();
 await page.reload();
 await page.locator('nav.tabs [data-tab=plan]').click();
 await page.locator('.subnav').getByText('Workouts',{exact:true}).click();
 await expect(page.locator('.template-card').filter({hasText:'Push A'})).toHaveClass(/type-c-00a3a3/);
});
