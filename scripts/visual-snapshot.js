#!/usr/bin/env node
'use strict';
const { chromium, webkit } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const base = process.env.VISUAL_URL || 'http://127.0.0.1:10000';
const out = process.env.VISUAL_OUT || 'visual-artifacts';
fs.mkdirSync(out, { recursive: true });

(async () => {
  const failures = [];
  for (const [engine, browserType] of [['chromium', chromium], ['webkit', webkit]]) {
    const browser = await browserType.launch({ headless: true });
    for (const viewport of [{width:390,height:844,name:'iphone-390x844'},{width:430,height:932,name:'iphone-430x932'}]) {
      const page = await browser.newPage({ viewport: { width: viewport.width, height: viewport.height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      const errors = [];
      page.on('pageerror', e => errors.push(e.stack || e.message));
      await page.goto(base, { waitUntil: 'networkidle', timeout: 30000 });
      await page.screenshot({ path: path.join(out, engine+'-'+viewport.name+'-lobby.png'), fullPage: true });
      await page.locator('#start').click();
      await page.waitForFunction(() => document.querySelectorAll('#stage #hand .mycard').length >= 1, null, { timeout: 10000 });
      await page.waitForTimeout(800);
      const stage = page.locator('#stage');
      await stage.screenshot({ path: path.join(out, engine+'-'+viewport.name+'-cpu-game.png') });
      const metrics = await page.evaluate(() => {
        const rect = el => { const r=el.getBoundingClientRect(); return {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height),right:Math.round(r.right),bottom:Math.round(r.bottom)}; };
        const selectors = ['.profile.pt','.profile.pl','.profile.pr','.profile.pb','.playarea','#hand','.controls','.chatbar'];
        return Object.fromEntries(selectors.map(sel => [sel, document.querySelector('#stage '+sel) ? rect(document.querySelector('#stage '+sel)) : null]));
      });
      const handCount = await page.locator('#stage #hand .mycard').count();
      const missingAvatars = await page.locator('#stage .profile img.avatarPortrait').evaluateAll(imgs => imgs.filter(img => !img.complete || img.naturalWidth === 0).length);
      if (handCount < 10) failures.push(engine+' '+viewport.name+': hand has only '+handCount+' cards');
      if (missingAvatars) failures.push(engine+' '+viewport.name+': '+missingAvatars+' avatar images missing');
      if (errors.length) failures.push(engine+' '+viewport.name+': JS errors '+errors.join(' | '));
      fs.writeFileSync(path.join(out,engine+'-'+viewport.name+'-metrics.json'), JSON.stringify({engine,viewport,handCount,missingAvatars,errors,metrics},null,2));
      await page.close();
    }
    await browser.close();
  }
  if (failures.length) { console.error(failures.join('\n')); process.exitCode=1; }
  else console.log('PASS: Chromium and WebKit screenshots, CPU game rendering, hand and avatar image checks');
})();
