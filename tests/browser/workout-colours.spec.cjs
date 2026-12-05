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
 await page.locator('.template-detail .colour-add input[type=color]').fill('#8a4fd8');
 await page.locator('[data-act=closetemplate]').click();
 await expect(card('Pull A')).toHaveClass(/type-c-8a4fd8/);
 await expect(card('Pull A').locator('.stripe')).toHaveCSS('background-color','rgb(138, 79, 216)');
 // The new colour is offered again on another workout.
 await card('Legs A').click();
 const own=page.locator('.template-detail .colour-own input');
 await expect(own).toHaveCount(1);
 await own.check();
 await page.locator('[data-act=closetemplate]').click();
 await expect(card('Legs A')).toHaveClass(/type-c-8a4fd8/);
 // Presets still work, and no colour goes back to plain.
 await card('Legs A').click();
 await page.locator('.template-detail input[value=none]').check();
 await page.locator('[data-act=closetemplate]').click();
 await expect(card('Legs A')).toHaveClass(/type-none/);
 // The choice survives a reload.
 await page.reload();
 await page.locator('nav.tabs [data-tab=plan]').click();
 await page.locator('.subnav').getByText('Workouts',{exact:true}).click();
 await expect(card('Pull A')).toHaveClass(/type-c-8a4fd8/);
});
