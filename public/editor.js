// Notes editor: walk the deck step by step and write slide and step notes,
// and each slide's poll (0006). Saved to deck.json through the admin API; the
// live hub only hears of it to update presenters.
import {
  t, lang, el, api, setTitle, createDeckFrame, keyActionFromEvent, isOwnKey, icon, confirmButton,
  parseAspect, parseLayout,
} from './shell.js';
import { renderMarkdown } from './markdown.js';
import { POLL_LIMITS, letter, pollOf, validCorrect, isFree, ANSWER_MAX, cleanAnswer } from './poll.js';
import { parseNumber, cleanTolerance, textKey } from './answer-rules.js';

const slug = decodeURIComponent(location.pathname.split('/')[3] ?? '');
const app = document.getElementById('app');
const info = await api(`/api/decks/${encodeURIComponent(slug)}`);
if (!info.ok || !info.data.canAdmin) location.replace('/admin');
const deck = info.data;
setTitle(`${t('edit')} · ${deck.title}`);

const notes = structuredClone(deck.notes ?? {});
const dirty = new Set();
// Slides whose poll was changed here: only those send it, so saving notes
// never touches a poll written elsewhere meanwhile.
const pollTouched = new Set();
// Slides whose poll in deck.json was not valid (written by hand or by an AI):
// shown corrected, with a warning, and saved corrected with the next change.
const pollFixed = new Set();

