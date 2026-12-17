// Prüft: Lokaler Fortschritt wird bei der ersten Anmeldung übernommen, ein altes lokales "pro" aber nicht.
// Aufruf: NODE_PATH=$(npm root -g) node tests/e2e/adopt.demo.cjs
const { chromium } = require('playwright');
const path = require('path');
const url = 'file://' + path.resolve(__dirname, '../../dist-demo/index.html');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

async function login(pg, mail) {
  await pg.waitForSelector('#gate[data-step="email"]');
  await pg.fill('#gateMail', mail); await pg.click('#gateSend');
  await pg.waitForSelector('#gate[data-step="code"]'); await pg.fill('#gateCodeIn', '123456');
  await pg.waitForSelector('#gate', { state: 'hidden' });
}

(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 1280, height: 900 } });
  const pg = await ctx.newPage();
  const errs = [];
  pg.on('pageerror', (e) => errs.push(String(e)));
  await pg.addInitScript(() => {
    if (localStorage.getItem('seeded')) return;
    localStorage.setItem('seeded', '1');
    localStorage.setItem('finny-v6-profiles', JSON.stringify([{ key: 'finny-v6-l-a', name: 'Alt' }, { key: 'finny-v6-l-b', name: 'Mehr' }]));
    localStorage.setItem('finny-v6-l-a', JSON.stringify({ v: 6, xp: 50, answered: 5, first: 3, pro: true, proSince: 1 }));
    localStorage.setItem('finny-v6-l-b', JSON.stringify({ v: 6, xp: 640, answered: 80, first: 51, pro: true, proSince: 1, topics: { inv: { n: 10, ok: 7, recent: [1, 0, 1] } }, raceBest: 321 }));
  });
  await pg.goto(url);
  await login(pg, 'neu@beispiel.de');
  await pg.waitForTimeout(800);
  ok((await pg.textContent('#stXp')) === '640', 'Fortschritt des besten lokalen Profils (640 XP) wurde ins Konto übernommen');
  ok((await pg.textContent('#stAns')) === '80', 'Anzahl gelöster Aufgaben übernommen');
  ok(await pg.locator('#acctPro').isHidden(), 'Altes lokales "pro" gibt KEIN Pro');
  await pg.click('[data-nav="pro"]');
  ok(await pg.locator('#codeCard').isVisible(), 'Code-Feld ist da (kein Pro)');
  await pg.click('[data-nav="learn"]');
  ok(await pg.locator('#examBtn .lockmark').isVisible(), 'Prüfungssimulation bleibt gesperrt');

  // Erneut anmelden: wird nicht noch einmal übernommen oder doppelt gezählt
  await pg.waitForTimeout(1600);
  await pg.click('[data-nav="pro"]'); await pg.click('#logoutBtn');
  await login(pg, 'neu@beispiel.de'); await pg.waitForTimeout(600);
  ok((await pg.textContent('#stXp')) === '640', 'Nach erneutem Anmelden weiterhin 640 XP');

  // Zweites Konto am selben Gerät: bekommt die alten lokalen Daten NICHT
  await pg.click('[data-nav="pro"]'); await pg.click('#logoutBtn');
  await login(pg, 'zweit@beispiel.de'); await pg.waitForTimeout(600);
  const xp2 = await pg.textContent('#stXp');
  ok(xp2 === '0', 'Zweites Konto am selben Gerät bekommt den alten lokalen Fortschritt nicht (' + xp2 + ' XP)');

  ok(errs.length === 0, 'Keine Fehler' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await br.close();
  console.log(fails ? `\n${fails} FEHLER` : '\nAlles bestanden');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
