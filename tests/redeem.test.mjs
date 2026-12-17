import test from 'node:test';
import assert from 'node:assert/strict';
import { redeem, safeEqual } from '../supabase/functions/redeem-code/logic.ts';

// Prüft die Logik mit einem Dummy-Secret. Der echte Code liegt nur als Supabase-Secret.
const SECRET = 'test-secret-9';

function fakeStore() {
  const rows = new Map();
  const admins = new Set();
  return {
    admins,
    rows,
    async lockStatus(k) {
      const r = rows.get(k);
      return r?.locked_until && new Date(r.locked_until) > new Date() ? r.locked_until : null;
    },
    async registerFail(k, max) {
      const r = rows.get(k) ?? { fails: 0, locked_until: null };
      r.fails++;
      if (r.fails >= max) { r.fails = 0; r.locked_until = new Date(Date.now() + 600000).toISOString(); }
      rows.set(k, r);
      return { fails: r.fails, locked_until: r.locked_until };
    },
    async reset(k) { rows.delete(k); },
    async grantAdmin(id) { admins.add(id); },
  };
}
const user = (id = 'u1', over = {}) => ({ id, emailConfirmed: true, banned: false, ...over });
const call = (store, code, over = {}) => redeem({ secret: SECRET, code, user: user(), ip: '1.1.1.1', ...over }, store);

test('safeEqual', () => {
  assert.equal(safeEqual('abc', 'abc'), true);
  assert.equal(safeEqual('abc', 'abd'), false);
  assert.equal(safeEqual('abc', 'abcd'), false);
  assert.equal(safeEqual('', 'a'), false);
});

test('richtiger Code macht zum Admin', async () => {
  const s = fakeStore();
  const r = await call(s, SECRET);
  assert.equal(r.status, 200);
  assert.ok(s.admins.has('u1'));
});

test('Leerzeichen um den Code sind egal', async () => {
  const s = fakeStore();
  assert.equal((await call(s, `  ${SECRET} `)).status, 200);
});

test('falscher Code wird abgewiesen und zählt mit', async () => {
  const s = fakeStore();
  const r = await call(s, 'falsch');
  assert.equal(r.status, 400);
  assert.equal(r.body.remaining, 4);
  assert.equal(s.admins.size, 0);
});

test('leerer oder falscher Typ wird abgewiesen', async () => {
  for (const c of ['', undefined, null, 1234, {}, []]) {
    const s = fakeStore();
    assert.equal((await call(s, c)).status, 400);
    assert.equal(s.admins.size, 0);
  }
});

test('nach 5 Fehlversuchen gesperrt, auch der richtige Code hilft dann nicht', async () => {
  const s = fakeStore();
  for (let i = 0; i < 4; i++) assert.equal((await call(s, 'x' + i)).status, 400);
  const fifth = await call(s, 'x5');
  assert.equal(fifth.status, 429);
  assert.ok(fifth.body.locked_until);
  const right = await call(s, SECRET);
  assert.equal(right.status, 429);
  assert.equal(s.admins.size, 0);
});

test('Sperre pro IP: viele Konten von einer IP werden gebremst', async () => {
  const s = fakeStore();
  let locked = false;
  for (let i = 0; i < 30 && !locked; i++) {
    const r = await call(s, 'x', { user: user('u' + i), ip: '9.9.9.9' });
    if (r.status === 429) locked = true;
  }
  assert.ok(locked, 'IP wurde gesperrt');
  assert.equal((await call(s, SECRET, { user: user('neu'), ip: '9.9.9.9' })).status, 429);
  assert.equal((await call(s, SECRET, { user: user('neu'), ip: '8.8.8.8' })).status, 200);
});

test('ohne Anmeldung, unbestätigte E-Mail, gesperrt, ohne Secret', async () => {
  const s = fakeStore();
  assert.equal((await call(s, SECRET, { user: null })).status, 401);
  assert.equal((await call(s, SECRET, { user: user('u', { emailConfirmed: false }) })).status, 403);
  assert.equal((await call(s, SECRET, { user: user('u', { banned: true }) })).status, 403);
  assert.equal((await call(s, SECRET, { secret: undefined })).status, 503);
  assert.equal((await call(s, '', { secret: '' })).status, 503);
  assert.equal(s.admins.size, 0);
});

test('Erfolg setzt Fehlversuche zurück', async () => {
  const s = fakeStore();
  await call(s, 'a'); await call(s, 'b');
  await call(s, SECRET);
  assert.equal(s.rows.has('user:u1'), false);
});
