const assert = require('node:assert/strict');
const {chromium,firefox} = require('playwright');
const serve = require('../serve.cjs');
const {once} = require('node:events');
const path = require('node:path');

// Count calls to the real export rather than inferring them from the UI.
async function traceSolver(ctx) {
  await ctx.addInitScript(() => {
    const instantiate = WebAssembly.instantiate.bind(WebAssembly);
    window.solverCalls = 0;
    window.solverInstances = 0;
    WebAssembly.instantiate = async (...args) => {
      const loaded = await instantiate(...args);
      const api = loaded.instance?.exports;
      if (!api?.plate_solve) return loaded;
      window.solverInstances++;
      return {module:loaded.module,instance:{exports:{
        ...api, plate_solve(...data) {
          window.solverCalls++;
          return api.plate_solve(...data);
        }
      }}};
    };
  });
}

async function moduleFailure(browser,url) {
  const ctx = await browser.newContext({serviceWorkers:'block'});
  try {
    await ctx.route('**/src/plates.wasm',route => route.abort());
    const page = await ctx.newPage();
    page.setDefaultTimeout(7500);
    await page.goto(url+'#plates');
    await page.getByText(/Автоподбор недоступен/).waitFor();
    assert.ok(await page.isDisabled('[data-part=solve]'));
    await page.getByRole('button',{name:'Добавить пару 5 кг',exact:true}).click();
    assert.equal(await page.innerText('[data-part=weight]'),'30 кг');
    await page.click('nav [href="#max"]');
    await page.fill('#load','72');
    assert.equal(await page.innerText('#tool-max strong'),'84 кг');
    await page.click('#send-strength');
    assert.equal(await page.inputValue('#lift'),'84');
    assert.match(await page.innerText('#tool-strength strong'),/1,12/);
  } finally { await ctx.close(); }
}

