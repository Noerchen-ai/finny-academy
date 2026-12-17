// In eingebetteten Fenstern (z. B. Vorschau-Frames) kann der Zugriff auf localStorage/sessionStorage verboten sein.
// Dann nutzt die Seite einen Speicher im Arbeitsspeicher, statt abzustürzen.
function shim(name) {
  let ok = true;
  try { const s = window[name]; s.setItem('__t', '1'); s.removeItem('__t'); } catch (e) { ok = false; }
  if (ok) return;
  const m = new Map();
  const st = {
    getItem: (k) => (m.has(String(k)) ? m.get(String(k)) : null),
    setItem: (k, v) => { m.set(String(k), String(v)); },
    removeItem: (k) => { m.delete(String(k)); },
    clear: () => m.clear(),
    key: (i) => [...m.keys()][i] ?? null,
    get length() { return m.size; },
  };
  try { Object.defineProperty(window, name, { value: st, configurable: true }); } catch (e) { /* nichts zu tun */ }
}
shim('localStorage');
shim('sessionStorage');
