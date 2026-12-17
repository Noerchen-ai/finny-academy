// Rechenkern für den Taschenrechner. Reine Funktionen ohne Browserbezug (tests/calc.test.mjs).
// Es wird nichts mit eval() ausgewertet: ein kleiner Parser liest den Ausdruck selbst.
//
// Interne Schreibweise des Ausdrucks: Ziffern, ".", + - * /, Klammern, % (nachgestellt), ^ (Potenz), √ (Wurzel).
// Prozent wie auf Taschenrechnern: "200 + 10%" = 220, "200 − 10%" = 180, "50 × 10%" = 5, "10%" = 0,1.

const TOKEN = /\s*(\d+\.?\d*|\.\d+|[+\-*/()%^√])/y;

function tokenize(src) {
  const out = [];
  TOKEN.lastIndex = 0;
  let pos = 0;
  while (pos < src.length) {
    TOKEN.lastIndex = pos;
    const m = TOKEN.exec(src);
    if (!m) {
      if (/^\s*$/.test(src.slice(pos))) break;
      throw new CalcError('Ungültiges Zeichen');
    }
    out.push(m[1]);
    pos = TOKEN.lastIndex;
  }
  return out;
}

export class CalcError extends Error {
  constructor(msg, incomplete = false) { super(msg); this.incomplete = incomplete; }
}

const round12 = (x) => (Number.isFinite(x) ? Number(x.toPrecision(12)) : x);

/** Rechnet einen Ausdruck aus. Gibt { ok:true, value } oder { ok:false, error, incomplete } zurück. */
export function evaluate(expr) {
  try {
    let src = String(expr || '');
    if (!src.trim()) return { ok: false, error: '', incomplete: true };
    // Offene Klammern am Ende werden automatisch geschlossen.
    const open = (src.match(/\(/g) || []).length - (src.match(/\)/g) || []).length;
    if (open > 0) src += ')'.repeat(open);
    const t = tokenize(src);
    let i = 0;
    const peek = () => t[i];
    const eat = () => t[i++];
    const incomplete = () => new CalcError('Unvollständig', true);

    // number | ( expr ) | √ primary
    function primary() {
      const tk = peek();
      if (tk === undefined) throw incomplete();
      if (tk === '(') {
        eat();
        const v = expr_();
        if (eat() !== ')') throw incomplete();
        return v;
      }
      if (tk === '√') {
        eat();
        const v = unaryNoPct();
        if (v < 0) throw new CalcError('Wurzel aus einer negativen Zahl');
        return Math.sqrt(v);
      }
      if (/^[\d.]/.test(tk)) { eat(); return Number(tk); }
      throw incomplete();
    }
    // primary (^ unary)?   Potenz bindet stärker als * und /
    function power() {
      let v = primary();
      if (peek() === '^') {
        eat();
        const e = signed();
        v = Math.pow(v, e);
      }
      return v;
    }
    function signed() {
      if (peek() === '-') { eat(); return -signed(); }
      if (peek() === '+') { eat(); return signed(); }
      return power();
    }
    function unaryNoPct() { return signed(); }
    // Faktor mit optionalem %: liefert { v, pct }
    function factor() {
      let v = signed(), pct = false;
      while (peek() === '%') { eat(); v /= 100; pct = true; }
      return { v, pct };
    }
    // term: factor ((* | / | implizit) factor)*
    function term() {
      let f = factor();
      let v = f.v, pct = f.pct, single = true;
      for (;;) {
        const tk = peek();
        let op;
        if (tk === '*' || tk === '/') { eat(); op = tk; }
        else if (tk === '(' || tk === '√') op = '*'; // 5(2+3), 2√9
        else break;
        const r = factor();
        single = false;
        if (op === '*') v *= r.v;
        else {
          if (r.v === 0) throw new CalcError('Teilen durch 0 geht nicht');
          v /= r.v;
        }
        pct = false;
      }
      return { v, pct: pct && single };
    }
    function expr_() {
      let left = term().v;
      for (;;) {
        const tk = peek();
        if (tk !== '+' && tk !== '-') break;
        eat();
        const r = term();
        const rv = r.pct ? left * r.v : r.v; // 200 + 10% = 200 + 20
        left = tk === '+' ? left + rv : left - rv;
      }
      return left;
    }

    const value = expr_();
    if (i < t.length) throw new CalcError('Ungültiger Ausdruck');
    if (!Number.isFinite(value)) throw new CalcError('Ergebnis zu groß');
    return { ok: true, value: round12(value) };
  } catch (e) {
    if (e instanceof CalcError) return { ok: false, error: e.incomplete ? '' : e.message, incomplete: e.incomplete };
    return { ok: false, error: 'Ungültiger Ausdruck', incomplete: false };
  }
}

