// E2E-Test gegen den Demo-Build (npm run build:demo). Aufruf: NODE_PATH=$(npm root -g) node tests/e2e/flow.demo.js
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
  await pg.goto(url);

  // 1. Anmeldung: ohne Konto kein Zugriff
  await pg.waitForSelector('#gate[data-step="email"]');
  ok(await pg.locator('#app').getAttribute('inert') !== null, 'App ist vor der Anmeldung gesperrt');
  await pg.fill('#gateMail', 'kein-email');
  await pg.click('#gateSend');
  ok((await pg.textContent('#gateErr')).includes('gültige E-Mail'), 'Ungültige E-Mail wird abgewiesen');
  await pg.fill('#gateMail', 'tester@beispiel.de');
  await pg.click('#gateSend');
  await pg.waitForSelector('#gate[data-step="code"]');
  await pg.fill('#gateCodeIn', '000000');
  await pg.waitForSelector('#gateErr:not([hidden])');
  ok((await pg.textContent('#gateErr')).includes('Code stimmt nicht'), 'Falscher Code wird abgewiesen');
  await pg.fill('#gateCodeIn', '123456');
  await pg.waitForSelector('#gate', { state: 'hidden' });
  ok(true, 'Anmeldung mit Code klappt');

  // 2. Aufgaben lösen, Fortschritt entsteht
  ok(await pg.locator('#proBuy').count() === 0, 'Es gibt keinen "Pro freischalten"-Knopf mehr');
  ok(await pg.locator('#pmOk').count() === 0, 'Es gibt keinen Testmodus-Dialog mehr');
  await pg.click('#startBtn');
  await pg.waitForSelector('#opts .opt', { timeout: 5000 });
  for (let i = 0; i < 4; i++) {
    const n = await pg.locator('#opts .opt').count();
    ok(n === 3, `Aufgabe ${i + 1} hat genau 3 Antworten`);
    for (let k = 0; k < 3 && !(await pg.locator('#nextBtn').isVisible().catch(() => false)); k++) {
      await pg.locator('#opts .opt:not([disabled])').nth(k === 0 ? 0 : 0).click().catch(() => {});
      await pg.waitForTimeout(450);
    }
    await pg.locator('#nextBtn').click();
    await pg.waitForSelector('#opts .opt', { timeout: 5000 });
  }
  const xpBefore = await pg.textContent('#stXp');
  await pg.waitForTimeout(1600); // Auto-Speichern abwarten
  ok(await pg.locator('#sync').getAttribute('data-s') === 'ok', 'Fortschritt wurde automatisch gespeichert');

  // 3. Pro gesperrt, Code-Feld da
  await pg.click('[data-nav="pro"]');
  ok(await pg.locator('#codeCard').isVisible(), 'Code-Feld ist sichtbar');
  ok(await pg.locator('#navAdmin').isHidden(), 'Admin-Tab ist für normale Nutzer unsichtbar');
  await pg.click('[data-nav="race"]');
  await pg.click('[data-nav="pro"]');

  // 4. Falscher Code, Sperre nach 5 Fehlversuchen
  for (let i = 1; i <= 5; i++) {
    await pg.fill('#codeIn', 'falsch' + i);
    await pg.click('#codeGo');
    await pg.waitForFunction(() => { const m = document.querySelector('#codeMsg'); return m && !m.hidden && !/Prüfe/.test(m.textContent); });
    if (i < 5) ok(/Noch \d+ Versuch/.test(await pg.textContent('#codeMsg')), `Falscher Code ${i} abgelehnt`);
  }
  ok(/gesperrt/.test(await pg.textContent('#codeMsg')), 'Nach 5 Fehlversuchen ist die Eingabe gesperrt');
  ok(await pg.locator('#codeIn').isDisabled(), 'Eingabefeld ist gesperrt');
  ok(await pg.locator('#navAdmin').isHidden(), 'Immer noch kein Admin');

  // 5. Abmelden, wieder anmelden: Fortschritt bleibt
  await pg.click('#logoutBtn');
  await pg.waitForSelector('#gate[data-step="email"]');
  await pg.fill('#gateMail', 'tester@beispiel.de');
  await pg.click('#gateSend');
  await pg.waitForSelector('#gate[data-step="code"]');
  await pg.fill('#gateCodeIn', '123456');
  await pg.waitForSelector('#gate', { state: 'hidden' });
  ok((await pg.textContent('#stXp')) === xpBefore, `Fortschritt nach erneutem Anmelden unverändert (${xpBefore} XP)`);

  // 6. Sitzung bleibt nach Neuladen
  await pg.reload();
  await pg.waitForSelector('#gate', { state: 'hidden', timeout: 8000 });
  ok(true, 'Nach Neuladen weiterhin angemeldet');

  // 7. Richtiger Code (Demo: "demo") macht zum Admin. Die Sperre muss zuerst ablaufen, deshalb Zustand zurücksetzen.
  await pg.evaluate(() => localStorage.removeItem('finny-demo-lock'));
  await pg.click('[data-nav="pro"]');
  await pg.reload();
  await pg.waitForSelector('#gate', { state: 'hidden', timeout: 8000 });
  await pg.click('[data-nav="pro"]');
  await pg.fill('#codeIn', 'demo');
  await pg.click('#codeGo');
  await pg.waitForSelector('[data-view="admin"]:not([hidden])', { timeout: 5000 });
  ok(true, 'Richtiger Code öffnet den Admin-Bereich');
  ok(await pg.locator('#navAdmin').isVisible(), 'Admin-Tab ist sichtbar');
  ok(await pg.locator('#acctPro').textContent() === 'ADMIN', 'Abzeichen zeigt ADMIN');
  await pg.waitForSelector('#adminRoot .akpi');
  ok(await pg.locator('#adminRoot .akpi').count() >= 6, 'Admin-Statistik wird angezeigt');
  await pg.click('.tabs button:has-text("Nutzer")');
  await pg.waitForSelector('table.adm tbody tr');
  ok(await pg.locator('table.adm tbody tr').count() >= 6, 'Admin sieht die Nutzerliste');
  // Pro-Funktion jetzt frei
  await pg.click('[data-nav="learn"]');
  ok(await pg.locator('#examBtn .lockmark').isHidden(), 'Pro-Schloss ist für Admin verschwunden');

  ok(errs.length === 0, 'Keine Konsolenfehler' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await br.close();
  console.log(fails ? `\n${fails} FEHLER` : '\nAlles bestanden');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
