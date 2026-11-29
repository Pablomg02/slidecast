import { cleanLine } from './rooms.js';

// Number and text answers (0012): polls whose audience types the answer
// instead of choosing an option. The rules to compare an answer with the
// right one live here; public/answer-rules.js mirrors textKey for the phones.

export const ANSWER_TYPES = ['number', 'text'];
export const ANSWER_LIMITS = Object.freeze({ text: 150, accept: 20, number: 1e15 });

// What a text answer is compared by (D4): case, spaces, accents and
// punctuation do not count; ñ stays apart from n.
export function textKey(s) {
  let out = '';
  for (const ch of String(s).normalize('NFC').toLocaleLowerCase('und')) {
    out += ch === 'ñ' ? ch : ch.normalize('NFD').replace(/\p{M}/gu, '');
  }
  return out.replace(/[^\p{L}\p{N}]/gu, '');
}

const PERCENT = /^\s*(\d+(?:[.,]\d+)?)\s*%\s*$/;

// A number poll's margin (D2): a number ≥ 0 is absolute, "N%" (0–100) a
// percentage of the answer. Returns {value} — null when the answer must be
// exact — or {error}.
export function cleanTolerance(v) {
  if (v === null || v === undefined) return { value: null };
  if (typeof v === 'number') {
    if (!Number.isFinite(v) || v < 0 || v > ANSWER_LIMITS.number) return { error: 'invalid poll tolerance' };
    return { value: v === 0 ? null : v };
  }
  const m = typeof v === 'string' ? PERCENT.exec(v) : null;
  if (!m) return { error: 'invalid poll tolerance' };
  const n = Number(m[1].replace(',', '.'));
  if (n > 100) return { error: 'invalid poll tolerance' };
  return { value: n === 0 ? null : `${n}%` };
}

// The margin of a cleaned tolerance around `answer`, as an absolute number.
export function toleranceOf(tolerance, answer) {
  if (typeof tolerance === 'number') return tolerance;
  if (typeof tolerance === 'string') return (Math.abs(answer) * Number.parseFloat(tolerance)) / 100;
  return 0;
}

// A test of ballot keys against a solution ({answer, tolerance?, accept?},
// or null for an open question): key → right or not. Built once per
// solution, so grading a room's answers never normalises the right ones
// again. Numbers (D3): within the margin, plus a hair for floating-point noise.
export function rightAnswer(type, solution) {
  if (!solution) return () => false;
  if (type === 'number') {
    const a = solution.answer;
    const margin = toleranceOf(solution.tolerance, a) + 1e-9 * Math.max(1, Math.abs(a));
    return (key) => typeof key === 'number' && Math.abs(key - a) <= margin;
  }
  if (type === 'text') {
    const keys = new Set([solution.answer, ...(solution.accept ?? [])].map(textKey).filter(Boolean));
    return (key) => typeof key === 'string' && keys.has(key);
  }
  return () => false;
}

// Whether one ballot's key is right for a solution.
export const isRight = (type, solution, key) => rightAnswer(type, solution)(key);

// A participant's answer as sent (D15): {value, key}, or null when it is
// not one. `value` is what is shown back, `key` what is compared.
export function cleanBallot(type, input) {
  if (type === 'number') {
    if (typeof input !== 'number' || !Number.isFinite(input) || Math.abs(input) > ANSWER_LIMITS.number) return null;
    const value = input === 0 ? 0 : input; // -0 is 0
    return { value, key: value };
  }
  if (type === 'text') {
    if (typeof input !== 'string' || input.length > 1000) return null;
    const value = cleanLine(input, ANSWER_LIMITS.text);
    const key = textKey(value);
    return key ? { value, key } : null;
  }
  return null;
}