const clip = (v, max) => [...v].slice(0, max).join('');
const ACCEPT_MAX = 20;
const validAnswerNumber = (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1e15;
const validTolerance = (v) => !cleanTolerance(v).error;
const hasNoKey = (text) => cleanAnswer(text) !== '' && !textKey(cleanAnswer(text));

// A number or text poll (0012) in a shape the form can hold: number polls
// keep a valid answer and margin as written; text polls an answer and the
// list of other accepted answers, possibly empty while being written.
function editableFree(raw, question) {
  const out = { question, type: raw.type };
  if (raw.type === 'number') {
    if (validAnswerNumber(raw.answer)) out.answer = raw.answer;
    if (Object.hasOwn(raw, 'tolerance') && validTolerance(raw.tolerance)) out.tolerance = raw.tolerance;
  } else {
    const answer = typeof raw.answer === 'string' ? clip(raw.answer, ANSWER_MAX) : '';
    // No letter or digit ("?!"): nothing to compare, the server refuses it.
    out.answer = hasNoKey(answer) ? '' : answer;
    out.accept = (Array.isArray(raw.accept) ? raw.accept : [])
      .filter((a) => typeof a === 'string').slice(0, ACCEPT_MAX).map((a) => clip(a, ANSWER_MAX));
  }
  return { ...out, ...contestFields(raw) };
}

// What editableFree gives for a poll written correctly: anything else is
// shown corrected, with the warning.
function asWrittenFree(raw) {
  const out = { question: raw.question, type: raw.type };
  if (raw.type === 'number') {
    if (raw.answer !== undefined && raw.answer !== null) out.answer = raw.answer;
    if (Object.hasOwn(raw, 'tolerance')) out.tolerance = raw.tolerance;
  } else {
    out.answer = raw.answer ?? '';
    out.accept = raw.accept ?? [];
  }
  return { ...out, ...contestOf(raw) };
}

// A poll from deck.json in a shape the form can hold (and the API accepts).
function editablePoll(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const options = (Array.isArray(raw.options) ? raw.options : [])
    .filter((o) => typeof o === 'string').slice(0, POLL_LIMITS.options).map((o) => clip(o, POLL_LIMITS.option));
  const question = typeof raw.question === 'string' ? clip(raw.question, POLL_LIMITS.question) : '';
  if (raw.type === 'number' || raw.type === 'text') return editableFree(raw, question);
  // Right answers (0007): positions of answers the form holds.
  const correct = validCorrect(raw.correct) ? [...new Set(raw.correct ?? [])].filter((i) => i < options.length) : [];
  return { question, options, multiple: raw.multiple === true, correct, ...contestFields(raw) };
}

// A poll's own contest fields (D3 of 0009), when valid: always carried, so
// editing a poll with contest mode off never loses them.
const validPoints = (v) => Number.isInteger(v) && v >= 1 && v <= 10000;
const validTime = (v) => v === null || (Number.isInteger(v) && v >= 5 && v <= 600);
function contestFields(raw) {
  const out = {};
  if (validPoints(raw.points)) out.points = raw.points;
  if (Object.hasOwn(raw, 'time') && validTime(raw.time)) out.time = raw.time;
  if (raw.contest === false) out.contest = false;
  return out;
}
const contestOf = (raw) => {
  const out = {};
  for (const k of ['points', 'time']) if (Object.hasOwn(raw, k)) out[k] = raw[k];
  if (Object.hasOwn(raw, 'contest') && raw.contest !== true) out.contest = raw.contest;
  return out;
};
for (const [id, entry] of Object.entries(notes)) {
  if (!entry || typeof entry !== 'object' || !('poll' in entry)) continue;
  const raw = entry.poll;
  const poll = editablePoll(raw);
  const free = poll && isFree(poll);
  const same = poll && (raw.type === undefined || ['choice', 'number', 'text'].includes(raw.type))
    && JSON.stringify(poll) === JSON.stringify(free ? asWrittenFree(raw) : {
      question: raw.question, options: raw.options, multiple: raw.multiple ?? false, correct: raw.correct ?? [], ...contestOf(raw),
    });
  if (!same) {
    pollFixed.add(id);
    pollTouched.add(id);
  }
  if (poll) entry.poll = poll;
  else delete entry.poll;
}
const hasPoll = (slideId) => {
  const p = notes[slideId]?.poll;
  if (!p) return false;
  const answer = typeof p.answer === 'string' ? p.answer.trim() !== '' : p.answer !== undefined;
  return Boolean(p.question.trim() || (p.options ?? []).some((o) => o.trim()) || answer);
};
let index = 0;
let saveTimer = null;
let saving = false;

// ---- layout ----------------------------------------------------------------

const frameBox = el('div.e-frame');
const [aw, ah] = parseAspect(deck.aspect);
frameBox.style.aspectRatio = `${aw} / ${ah}`;
const counter = el('span.p-counter', { id: 'counter' });
const stepList = el('nav.e-steps', { 'aria-label': t('steps') });
const slideLabel = el('label', { htmlFor: 'slide-notes' });
const stepLabel = el('label', { htmlFor: 'step-note' });
const slideArea = el('textarea', { id: 'slide-notes', rows: 8, spellcheck: true });
const stepArea = el('textarea', { id: 'step-note', rows: 4, spellcheck: true });
const preview = el('div.e-preview.p-notes-body', { id: 'preview' });

// The slide's poll: hidden behind "Add a poll" until it has one.
const pollTitle = el('h3.e-poll-title');
const pollAdd = el('button', { type: 'button', id: 'poll-add', onclick: () => addPoll() }, icon('poll'), t('pollAdd'));
const pollQuestion = el('input', { type: 'text', id: 'poll-question', maxLength: POLL_LIMITS.question, autocomplete: 'off' });
const pollOptions = el('ol.e-poll-options', { id: 'poll-options' });
const pollAddOption = el('button.small', { type: 'button', id: 'poll-add-option', onclick: () => addOption() }, `+ ${t('pollAddOption')}`);
const kindSingle = el('input', { type: 'radio', name: 'poll-kind', id: 'poll-kind-single' });
const kindMultiple = el('input', { type: 'radio', name: 'poll-kind', id: 'poll-kind-multiple' });
const pollIncomplete = el('p.hint.e-poll-incomplete', { id: 'poll-incomplete' }, t('pollIncomplete'));
const pollCorrectHint = el('p.hint.e-poll-correct-hint', { id: 'poll-correct-hint' }, t('pollCorrectHint'));
const pollCorrectAny = el('p.hint.e-poll-correct-hint', { id: 'poll-correct-any', hidden: true }, t('pollCorrectAny'));
const pollFixedHint = el('p.hint.e-poll-incomplete', { id: 'poll-fixed', hidden: true }, t('pollFixedHint'));

// Contest fields of a poll with right answers (D28 of 0009).
const contest = deck.contestConfig ?? { on: false, points: 1000, time: 30, speed: 50 };
const pollPoints = el('input', {
  type: 'number', id: 'poll-points', min: 1, max: 10000, step: 1, placeholder: t('pollPointsDefault', { n: contest.points }),
});
const pollTimeMode = el('select', { id: 'poll-time-mode' },
  el('option', { value: 'default' }, contest.time === null ? t('pollTimeDefaultNone') : t('pollTimeDefault', { s: contest.time })),
  el('option', { value: 'none' }, t('pollTimeNone')),
  el('option', { value: 'custom' }, t('pollTimeCustom')));
const pollTime = el('input', { type: 'number', id: 'poll-time', min: 5, max: 600, step: 1, 'aria-label': t('pollTimeSeconds') });
const pollCounts = el('input', { type: 'checkbox', id: 'poll-counts' });
const pollWrongCost = el('p.hint', { id: 'poll-wrong-cost', hidden: true });
const pollRangeHint = el('p.hint.e-poll-incomplete', { id: 'poll-range', role: 'alert', hidden: true });
const pollContestOff = el('p.hint', { id: 'poll-contest-off', hidden: contest.on }, t('pollContestOff'));
const pollContestSet = el('fieldset.e-poll-contest', { id: 'poll-contest', disabled: !contest.on },
  el('div.row.e-poll-contest-row', {},
    el('label.inline', { htmlFor: 'poll-counts' }, pollCounts, ` ${t('pollCounts')}`)),
  el('div.row.e-poll-contest-row', {},
    el('div', {}, el('label', { htmlFor: 'poll-points' }, t('pollPoints')), pollPoints),
    el('div', {}, el('label', { htmlFor: 'poll-time-mode' }, t('pollTimeLabel')), el('div.row', {}, pollTimeMode, pollTime))),
  pollRangeHint,
  pollWrongCost);
const pollContestBox = el('div.e-poll-contest-box', {},
  el('p.e-poll-label', {}, t('pollContestLegend')), pollContestOff, pollContestSet);
const pollContestOpinion = el('p.hint', { id: 'poll-contest-opinion', hidden: true }, t('pollContestOpinion'));

// The type of answer (0012): options, or a number or a text typed in a box.
const pollType = el('select', { id: 'poll-type' },
  el('option', { value: 'choice' }, t('pollTypeChoice')),
  el('option', { value: 'number' }, t('pollTypeNumber')),
  el('option', { value: 'text' }, t('pollTypeText')));
const pollAnswer = el('input', { type: 'text', id: 'poll-answer', maxLength: ANSWER_MAX, autocomplete: 'off' });
const pollAnswerHint = el('p.hint.e-poll-incomplete', { id: 'poll-answer-range', role: 'alert', hidden: true });
const pollTolerance = el('input', { type: 'number', id: 'poll-tolerance', min: 0, step: 'any' });
const pollToleranceUnit = el('select', { id: 'poll-tolerance-unit', 'aria-label': t('pollTolerance') },
  el('option', { value: 'percent' }, t('pollTolerancePercent')),
  el('option', { value: 'abs' }, t('pollToleranceAbs')));
const pollToleranceBox = el('div.e-poll-tolerance', {},
  el('label', { htmlFor: 'poll-tolerance' }, t('pollTolerance')), el('div.row', {}, pollTolerance, pollToleranceUnit));
const pollAccept = el('ol.e-poll-accept', { id: 'poll-accept' });
const pollAcceptAdd = el('button.small', { type: 'button', id: 'poll-accept-add', onclick: () => addAccept() }, `+ ${t('pollAcceptAdd')}`);
const pollAcceptBox = el('div.e-poll-accept-box', {},
  el('p.e-poll-label', {}, t('pollAcceptLabel')), pollAccept, pollAcceptAdd, el('p.hint', {}, t('pollTextRules')));
const pollFreeBox = el('div.e-poll-free', { hidden: true },
  el('label', { htmlFor: 'poll-answer' }, t('pollAnswerLabel')), pollAnswer, pollAnswerHint,
  pollToleranceBox, pollAcceptBox, el('p.hint', { id: 'poll-free-hint' }, t('pollFreeHint')));

// A value out of range is marked and not saved: the last valid one stays.
function markRange(input, ok, hint) {
  input.setAttribute('aria-invalid', String(!ok));
  input.setCustomValidity(ok ? '' : hint);
  pollRangeHint.hidden = !pollPoints.validationMessage && !pollTime.validationMessage;
  pollRangeHint.textContent = pollPoints.validationMessage || pollTime.validationMessage;
}

function contestEdited() {
  const poll = notes[pollFor]?.poll;
  if (!poll) return;
  const n = Number(pollPoints.value);
  const pointsOk = pollPoints.value === '' || validPoints(n);
  markRange(pollPoints, pointsOk, t('pollPointsRange'));
  if (pollPoints.value === '') delete poll.points;
  else if (pointsOk) poll.points = n;
  const mode = pollTimeMode.value;
  pollTime.hidden = mode !== 'custom';
  const s = Number(pollTime.value);
  const timeOk = mode !== 'custom' || (pollTime.value !== '' && validTime(s));
  markRange(pollTime, timeOk, t('pollTimeRange'));
  if (mode === 'none') poll.time = null;
  else if (mode === 'default') delete poll.time;
  else if (timeOk) poll.time = s;
  if (pollCounts.checked) delete poll.contest;
  else poll.contest = false;
  pollEdited();
}
pollPoints.addEventListener('input', contestEdited);
pollTimeMode.addEventListener('change', () => {
  if (pollTimeMode.value === 'custom' && pollTime.value === '') pollTime.value = String(contest.time ?? 30);
  contestEdited();
});
pollTime.addEventListener('input', contestEdited);
pollCounts.addEventListener('change', contestEdited);

function renderContest(poll) {
  pollPoints.value = poll.points ?? '';
  pollTimeMode.value = !Object.hasOwn(poll, 'time') ? 'default' : poll.time === null ? 'none' : 'custom';
  pollTime.value = poll.time ?? '';
  pollTime.hidden = pollTimeMode.value !== 'custom';
  pollCounts.checked = poll.contest !== false;
  for (const input of [pollPoints, pollTime]) {
    input.setCustomValidity('');
    input.removeAttribute('aria-invalid');
  }
  pollRangeHint.hidden = true;
}
const pollArmed = { key: null, until: 0 };
const pollFoot = el('div.row.e-poll-foot');
const pollChoiceBox = el('div.e-poll-choice', {},
  el('p.e-poll-label', { id: 'poll-options-label' }, t('pollOptionsLabel')),
  pollOptions,
  pollAddOption,
  pollCorrectHint,
  el('div.row.e-poll-kind', { role: 'radiogroup', 'aria-label': t('pollKind') },
    el('label.inline', { htmlFor: 'poll-kind-single' }, kindSingle, t('pollKindSingle')),
    el('label.inline', { htmlFor: 'poll-kind-multiple' }, kindMultiple, t('pollKindMultiple'))),
  pollCorrectAny);
const pollFields = el('div.e-poll-fields', { hidden: true },
  el('label', { htmlFor: 'poll-question' }, t('pollQuestion')), pollQuestion,
  el('div.e-poll-type', {}, el('label', { htmlFor: 'poll-type' }, t('pollTypeLabel')), pollType),
  pollChoiceBox,
  pollFreeBox,
  pollContestBox,
  pollContestOpinion,
  pollIncomplete,
  pollFoot);
const pollBox = el('section.e-poll', { id: 'poll-editor' },
  pollTitle, el('p.hint.e-poll-hint', {}, t('pollEditorHint')), pollFixedHint, pollAdd, pollFields);
const statusBtn = el('button.e-status', { id: 'save-status', type: 'button', disabled: true, onclick: () => saveAll() }, t('saved'));

app.append(
  el('header.admin-header', {},
    el('h1', {}, deck.title),
    el('div.row', {}, statusBtn, el('a.button', { href: '/admin' }, t('admin')))),
  el('div.e-layout', {},
    el('div.e-left', {},
      frameBox,
      el('div.row.e-nav', {},
        el('button', { id: 'prev', onclick: () => goTo(index - 1) }, '◀'),
        counter,
        el('button', { id: 'next', onclick: () => goTo(index + 1) }, '▶')),
      stepList),
    el('div.e-right', {},
      slideLabel, slideArea,
      stepLabel, stepArea,
      pollBox,
      el('h3.e-preview-title', {}, t('preview')), preview)),
);

const frame = createDeckFrame(frameBox, deck.deckUrl, { mode: 'live', virtual: parseLayout(deck.layout) });

// ---- navigation ------------------------------------------------------------

function current() {
  return frame.steps[index];
}

function goTo(i) {
  if (!frame.steps.length) return;
  index = Math.max(0, Math.min(frame.steps.length - 1, i));
  frame.go(index);
  render();
}

function buildStepList() {
  stepList.replaceChildren();
  let group = null;
  frame.steps.forEach((s, i) => {
    if (!group || group.dataset.slide !== s.slide) {
      const mark = icon('poll', 'icon e-poll-mark');
      mark.setAttribute('aria-label', t('poll'));
      group = el('div.e-group', { dataset: { slide: s.slide } }, el('span.e-slide-id', {}, s.slide), mark);
      stepList.append(group);
    }
    group.append(el('button.e-step', { type: 'button', dataset: { index: String(i) }, onclick: () => goTo(i) }, String(s.step)));
  });
}

function render() {
  const s = current();
  if (!s) return;
  counter.textContent = `${index + 1} / ${frame.steps.length}`;
  for (const b of stepList.querySelectorAll('.e-step')) b.classList.toggle('active', Number(b.dataset.index) === index);
  for (const g of stepList.querySelectorAll('.e-group')) g.classList.toggle('active', g.dataset.slide === s.slide);
  const slide = notes[s.slide] ?? {};
  slideLabel.textContent = t('slideNotes', { id: s.slide });
  stepLabel.textContent = t('stepNoteLabel', { k: s.step });
  slideArea.value = slide.notes ?? '';
  stepArea.value = slide.steps?.[String(s.step)] ?? '';
  renderPreview();
  if (pollFor !== s.slide) renderPoll();
}

// ---- the slide's poll (0006) ------------------------------------------------

let pollFor = null; // the slide the form shows, so moving between its steps keeps the focus

function markPolls() {
  for (const g of stepList.querySelectorAll('.e-group')) g.classList.toggle('has-poll', hasPoll(g.dataset.slide));
}

function renderPoll() {
  const s = current();
  if (!s) return;
  pollFor = s.slide;
  const poll = notes[s.slide]?.poll ?? null;
  pollTitle.textContent = t('pollEditorTitle', { id: s.slide });
  pollFixedHint.hidden = !pollFixed.has(s.slide);
  pollAdd.hidden = Boolean(poll);
  pollFields.hidden = !poll;
  if (!poll) return;
  pollQuestion.value = poll.question;
  pollType.value = poll.type ?? 'choice';
  const free = isFree(poll);
  pollChoiceBox.hidden = free;
  pollFreeBox.hidden = !free;
  if (free) {
    renderFree(poll);
  } else {
    kindSingle.checked = !poll.multiple;
    kindMultiple.checked = poll.multiple;
    buildOptions();
  }
  renderContest(poll);
  pollFoot.replaceChildren(el('span.grow'),
    confirmButton(t('pollRemove'), t('pollConfirmRemove'), `remove:${s.slide}`, () => removePoll(), pollArmed));
  pollHints();
}

function pollHints() {
  const poll = notes[pollFor]?.poll;
  if (!poll) return;
  const launchable = pollOf({ poll });
  pollIncomplete.hidden = Boolean(launchable);
  if (isFree(poll)) {
    pollIncomplete.textContent = t('pollIncompleteFree');
    // An answer that the server takes makes it a question with a solution.
    const graded = launchable ? launchable.answer !== undefined : poll.answer !== undefined && poll.answer !== '';
    pollContestBox.hidden = !graded;
    pollContestOpinion.hidden = graded || !contest.on;
    pollContestOpinion.textContent = t('pollContestOpen');
    pollWrongCost.hidden = true;
    pollAcceptAdd.disabled = (poll.accept?.length ?? 0) >= ACCEPT_MAX;
    return;
  }
  pollIncomplete.textContent = t('pollIncomplete');
  pollContestOpinion.textContent = t('pollContestOpinion');
  pollAddOption.disabled = poll.options.length >= POLL_LIMITS.options;
  pollCorrectAny.hidden = poll.multiple || poll.correct.length < 2;
  // The contest fields belong to polls with right answers.
  const graded = poll.correct.length > 0;
  pollContestBox.hidden = !graded;
  pollContestOpinion.hidden = graded || !contest.on;
  const wrong = poll.options.length - poll.correct.length;
  pollWrongCost.hidden = !poll.multiple || !graded || wrong < 1;
  pollWrongCost.textContent = t('pollWrongCost', { w: wrong });
}

function buildOptions(focus = null) {
  const poll = notes[pollFor].poll;
  pollOptions.replaceChildren(...poll.options.map((text, i) => {
    const input = el('input', {
      type: 'text', value: text, maxLength: POLL_LIMITS.option, autocomplete: 'off',
      'aria-label': t('pollOptionN', { letter: letter(i) }), dataset: { index: String(i) },
    });
    input.addEventListener('input', () => {
      poll.options[i] = input.value;
      pollEdited();
    });
    // Enter goes on to the next answer, adding one at the end.
    input.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      if (i === poll.options.length - 1) addOption();
      else pollOptions.querySelectorAll('input[type=text]')[i + 1]?.focus();
    });
    // Right or not (0007).
    const right = el('input', {
      type: 'checkbox', checked: poll.correct.includes(i), 'aria-label': t('pollCorrectN', { letter: letter(i) }),
      dataset: { correct: String(i) },
    });
    right.addEventListener('change', () => {
      poll.correct = poll.correct.filter((k) => k !== i);
      if (right.checked) poll.correct.push(i);
      poll.correct.sort((a, b) => a - b);
      right.closest('li').classList.toggle('e-poll-right', right.checked);
      pollEdited();
    });
    const remove = el('button.small.icon-btn.e-poll-remove-option', {
      type: 'button', title: t('pollRemoveOption', { letter: letter(i) }), 'aria-label': t('pollRemoveOption', { letter: letter(i) }),
      onclick: () => {
        poll.options.splice(i, 1);
        // The right answers after it move up with their answers.
        poll.correct = poll.correct.filter((k) => k !== i).map((k) => (k > i ? k - 1 : k));
        buildOptions(Math.min(i, poll.options.length - 1));
        pollEdited();
      },
    }, '×');
    return el(`li.e-poll-option${poll.correct.includes(i) ? '.e-poll-right' : ''}`, {}, el('span.poll-letter', {}, letter(i)), input,
      el('label.e-poll-correct', { title: t('pollCorrectN', { letter: letter(i) }) }, right, el('span', {}, t('pollRight'))), remove);
  }));
  if (focus !== null) (pollOptions.querySelectorAll('input[type=text]')[focus] ?? pollAddOption).focus();
}

