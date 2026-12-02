const {test,expect}=require('@playwright/test');
const {reloadPage}=require('./flow-helpers.cjs');

const openSettings=page=>page.locator('.settings-launch').click();
const chooseLanguage=async(page,value)=>{await openSettings(page);await page.locator('#language-preference').selectOption(value);};
const tab=(page,name)=>page.locator(`nav.tabs [data-tab=${name}] span`);

test('French and Arabic translate the interface, set lang and dir, and persist across reloads', { tag: ['@cross-engine'] },async({page})=>{
 await page.goto('/gym-tracker/');
 await expect(page.locator('html')).toHaveAttribute('lang','en');
 await expect(tab(page,'home')).toHaveText('Today');

 await chooseLanguage(page,'fr');
 const html=page.locator('html');
 await expect(html).toHaveAttribute('lang','fr');
 await expect(html).toHaveAttribute('dir','ltr');
 await expect(tab(page,'home')).toHaveText('Aujourd’hui');
 await expect(page.getByRole('combobox',{name:'Langue'})).toHaveValue('fr');
 await reloadPage(page);
 await expect(html).toHaveAttribute('lang','fr');
 await expect(tab(page,'progress')).toHaveText('Progrès');
 await expect(page.locator('.settings-launch')).toHaveAttribute('aria-label','Réglages');

 await chooseLanguage(page,'ar');
 await expect(html).toHaveAttribute('lang','ar');
 await expect(html).toHaveAttribute('dir','rtl');
 await expect(tab(page,'home')).toHaveText('اليوم');
 await reloadPage(page);
 await expect(html).toHaveAttribute('dir','rtl');
 await expect(tab(page,'home')).toHaveText('اليوم');
 // The settings button sits on the left in right-to-left layouts.
 const box=await page.locator('.settings-launch').boundingBox(),width=page.viewportSize().width;
 if(width<1000)expect(box.x+box.width/2).toBeLessThan(width/2);

 await chooseLanguage(page,'en');
 await expect(html).toHaveAttribute('dir','ltr');
 await expect(tab(page,'home')).toHaveText('Today');
});

test('Auto follows the browser language', async({browser})=>{
 const context=await browser.newContext({locale:'fr-FR'});
 const page=await context.newPage();
 await page.goto('/gym-tracker/');
 await expect(page.locator('html')).toHaveAttribute('lang','fr');
 await expect(tab(page,'home')).toHaveText('Aujourd’hui');
 await context.close();
});

test('the workout session and the tour work in Arabic', async({page})=>{
 await page.goto('/gym-tracker/');
 await page.evaluate(()=>localStorage.setItem('gt-language','ar'));
 await reloadPage(page);
 await expect(page.locator('html')).toHaveAttribute('dir','rtl');
 // The tour is replayed from Settings; the first-run welcome has its own spec.
 await page.locator('.settings-launch').click();
 await page.locator('[data-act=tourstart]').click();
 const card=page.locator('.tour-card');
 await expect(card).toContainText('1 من 10');
 await page.keyboard.press('Escape');
 await expect(page.locator('#tour-layer')).toHaveCount(0);
 // A workout session is translated, while exercise names stay as they are in the catalog.
 await page.locator('nav.tabs [data-tab=plan]').click();
 await page.locator('.subnav [data-destination=library]').click();
 await page.locator('.template-card').filter({hasText:'Pull A'}).click();
 await page.getByRole('button',{name:'ابدأ هذه الحصة',exact:true}).click();
 await expect(page.locator('.session-toolbar')).toBeVisible();
 await expect(page.getByRole('button',{name:'إنهاء الحصة',exact:true})).toBeVisible();
 await expect(page.locator('[data-act=completeset]').first()).toHaveAttribute('aria-label',/^Barbell row المجموعة 1 /);
 await page.getByRole('button',{name:'تصغير الحصة',exact:true}).click();
 await expect(page.locator('nav.tabs [data-tab=plan] span')).toHaveText('الخطة');
 // Charts keep left-to-right geometry.
 await page.locator('nav.tabs [data-tab=progress]').click();
 const chart=page.locator('.chart svg').first();
 if(await chart.count())await expect(chart).toHaveAttribute('dir','ltr');
});
