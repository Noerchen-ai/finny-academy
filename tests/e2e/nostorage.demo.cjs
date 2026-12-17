// Die Seite muss auch laufen, wenn localStorage/sessionStorage gesperrt sind (z. B. in einem Vorschau-Frame).
const { chromium } = require('playwright');
const path = require('path');
const url = 'file://' + path.resolve(__dirname, '../../dist-demo/index.html');
(async () => {
  const br = await chromium.launch();
  const pg = await (await br.newContext()).newPage();
  const errs = [];
  pg.on('pageerror', (e) => errs.push(String(e)));
  await pg.addInitScript(() => {
    for (const n of ['localStorage', 'sessionStorage']) Object.defineProperty(window, n, { configurable: true, get() { throw new DOMException('denied', 'SecurityError'); } });
  });
  await pg.goto(url);
  await pg.waitForSelector('#gate[data-step="email"]');
  await pg.fill('#gateMail', 'a@b.de'); await pg.click('#gateSend');
  await pg.waitForSelector('#gate[data-step="code"]'); await pg.fill('#gateCodeIn', '123456');
  await pg.waitForSelector('#gate', { state: 'hidden' });
  await pg.click('#startBtn'); await pg.waitForSelector('#opts .opt');
  const ok = errs.length === 0;
  console.log((ok ? 'PASS' : 'FAIL') + ' Anmeldung und Training laufen ohne Browser-Speicher' + (ok ? '' : ': ' + errs.join(' | ')));
  await br.close();
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
