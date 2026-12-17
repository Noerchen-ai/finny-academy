// Regressionstest: bestehende Funktionen laufen weiter (Trainer mit Boom-Sound, Prüfung, Lab, Schach, Rennspiel, Ränge, Chat).
// Aufruf: NODE_PATH=$(npm root -g) node tests/e2e/regress.demo.cjs
const { chromium } = require('playwright');
const path = require('path');
const url = 'file://' + path.resolve(__dirname, '../../dist-demo/index.html');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 1280, height: 900 } });
  const pg = await ctx.newPage();
  const errs = [];
  pg.on('pageerror', (e) => errs.push(String(e)));
  pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.addInitScript(() => { window.__boom = 0; const P = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { window.__boom++; return P.call(this).catch(() => {}); }; });
  await pg.goto(url);
  await pg.waitForSelector('#gate[data-step="email"]');
  await pg.fill('#gateMail', 'regress@beispiel.de'); await pg.click('#gateSend');
  await pg.waitForSelector('#gate[data-step="code"]'); await pg.fill('#gateCodeIn', '123456');
  await pg.waitForSelector('#gate', { state: 'hidden' });

  // Trainer: falsche Antwort -> Boom-Sound, Hinweis, zweiter Versuch
  await pg.click('#startBtn'); await pg.waitForSelector('#opts .opt');
  const q = await pg.evaluate(() => document.querySelector('#qText').textContent);
  ok(q.length > 10, 'Aufgabe wird angezeigt');
  // Bekannte falsche Antwort finden: alle drei probieren, die erste falsche löst den Sound aus
  let boomed = false;
  for (let i = 0; i < 3 && !boomed; i++) {
    await pg.locator('#opts .opt').nth(i).click(); await pg.waitForTimeout(400);
    boomed = (await pg.evaluate(() => window.__boom)) > 0;
    if (await pg.locator('#nextBtn').isVisible().catch(() => false)) break;
  }
  ok(boomed, 'Falsche Antwort spielt den Explosions-Sound (MP3)');
  ok(await pg.locator('#hintBox:visible, #fb:visible').count() > 0, 'Hinweis/Feedback erscheint');


  // Rechenlabor (Pro, als Admin offen)
  await pg.evaluate(() => localStorage.setItem('finny-demo-lock', ''));
  await pg.click('[data-nav="pro"]'); await pg.fill('#codeIn', 'demo'); await pg.click('#codeGo');
  await pg.waitForSelector('[data-view="admin"]:not([hidden])');
  await pg.click('[data-nav="lab"]'); await pg.waitForSelector('[data-view="lab"]:not([hidden])');
  ok(await pg.locator('[data-view="lab"] [data-lab]').count() >= 3, 'Rechenlabor zeigt Rechner');
  await pg.click('[data-lab="inv"]');
  ok(await pg.locator('#inv-body').isVisible(), 'Investitionsvergleich ist für Admin freigeschaltet');

  // Schach
  await pg.click('[data-nav="chess"]'); await pg.waitForSelector('#board');
  ok(await pg.locator('#board > *').count() >= 64, 'Schachbrett mit 64 Feldern');

  // Rennspiel
  await pg.click('[data-nav="race"]'); await pg.waitForTimeout(500);
  ok(await pg.locator('[data-view="race"] canvas').count() > 0, 'Rennspiel-Canvas vorhanden');
  await pg.click('[data-nav="stats"]'); await pg.waitForTimeout(300);
  ok(await pg.locator('[data-view="stats"]:not([hidden])').count() === 1, 'Lernstand öffnet');
  await pg.click('[data-nav="ranks"]'); await pg.waitForTimeout(300);
  ok(await pg.locator('#rkList .rk').count() === 15, 'Ränge: 15 Stufen');

  // Chat mit Wissensbuch
  await pg.click('#askBtn'); await pg.waitForTimeout(300);
  await pg.fill('#chatInput', 'Wie berechne ich die Rentabilität?');
  await pg.press('#chatInput', 'Enter');
  await pg.waitForTimeout(2500);
  const chat = await pg.evaluate(() => document.querySelector('#chat').innerText);
  ok(/Rentabilit/i.test(chat), 'Finny antwortet auf die Rentabilitätsfrage');

  ok(errs.length === 0, 'Keine Konsolenfehler' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await br.close();
  console.log(fails ? `\n${fails} FEHLER` : '\nAlles bestanden');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