function pollEdited() {
  const id = pollFor;
  if (!id) return;
  notes[id] = { ...(notes[id] ?? {}) };
  pollTouched.add(id);
  dirty.add(id);
  pollHints();
  markPolls();
  setStatus('saving', 'pending');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveAll, 800);
}

function addPoll() {
  const id = current()?.slide;
  if (!id) return;
  notes[id] = { ...(notes[id] ?? {}), poll: { question: '', options: ['', ''], multiple: false, correct: [] } };
  pollFor = null;
  renderPoll();
  pollQuestion.focus();
}

function addOption() {
  const poll = notes[pollFor]?.poll;
  if (!poll || poll.options.length >= POLL_LIMITS.options) return;
  poll.options.push('');
  buildOptions(poll.options.length - 1);
  pollEdited();
}

function removePoll() {
  const id = pollFor;
  const slide = { ...(notes[id] ?? {}) };
  delete slide.poll;
  notes[id] = slide;
  pollEdited();
  pollFor = null;
  renderPoll();
  pollAdd.focus();
}

pollQuestion.addEventListener('input', () => {
  notes[pollFor].poll.question = pollQuestion.value;
  pollEdited();
});
pollQuestion.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  if (isFree(notes[pollFor].poll)) pollAnswer.focus();
  else pollOptions.querySelector('input[type=text]')?.focus();
});

