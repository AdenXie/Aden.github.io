'use strict';
// Run after build:site. All API responses and external requests stay local.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');
const { serve } = require('./preview.cjs');
const days = require('./data/aud-cny-history-seed.json');
const [day, spotBuy, spotSell] = days.at(-1);
const quote = {
  currency: 'AUD', quoteCurrency: 'CNY', officialUnit: 'CNY per 100 AUD', spotBuy, spotSell,
  publishedAt: day + ' 23:55:56', source: { url: 'https://www.bankofchina.com/sourcedb/whpj/' },
  fetchedAt: new Date().toISOString(), stale: true
};
const weather = {
  location: { label: 'Nanjing', timezone: 'Asia/Shanghai', country: 'CN' },
  current: { temperature_2m: 25, weather_code: 3, apparent_temperature: 26, relative_humidity_2m: 70, wind_speed_10m: 5 },
  daily: { sunset: [day + 'T18:30'] }
};
async function check(browser, base, width, height, lang, live) {
  const mobile = width < 769;
  const page = await browser.newPage({ viewport: {width, height}, isMobile: mobile, hasTouch: mobile,
    reducedMotion: live ? 'no-preference' : 'reduce', locale: lang ? 'en-GB' : 'zh-CN' });
  if (width === 1440) await page.addInitScript(() => {
    localStorage.setItem('REDEFINE-THEME-STATUS', JSON.stringify({isDark:false}));
  });
  const errors = [];
  let quoteRequests = 0;
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(9000);
  await page.route('**/*', route => {
    const url = route.request().url();
    if (url.startsWith('https://v1.hitokoto.cn/')) {
      quoteRequests++;
      return route.fulfill({json:{hitokoto:'星光穿过夜空。',from_who:'测试'}});
    }
    if (!url.startsWith(base)) return route.abort();
    if (url.includes('/api/visitor-weather')) return route.fulfill({json:weather});
    if (url.includes('/api/aud-cny-history')) return route.fulfill({json:{days}});
    if (url.includes('/api/aud-cny')) return route.fulfill({json:quote});
    return route.continue();
  });
  const shot = name => page.screenshot({path:'.perf/controls-'+width+'-'+name+'.jpg',quality:92});
  const read = page.locator('.aden-read-route');
  await page.goto(base + lang, {waitUntil:'domcontentloaded'});
  await read.waitFor();
  await page.evaluate(() => document.fonts.ready);
  if (live) await page.waitForSelector('.aden-scene-ready', {timeout:35000});
  await page.waitForTimeout(live ? 3600 : 600);
  await shot('home');
  const line = page.locator(live ? '#subtitle .subtitle-full' : '#subtitle');
  assert.equal(quoteRequests, lang ? 0 : 1);
  if (lang) {
    const text = await line.textContent();
    assert.ok(require('../lib/theme/hitokoto-en.json').some(q=>text.startsWith(q.hitokoto)));
    assert.doesNotMatch(text, /\p{Script=Han}/u);
  } else {
    await page.waitForFunction(()=>document.querySelector('#subtitle .subtitle-full, #subtitle:not(:has(span))')?.textContent === '星光穿过夜空。——测试');
  }
  if (live) {
    const typing = page.locator('#subtitle .subtitle-typing');
    const first = await typing.textContent();
    await page.waitForFunction(t=>document.querySelector('.subtitle-typing')?.textContent !== t,first);
  }
  assert.deepEqual(await read.evaluate(el => { const css = getComputedStyle(el); return [css.backdropFilter,css.borderTopLeftRadius,css.backgroundColor]; }), ['none','18px','rgb(242, 233, 78)']);
  const bounds = await page.evaluate(() => [...document.querySelectorAll('.home-banner-actions a,.social-contact-item a,.navbar-content button,.aden-language-switch a')].filter(e=>e.offsetWidth).map(e=>{
    const r=e.getBoundingClientRect();
    return [e.className,Math.round(r.x),Math.round(r.right),Math.round(r.bottom)];
  }));
  console.log(width, lang || "zh", live ? "WebGL" : "reduced motion", bounds.length, "controls");
  assert.ok(bounds.every(([,x,right,y])=>x>=0 && right<=width+1 && y<=height+1), 'Control out of bounds');
  assert.equal(await page.locator('.home-banner-actions [data-mi]').count(),2);
  if (!mobile) {
    const rail = page.locator('.aden-scroll-rail');
    await page.mouse.move(200,200);
    const opacity = expected => page.waitForFunction(v=>getComputedStyle(document.querySelector('.aden-scroll-rail')).opacity === v, expected);
    await opacity('0');
    assert.equal(await page.evaluate(()=>document.documentElement.clientWidth),width);
    await page.mouse.move(width - 4,16);
    await opacity('1');
    await page.mouse.down();
    await page.mouse.move(width - 4,110,{steps:5});
    await page.mouse.up();
    assert.ok(await page.evaluate(()=>scrollY > 100),'drag should scroll the page');
    await page.mouse.move(width/2,200);
    await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
    await opacity('0');
    await page.mouse.wheel(0,200);
    await opacity('1');
    await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
  }
  if (live) {
    await page.waitForSelector('.aden-language-switch .mi-thumb');
    if (!mobile) {
      // Both pages must retain the running scene, including its WebGL context.
      const canvas = await page.locator('.aden-scene-canvas').elementHandle();
      for (const lang of ['en', 'zh-CN']) {
        await page.locator('.aden-language-switch a[lang="' + lang + '"]').click();
        await page.waitForSelector('html[lang="' + lang + '"] .aden-language-switch [aria-current="page"][lang="' + lang + '"]');
        assert.equal(await page.evaluate(el => el === document.querySelector('.aden-scene-canvas') &&
          !el.getContext('webgl2').isContextLost(), canvas), true);
        assert.equal(await page.evaluate(() => window.config.path), lang === 'en' ? 'en/search.xml' : 'search.xml');
      }
      await canvas.dispose();
      await read.hover({position:{x:22,y:18}});
      await page.mouse.down();
      await page.waitForFunction(() => {
        const button = document.querySelector('.aden-read-route');
        return button.matches(':active') && parseFloat(getComputedStyle(button).scale) < .99;
      });
      await page.mouse.move(5,5);
      await page.mouse.up();
      assert.ok(!page.url().includes('#home-articles'));
    }
  } else {
    assert.equal(await page.locator('.aden-scene-canvas').count(),0);
    assert.equal(await page.locator('.subtitle-typing').count(),0);
  }
  if (mobile) {
    const menu=page.locator('button.navbar-bar');
    await menu.click();
    await page.waitForSelector('body.navbar-drawer-show');
    await page.keyboard.press('Escape');
    await page.waitForSelector('body.navbar-drawer-show',{state:'detached'});
  }
  if (live) {
    await page.evaluate(()=>scrollTo({top:innerHeight*.45,behavior:'instant'}));
    await page.waitForTimeout(550);
    await shot('blend');
    assert.match(await page.locator('.aden-scene-canvas').evaluate(el=>getComputedStyle(el).maskImage), /rgba\(0, 0, 0, 0\)|transparent/);
  }
  await page.evaluate(()=>scrollTo({top:innerHeight,behavior:'instant'}));
  await page.waitForTimeout(550);
  await shot('feed');
  assert.equal(await page.locator('.social-contacts').first().evaluate(e=>getComputedStyle(e).backdropFilter), 'none');
  const settings = page.locator('.toggle-tools-list');
  await settings.press('ArrowUp');
  await page.waitForSelector('.mi-tray.show');
  const tray = page.locator('.mi-tray.show');
  const rect = await tray.boundingBox();
  assert.ok(rect.x >= 0 && rect.x + rect.width <= width + 1);
  await page.keyboard.press('ArrowLeft');
  assert.ok(await tray.locator('[role=button]:visible').last().evaluate(el=>el===document.activeElement),
    'Keyboard navigation must skip the hidden desktop music button');
  await page.keyboard.press('Escape');
  await tray.waitFor({state:'hidden'});
  await page.waitForFunction(()=>document.querySelector('#visitor-status-hud .widget-summary')?.innerText.includes('25'));
  assert.match(await page.locator('#aud-cny-exchange-card .widget-summary').innerText(),/旧牌价|Older/);
  for (const widget of ['#visitor-status-hud','#aud-cny-exchange-card']) {
    const toggle = page.locator(widget+' .aden-widget-toggle');
    const panel = page.locator(widget+' .widget-detail');
    assert.equal(await panel.isVisible(),false);
    assert.deepEqual(await toggle.evaluate(el=>{
      const s=getComputedStyle(el);
      return [s.backdropFilter,s.boxShadow,s.backgroundImage];
    }), ['none','none','none']);
    await toggle.click();
    assert.equal(await panel.isVisible(),true);
    assert.equal(await toggle.getAttribute('aria-expanded'),'true');
    await toggle.click();
    assert.equal(await panel.isVisible(),false);
  }
  await page.evaluate(()=>scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'}));
  await page.waitForTimeout(550);
  assert.ok(await page.locator('.main-content-footer footer').evaluate(el=>Math.abs(el.getBoundingClientRect().bottom-innerHeight)<2),'footer must reach the viewport edge');
  await shot('footer');
  await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
  await read.click();
  await page.waitForFunction(()=>Math.abs(document.querySelector('#home-articles').getBoundingClientRect().top)<130);
  const post=page.locator('#home-articles .home-article-title a:visible').first();
  await post.click();
  await page.waitForSelector('.post-content, .post-toc, .post-page-container');
  // Swup can finish restoring the scroll position after the article DOM appears.
  await page.waitForSelector('.aden-dock-restore',{state:'attached'});
  await page.waitForFunction(()=>!document.documentElement.classList.contains('is-changing'));
  await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
  await page.waitForFunction(()=>scrollY===0 && !document.querySelector('.right-side-tools-container.is-reading'));
  await page.mouse.move(width/2,200);
  await page.mouse.wheel(0,750);
  await page.waitForSelector('.right-side-tools-container.is-reading',{state:'attached'});
  await page.waitForTimeout(450);
  await shot('post');
  if (width <= 640) {
    const restore = page.locator('.aden-dock-restore');
    await page.evaluate(()=>scrollTo({top:520,behavior:'instant'}));
    await restore.waitFor({state:'hidden'});
    await page.evaluate(()=>scrollTo({top:780,behavior:'instant'}));
    await restore.click();
  }
  const opener=page.locator('.aden-ask-open');
  await opener.click();
  assert.equal(await page.locator('.aden-ask-input').isVisible(),true);
  await page.keyboard.press('Escape');
  assert.deepEqual(errors,[]);
  await page.close();
}
(async()=>{
  fs.mkdirSync('.perf',{recursive:true});
  const live=process.argv.includes('--sky');
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'msedge',args:live?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:[]});
  const server=await serve('public');
  const base='http://127.0.0.1:'+server.address().port+'/';
  const cases=process.argv.includes('--desktop') ? [[1280,800,'']] : live?[[1280,800,''],[390,844,'']]:[[390,844,''],[320,640,'en/'],[1440,900,'']];
  try {
    const results=await Promise.allSettled(cases.map(([w,h,l])=>check(browser,base,w,h,l,live)));
    for(const [i,r] of results.entries())if(r.status==='rejected'){console.error(cases[i],r.reason);process.exitCode=1;}
  } finally {await browser.close();server.close();}
})();