/** Zahl deutsch formatiert: 1.234,56. */
export function fmt(n, round2 = false) {
  if (!Number.isFinite(n)) return '';
  if (round2) n = (Math.sign(n) * Math.round(Math.abs(n) * 100 + 1e-9)) / 100;
  if (Math.abs(n) >= 1e15 || (n !== 0 && Math.abs(n) < 1e-9)) return n.toExponential(6).replace('.', ',').replace('e+', ' · 10^').replace('e-', ' · 10^-');
  return new Intl.NumberFormat('de-DE', round2 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumFractionDigits: 10 }).format(n);
}

/** Ausdruck für die Anzeige: × ÷ − , ². */
export function show(expr) {
  const src = String(expr || '').replace(/\^2/g, '²');
  let out = '', prev = '';
  for (const ch of src) {
    if (ch === '*') out += ' × ';
    else if (ch === '/') out += ' ÷ ';
    else if (ch === '+') out += prev && !/[(+\-*/]/.test(prev) ? ' + ' : '+';
    else if (ch === '-') out += prev && !/[(+\-*/]/.test(prev) ? ' − ' : '−';
    else if (ch === '.') out += ',';
    else out += ch;
    prev = ch;
  }
  return out.replace(/\s{2,}/g, ' ').trim();
}

const lastNum = (s) => (s.match(/(\d+\.?\d*|\.\d+)$/) || [''])[0];
const endsValue = (s) => /[\d)%²]$/.test(s) || s.endsWith('^2');

/** Wendet eine Taste auf den Ausdruck an und gibt den neuen Ausdruck zurück. */
export function press(expr, key) {
  const s = String(expr || '');
  const last = s.slice(-1);
  if (key === 'clear') return '';
  if (key === 'back') return s.endsWith('^2') ? s.slice(0, -2) : s.slice(0, -1);
  if (/^\d$/.test(key)) {
    const n = lastNum(s);
    if (n.replace('.', '').length >= 15) return s;
    if (n === '0') return s.slice(0, -1) + key; // keine führende Null
    return s + key;
  }
  if (key === '.' || key === ',') {
    const n = lastNum(s);
    if (n.includes('.')) return s;
    return n ? s + '.' : s + '0.';
  }
  if (key === '+' || key === '-' || key === '*' || key === '/') {
    if (!s) return key === '-' ? '-' : s;
    if (last === '(') return key === '-' ? s + '-' : s;
    if (/[+\-*/]$/.test(s)) {
      if (s.length === 1 && key !== '-') return s; // nur ein Minus am Anfang
      return s.slice(0, -1) + key;
    }
    return s + key;
  }
  if (key === '(') return s + '(';
  if (key === ')') {
    const open = (s.match(/\(/g) || []).length - (s.match(/\)/g) || []).length;
    return open > 0 && endsValue(s) ? s + ')' : s;
  }
  if (key === '%') return endsValue(s) && !s.endsWith('^2') ? s + '%' : s;
  if (key === 'sqrt') return s + '√';
  if (key === 'sq') return endsValue(s) ? s + '^2' : s;
  if (key === 'neg') {
    const m = s.match(/\(-(\d+\.?\d*|\.\d+)\)$/);
    if (m) return s.slice(0, -m[0].length) + m[1];
    const n = lastNum(s);
    if (n) return s.slice(0, -n.length) + '(-' + n + ')';
    return s;
  }
  return s;
}

/** Ergebnis als Ausdruck, mit dem man weiterrechnen kann ('' bei Exponentialform). */
export function resultToExpr(v, round2 = false) {
  if (!Number.isFinite(v)) return '';
  if (round2) v = (Math.sign(v) * Math.round(Math.abs(v) * 100 + 1e-9)) / 100;
  const s = String(round12(v));
  return /e/i.test(s) ? '' : s;
}