// ---- number and text answers (0012) -------------------------------------------

// A number as the answer box shows it, read back the same by parseNumber.
const editableNumber = (v) => v.toLocaleString(lang, { useGrouping: false, maximumFractionDigits: 20 });

function renderFree(poll) {
  const number = poll.type === 'number';
  pollAnswer.inputMode = number ? 'decimal' : 'text';
  pollAnswer.value = number ? (poll.answer === undefined ? '' : editableNumber(poll.answer)) : poll.answer ?? '';
  pollToleranceBox.hidden = !number;
  pollAcceptBox.hidden = number;
  const tol = poll.tolerance;
  pollTolerance.value = typeof tol === 'number' ? String(tol)
    : typeof tol === 'string' ? String(Number.parseFloat(tol.replace(',', '.'))) : '';
  pollToleranceUnit.value = typeof tol === 'number' ? 'abs' : 'percent';
  for (const input of [pollAnswer, pollTolerance]) {
    input.setCustomValidity('');
    input.removeAttribute('aria-invalid');
  }
  pollAnswerHint.hidden = true;
  if (!number) buildAccept();
}

// A number or a margin that cannot be read is marked and not saved.
function markFree(input, ok, hint) {
  input.setAttribute('aria-invalid', String(!ok));
  input.setCustomValidity(ok ? '' : hint);
  const message = pollAnswer.validationMessage || pollTolerance.validationMessage;
  pollAnswerHint.hidden = !message;
  pollAnswerHint.textContent = message;
}

