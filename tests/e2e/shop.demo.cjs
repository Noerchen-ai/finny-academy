// E2E: Shop, Level, Coins, Ränge und Perks (Demo-Build). Aufruf: NODE_PATH=$(npm root -g) node tests/e2e/shop.demo.cjs
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const http = require('http');
// Über http statt file:// prüfen: nur so bleibt der Browser-Speicher beim Neuladen zuverlässig erhalten.
const html = fs.readFileSync(path.resolve(__dirname, '../../dist-demo/index.html'));
const server = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(html); });
let url = '';
const shots = process.env.SHOTS || '';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

// Legt vor dem Start ein Konto mit festem Stand in die Demo-Datenbank (localStorage), damit man Ränge gezielt testen kann.
function seedDb({ mail, xp = 0, owned = [], equip = {}, plan = 'free' }) {
  const id = 'u-test';
  const P = { v: 8, xp, answered: 0, first: 0, topics: {}, hist: [], sound: false, owned, equip: { head: '', face: '', neck: '', back: '', ...equip }, car: 0, theme: 'light', raceBest: 0, chess: { w: 0, l: 0, d: 0 }, ai: { day: '', n: 0 }, exams: [], updated: 1 };
  const account = { id, email: mail, display_name: 'Tester', role: 'user', plan, banned: false, show_on_board: true, created_at: new Date().toISOString(), last_seen_at: new Date().toISOString() };
  return { users: { [id]: { account, P } }, emails: { [mail]: id }, questions: [] };
}
async function open(br, seed, opts = {}) {
  const ctx = await br.newContext({ viewport: { width: 1280, height: 900 }, ...opts });
  const pg = await ctx.newPage();
  const errs = [];
  pg.on('pageerror', (e) => errs.push(String(e)));
  pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  if (seed) await pg.addInitScript((db) => { if (!localStorage.getItem('finny-demo-db')) localStorage.setItem('finny-demo-db', JSON.stringify(db)); }, seed);
  await pg.goto(url);
  await login(pg, seed ? Object.keys(seed.emails)[0] : 'neu@beispiel.de');
  pg.errs = errs;
  return pg;
}
async function login(pg, mail) {
  await pg.waitForSelector('#gate[data-step="email"]');
  await pg.fill('#gateMail', mail);
  await pg.click('#gateSend');
  await pg.waitForSelector('#gate[data-step="code"]');
  await pg.fill('#gateCodeIn', '123456');
  await pg.waitForSelector('#gate', { state: 'hidden' });
}
const text = (pg, sel) => pg.textContent(sel).then((t) => t.trim());
const coinN = async (pg) => Number((await text(pg, '#coinN')).replace(/\./g, ''));
async function goShop(pg) { await pg.click('#nav [data-nav="shop"]'); await pg.waitForSelector('#shopGrid .skin'); await pg.waitForTimeout(700); }
const slotHas = (pg, slot) => pg.evaluate((s) => !!document.querySelector('#slot' + s + ' use'), slot);

