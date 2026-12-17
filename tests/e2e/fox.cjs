// Fotografiert Finny in allen Zuständen (zur Sichtprüfung). Aufruf: NODE_PATH=$(npm root -g) node tests/e2e/fox.cjs <ausgabeordner>
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const out = process.argv[2] || '/tmp/fox';
fs.mkdirSync(out, { recursive: true });
const url = 'file://' + path.resolve(__dirname, '../../dist-demo/index.html');
(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2 });
  const pg = await ctx.newPage();
  await pg.goto(url);
  await pg.waitForSelector('#gate[data-step="email"]');
  await pg.fill('#gateMail', 'lena@beispiel.de'); await pg.click('#gateSend');
  await pg.waitForSelector('#gate[data-step="code"]'); await pg.fill('#gateCodeIn', '123456');
  await pg.waitForSelector('#gate', { state: 'hidden' });
  await pg.waitForTimeout(3200);
  const states = ['idle', 'wave', 'celebrate', 'think', 'sad', 'sleep', 'boom', 'happy', 'hint'];
  for (const s of states) {
    await pg.evaluate((st) => { document.querySelector('#stage').dataset.anim = st; }, s);
    await pg.waitForTimeout(s === 'boom' ? 450 : s === 'celebrate' ? 500 : 700);
    await pg.locator('#foxwrap').screenshot({ path: `${out}/fox-${s}.png` });
  }
  await br.close();
})();