pollType.addEventListener('change', () => {
  const old = notes[pollFor].poll;
  const base = { question: old.question };
  const contestPart = contestFields(old);
  const next = pollType.value;
  notes[pollFor].poll = next === 'choice' ? { ...base, options: ['', ''], multiple: false, correct: [], ...contestPart }
    : next === 'number' ? { ...base, type: 'number', ...contestPart }
      : { ...base, type: 'text', answer: '', accept: [], ...contestPart };
  pollFor = null;
  renderPoll();
  pollEdited();
});

pollAnswer.addEventListener('input', () => {
  const poll = notes[pollFor].poll;
  if (poll.type === 'text') {
    // An answer with no letter or digit is marked and not saved, as the server refuses it.
    const ok = !hasNoKey(pollAnswer.value);
    markFree(pollAnswer, ok, t('pollAnswerNoLetters'));
    if (ok) poll.answer = pollAnswer.value;
  } else if (pollAnswer.value.trim() === '') {
    markFree(pollAnswer, true, '');
    delete poll.answer;
  } else {
    const n = parseNumber(pollAnswer.value);
    markFree(pollAnswer, n !== null, t('pollAnswerRange'));
    if (n !== null) poll.answer = n;
  }
  pollEdited();
});

function toleranceEdited() {
  const poll = notes[pollFor].poll;
  const raw = pollTolerance.value;
  const percent = pollToleranceUnit.value === 'percent';
  if (raw === '') {
    // An empty box: a valueless number ("abc") is empty too, and marked.
    const bad = pollTolerance.validity.badInput;
    markFree(pollTolerance, !bad, t('pollToleranceRange'));
    if (!bad) delete poll.tolerance;
  } else {
    const n = Number(raw);
    const ok = Number.isFinite(n) && n >= 0 && n <= (percent ? 100 : 1e15);
    markFree(pollTolerance, ok, t('pollToleranceRange'));
    if (ok) poll.tolerance = percent ? `${n}%` : n;
  }
  pollEdited();
}
pollTolerance.addEventListener('input', toleranceEdited);
pollToleranceUnit.addEventListener('change', toleranceEdited);

