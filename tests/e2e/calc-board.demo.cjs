// E2E: Taschenrechner und Bestenliste (Demo-Build). Aufruf: NODE_PATH=$(npm root -g) node tests/e2e/calc-board.demo.cjs
const { chromium } = require('playwright');
const path = require('path');
const url = 'file://' + path.resolve(__dirname, '../../dist-demo/index.html');
const shots = process.env.SHOTS || '';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

async function login(pg, mail) {
  await pg.goto(url);
  await pg.waitForSelector('#gate[data-step="email"]');
  await pg.fill('#gateMail', mail);
  await pg.click('#gateSend');
  await pg.waitForSelector('#gate[data-step="code"]');
  await pg.fill('#gateCodeIn', '123456');
  await pg.waitForSelector('#gate', { state: 'hidden' });
}
const res = (pg) => pg.textContent('#calcRes');
async function tap(pg, keys) { for (const k of keys) await pg.click(`#calc [data-k="${k}"]`); }

(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 1280, height: 900 } });
  const pg = await ctx.newPage();
  const errs = [];
  pg.on('pageerror', (e) => errs.push(String(e)));
  pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await login(pg, 'tester@beispiel.de');

  // ---------- Taschenrechner ----------
  ok(await pg.locator('#calc').isHidden(), 'Rechner ist anfangs zu');
  await pg.click('#calcBtn');
  await pg.waitForSelector('#calc.open');
  ok(await pg.getAttribute('#calcBtn', 'aria-expanded') === 'true', 'Knopf meldet "offen"');
  await tap(pg, ['1', '2', '.', '5', '*', '4', '=']);
  ok((await res(pg)) === '50', '12,5 × 4 = 50');
  await tap(pg, ['+', '5', '0', '%', '=']);
  ok((await res(pg)) === '75', '50 + 50 % = 75 (Prozent vom bisherigen Wert)');
  await tap(pg, ['clear', '(', '8', '0', '0', '0', '0', '-', '8', '0', '0', '0', ')', '/', '6', '=']);
  ok((await res(pg)) === '12.000', 'Abschreibung (80.000 − 8.000) ÷ 6 = 12.000');
  await tap(pg, ['clear', '0', '.', '1', '+', '0', '.', '2', '=']);
  ok((await res(pg)) === '0,3', '0,1 + 0,2 = 0,3 (kein Rundungsfehler)');
  await tap(pg, ['clear', '5', '/', '0', '=']);
  ok((await res(pg)).includes('Teilen durch 0'), 'Teilen durch 0 zeigt eine Meldung');
  await tap(pg, ['clear', '9', 'sqrt']);
  await tap(pg, ['clear', 'sqrt', '1', '6', '=']);
  ok((await res(pg)) === '4', '√16 = 4');
  await tap(pg, ['clear', '1', '2', 'sq', '=']);
  ok((await res(pg)) === '144', '12² = 144');
  // 2 Nachkommastellen
  await tap(pg, ['clear', '1', '0', '/', '3']);
  ok((await res(pg)).startsWith('3,333333'), 'Live-Ergebnis vor dem Gleichheitszeichen');
  await pg.check('#calcR2');
  ok((await res(pg)) === '3,33', 'Auf 2 Nachkommastellen gerundet');
  await pg.uncheck('#calcR2');
  // Verlauf
  await pg.click('#calcHistBtn');
  ok(await pg.locator('#calcHist .calc-h-item').count() >= 4, 'Verlauf listet die Rechnungen');
  await pg.click('#calcHistBtn');
  // Tastatur
  await tap(pg, ['clear']);
  await pg.keyboard.type('2+3*4');
  await pg.keyboard.press('Enter');
  ok((await res(pg)) === '14', 'Tastatur: 2+3*4 = 14');
  await pg.keyboard.press('Backspace');
  await pg.keyboard.type('5');
  ok((await pg.textContent('#calcExpr')) === '15', 'Tastatur: Ergebnis weiterbearbeiten');
  // Kein Tastatur-Klau in anderen Feldern; der Chat deckt den Rechner zu
  await pg.click('#askBtn');
  await pg.waitForSelector('body.chat-open');
  ok(await pg.locator('#calc').isHidden() || (await pg.evaluate(() => getComputedStyle(document.querySelector('#calc')).visibility)) === 'hidden', 'Chat offen: Rechner liegt nicht über dem Chat');
  const before = await pg.textContent('#calcExpr');
  await pg.fill('#chatInput', '');
  await pg.type('#chatInput', '7+');
  ok((await pg.textContent('#calcExpr')) === before, 'Tippen im Chat verändert den Rechner nicht');
  await pg.click('#chatClose');
  await pg.waitForSelector('body:not(.chat-open)');
  ok((await pg.evaluate(() => getComputedStyle(document.querySelector('#calc')).visibility)) === 'visible', 'Chat zu: Rechner ist wieder da');
  await pg.waitForTimeout(800);
  if (shots) await pg.screenshot({ path: shots + '/calc-desktop.png' });
  await pg.keyboard.press('Escape');
  await pg.waitForSelector('#calc', { state: 'hidden' });
  ok(true, 'Escape schließt den Rechner');
  ok(await pg.evaluate(() => document.activeElement && document.activeElement.id) === 'calcBtn', 'Fokus geht zurück auf den Rechner-Knopf');

  // ---------- Bestenliste ----------
  await pg.click('#nav [data-nav="board"]');
  await pg.waitForSelector('#bdList .bd-row:not(.sk)');
  const names = await pg.$$eval('#bdList .bd-who b', (n) => n.map((x) => x.textContent));
  console.log('   Namen:', names.join(' | '));
  ok(names.length >= 6, `Bestenliste zeigt alle Lernenden (${names.length})`);
  ok(names[0].startsWith('Sofia'), 'Platz 1 nach XP ist Sofia (1240 XP)');
  const html = await pg.content();
  ok(!/@beispiel\.de/.test(await pg.textContent('#bdList')), 'keine E-Mail-Adressen in der Liste');
  ok(await pg.locator('#bdPodium .pod').count() === 3, 'Podium mit 3 Plätzen');
  ok((await pg.textContent('#bdList .bd-row.me .bd-who b')).startsWith('Fuchs-'), 'ohne eigenen Namen erscheint ein Fuchs-Name (nicht die E-Mail)');
  ok((await pg.textContent('#bdMe')).includes('Platz'), 'eigener Platz wird genannt');
  await pg.waitForTimeout(1800);
  if (shots) await pg.screenshot({ path: shots + '/board-desktop.png' });

  // eigener Name taucht auf
  await pg.click('#bdName');
  await pg.waitForSelector('#accName');
  await pg.fill('#accName', 'Testfuchs');
  await pg.click('#accNameForm button[type=submit]');
  await pg.click('#nav [data-nav="board"]');
  await pg.waitForSelector('#bdList .bd-row.me .bd-who b');
  ok((await pg.textContent('#bdList .bd-row.me .bd-who b')).startsWith('Testfuchs'), 'selbst gewählter Name erscheint');

  // Wertungen wechseln
  await pg.click('#bdTabs [data-sort="race"]');
  await pg.waitForSelector('#bdList .bd-row:not(.sk)');
  ok((await pg.$$eval('#bdList .bd-row', (n) => n.length)) === 3, 'Rennspiel: nur Spieler mit Rekord (3)');
  ok((await pg.textContent('#bdList .bd-row .bd-sc b')) === '52', 'Rennspiel: bester Rekord oben (52)');
  await pg.click('#bdTabs [data-sort="chess"]');
  await pg.waitForSelector('#bdList .bd-row:not(.sk)');
  ok((await pg.textContent('#bdList .bd-row .bd-sc b')) === '5', 'Schach: meiste Siege oben (5)');
  await pg.click('#bdTabs [data-sort="xp"]');

  // Fortschritt wirkt auf die Liste
  await pg.click('#nav [data-nav="learn"]');
  await pg.click('#startBtn');
  await pg.waitForSelector('#opts .opt');
  for (let i = 0; i < 30; i++) {
    const t = await pg.evaluate(() => document.querySelector('#stXp') && document.querySelector('#stXp').textContent);
    if (Number(t) > 0) break;
    const n = await pg.locator('#opts .opt').count();
    for (let k = 0; k < n; k++) {
      await pg.locator('#opts .opt').nth(k).click();
      const nb = pg.locator('#nextBtn:visible');
      if (await nb.count()) { await nb.first().click(); break; }
    }
    await pg.waitForTimeout(150);
  }
  const xp = Number(await pg.textContent('#stXp'));
  ok(xp > 0, `Beim Lernen entstehen XP (${xp})`);
  await pg.click('#nav [data-nav="board"]');
  await pg.waitForSelector('#bdList .bd-row.me');
  const myXp = await pg.textContent('#bdList .bd-row.me .bd-sc b');
  ok(Number(myXp.replace(/\./g, '')) === xp, 'eigene XP in der Bestenliste stimmen mit dem Lernstand überein');

  // ausblenden
  await pg.click('#bdVis');
  await pg.waitForFunction(() => !document.querySelector('#bdList .bd-row.me'));
  ok((await pg.textContent('#bdMe')).includes('ausgeblendet'), 'ausgeblendet: nicht mehr in der Liste, Hinweis sichtbar');
  await pg.click('#bdVis');
  await pg.waitForSelector('#bdList .bd-row.me');
  ok(true, 'wieder eingeblendet');

  // Abmelden schließt alles
  await pg.click('#calcBtn');
  await pg.waitForSelector('#calc.open');
  await pg.click('#acct');
  await pg.click('#logoutBtn');
  await pg.waitForSelector('#gate[data-step="email"]');
  await pg.waitForSelector('#calc', { state: 'hidden' });
  ok(true, 'Abmelden schließt den Rechner');
  await pg.fill('#gateMail', 'zweiter@beispiel.de');
  await pg.click('#gateSend');
  await pg.waitForSelector('#gate[data-step="code"]');
  await pg.fill('#gateCodeIn', '123456');
  await pg.waitForSelector('#gate', { state: 'hidden' });
  await pg.click('#nav [data-nav="board"]');
  await pg.waitForSelector('#bdList .bd-row:not(.sk)');
  ok(await pg.locator('#bdList .bd-row').count() >= 8, 'zweites Konto sieht ebenfalls die gemeinsame Liste (inkl. erstem Testkonto)');

  // ---------- Handy ----------
  const m = await br.newContext({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const mp = await m.newPage();
  mp.on('pageerror', (e) => errs.push(String(e)));
  await login(mp, 'handy@beispiel.de');
  const hdr = await mp.evaluate(() => { const t = document.querySelector('.tools'); const r = t.getBoundingClientRect(); return { w: r.width, sw: t.scrollWidth, vw: innerWidth, right: r.right }; });
  ok(hdr.right <= hdr.vw + 1 && hdr.sw <= hdr.w + 1, 'Handy: Kopfzeile mit Rechner-Knopf passt in die Breite');
  await mp.click('#calcBtn');
  await mp.waitForSelector('#calc.open');
  await mp.waitForTimeout(500);
  const box = await mp.evaluate(() => { const r = document.querySelector('#calc').getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, vw: innerWidth, vh: innerHeight }; });
  ok(box.l >= 0 && box.r <= box.vw && box.t >= 0 && box.b <= box.vh, 'Handy: Rechner liegt komplett im Bild');
  if (shots) await mp.screenshot({ path: shots + '/calc-phone.png' });
  await mp.click('#calcX');
  await mp.click('#nav [data-nav="board"]');
  await mp.waitForSelector('#bdList .bd-row:not(.sk)');
  await mp.waitForTimeout(1200);
  const over = await mp.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  ok(!over, 'Handy: Bestenliste ohne seitliches Scrollen');
  if (shots) await mp.screenshot({ path: shots + '/board-phone.png', fullPage: true });

  ok(errs.length === 0, 'keine Konsolenfehler' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await br.close();
  console.log(fails ? `\n${fails} FEHLER` : '\nALLES BESTANDEN');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
