// Erzeugt Screenshots des Demo-Builds zur Sichtprüfung. Aufruf: NODE_PATH=$(npm root -g) node tests/e2e/shots.cjs <ausgabeordner> [light|dark]
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const out = process.argv[2] || '/tmp/shots';
const theme = process.argv[3] || 'light';
fs.mkdirSync(out, { recursive: true });
const url = 'file://' + path.resolve(__dirname, '../../dist-demo/index.html');

async function login(pg) {
  await pg.waitForSelector('#gate[data-step="email"]');
  await pg.fill('#gateMail', 'lena@beispiel.de');
  await pg.click('#gateSend');
  await pg.waitForSelector('#gate[data-step="code"]');
  await pg.fill('#gateCodeIn', '123456');
  await pg.waitForSelector('#gate', { state: 'hidden' });
  await pg.waitForTimeout(900);
}

(async () => {
  const br = await chromium.launch();
  for (const [name, vp, mobile] of [['desk', { width: 1360, height: 900 }, false], ['phone', { width: 390, height: 844 }, true]]) {
    const ctx = await br.newContext({ viewport: vp, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile, colorScheme: theme });
    const pg = await ctx.newPage();
    await pg.addInitScript((t) => { try { localStorage.setItem('finny-theme', t); } catch (e) {} }, theme);
    await pg.goto(url);
    await pg.waitForSelector('#gate[data-step="email"]');
    await pg.waitForTimeout(700);
    await pg.screenshot({ path: `${out}/${name}-1-gate.png` });
    await pg.fill('#gateMail', 'lena@beispiel.de'); await pg.click('#gateSend');
    await pg.waitForSelector('#gate[data-step="code"]'); await pg.waitForTimeout(400);
    await pg.screenshot({ path: `${out}/${name}-2-code.png` });
    await pg.fill('#gateCodeIn', '123456');
    await pg.waitForSelector('#gate', { state: 'hidden' }); await pg.waitForTimeout(1200);
    await pg.screenshot({ path: `${out}/${name}-3-home.png` });
    await pg.click('#startBtn'); await pg.waitForSelector('#opts .opt'); await pg.waitForTimeout(700);
    await pg.screenshot({ path: `${out}/${name}-4-quiz.png` });
    await pg.locator('#opts .opt').first().click(); await pg.waitForTimeout(1200);
    await pg.screenshot({ path: `${out}/${name}-5-answer.png` });
    await pg.click('[data-nav="pro"]'); await pg.waitForTimeout(700);
    await pg.screenshot({ path: `${out}/${name}-6-pro.png`, fullPage: !mobile });
    await pg.fill('#codeIn', 'demo'); await pg.click('#codeGo');
    await pg.waitForSelector('#adminRoot .akpi'); await pg.waitForTimeout(1200);
    await pg.screenshot({ path: `${out}/${name}-7-admin.png`, fullPage: !mobile });
    await pg.click('.tabs button:has-text("Nutzer")'); await pg.waitForSelector('table.adm tbody tr'); await pg.waitForTimeout(500);
    await pg.screenshot({ path: `${out}/${name}-8-users.png`, fullPage: !mobile });
    await pg.click('.tabs button:has-text("Aufgaben")'); await pg.waitForTimeout(600);
    await pg.screenshot({ path: `${out}/${name}-9-questions.png`, fullPage: !mobile });
    await pg.click('[data-nav="ranks"]'); await pg.waitForTimeout(700);
    await pg.screenshot({ path: `${out}/${name}-10-ranks.png` });
    await ctx.close();
  }
  await br.close();
})();