function buildAccept(focus = null) {
  const poll = notes[pollFor].poll;
  pollAccept.replaceChildren(...poll.accept.map((text, i) => {
    const label = t('pollAcceptN', { n: i + 1 });
    const input = el('input', { type: 'text', value: text, maxLength: ANSWER_MAX, autocomplete: 'off', 'aria-label': label });
    input.addEventListener('input', () => {
      poll.accept[i] = input.value;
      pollEdited();
    });
    // Enter goes on to the next one, adding one at the end.
    input.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      if (i === poll.accept.length - 1) addAccept();
      else pollAccept.querySelectorAll('input')[i + 1]?.focus();
    });
    const remove = el('button.small.icon-btn.e-poll-remove-option', {
      type: 'button', title: t('pollAcceptRemove', { n: i + 1 }), 'aria-label': t('pollAcceptRemove', { n: i + 1 }),
      onclick: () => {
        poll.accept.splice(i, 1);
        buildAccept(Math.min(i, poll.accept.length - 1));
        pollEdited();
      },
    }, '×');
    return el('li.e-poll-option', {}, input, remove);
  }));
  if (focus !== null) (pollAccept.querySelectorAll('input')[focus] ?? pollAcceptAdd).focus();
}

function addAccept() {
  const poll = notes[pollFor]?.poll;
  if (!poll || poll.type !== 'text' || poll.accept.length >= ACCEPT_MAX) return;
  poll.accept.push('');
  buildAccept(poll.accept.length - 1);
  pollEdited();
}
for (const radio of [kindSingle, kindMultiple]) {
  radio.addEventListener('change', () => {
    notes[pollFor].poll.multiple = kindMultiple.checked;
    pollEdited();
  });
}

