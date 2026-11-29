// Number and text answers (0012), on the phones and in the editor. Imports
// nothing, so the tests can load it in Node.

// Mirrors textKey in src/answers.js (D4), which decides: case, spaces,
// accents and punctuation do not count; ñ stays apart from n. Used here only
// to refuse an answer the server would refuse.
export function textKey(s) {
  let out = '';
  for (const ch of String(s).normalize('NFC').toLocaleLowerCase('und')) {
    out += ch === 'ñ' ? ch : ch.normalize('NFD').replace(/\p{M}/gu, '');
  }
  return out.replace(/[^\p{L}\p{N}]/gu, '');
}

const NUMBER = /^[+-]?(\d+([.,]\d*)?|[.,]\d+)([eE][+-]?\d+)?$/;

// A typed number (D13): spaces ignored, a comma is the decimal point, no
// thousands separators. Null when it is not a number slidecast takes.
export function parseNumber(str) {
  if (typeof str !== 'string') return null;
  const s = str.replace(/\s+/gu, '');
  if (!NUMBER.test(s)) return null;
  const n = Number(s.replace(',', '.'));
  if (!Number.isFinite(n) || Math.abs(n) > 1e15) return null;
  return n === 0 ? 0 : n;
}

const PERCENT = /^\s*(\d+(?:[.,]\d+)?)\s*%\s*$/;

// Mirrors cleanTolerance in src/answers.js (D2): {value} — a number
// (absolute), "N%", or null for an exact answer — or {error}.
export function cleanTolerance(v) {
  if (v === null || v === undefined) return { value: null };
  if (typeof v === 'number') {
    if (!Number.isFinite(v) || v < 0 || v > 1e15) return { error: 'invalid poll tolerance' };
    return { value: v === 0 ? null : v };
  }
  const m = typeof v === 'string' ? PERCENT.exec(v) : null;
  if (!m) return { error: 'invalid poll tolerance' };
  const n = Number(m[1].replace(',', '.'));
  if (n > 100) return { error: 'invalid poll tolerance' };
  return { value: n === 0 ? null : `${n}%` };
}