async function scenario(browser,url,width,theme,engine) {
  const ctx = await browser.newContext({
    viewport:{width,height:width < 700 ? 870 : 840},colorScheme:theme
  });
  await traceSolver(ctx);
  const errors = [];
  const page = await ctx.newPage();
  page.setDefaultTimeout(7500);
  page.on('pageerror',e => errors.push(e.message));
  const wasmResponse = page.waitForResponse(r => r.url().endsWith('/src/plates.wasm'));
  await page.goto(url);
  assert.match((await wasmResponse).headers()['content-type'],/^application\/wasm/);
  await page.waitForFunction(() => window.solverCalls > 0);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  const el = key => page.locator('[data-part="'+key+'"]');
  const weight = async value => assert.equal(await el('weight').innerText(),value+' кг');
  const click = key => page.locator('#'+key).click();
  const requests = [];
  ctx.on('request',req => requests.push({url:req.url(),method:req.method(),body:req.postData()}));

  const field = (name,i=0) => page.locator('#tool-'+name+' input').nth(i);
  const nav = async name => {
    await page.locator('nav [href="#'+name+'"]').click();
    await page.locator('#tool-'+name).waitFor({state:'visible'});
  };
  const screenshot = async name => {
    if (engine === 'chrome' && theme === 'dark' && process.env.SCREENSHOTS) {
      await page.locator('#tool-'+name+' h1').click();
      await page.screenshot({path:path.join(__dirname,'../docs/'+name+'-'+width+'.png'),fullPage:true});
    }
  };
  if (theme === 'light') await click('theme');
  assert.equal(await page.locator('#theme').getAttribute('aria-pressed'),String(theme==='light'));
  assert.match(await page.locator('#tool-max strong').innerText(),/70/);
  await screenshot('max');
  await click('help');
  await page.keyboard.press('Escape');
  await page.locator('dialog').waitFor({state:'hidden'});
  for (const [i,expected] of ['70','88','114'].entries()) {
    await page.locator('#tool-max .presets button').nth(i).click();
    assert.equal((await page.locator('#tool-max strong').innerText()).split(' ')[0],expected);
  }
  await field('max',1).fill('2,5');
  assert.ok(await page.isDisabled('#send-plates'));
  await page.locator('#tool-max .presets button').first().click();
  await nav('plates');
  await weight(85);
  assert.equal(await el('subtotal').innerText(),'· 32,5 кг');
  await el('examples').locator('button').last().click();
  await weight(95);
  assert.equal(await el('subtotal').innerText(),'· 40 кг');
  await el('examples').locator('button').first().click();
  await nav('strength');
  assert.equal(await field('strength').inputValue(),'90');
  await screenshot('strength');
  for (const [i,expected] of ['1,2 ×','0,75 ×','1,5 ×'].entries()) {
    await page.locator('#tool-strength .presets button').nth(i).click();
    assert.equal((await page.locator('#tool-strength strong').innerText()).trim(),expected);
  }
  await page.locator('#tool-strength .presets button').first().click();
  await nav('max');
  await click('send-strength');
  assert.equal(await field('strength').inputValue(),'70');
  assert.equal(await field('strength',1).inputValue(),'75');
  await nav('max');
  const before = await page.evaluate(() => window.solverCalls);
  await click('send-plates');
  await weight(70);
  assert.equal(await page.evaluate(() => window.solverCalls),before+1);
  assert.equal(await page.evaluate(() => window.solverInstances),1);
  assert.equal(await el('left').locator('i').count(),2);
  assert.equal(await el('right').locator('i').count(),2);
  assert.equal(await field('strength').inputValue(),'70');
  await click('save');
  await page.getByRole('button',{name:'Добавить пару 1,25 кг'}).click();
  assert.match(await el('changes').innerText(),/Добавить — 1 × 1,25 кг/);
  await weight('72,5');
  assert.equal(await page.getByRole('button',{name:'Добавить пару 1,25 кг'}).isDisabled(),true);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true);
  await screenshot('plates');
  await page.getByRole('button',{name:'Снять пару 1,25 кг'}).press('Enter');
  await weight(70);
  await el('bar').fill('15');
  await weight(15);
  if (!await el('add').isVisible()) await el('inventory').locator('summary').click();
  await el('add').click();
  await el('stock').locator('.stock-row').last().locator('input').first().fill('0,5');
  await el('stock').locator('.stock-row').last().locator('input').last().fill('3');
  await page.getByRole('button',{name:'Добавить пару 0,5 кг'}).click();
  await weight(16);
  assert.ok(await page.getByRole('button',{name:'Добавить пару 0,5 кг'}).isDisabled());
  await el('stock').locator('button').last().click();
  await weight(15);
  await el('target').fill('83,7419');
  await page.locator('.plate-ui button[type=submit]').click();
  await weight('82,5');
  assert.match(await el('notice').innerText(),/не хватает/);
  await page.locator('.units button').last().click();
  assert.match(await el('weight').innerText(),/lb$/);
  await page.locator('.units button').first().click();
  await weight('82,5');
  assert.equal(await el('target').inputValue(),'83,7419');
  assert.equal(page.url(),url+'#plates');
  const stores = await page.evaluate(async () => ({
    persistent:localStorage.length,session:sessionStorage.length,cookies:document.cookie,
    db:indexedDB.databases ? (await indexedDB.databases()).length : 0,
    cached:(await (await caches.open((await caches.keys())[0])).keys()).map(req=>req.url)
  }));
  assert.equal(stores.persistent+stores.session+stores.db,0);
  assert.equal(stores.cookies,'');
  for (const file of ['calculations.js','calculators.css','src/plate-ui.mjs','src/plate-solver.mjs','src/plates.wasm']) {
    assert.ok(stores.cached.includes(new URL(file,url).href));
  }
  assert.ok(stores.cached.every(u => !u.includes('?') && !u.includes('7419')));

  assert.ok(requests.every(r => r.method === 'GET' && !r.body && stores.cached.includes(r.url)),
    JSON.stringify(requests));
  await click('reset-all');
  await weight(20);
  assert.equal(await el('target').inputValue(),'');
  for (const input of await page.locator('#tool-max input,#tool-strength input').all()) {
    assert.equal(await input.inputValue(),'');
  }
  await nav('max');
  await page.locator('#tool-max .presets button').nth(1).click();
  await click('send-plates');
  assert.equal(await el('target').inputValue(),'88');
  await ctx.setOffline(true);
  await page.close();
  const reopened = await ctx.newPage();
  reopened.setDefaultTimeout(7500);
  reopened.on('pageerror',e => errors.push(e.message));
  await reopened.goto(url);
  await reopened.waitForSelector('#tool-max strong');
  await reopened.waitForFunction(() => window.solverCalls > 0);
  assert.match(await reopened.locator('#tool-max strong').innerText(),/70/);
  assert.equal(await reopened.inputValue('[data-part=target]'),'85');
  await reopened.click('#send-plates');
  assert.equal(await reopened.locator('[data-part=weight]').innerText(),'70 кг');
  // Both 20+5 and 15+10 are optimal. Pick a pair still in stock.
  const ten = reopened.getByRole('button',{name:'Добавить пару 10 кг',exact:true});
  const extra = await ten.isEnabled() ? 10 : 20;
  await reopened.getByRole('button',{name:'Добавить пару '+extra+' кг',exact:true}).click();
  assert.equal(await reopened.locator('[data-part=weight]').innerText(),(70+2*extra)+' кг');
  const offlineBefore = await reopened.evaluate(() => window.solverCalls);
  await reopened.fill('[data-part=target]','77,5');
  await reopened.click('[data-part=solve]');
  assert.equal(await reopened.innerText('[data-part=weight]'),'77,5 кг');
  assert.equal(await reopened.evaluate(() => window.solverCalls),offlineBefore+1);
  await reopened.locator('nav [href="#strength"]').click();
  await reopened.locator('#tool-strength .presets button').last().click();
  assert.match(await reopened.locator('#tool-strength strong').innerText(),/1,5 ×/);
  await reopened.locator('nav [href="#max"]').click();
  await reopened.fill('#load','65');
  await reopened.fill('#reps','6');
  assert.equal(await reopened.locator('#tool-max strong').innerText(),'78 кг');
  await reopened.goto(new URL('/',url).href);
  await reopened.waitForSelector('#tool-max strong');
  await reopened.waitForFunction(() => window.solverCalls > 0);
  assert.deepEqual(errors,[]);
  await ctx.close();
  console.log('PASS',engine,browser.version(),width,theme,'transfer, inventory, reset, privacy, offline');
}

(async () => {
  const server = serve().listen(0,'127.0.0.1');
  await once(server,'listening');
  try {
    const url = 'http://127.0.0.1:'+server.address().port+'/index.html';
    for (const engine of (process.env.BROWSERS || 'chrome,firefox').split(',')) {
      if (engine === 'chrome') {
        const profile = await chromium.launchPersistentContext('',{channel:'chrome'});
        try {
          const page = await profile.newPage();
          await page.goto(url);
          await page.waitForFunction(() => !!navigator.serviceWorker.controller);
          const session = await profile.newCDPSession(page);
          const {installabilityErrors} = await session.send('Page.getInstallabilityErrors');
          assert.deepEqual(installabilityErrors,[]);
          console.log('PASS Chrome installability');
        } finally { await profile.close(); }
      }
      const browser = engine === 'firefox' ? await firefox.launch() :
        await chromium.launch(engine === 'chromium'
          ? {executablePath:process.env.CHROMIUM_PATH} : {channel:engine});
      try {
        await moduleFailure(browser,url);
        for (const [width,theme] of [[1360,'light'],[390,'dark'],[1360,'dark'],[390,'light']]) {
          await scenario(browser,url,width,theme,engine);
        }
      } finally { await browser.close(); }
    }
  } finally { server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