function renderPreview() {
  const html = renderMarkdown(slideArea.value)
    + (stepArea.value ? `<hr>${renderMarkdown(stepArea.value)}` : '');
  preview.innerHTML = html;
}

// `?slide=<id>&step=<k>` (the presenter's "Edit notes") opens at that step,
// or at the slide's first step; by slide id, so it survives reordered slides.
function startIndex() {
  const q = new URLSearchParams(location.search);
  const id = q.get('slide');
  if (!id) return 0;
  const k = q.get('step');
  const exact = frame.steps.findIndex((s) => s.slide === id && String(s.step ?? '') === k);
  return exact >= 0 ? exact : Math.max(0, frame.steps.findIndex((s) => s.slide === id));
}

frame.onReady(() => {
  buildStepList();
  markPolls();
  goTo(startIndex());
});
frame.onInput((action) => {
  if (action === 'next') goTo(index + 1);
  else if (action === 'prev') goTo(index - 1);
  else if (action === 'first') goTo(0);
  else if (action === 'last') goTo(frame.steps.length - 1);
});
frame.onChanged((i, own) => {
  if (!own && i !== index) {
    index = i;
    render();
  }
});

window.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault();
    saveAll();
    return;
  }
  if (isOwnKey(e)) return;
  const action = keyActionFromEvent(e); // null inside the textareas
  if (!action || action === 'fullscreen') return; // F5 still reloads here
  e.preventDefault();
  if (action === 'next') goTo(index + 1);
  else if (action === 'prev') goTo(index - 1);
  else if (action === 'first') goTo(0);
  else if (action === 'last') goTo(frame.steps.length - 1);
});

