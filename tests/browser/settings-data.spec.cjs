const {test,expect}=require('@playwright/test');

test('the save status and Settings use plain words',async({page})=>{
 await page.goto('/gym-tracker/');
 await expect(page.locator('#status')).toHaveText('Saved on this device');
 await expect(page.locator('#status')).toHaveAttribute('data-storage','idb');
 await page.getByRole('button',{name:'Settings',exact:true}).click();
 // One status line: what is stored and when it was last backed up.
 await expect(page.locator('.settings-data p')).toHaveCount(1);
 await expect(page.locator('.settings-data')).toContainText('Not backed up yet, so this browser holds the only copy.');
 // Rest times are short enough to fit the dropdown.
 await expect(page.locator('[data-setting=rest] option')).toHaveText(['30 s','1 min','1 min 30 s','2 min','3 min','4 min','5 min']);
});

test('a body entry is deleted in one press and can be brought back',async({page})=>{
 await page.goto('/gym-tracker/');
 await page.getByRole('button',{name:'Log weight'}).click();
 await page.locator('#bUnit').selectOption('kg');
 await page.locator('#bWeight').fill('80');
 await page.getByRole('button',{name:'Add entry',exact:true}).click();
 await page.locator('nav.tabs [data-tab=progress]').click();
 await page.locator('.subnav [data-destination=body]').click();
 const remove=page.getByRole('button',{name:/^Delete body entry /});
 await expect(remove).toHaveCount(1);
 await remove.click();
 await expect(remove).toHaveCount(0);
 const toast=page.locator('#toast');
 await expect(toast).toContainText('Entry deleted');
 await toast.getByRole('button',{name:'Undo',exact:true}).click();
 await expect(remove).toHaveCount(1);
 await page.locator('nav.tabs [data-tab=home]').click();
 await expect(page.locator('.home-metrics')).toContainText('80 kg');
});

test('replacing all data asks in the page and switching back to merge cancels it',async({page})=>{
 let dialogs=0;page.on('dialog',d=>{dialogs++;d.dismiss();});
 await page.goto('/gym-tracker/');
 await page.getByRole('button',{name:'Settings',exact:true}).click();
 await page.getByRole('button',{name:/Data and backups/}).click();
 await page.locator('[data-act="export"]').click();
 await page.locator('[data-disclosure=paste-backup]>summary').click();await page.locator('#importText').fill(await page.locator('#exportOut').inputValue());
 await page.locator('#importMode').selectOption('replace');
 await page.locator('[data-act="import"]').click();
 await expect(page.locator('#importResult')).toContainText(/0 sessions, 0 body entries,? and 0 saved workouts/);
 await expect(page.getByRole('button',{name:'Replace all data',exact:true})).toBeVisible();
 await page.locator('#importMode').selectOption('merge');
 await expect(page.getByRole('button',{name:'Review and import backup',exact:true})).toBeVisible();
 await expect(page.locator('#importResult')).toBeHidden();
 expect(dialogs).toBe(0);
});