(async () => {
  await new Promise((res) => server.listen(0, '127.0.0.1', res));
  url = 'http://127.0.0.1:' + server.address().port + '/';
  const br = await chromium.launch();

  // ---------- 1. Neues Konto: nichts kaufbar, aber alles ansehbar ----------
  {
    const pg = await open(br, null);
    ok((await coinN(pg)) === 0, 'neues Konto hat 0 Coins');
    ok((await text(pg, '#lvlName')) === 'Praktikant' && (await text(pg, '#lvlNum')).startsWith('Lv 1'), 'Start: Praktikant, Level 1');
    await goShop(pg);
    ok(await pg.locator('#shopGrid .skin').count() === 18, 'Shop zeigt alle 18 Skins');
    ok(await pg.locator('#shopGrid [data-act="buy"]:not([disabled])').count() === 0, 'ohne Coins ist nichts kaufbar');
    ok((await text(pg, '#shopGrid .skin .sk-note')).includes('fehlen noch'), 'Hinweis: es fehlen noch Coins');
    ok((await text(pg, '#shopNext')).includes('Level 2') && (await text(pg, '#shopNext')).includes('+10 Coins'), 'Anzeige: nächstes Level-Up bringt 10 Coins');
    // Anprobieren funktioniert auch ohne Coins und verschwindet beim Verlassen
    await pg.click('#shopGrid [data-id="glasses"] [data-act="try"]');
    ok(await slotHas(pg, 'Face'), 'Anprobe: Brille liegt auf Finny');
    await pg.click('#nav [data-nav="learn"]');
    ok(!(await slotHas(pg, 'Face')), 'Anprobe endet beim Verlassen des Shops');
    ok(pg.errs.length === 0, 'keine Konsolenfehler (neues Konto)' + pg.errs.join('|'));
    await pg.context().close();
  }

  // ---------- 2. Kaufen, Anziehen, Speichern ----------
  {
    const seed = seedDb({ mail: 'kauf@beispiel.de', xp: 363 }); // Level 6 = Rang 2 (Azubi)
    const pg = await open(br, seed);
    ok((await coinN(pg)) === 120, 'Level 6: 58 Coins aus Level 2-5 plus 62 aus Level 6 (inkl. Rang-Prämie) = 120');
    ok((await text(pg, '#lvlName')) === 'Azubi', 'Rang Azubi bei Level 6');
    await goShop(pg);
    ok(await pg.locator('#shopGrid [data-id="party"] [data-act="buy"]:not([disabled])').count() === 1, 'Partyhut (90) ist kaufbar');
    ok(await pg.locator('#shopGrid [data-id="nerd"] [data-act="buy"]:not([disabled])').count() === 1, 'Lesebrille (120, Rang 2) ist kaufbar');
    ok((await text(pg, '#shopGrid [data-id="tophat"] .sk-note')).includes('Rang 4'), 'Zylinder: gesperrt bis Rang 4 (Buchhalter)');
    ok((await text(pg, '#shopGrid [data-id="pcrown"] .sk-note')).includes('Rang 9'), 'Diamantkrone: gesperrt bis Rang 9');
    await pg.click('#shopGrid [data-id="party"] [data-act="buy"]');
    await pg.waitForSelector('#dlg:not([hidden])');
    ok((await text(pg, '#dlgP')).includes('90') && (await text(pg, '#dlgP')).includes('30'), 'Kaufdialog nennt Preis 90 und Rest 30');
    await pg.click('#dlgNo');
    ok((await coinN(pg)) === 120 && !(await slotHas(pg, 'Head')), 'Abbrechen kostet nichts');
    await pg.click('#shopGrid [data-id="party"] [data-act="buy"]');
    await pg.click('#dlgOk');
    await pg.waitForFunction(() => document.querySelector('#coinN').textContent === '30');
    ok((await coinN(pg)) === 30, 'Nach dem Kauf: 30 Coins');
    ok(await slotHas(pg, 'Head'), 'gekaufter Hut ist angezogen');
    ok((await text(pg, '#shopGrid [data-id="party"] .sk-state')) === 'Angezogen', 'Karte zeigt "Angezogen"');
    ok(await pg.locator('#shopGrid [data-id="nerd"] [data-act="buy"]:not([disabled])').count() === 0, 'Lesebrille ist jetzt zu teuer');
    // Ausziehen und wieder anziehen
    await pg.click('#shopGrid [data-id="party"] [data-act="wear"]');
    ok(!(await slotHas(pg, 'Head')), 'Ausziehen klappt');
    await pg.click('#shopGrid [data-id="party"] [data-act="wear"]');
    ok(await slotHas(pg, 'Head'), 'Anziehen klappt');
    // Neu laden: Besitz, Anziehen und Coins bleiben
    await pg.waitForTimeout(1600);
    if (shots) { await pg.waitForTimeout(900); await pg.screenshot({ path: shots + '/shop-desktop.png' }); }
    await pg.reload();
    await pg.waitForSelector('#gate', { state: 'hidden' });
    ok((await coinN(pg)) === 30 && await slotHas(pg, 'Head'), 'nach Neuladen: 30 Coins und Hut sitzt noch');
    await pg.click('#nav [data-nav="shop"]'); await pg.waitForSelector('#shopGrid .skin');
    ok((await text(pg, '#shopGrid [data-id="party"] .sk-state')) === 'Angezogen', 'Besitz ist gespeichert');
    ok(pg.errs.length === 0, 'keine Konsolenfehler (Kaufen)' + pg.errs.join('|'));
    await pg.context().close();
  }

  // ---------- 3. Rang-Aufstieg beim Lernen bringt Coins ----------
  {
    const seed = seedDb({ mail: 'rang@beispiel.de', xp: 360 }); // Level 5, 2 XP unter Level 6
    const pg = await open(br, seed);
    ok((await coinN(pg)) === 58 && (await text(pg, '#lvlName')) === 'Praktikant', 'Level 5: 58 Coins, noch Praktikant');
    await pg.click('#startBtn');
    await pg.waitForSelector('#opts .opt');
    for (let i = 0; i < 40; i++) {
      if (await pg.locator('.toast.rank').count()) break;
      const n = await pg.locator('#opts .opt').count();
      for (let k = 0; k < n; k++) {
        const o = pg.locator('#opts .opt').nth(k);
        if (await o.isDisabled()) continue;
        await o.click();
        const nb = pg.locator('#nextBtn:visible');
        if (await nb.count()) { await nb.first().click(); break; }
      }
      await pg.waitForTimeout(120);
    }
    ok(await pg.locator('.toast.rank').count() === 1, 'Rang-Aufstieg zeigt eine Meldung');
    ok((await text(pg, '.toast.rank')).includes('Azubi') && (await text(pg, '.toast.rank')).includes('+5 % XP'), 'Meldung nennt Rang und neuen Perk');
    ok((await text(pg, '#lvlName')) === 'Azubi', 'Rang ist jetzt Azubi');
    ok((await coinN(pg)) === 120, 'Coins nach dem Aufstieg: 120');
    ok(pg.errs.length === 0, 'keine Konsolenfehler (Aufstieg)' + pg.errs.join('|'));
    await pg.context().close();
  }

  // ---------- 4. Ränge-Seite ----------
  {
    const seed = seedDb({ mail: 'ranks@beispiel.de', xp: 6600 }); // Level 26 = Rang 6
    const pg = await open(br, seed);
    await pg.click('#nav [data-nav="ranks"]');
    await pg.waitForSelector('#rkList .rk');
    ok(await pg.locator('#rkList .rk').count() === 15, '15 Ränge');
    ok((await text(pg, '#rkNow .rk-nowh b')) === 'Controller', 'aktueller Rang: Controller');
    ok((await text(pg, '#rkNow .rk-nowh span')).includes('Level 26 von 75'), 'Level 26 von 75');
    ok(await pg.locator('#rkList .rk.cur').count() === 1 && (await text(pg, '#rkList .rk.cur b')).startsWith('Controller'), 'genau ein Rang ist markiert');
    const perks = await pg.$$eval('#rkNow .rk-active li', (n) => n.map((x) => x.textContent));
    ok(perks.length === 6 && perks.some((p) => p.includes('Serien-Schutz')), 'sechs Perks aktiv, darunter Serien-Schutz');
    ok((await text(pg, '#rkList .rk:nth-child(5) .rk-skins')).includes('Monokel'), 'Rang 5 nennt neue Skins im Shop (Monokel)');
    ok((await text(pg, '#rkList .rk:nth-child(8) .rk-perk')).includes('Joker'), 'Rang 8 zeigt den Joker-Perk');
    ok((await text(pg, '#rkList .rk:nth-child(15) b')).startsWith('Fuchs des Jahrhunderts'), 'Rang 15: Fuchs des Jahrhunderts');
    await pg.waitForTimeout(900);
    if (shots) await pg.screenshot({ path: shots + '/ranks-desktop.png' });
    await pg.context().close();
  }

  // ---------- 5. Perks im Training: Joker und Serien-Schutz ----------
  {
    const seed = seedDb({ mail: 'perk@beispiel.de', xp: 12100 }); // Level 36 = Rang 8 (Prokurist): Joker 1, Serien-Schutz 1, +10 % XP
    const pg = await open(br, seed);
    ok((await text(pg, '#lvlName')) === 'Prokurist', 'Rang 8: Prokurist');
    await pg.click('#startBtn');
    await pg.waitForSelector('#opts .opt');
    ok(await pg.locator('#jokerBtn:visible').count() === 1 && (await text(pg, '#jokerBtn')).includes('(1)'), 'Joker-Knopf ist da (1 übrig)');
    await pg.click('#jokerBtn');
    ok(await pg.locator('#opts .opt.joker-out').count() === 1 && await pg.locator('#opts .opt:disabled').count() === 1, 'Joker blendet genau eine Antwort aus');
    ok(await pg.locator('#jokerBtn:disabled').count() === 1, 'Joker ist danach aufgebraucht');
    // Die richtige Antwort wird nie ausgeblendet: viele Fragen prüfen
    let bad = 0, shieldSeen = false, boostOk = true;
    for (let i = 0; i < 60 && !shieldSeen; i++) {
      await pg.waitForSelector('#opts .opt');
      const n = await pg.locator('#opts .opt').count();
      const xp0 = Number(await text(pg, '#stXp')), s0 = Number(await text(pg, '#streakN'));
      let first = true;
      for (let k = 0; k < n; k++) {
        const o = pg.locator('#opts .opt').nth(k);
        if (await o.isDisabled()) continue;
        await o.click();
        if (first && k === 0 || true) { /* erster Klick */ }
        const nb = pg.locator('#nextBtn:visible');
        if (await nb.count()) {
          const gain = Number(await text(pg, '#stXp')) - xp0;
          if (first && gain > 0 && gain < 11) boostOk = false; // Richtig im ersten Versuch bringt mit +10 % immer mindestens 11 XP
          await nb.first().click();
          break;
        }
        first = false;
        if (await pg.locator('.toast:has-text("Serien-Schutz")').count()) { shieldSeen = true; ok(Number(await text(pg, '#streakN')) === s0 && s0 > 0, `Serien-Schutz: Serie bleibt bei ${s0}`); }
        if (shieldSeen) break;
      }
      if (await pg.locator('#opts .opt.dim.is-ok').count()) bad++;
    }
    ok(shieldSeen, 'Serien-Schutz greift beim ersten Fehler nach einer Serie');
    ok(boostOk, 'XP-Perk: richtige Antworten bringen mindestens 11 XP');
    ok(bad === 0, 'die richtige Antwort wird nie ausgeblendet');
    ok(pg.errs.length === 0, 'keine Konsolenfehler (Perks)' + pg.errs.join('|'));
    await pg.context().close();
  }

  // ---------- 6. Höchster Rang: Aura, Pro-Skins nur mit Pro ----------
  {
    const seed = seedDb({ mail: 'top@beispiel.de', xp: 50000, plan: 'free' });
    const pg = await open(br, seed);
    ok((await text(pg, '#lvlName')) === 'Fuchs des Jahrhunderts' && (await text(pg, '#lvlNum')).startsWith('Lv 75'), 'Level 75: Fuchs des Jahrhunderts');
    ok(await pg.evaluate(() => document.querySelector('#stage').dataset.aura) === '1', 'Goldene Aura um Finny');
    await goShop(pg);
    ok((await text(pg, '#shopGrid [data-id="pcrown"] .sk-note')).includes('Pro'), 'Pro-Skin ist ohne Pro nicht kaufbar');
    ok(await pg.locator('#shopGrid [data-id="pcrown"] [data-act="buy"]:disabled').count() === 1, 'Kaufen-Knopf bleibt aus');
    ok(await pg.locator('#shopGrid [data-id="laurel"] [data-act="buy"]:not([disabled])').count() === 1, 'Lorbeerkranz (Rang 14) ist kaufbar');
    await pg.context().close();
  }
  {
    const all = ['party', 'tophat', 'wizard', 'crown', 'laurel', 'pcrown', 'glasses', 'nerd', 'monocle', 'mask', 'pstars', 'bow', 'tie', 'medal', 'chain', 'cape', 'wings', 'pcape'];
    const seed = seedDb({ mail: 'pro@beispiel.de', xp: 50000, plan: 'pro', owned: all, equip: { head: 'crown', face: 'monocle', neck: 'medal', back: 'cape' } });
    const pg = await open(br, seed);
    ok(await slotHas(pg, 'Head') && await slotHas(pg, 'Face') && await slotHas(pg, 'Neck') && await slotHas(pg, 'Back'), 'alle vier Plätze können gleichzeitig belegt sein');
    await pg.waitForTimeout(500);
    if (shots) await pg.locator('#stage').screenshot({ path: shots + '/fox-full.png' });
    // Pro-Skin anziehen (schon im Besitz)
    await goShop(pg);
    await pg.click('#shopGrid [data-id="pcrown"] [data-act="wear"]');
    ok(await pg.evaluate(() => document.querySelector('#slotHead use').getAttribute('href')) === '#sk-pcrown', 'Pro-Skin ersetzt den Hut im selben Platz');
    // Kategorien
    await pg.click('#shopTabs [data-slot="back"]');
    ok(await pg.locator('#shopGrid .skin').count() === 3, 'Kategorie Rücken zeigt 3 Skins');
    ok(pg.errs.length === 0, 'keine Konsolenfehler (Pro)' + pg.errs.join('|'));
    await pg.context().close();
  }

  // ---------- 7. Handy ----------
  {
    const seed = seedDb({ mail: 'handy@beispiel.de', xp: 3000 });
    const pg = await open(br, seed, { viewport: { width: 390, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await pg.click('#nav [data-nav="shop"]'); await pg.waitForSelector('#shopGrid .skin'); await pg.waitForTimeout(900);
    const over = await pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    ok(!over, 'Handy: Shop ohne seitliches Scrollen');
    await pg.evaluate(() => document.querySelector('#shopGrid').scrollIntoView({ behavior: 'instant', block: 'start' }));
    await pg.evaluate(() => scrollBy({ top: -150, behavior: 'instant' }));
    await pg.waitForTimeout(900);
    if (shots) await pg.screenshot({ path: shots + '/shop-phone.png' });
    const chip = await pg.evaluate(() => { const r = document.querySelector('#coinChip').getBoundingClientRect(); return r.right <= innerWidth && r.width > 0; });
    ok(chip, 'Handy: Coin-Anzeige ist sichtbar');
    await pg.context().close();
  }

  await br.close();
  server.close();
  console.log(fails ? `\n${fails} FEHLER` : '\nALLES BESTANDEN');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
