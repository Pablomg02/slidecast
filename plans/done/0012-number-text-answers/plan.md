---
id: "0012"
title: "Number and text answer polls"
type: plan
created: 2026-11-29
---

# 0012 — Number and text answer polls

## Justification

Today a slide's poll is always a list of 2–10 options (`src/polls.js`). A
teacher who wants the room to *type* an answer ("How many km is the Earth's
diameter?", "Which planet is the largest?") has to fake it with options,
which gives the answer away. Pablo wants two new kinds of poll whose audience
answers in a box: a **number** (right if it is within a tolerance written in
`deck.json`, absolute or a percentage) and a **text** (right if it matches the
answer or one of a list of other accepted answers, ignoring case, spaces,
accents and punctuation). They must work everywhere options polls work:
presenter view, phones, projector, notes editor, `deck.json`, contest mode.

### Goals

- `deck.json` polls take `"type": "number"` or `"type": "text"`, with an
  optional `answer`, `tolerance` (number polls: `12` absolute or `"5%"`) and
  `accept` (text polls: other accepted answers). Without `answer` they are
  open questions, like opinion polls.
- Participants type their answer in a box, send it, and may change it while
  answers are open.
- The presenter sees every answer, grouped and counted, with the right ones
  marked; the projector and the phones only ever see the right answer, the
  number of answers and how many got it right (never the audience's text).
- In contest mode a number or text question scores like a one-answer
  question: right → full points with the usual slowness penalty, wrong → 0.
- The notes editor writes and edits the new kinds.
- Docs (deck format, AI instructions, README, CHANGELOG) describe them.

### Non-goals

- Partial points for being close to a number (D9: right or wrong only).
- Word clouds or showing the audience's answers on the projector or phones
  (D6).
- Several answers per participant in one number/text poll.
- Moderating or hiding individual answers in the presenter view.
- Thousands separators in typed numbers (D13).
- The credits/betting idea in `CLAUDE.md` (not planned).
- The website (`site/`) and its demo video.

## Plan

### Context

- **Server polls:** `src/polls.js` — `cleanPoll(raw, {strict})` cleans a poll
  from `deck.json` or the editor; `pollOf(entry)` returns a launchable poll
  or null; `createPolls({now, contest})` holds the room's *runs* (one per
  slide): `define`, `rekey`, `vote`, `forget`, `scores`, `forPresenters`,
  `forDisplays`, `forParticipant`, `liveCounts`. A ballot today is a sorted
  array of option indices in `run.ballots` (voter → ballot), counts are kept
  in `run.counts`. Right answers are `run.correct` (indices); many helpers
  test `run.correct.length` to mean "has a key" (`graded`, `grades`,
  `solved`, `rekey`).
- **Contest:** `src/contest.js` — `correctness(choice, correct, multiple,
  options)` → 0..1, `pointsFor({choice, at}, {correct, multiple, options,
  points, T}, {speed})`, `cleanPollContest`. `CLAUDE.md` names `pointsFor` as
  the single scoring function: keep it so.
- **Live hub:** `src/live.js` — the `vote` message (around line 820) calls
  `vote(s, p, client, msg, at)` (line 600), which calls
  `s.polls.vote(p.id, msg.id, msg.choice, at)`. Poll commands
  (`runPollCommand`, line 560) take the text from `deck.json` with `pollOf`.
- **Saving:** `src/decks.js` `updateSlide` (line ~296) merges the cleaned poll
  over the old one and deletes keys left out (`correct`, contest fields).
- **Who sees deck.json:** only presenters (`src/routes/api.js` line 86,
  `out.notes`); `deck.json` is never served with the deck files
  (`src/deckfiles.js` line 48). So a poll's answer reaches the audience only
  through `src/polls.js` views.
- **Client:** `public/poll.js` (shared rules: `pollOf`, `samePoll`,
  `createResults` bars, `gradesText`), `public/viewer-poll.js` (participant
  form and projector panel), `public/presenter-poll.js` (cards and strip),
  `public/editor.js` (poll form, `editablePoll`, `contestFields`,
  `pollHints`, save body), `public/i18n.js` (en + es strings, every key in
  both; checked by `test/i18n.test.js`), `public/style.css` (`.poll-*`,
  `.p-poll-*`, `.e-poll-*`).
- **Docs:** `docs/deck-format.md` (deck.json section, poll paragraph, contest
  section, AI instructions block), `README.md` "### Polls", `CHANGELOG.md`
  "## [Unreleased]".
- **Tests:** unit/integration with `node:test` in `test/*.test.js`
  (`test/polls.test.js` has helpers `setup`, `isPolls`, `isPoll`, `runOf`
  and the `wsClient` pattern; `test/contest.test.js`,
  `test/contest-live.test.js`); e2e with Playwright in `test/e2e/*.spec.js`
  (`test/e2e/poll.spec.js` shows how to open a presenter and participants on
  the demo deck's `roles` slide, step 5 of 7, and how to rewrite a slide's
  poll with `PUT /api/admin/decks/demo/slides/<id>`).
- **Commands:**
  - `npm test` — all unit/integration tests.
  - `npm run check` — syntax check of `bin/`, `src/`, `public/`.
  - e2e locally: `PW_DISABLE_TS_ESM=1 npx playwright test` (plain
    `npm run test:e2e` fails on this machine; CI is fine). One file:
    `PW_DISABLE_TS_ESM=1 npx playwright test test/e2e/answer.spec.js`.

### Approach

A poll gets a `type`: `choice` (today's polls; never written to `deck.json`,
absence means choice) or `number` / `text` (*free* polls). A free poll has no
`options`, `multiple` or `correct`; instead an optional `solution`
(`answer`, plus `tolerance` or `accept`). Every place that asked "has right
answers?" with `correct.length` asks a new `hasKey(run)` instead, so the
whole existing flow — launch, close, reveal, reopen, countdown, contest
scoring, ranking, CSV — works unchanged for free polls.

A free ballot is `{value, key}`: `value` what the participant sent, cleaned
(a number, or text through `cleanLine`), `key` what is compared (the number,
or `textKey(text)`). Grading is computed when a view is built, never stored,
so changing the answer in the editor regrades at once (same as `correct`
today). The grouped list of answers for presenters is also computed per view
(O(answers), fine at a few hundred participants and the 300 ms send rate).

Text normalisation is one pure function, `textKey`, written twice with
identical code: `src/answers.js` (authority) and `public/answer-rules.js`
(only to disable Send on an answer that would be empty). A unit test imports
both and checks they agree. `public/answer-rules.js` imports nothing, so
Node can load it.

Scoring stays in `pointsFor`: it gains an optional `c` in its first argument
that, when given, is used instead of `correctness(...)`. Free polls pass
`c = 1` or `0`.

Discarded: reusing `correct` for the free answer (a number or string where
an index array is expected breaks every existing check); storing per-group
counts incrementally (more bookkeeping on change/forget for no measurable
gain); sending the raw typed string to the server and parsing there (the
phone already must show what it understood, D13).

### Decisions

| # | Decision | Rationale | Source |
| --- | --- | --- | --- |
| D1 | `deck.json` shape: `"type": "number" \| "text"`; `"answer"`; number polls `"tolerance"`; text polls `"accept": [...]`. `type` absent or `"choice"` = options poll; the cleaned choice poll never has `type`. Free polls drop `options`, `multiple`, `correct`. | Keeps every existing deck byte-identical; one obvious field per concept. | user (fields), plan (names) |
| D2 | Tolerance in both forms: a JSON number ≥ 0 is absolute; a string `"N%"` (N from 0 to 100, decimals allowed, `,` or `.`) is a percentage of the answer. Cleaned to a number, or to `"N%"` with a dot. `0`, `"0%"`, `null` or absent = exact. Only kept on number polls with an answer. | Both forms are cheap; the string form reads naturally. | user |
| D3 | A number is right when `abs(v − a) ≤ tol + 1e-9 · max(1, abs(a))`, `tol` being the absolute value, or `abs(a) · N / 100`. With `a = 0` a percentage means exact. | The epsilon absorbs float noise (`0.1 + 0.2`). | plan |
| D4 | Text comparison key `textKey(s)`: NFC, lower-case (`toLocaleLowerCase('und')`), every character except `ñ` decomposed (NFD) with combining marks (`\p{M}`) removed, then everything that is not `\p{L}` or `\p{N}` removed. So case, spaces, accents and punctuation are ignored; `ñ` ≠ `n`. | Pablo chose ignoring accents and punctuation too, keeping ñ. | user |
| D5 | Free polls may have no `answer`: open questions, collected and shown to the presenter, no verdict, never counting in a contest. | Mirrors opinion polls. | user |
| D6 | Projector and phones never see the audience's answers: only the right answer (once answers close and results are shown, as with `correct` today), the number of answers, and `Correct: x · Incorrect: y`. The presenter sees all answers grouped. An open question therefore shows only the count on the projector. | Pablo chose it (no trolling on the big screen). | user |
| D7 | On screens the right answer is shown as the main `answer` only (number: `12 742 ± 5 %` / `± 100`); the `accept` list is shown to presenters only. | The list is leniency, not the solution. | plan |
| D8 | One answer per participant; it can be changed while answers are open (same as today). | Consistency. | plan |
| D9 | Contest: a free question scores `c = 1` if right, else `0`, through `pointsFor` with the usual slowness penalty; never "partial". | Pablo chose right-or-wrong. | user |
| D10 | Limits: typed text and `answer`/`accept` entries 150 characters after `cleanLine` (raw ≤ 1000); `accept` at most 20 entries (raw array ≤ 50); numbers finite with `abs ≤ 1e15`; absolute tolerance ≤ 1e15. | Same scale as option limits. | plan |
| D11 | Invalid `type`, `answer`, `tolerance` or `accept` is an error in both strict and lenient `cleanPoll` (the poll cannot be launched; the editor shows its "fixed" warning), like an invalid `correct` today. Fields that do not belong to the type are silently dropped. A text `answer` or `accept` entry that cleans to empty counts as absent; one that is non-empty but has an empty `textKey` (e.g. `"?!"`) is an error / is dropped respectively. | Same policy as existing core fields. | plan |
| D12 | Presenter answer list: groups by `key`, sorted by count (desc) then by first arrival; label = the cleaned text (or the number) of the earliest ballot in the group; at most 100 groups sent, the rest summed in `others`. Number polls also get `median` (mean of the two middle values when even). | Readable and bounded message size. | plan |
| D13 | The phone's number box is `<input type="text" inputmode="decimal">`. `parseNumber`: remove all whitespace; accept `^[+-]?(\d+([.,]\d*)?|[.,]\d+)([eE][+-]?\d+)?$`, `,` read as the decimal point; anything else (including both `.` and `,`) is invalid. Below the box, "Read as: <number in the UI locale>" so `12.742` is visibly twelve point seven. Hint: no thousands separators. | Avoids the silent `12.742` trap for Spanish users. | plan |
| D14 | Vote message: `{t: 'vote', id, choice}` for choice polls (unchanged) and `{t: 'vote', id, answer}` for free polls (`answer` a JSON number or a string). `live.js` passes `Object.hasOwn(msg, 'answer') ? msg.answer : msg.choice` as the third argument of `polls.vote`, whose signature stays `vote(voter, id, input, at)`. A type mismatch is `bad-message`. | Existing tests and clients untouched. | plan |
| D15 | A text ballot whose `textKey` is empty, a non-finite number or one beyond 1e15 is `bad-message`. `-0` is stored as `0`. | Server is the authority. | plan |
| D16 | "Edited since launched" (`sameText` / `samePoll`) compares `question`, `type`, `options`, `multiple`. A changed `answer`/`tolerance`/`accept` is a rekey: applied even to an answered run (like `correct`). Changing the type is a new text. | Same rule as right answers in 0007. | plan |
| D17 | Editor: a "Type of answer" select (Options / Number / Text) above the options. Switching type keeps the question and contest fields and drops the other type's fields (no memory). Number: "Right answer" text box (same `parseNumber`), "Margin" number box + unit select (`%` / "absolute"). Text: "Right answer" box and an "Other accepted answers" list with add/remove, plus a hint saying what is ignored. Empty answer = open question; the contest box shows only with an answer. | Same patterns as the options list and contest fields. | plan |
| D18 | Participants: a free poll's `mine` is the ballot's `value` (number or string), or null; choice polls keep the array. `liveCounts` sends `counts: []` for free polls. | Minimal protocol change. | plan |

### Message shapes (fixed interfaces)

Every run view gains `type: 'choice' | 'number' | 'text'`. For free polls
`options: []`, `multiple: false`, `correct: []`, `counts: []` (or `null`
where choice polls send `null`).

- **Presenters** (`forPresenters`, each run): plus `solution` — `null` or
  `{answer, tolerance?, accept?}` exactly as cleaned (D2) — always;
  `answers: [{label, count, right}]` (`right` is `null` without a solution),
  `others` (count of answers outside the 100 groups), `median` (number polls,
  `null` without answers; absent for text). `grades` as today
  (`{right, partial: 0, wrong}` or `null`).
- **Displays** (`forDisplays`): plus `type`, `solution` (only when
  `solved(run)`, else `null`). `counts` always `null` for free polls.
  No `answers`, no `median`.
- **Participant** (`forParticipant`): `poll.type`; `results` (when revealed)
  `{counts: [] , voters}` plus, when solved, `{correct: [], grades, grade,
  solution}`; `mine` per D18. `grade` is `'right' | 'wrong' | null`.
- **Vote**: per D14.

### Tasks

#### T1 — Answer rules: normalisation, parsing, matching

- **Objective:** pure functions for free answers, on the server and in a
  dependency-free client module, proven to agree.
- **Files:** create `src/answers.js`, `public/answer-rules.js`,
  `test/answers.test.js`.
- **Depends on:** —
- **Details:**
  - `src/answers.js` exports `ANSWER_TYPES = ['number', 'text']`,
    `ANSWER_LIMITS = { text: 150, accept: 20, number: 1e15 }`,
    `textKey(s)` (D4), `cleanTolerance(v)` → `{value}` (cleaned per D2,
    `value` `null` for exact) or `{error}`, `toleranceOf(cleaned, answer)` →
    absolute tolerance as a number, `isRight(type, solution, key)` → boolean
    (`solution` null → false; number per D3; text: `key` equals
    `textKey(answer)` or the key of any `accept` entry), `cleanBallot(type,
    input)` → `{value, key}` or `null` (D15; text through `cleanLine` from
    `src/rooms.js` with max 150).
  - `public/answer-rules.js` exports `textKey` (same code, comment saying it
    mirrors `src/answers.js`) and `parseNumber(str)` → number or `null`
    (D13, rejects `abs > 1e15`).
- **Acceptance criteria:**
  - [ ] `node --test test/answers.test.js` passes, with cases at least for:
    `textKey('  Júpiter ') === textKey('jupiter')`,
    `textKey("O'Neill") === 'oneill'`, `textKey('e-mail') === 'email'`,
    `textKey('año') !== textKey('ano')`, `textKey('?!') === ''`; both
    modules give the same key for a list of ≥ 10 strings (accents, ñ, ç,
    emoji, Greek, digits, tabs).
  - [ ] Tolerance: `5` → abs 5; `"5%"` and `"5,0 %"` → `"5%"`; `"150%"`,
    `-1`, `"abc"`, `Infinity` → error; `0`/`"0%"`/`null` → exact.
  - [ ] `isRight('number', {answer: 100, tolerance: '5%'}, 105) === true`,
    `105.01` false; `{answer: 0.3}` with `0.1 + 0.2` true;
    `{answer: 0, tolerance: '10%'}` with `0.001` false.
  - [ ] `parseNumber`: `'3,14'` → 3.14, `' -2.5e3 '` → -2500, `'.5'` →
    0.5, `'1.234,5'`, `'1e400'`, `''`, `'abc'` → null.

#### T2 — Clean and save free polls

- **Objective:** `deck.json` and the admin API accept, clean and store number
  and text polls; choice polls are unchanged byte for byte.
- **Files:** `src/polls.js` (`cleanPoll`, `pollOf`), `src/decks.js`
  (`updateSlide`), `test/polls.test.js`, `test/decks.test.js` (or
  `test/routes.test.js` where `PUT …/slides/:id` is already tested — use the
  file that already tests `updateSlide`'s poll merge).
- **Depends on:** T1
- **Details:** `cleanPoll` per D1, D2, D10, D11. Error codes (strict and
  lenient): `'invalid poll type'`, `'invalid poll answer'`,
  `'invalid poll tolerance'`, `'invalid poll accepted answers'`,
  `'too many accepted answers'`. Cleaned free poll:
  `{question, type, answer?, tolerance?, accept?, ...contest fields}`; a free
  poll with nothing but an empty question is `{poll: null}`. `pollOf`
  launches a free poll with a non-empty question. `updateSlide`: for a free
  poll delete `options`, `multiple`, `correct`, and `answer`/`tolerance`/
  `accept` when not in the cleaned poll; for a choice poll delete `type`,
  `answer`, `tolerance`, `accept`.
- **Acceptance criteria:**
  - [ ] `npm test` passes; new tests show: a text poll with `accept`
    `[' Jove ', '', '??']` cleans to `accept: ['Jove']`; `tolerance` on a
    text poll and `options` on a number poll are dropped; each error code
    above is returned for its bad input; every existing `cleanPoll` test
    still passes unchanged.
  - [ ] A test does `PUT /api/admin/decks/<slug>/slides/<id>` with a text
    poll over a slide whose poll had `options`/`correct` and a custom field
    `x`, and the saved `deck.json` has `type`, `answer`, `accept`, `x`, and no
    `options`, `multiple`, `correct`; then back to a choice poll removes
    `type`/`answer`/`accept`.

#### T3 — Runs, votes, views and scoring for free polls

- **Objective:** a room runs free polls end to end on the server, with the
  message shapes above and contest scoring per D9.
- **Files:** `src/polls.js` (`createPolls`), `src/contest.js` (`pointsFor`),
  `src/live.js` (the `vote` call), `test/polls.test.js`,
  `test/contest.test.js`, `test/contest-live.test.js`.
- **Depends on:** T2
- **Details:**
  - `define`: `run.type`, `run.solution` (`{answer, tolerance?, accept?}` or
    `null`), empty `options`/`correct`/`counts` for free polls.
    `hasKey(run)` replaces every `run.correct.length` test (`graded`,
    `grades`, `solved`, `rekey`'s comparison, `publicRun`, `forDisplays`).
    `rekey` compares `JSON.stringify(solution)` for free polls (D16).
    `sameText` adds `type`.
  - `vote(voter, id, input, at)`: choice path unchanged; free path uses
    `cleanBallot` (null → `'bad-message'`), stores `{value, key}`, no
    `counts`. `forget` touches `counts` only for choice runs.
  - `gradeIn` for free: `null` without ballot, else `isRight(...) ? 'right'
    : 'wrong'`. `scoreIn` for free passes `{ c, at }` to `pointsFor`.
  - `pointsFor({ choice, at, c })`: when `c` is a number it is used instead
    of `correctness(...)`; update its comment.
  - Views per "Message shapes"; `answers`/`others`/`median` per D12, only in
    `forPresenters`. `liveCounts` per D18.
  - `live.js`: pass `Object.hasOwn(msg, 'answer') ? msg.answer : msg.choice`
    (D14).
- **Acceptance criteria:**
  - [ ] `npm test` passes, with new tests over WebSocket (pattern of
    `test/polls.test.js` `setup`) showing: a text poll with answer
    `Júpiter` and accept `['Jove']`: answers `'jupiter '`, `'JOVE'`,
    `'Marte'`, `'júpiter'` → presenter `answers` has the `jupiter` group with
    count 2 labelled `jupiter`, `right: true`, and grades `{right: 3,
    partial: 0, wrong: 1}`; before close+reveal the display message has
    `solution: null` and no `answers` key, and a participant message has no
    `solution`; after close with results the display gets `solution` and
    grades, and each participant `grade`.
  - [ ] A number poll `{answer: 100, tolerance: '5%'}`: answers 95, 106,
    100 → grades right 2, wrong 1, `median` 100; `answer: 'abc'` and
    `answer: [1]` → `bad-message`; a choice-shaped vote (`choice: [0]`) →
    `bad-message`.
  - [ ] Editing the answer in `deck.json` (via `PUT …/slides/:id`) while
    answered regrades the run without dropping ballots; changing the
    question resets it only if nobody answered (existing rule).
  - [ ] Contest: with contest on, a right text answer at 10 s of a 20 s
    countdown with speed 50 gives 750 points and a wrong one 0; an open free
    poll (no answer) has `contest: {counts: false}`; the ranking and
    `contest.csv` include the free question's column.
  - [ ] `test/contest.test.js` has a `pointsFor` test with `c: 1` and
    `c: 0`; all existing `pointsFor` tests pass unchanged.

#### T4 — Strings and shared client rules

- **Objective:** client-side poll rules know free polls; every new string
  exists in English and Spanish.
- **Files:** `public/poll.js`, `public/i18n.js`, `test/i18n.test.js` (no
  change expected; it must keep passing).
- **Depends on:** T1
- **Details:** `public/poll.js`: `pollOf` mirrors T2 for free polls
  (validation equivalent to `cleanPoll`, importing `textKey` from
  `./answer-rules.js`); `samePoll` compares `type`; new
  `solutionText(type, solution)` (number: value with
  `toLocaleString(lang, {maximumFractionDigits: 10})` plus ` ± 5 %` or
  ` ± <abs>` when there is a tolerance; text: `answer`); new
  `createAnswerList()` returning `{element, update({answers, others,
  voters}, {keyed})}`: an `ol.poll-results.poll-answers` of rows with the
  label, `count (pct %)`, bar, and the right mark when `right` (reuse the
  `.poll-result*`, `.poll-fill`, `.poll-right-mark` markup of
  `createResults`, without letters), plus a last row "Other answers: n"
  when `others > 0`. New i18n keys (en + es), at least: `pollNumber`
  ('Number answer' / 'Respuesta numérica'), `pollText` ('Text answer' /
  'Respuesta de texto'), `pollTypeLabel`, `pollTypeChoice`, `pollTypeNumber`,
  `pollTypeText`, `pollAnswerBox` (label of the box), `pollNumberHint` (no
  thousands separators), `pollReadAs` ('Read as: {n}'), `pollNotNumber`,
  `pollYourAnswerIs` ('Your answer: {a}'), `pollSolution` ('Right answer:
  {a}'), `pollOpenQuestion` ('Open question: no right answer'),
  `pollMedian` ('Median: {n}'), `pollOthers` ('Other answers: {n}'),
  `pollAccepted` ('Also accepted: {list}'), `pollAnswerLabel` ('Right answer'),
  `pollTolerance` ('Margin'), `pollToleranceAbs` ('absolute'),
  `pollToleranceRange`, `pollAcceptLabel` ('Other accepted answers'),
  `pollAcceptAdd`, `pollAcceptRemove` ('Remove {a}'), `pollTextRules`
  ('Capitals, spaces, accents and punctuation are ignored; ñ is not n.'),
  `pollFreeHint` (editor: leave the answer empty for an open question).
- **Acceptance criteria:**
  - [ ] `node --test test/i18n.test.js` passes (same keys and placeholders in
    en and es).
  - [ ] `npm run check` passes.

#### T5 — Participant and projector panel

- **Objective:** on phones a free poll is a box with Send/Change; on the
  projector it shows the question, the count and, once solved, the right
  answer and grades.
- **Files:** `public/viewer-poll.js`, `public/style.css`.
- **Depends on:** T3, T4
- **Details:** in `createViewerPoll` keep the choice path as is and add a
  free path chosen by `poll.type`: a form with `input#poll-free`
  (`type=text`, `maxlength=150`, `inputmode=decimal` and
  `autocomplete=off` for number; `enterkeyhint=send`), `p#poll-read-as` for
  number polls (D13), the existing `#poll-send` and `#poll-status`. Send
  posts `{t: 'vote', id, answer}` (number: `parseNumber` result; text: the
  typed string); disabled when empty, unparsable, `textKey` empty, or equal
  to `mine` (text compared after the same `cleanLine` as `public/poll.js`).
  Tap-to-send never applies. The draft is kept while typing even when poll
  messages arrive (the role `selection`/`dirty` play for choices). `kind`
  shows `pollNumber`/`pollText`. Results box for free polls: `#poll-closed-note`,
  `p#poll-mine-free` (`pollYourAnswerIs`), the verdict, `p#poll-solution`
  (`pollSolution` + `solutionText`), total, grades; no bars. Display:
  question, kind, `answers · on your device/closed`, and when
  `poll.solution` `#poll-solution` and grades. `scoreText` for free polls
  uses `scoreRightOne`/`scoreWrongOne` and the time part as today.
  `onMessage` accepts a number or string `mine`.
- **Acceptance criteria:**
  - [ ] Covered by T7's e2e tests (participant answers, changes, sees
    verdict; projector never shows audience text).
  - [ ] `npm run check` passes.

#### T6 — Presenter cards and editor

- **Objective:** presenters launch, follow and grade free polls; the notes
  editor writes them.
- **Files:** `public/presenter-poll.js`, `public/editor.js`,
  `public/style.css`.
- **Depends on:** T3, T4
- **Details:**
  - Presenter card (`createCard`): kind chip `pollNumber`/`pollText`; the
    "has key" chip when `solution`; not launched: the preview shows
    `pollSolution` + `solutionText` and `pollAccepted` when `accept`, or
    `pollOpenQuestion`; launched: `createAnswerList()` in place of the bars,
    `p.p-poll-median` with `pollMedian` for number polls with answers, a
    `.p-poll-solution` line, total and grades as today. `contestChip` uses
    `def.answer !== undefined` (free) / `correct.length` (choice) for "has
    key".
  - Editor: D17. `editablePoll` and the "same as on disk" check handle
    `type`, `answer`, `tolerance`, `accept` (so a valid free poll is not
    flagged as fixed and an invalid one is). Ids: `#poll-type`,
    `#poll-answer` (number and text share it), `#poll-tolerance`,
    `#poll-tolerance-unit` (`percent` / `abs`), `#poll-accept` (list),
    `#poll-accept-add`. The options list, `Correct` checkboxes and the
    single/multiple radios are hidden for free polls. Invalid number or
    margin: inline hint (as `markRange` does) and the field is not saved.
    The save body sends the poll as built (`type` only for free polls).
- **Acceptance criteria:**
  - [ ] Covered by T7's e2e tests (editor round trip; presenter sees grouped
    answers and median).
  - [ ] Opening the editor on the demo deck still shows its choice poll
    without the "fixed" warning (existing `test/e2e/editor.spec.js` passes).
  - [ ] `npm run check` passes.

#### T7 — End-to-end tests

- **Objective:** prove the whole feature in real browsers.
- **Files:** create `test/e2e/answer.spec.js` (own `startServer`, same
  `beforeEach` room reset and helpers as `test/e2e/poll.spec.js`; it rewrites
  the `roles` slide's poll with `PUT /api/admin/decks/demo/slides/roles`).
- **Depends on:** T5, T6
- **Acceptance criteria:**
  - [ ] Text poll (`answer: 'Júpiter'`, `accept: ['Jove']`): two
    participants type `jupiter` and `Marte`; the presenter card lists both
    groups with counts and marks `jupiter` right; the projector page (a
    viewer with presenter rights) never contains `Marte` (checked before and
    after showing results); after **Close and show results** participant 1
    sees `#poll-verdict` right and `#poll-solution` containing `Júpiter`,
    participant 2 wrong.
  - [ ] Number poll (`answer: 12742, tolerance: '5%'`): typing `12.742`
    shows `#poll-read-as` with 12.742 read as a decimal; `13000` is right
    after closing, `#poll-send` reads Change after sending and changing the
    text enables it again.
  - [ ] Open text question (no answer): the participant can answer, no
    verdict appears after closing, the presenter sees the answer.
  - [ ] Editor: choose **Number**, type the answer and a 5 % margin, wait for
    "saved"; the deck's `deck.json` on disk has `type: 'number'`, `answer`,
    `tolerance: '5%'` and no `options`; switching back to Options restores an
    options form and saves without `type`.
  - [ ] `PW_DISABLE_TS_ESM=1 npx playwright test test/e2e/answer.spec.js`
    passes, and the whole e2e suite passes.

#### T8 — Docs

- **Objective:** users and their AI assistants can write the new polls.
- **Files:** `docs/deck-format.md`, `README.md`, `CHANGELOG.md`.
- **Depends on:** T3
- **Details:** deck-format: a "Number and text answers" subsection after the
  poll paragraph with a JSON example of each, the field table (`type`,
  `answer`, `tolerance`, `accept`), the comparison rules (D3, D4), that
  screens show only the right answer and counts (D6), scoring (D9); a line in
  the AI instructions block. README "### Polls": one bullet. CHANGELOG
  "## [Unreleased]": an entry with the protocol change (`answer` in `vote`,
  `type`/`solution`/`answers`/`others`/`median` in poll messages; "Decisions
  in plan 0012").
- **Acceptance criteria:**
  - [ ] `node --test test/docs.test.js` passes (it checks the demo API block
    stays in sync).
  - [ ] `grep -n '"type": "number"' docs/deck-format.md` and
    `grep -n '"accept"' docs/deck-format.md` find the examples.

### Execution

Mode: single agent. The server core (T1–T3) fixes the message shapes the
three client files consume, and T5/T6 share `public/style.css` and the
strings of T4; splitting would buy little and risk drift.

### Verification

- `npm test` and `npm run check` pass.
- `PW_DISABLE_TS_ESM=1 npx playwright test` passes in full (existing poll,
  contest and editor specs prove choice polls did not regress).
- Manual: with `npm start`, the demo deck with a text poll on `roles`,
  answer from a phone-sized window, check the Spanish UI wording.

### Risks

| Risk | Impact | Mitigation |
| --- | --- | --- |
| A missed `correct.length` check treats a keyed free poll as an opinion poll (no grades, no contest). | Wrong results, silently. | T3 replaces all with `hasKey`; grep for `correct.length` / `correct?.length` in `src/polls.js`, `public/*.js` before closing T6; tests cover grades and contest. |
| The free answer leaks to participants before closing. | Spoils the quiz. | T3 tests assert no `solution` in participant/display messages while open or unrevealed. |
| Server and client `textKey` drift. | Send enabled for an answer the server rejects (shows "not sent"). | T1 test compares both modules. |
| Large rooms: grouping per send. | CPU at hundreds of answers every 300 ms. | O(n) map; accepted. |
| Editor rewrites hand-written free polls it does not understand. | Data loss. | T6 handles all fields before the "fixed" check; T7 round trip. |

### Open questions

None.

## Implementation

Baseline (2026-11-29): `npm test` 241/242 pass; `test/qr.test.js` fails
because the devDependency `jsqr` is not installed in `node_modules`
(pre-existing, unrelated). `npm run check` passes.

- [x] T1 — answer rules — `node --test test/answers.test.js` 7 pass (failed first: module missing); client/server `textKey` agree on 16 strings
- [x] T2 — clean and save free polls — `node --test test/polls.test.js` 32 pass (3 new, failed first); API round trip choice → text → open → number → choice keeps `x`
- [x] T3 — runs, votes, views, scoring — `npm test` 255/256 (only baseline qr); 4 new polls tests and 1 contest-live test failed first; text answers grouped `jupiter`×2/JOVE/Marte, display never gets `answers`/`Marte`; number 95/106/100 → right 2, median 100; regrade by PUT keeps run id; contest 750/0, open → `{counts:false}`, CSV column. `pointsFor` `c` test written after the change (passes)
- [x] T4 — strings and shared client rules — `node --test test/i18n.test.js` pass; `npm run check` ok; `cleanTolerance` mirrored in `public/answer-rules.js`, agreement test in `test/answers.test.js`
- [x] T5 — participant and projector panel — proved by T7 (`#poll-free`, `#poll-read-as`, `#poll-mine-free`, `#poll-solution`); screenshots checked (phone typing / result in Spanish)
- [x] T6 — presenter cards and editor — proved by T7; `test/e2e/editor.spec.js` passes (demo poll without the fixed warning); grep finds no `correct.length` has-key check left outside `hasKey`
- [x] T7 — e2e — `PW_DISABLE_TS_ESM=1 npx playwright test test/e2e/answer.spec.js` 4 passed; full suite 148 passed
- [x] T8 — docs — `node --test test/docs.test.js` 2 pass; examples found by both greps

Deviations:
- Baseline: `npm install` (from the existing lockfile, no file changed) installed the missing devDependency `jsqr`, needed by the whole e2e run (`share.spec.js`); `test/qr.test.js` passes since.
- T3: every run view gains `type`, so three exact-shape assertions of the existing test "the presenter shows a poll…" in `test/polls.test.js` got `type: 'choice'` added (additive protocol change, nothing relaxed).
- T3: the `solution` sent to displays and participants is `{answer, tolerance?}`, without `accept` (D7); presenters get it whole.
- T4: `public/answer-rules.js` also mirrors `cleanTolerance` (needed by the client `pollOf` and the editor); `pollOthers` has no placeholder (the count is already on its row).
- T5–T7: the UI tests were written after the UI code, so they were not seen failing first; the T1–T3 tests were.
- T8: `site/index.html` holds a copy of the AI prompt that `test/docs.test.js` keeps identical to the docs, so its poll lines were synced (only that block; the rest of the website untouched).

## Results

Delivered against the goals (2026-11-29):

- `deck.json` polls take `"type": "number" | "text"` with optional `answer`, `tolerance` (`12` or `"5%"`) and `accept`; without `answer` they are open questions — `src/polls.js` `cleanPoll`/`pollOf`, `src/answers.js`, `src/decks.js`; tests in `test/polls.test.js` and `test/answers.test.js`.
- Participants type in a box, see how a number is read, send and change their answer — `public/viewer-poll.js`; `test/e2e/answer.spec.js`.
- Presenters see answers grouped and counted, right ones marked, median for numbers; projector and phones only the right answer, the count and the grades — `forPresenters`/`forDisplays`/`forParticipant`; WebSocket tests assert the projector never receives typed text, e2e asserts it never shows it.
- Contest: right → points with the slowness penalty, wrong → 0, open questions never count; ranking and CSV include the question — `pointsFor({c})`; `test/contest*.test.js`.
- The notes editor writes the three types (type select, answer, margin with unit, accepted answers) — `public/editor.js`; e2e round trip on disk.
- Docs: `docs/deck-format.md` (section, field table, AI prompt), `README.md`, `CHANGELOG.md`.

Evidence: `npm test` 259/259; `npm run check` ok; `PW_DISABLE_TS_ESM=1 npx playwright test` 149/149 (after the review fixes).

Review (2026-11-29, generalist): 7 findings, all confirmed and fixed — see
review-2026-11-29.md. The main one: text grading now builds its test once
per solution (`rightAnswer` in `src/answers.js`), 7.2 s → 10 ms for 300
participants with 20 accepted answers.
Not delivered: nothing from the goals; the non-goals stay out.

## Closure

Closed 2026-11-29: done. Every goal delivered, the review's findings fixed.
Follow-ups: none.
