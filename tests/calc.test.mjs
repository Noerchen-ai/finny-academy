import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, fmt, show, press, resultToExpr } from '../src/lib/calc.js';

const v = (e) => { const r = evaluate(e); assert.ok(r.ok, `${e}: ${r.error}`); return r.value; };
const keys = (...k) => k.reduce((e, key) => press(e, key), '');

test('Grundrechenarten und Punkt vor Strich', () => {
  assert.equal(v('2+3*4'), 14);
  assert.equal(v('(2+3)*4'), 20);
  assert.equal(v('100/8'), 12.5);
  assert.equal(v('10-4-3'), 3);
  assert.equal(v('2^3'), 8);
});

test('Gleitkomma-Fehler werden vermieden', () => {
  assert.equal(v('0.1+0.2'), 0.3);
  assert.equal(v('1.1*3'), 3.3);
});

test('BWL-Beispiele: Abschreibung, Zinsen, Ø Kapital', () => {
  assert.equal(v('(80000-8000)/6'), 12000);
  assert.equal(v('(100000+20000)/2'), 60000);
  assert.equal(v('50000*6%'), 3000);
  assert.equal(v('50000*6%*3'), 9000);
});

test('Prozent wie auf dem Taschenrechner', () => {
  assert.equal(v('200+10%'), 220);
  assert.equal(v('200-10%'), 180);
  assert.equal(v('50*10%'), 5);
  assert.equal(v('10%'), 0.1);
  assert.equal(v('19%'), 0.19);
  assert.equal(v('1000+19%+5%'), 1249.5); // jeder Prozentwert bezieht sich auf das bisherige Ergebnis
});

test('Wurzel, Quadrat, Vorzeichen, Mehrfachklammern', () => {
  assert.equal(v('√9'), 3);
  assert.equal(v('√(16+9)'), 5);
  assert.equal(v('5^2'), 25);
  assert.equal(v('-5+8'), 3);
  assert.equal(v('(-5)*(-5)'), 25);
  assert.equal(v('2(3+4)'), 14);
  assert.equal(v('2√9'), 6);
});

test('offene Klammern werden geschlossen, Unvollständiges meldet nichts', () => {
  assert.equal(v('(2+3'), 5);
  const r = evaluate('2+');
  assert.equal(r.ok, false); assert.equal(r.incomplete, true); assert.equal(r.error, '');
  assert.equal(evaluate('').ok, false);
});

test('Fehler: Teilen durch 0, Wurzel aus negativer Zahl, Müll', () => {
  assert.match(evaluate('5/0').error, /Teilen durch 0/);
  assert.match(evaluate('√(0-4)').error, /negativ/);
  assert.equal(evaluate('2 $ 3').ok, false);
  assert.equal(evaluate('2)').ok, false);
});

test('keine Code-Ausführung: nichts außer Zahlen und Rechenzeichen', () => {
  for (const bad of ['alert(1)', 'process.exit()', '1;2', 'constructor', 'a+1', '"x"', '2**3**']) {
    assert.equal(evaluate(bad).ok, false, bad);
  }
  assert.equal(evaluate('9^999').ok, false); // Überlauf wird gemeldet
});

test('Tastenlogik: Ziffern, Komma, Operatoren', () => {
  assert.equal(keys('1', '2', '+', '3'), '12+3');
  assert.equal(keys('0', '0', '7'), '7');
  assert.equal(keys('1', '.', '5', '.', '2'), '1.52');
  assert.equal(keys('.', '5'), '0.5');
  assert.equal(keys('5', '+', '*'), '5*');
  assert.equal(keys('*'), '');
  assert.equal(keys('-', '5'), '-5');
  assert.equal(keys('(', '*'), '(');
  assert.equal(keys('5', '+', '3', 'back'), '5+');
  assert.equal(keys('5', 'sq', 'back'), '5');
  assert.equal(keys('1', '2', 'clear'), '');
  assert.equal(keys('1', ')'), '1');
  assert.equal(keys('(', '1', ')'), '(1)');
  assert.equal(keys('+', '%'), '');
  assert.equal(keys('5', '%'), '5%');
});

test('Vorzeichen-Taste', () => {
  assert.equal(keys('5', 'neg'), '(-5)');
  assert.equal(keys('5', 'neg', 'neg'), '5');
  assert.equal(keys('3', '+', '4', 'neg'), '3+(-4)');
  assert.equal(v(keys('3', '+', '4', 'neg')), -1);
});

test('Zahl wird auf 15 Stellen begrenzt', () => {
  const e = keys(...'98765432109876543210'.split(''));
  assert.equal(e.length, 15);
});

test('Anzeige und Format (deutsch)', () => {
  assert.equal(fmt(1234.5), '1.234,5');
  assert.equal(fmt(0.3), '0,3');
  assert.equal(fmt(1234.5, true), '1.234,50');
  assert.equal(fmt(2.675, true), '2,68');
  assert.equal(fmt(-2.675, true), '-2,68');
  assert.equal(show('12.5*4-3/(2+1)'), '12,5 × 4 − 3 ÷ (2 + 1)');
  assert.equal(show('-5+(-3)'), '−5 + (−3)');
  assert.equal(show('5^2'), '5²');
  assert.equal(resultToExpr(12.5), '12.5');
  assert.equal(resultToExpr(1e21), '');
  assert.equal(resultToExpr(2.675, true), '2.68');
});