// ---- editing and saving ----------------------------------------------------

function setStatus(key, kind) {
  statusBtn.textContent = t(key);
  statusBtn.dataset.state = kind;
  statusBtn.disabled = kind !== 'error';
}

function onEdit() {
  const s = current();
  if (!s) return;
  const slide = { ...(notes[s.slide] ?? {}) };
  slide.notes = slideArea.value;
  const steps = { ...(slide.steps ?? {}) };
  if (stepArea.value) steps[String(s.step)] = stepArea.value;
  else delete steps[String(s.step)];
  slide.steps = steps;
  notes[s.slide] = slide;
  dirty.add(s.slide);
  renderPreview();
  setStatus('saving', 'pending');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveAll, 800);
}
slideArea.addEventListener('input', onEdit);
stepArea.addEventListener('input', onEdit);

async function saveAll() {
  clearTimeout(saveTimer);
  if (saving) {
    saveTimer = setTimeout(saveAll, 200);
    return;
  }
  if (!dirty.size) {
    setStatus('saved', 'ok');
    return;
  }
  saving = true;
  setStatus('saving', 'pending');
  let failed = false;
  for (const slideId of [...dirty]) {
    dirty.delete(slideId);
    const slide = notes[slideId];
    const body = { notes: slide.notes ?? '', steps: slide.steps ?? {} };
    if (pollTouched.has(slideId)) body.poll = slide.poll ?? null;
    const res = await api(`/api/admin/decks/${encodeURIComponent(slug)}/slides/${encodeURIComponent(slideId)}`, {
      method: 'PUT', body,
    }).catch(() => ({ ok: false }));
    if (!res.ok) {
      dirty.add(slideId);
      failed = true;
    }
  }
  saving = false;
  if (failed) setStatus('saveError', 'error');
  else if (dirty.size) saveAll();
  else setStatus('saved', 'ok');
}

window.addEventListener('beforeunload', (e) => {
  if (dirty.size || saving) {
    e.preventDefault();
    e.returnValue = t('unsaved');
  }
});
