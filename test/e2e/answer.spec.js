import { test, expect } from '@playwright/test';
import { startServer } from './server.js';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

// Number and text answers (0012), on the demo deck's "roles" slide (step 5
// of 7), whose poll each test rewrites and puts back.
let srv;
let adminCookie;
let demo; // the roles slide as the demo deck has it
test.beforeAll(async () => {
  // Both passwords set, so a loopback browser without a session is a plain
  // participant (not local direct with presenter rights).
  srv = await startServer({ passwords: { presenter: 'presenter-pass1', admin: 'admin-password1' } });
  adminCookie = await srv.login('admin', 'admin-password1');
  demo = JSON.parse(await readFile(join(srv.dataDir, 'demo', 'deck.json'), 'utf8')).slides.roles;
});
test.afterAll(async () => srv?.close());

const headers = () => ({ host: 'localhost', origin: 'http://localhost', cookie: `sc_session=${adminCookie}` });
const patchRoom = (payload) => srv.app.inject({ method: 'PATCH', url: '/api/admin/rooms/demo', headers: headers(), payload });
const putPoll = (poll) => srv.app.inject({
  method: 'PUT', url: '/api/admin/decks/demo/slides/roles', headers: headers(),
  payload: { notes: demo.notes ?? '', steps: demo.steps ?? {}, poll },
});
const deckJson = async () => JSON.parse(await readFile(join(srv.dataDir, 'demo', 'deck.json'), 'utf8'));

// A fresh room for every test (closing it forgets every poll), at the roles slide.
test.beforeEach(async () => {
  await patchRoom({ open: false });
  await patchRoom({ open: true });
  const s = srv.socket('demo', { cookie: adminCookie });
  await s.send({ t: 'meta', total: 7 });
  await s.send({ t: 'blank', on: false });
  await s.send({ t: 'goto', index: 4 });
  await s.state((m) => m.index === 4 && !m.blank);
  s.close();
});
test.afterEach(async () => {
  expect((await putPoll(demo.poll)).statusCode).toBe(200);
});

async function open(browser, path, { cookie = null, ...opts } = {}) {
  const context = await browser.newContext(opts);
  if (cookie) await context.addCookies([{ name: 'sc_session', value: cookie, url: srv.url }]);
  const page = await context.newPage();
  await page.goto(`${srv.url}${path}`);
  return { page, context };
}

async function presenter(browser) {
  const p = await open(browser, '/demo/present', { cookie: adminCookie });
  await expect(p.page.locator('#counter')).toHaveText('5 / 7');
  return p;
}

async function participant(browser) {
  const v = await open(browser, '/demo/view');
  await v.page.click('#join-anonymous');
  await expect(v.page.locator('#who')).toContainText('Participant');
  return v;
}

async function answer(page, text) {
  await expect(page.locator('#poll-free')).toBeVisible();
  await page.fill('#poll-free', text);
  await page.click('#poll-send');
  await expect(page.locator('#poll-status')).toContainText('Answer sent');
}

const card = (page) => page.locator('.p-poll-shown');

test('a text answer: the presenter sees what people typed, grouped; the projector only the right answer and the count', async ({ browser }) => {
  expect((await putPoll({ question: 'Largest planet?', type: 'text', answer: 'Júpiter', accept: ['Jove'] })).statusCode).toBe(200);
  const { page: p, context: pc } = await presenter(browser);
  await p.click('#tab-poll');
  const preview = p.locator('.p-poll-slide');
  await expect(preview).toContainText('Text answer');
  await expect(preview).toContainText('With solution');
  await expect(preview.locator('.p-poll-solution')).toHaveText('Right answer: Júpiter');
  await expect(preview.locator('.p-poll-accepted')).toHaveText('Also accepted: Jove');

  const [one, two] = await Promise.all([participant(browser), participant(browser)]);
  const [v, w] = [one.page, two.page];
  const { page: proj, context: projc } = await open(browser, '/demo/view', { cookie: adminCookie });
  await preview.locator('[data-action=launch]').click();

  await expect(v.locator('#poll-panel .poll-kind')).toHaveText('Text answer');
  // No spell checking or autocorrect changing what people type.
  await expect(v.locator('#poll-free')).toHaveAttribute('spellcheck', 'false');
  await expect(v.locator('#poll-free')).toHaveAttribute('autocorrect', 'off');
  await expect(v.locator('#poll-send')).toBeDisabled();
  await v.fill('#poll-free', '?!');
  await expect(v.locator('#poll-send')).toBeDisabled(); // nothing to compare
  await answer(v, '  jupiter ');
  await expect(v.locator('#poll-send')).toHaveText('Change answer');
  await expect(v.locator('#poll-send')).toBeDisabled();
  await answer(w, 'Marte');

  const list = card(p).locator('.poll-answers');
  await expect(list.locator('.poll-result')).toHaveCount(2);
  await expect(list.locator('.poll-result.poll-right')).toHaveText(/jupiter/);
  await expect(list.locator('.poll-result').nth(1)).toContainText('Marte');
  await expect(card(p).locator('.p-poll-grades')).toHaveText('Correct: 1 · Incorrect: 1');

  // The projector: the question and how many answered, never what.
  await expect(proj.locator('#poll-panel.poll-display')).toBeVisible();
  await expect(proj.locator('#poll-total')).toHaveText('2 answers · Answer from your device');
  await expect(proj.locator('#poll-panel')).not.toContainText('Marte');
  await expect(proj.locator('#poll-solution')).toBeHidden();

  await card(p).locator('[data-action=close-results]').click();
  await expect(v.locator('#poll-verdict')).toHaveText('Correct!');
  await expect(v.locator('#poll-mine-free')).toHaveText('Your answer: jupiter');
  await expect(v.locator('#poll-solution')).toHaveText('Right answer: Júpiter');
  await expect(w.locator('#poll-verdict')).toHaveText('Incorrect.');
  await expect(w.locator('#poll-grades')).toHaveText('Correct: 1 · Incorrect: 1');
  await expect(proj.locator('#poll-solution')).toHaveText('Right answer: Júpiter');
  await expect(proj.locator('#poll-grades')).toHaveText('Correct: 1 · Incorrect: 1');
  await expect(proj.locator('#poll-panel')).not.toContainText('Marte');
  await expect(proj.locator('.poll-result')).toHaveCount(0);
  await Promise.all([pc.close(), projc.close(), one.context.close(), two.context.close()]);
});

test('a number answer: the phone says how it reads the number; within the margin is right', async ({ browser }) => {
  expect((await putPoll({ question: 'Earth diameter in km?', type: 'number', answer: 12742, tolerance: '5%' })).statusCode).toBe(200);
  const { page: p, context: pc } = await presenter(browser);
  await p.click('#tab-poll');
  await expect(p.locator('.p-poll-slide .p-poll-solution')).toHaveText('Right answer: 12,742 ± 5 %');
  const [one, two] = await Promise.all([participant(browser), participant(browser)]);
  const [v, w] = [one.page, two.page];
  await p.locator('.p-poll-slide [data-action=launch]').click();

  await expect(v.locator('#poll-free')).toHaveAttribute('inputmode', 'decimal');
  await v.fill('#poll-free', '12.742');
  await expect(v.locator('#poll-read-as')).toHaveText('Read as: 12.742');
  await v.fill('#poll-free', '1.234,5');
  await expect(v.locator('#poll-read-as')).toHaveText('That is not a number slidecast can read.');
  await expect(v.locator('#poll-send')).toBeDisabled();
  await answer(v, '13000');
  await expect(v.locator('#poll-send')).toHaveText('Change answer');
  await v.fill('#poll-free', '13500');
  await expect(v.locator('#poll-status')).toHaveText('Your new answer is not sent yet.');
  await expect(v.locator('#poll-send')).toBeEnabled();
  await v.click('#poll-send');
  await expect(v.locator('#poll-status')).toContainText('Answer sent');
  await answer(w, '12500');

  await expect(card(p).locator('.p-poll-grades')).toHaveText('Correct: 1 · Incorrect: 1');
  await expect(card(p).locator('.p-poll-median')).toHaveText('Median: 13,000');
  // A reload gives the answer back in the box.
  await v.reload();
  await expect(v.locator('#poll-free')).toHaveValue('13500');
  await expect(v.locator('#poll-status')).toHaveClass(/poll-status-ok/);

  await card(p).locator('[data-action=close-results]').click();
  await expect(v.locator('#poll-verdict')).toHaveText('Incorrect.'); // 13500 is 5.9 % off
  await expect(w.locator('#poll-verdict')).toHaveText('Correct!');
  await expect(w.locator('#poll-solution')).toHaveText('Right answer: 12,742 ± 5 %');
  await Promise.all([pc.close(), one.context.close(), two.context.close()]);
});

test('an open question: answers are collected for the presenter, with no verdict', async ({ browser }) => {
  expect((await putPoll({ question: 'What did you expect?', type: 'text' })).statusCode).toBe(200);
  const { page: p, context: pc } = await presenter(browser);
  await p.click('#tab-poll');
  await expect(p.locator('.p-poll-slide .p-poll-solution')).toHaveText('Open question: no right answer');
  const one = await participant(browser);
  const v = one.page;
  await p.locator('.p-poll-slide [data-action=launch]').click();
  await answer(v, 'More demos');
  await expect(card(p).locator('.poll-answers .poll-result')).toHaveText(/More demos/);
  await expect(card(p).locator('.poll-answers .poll-right')).toHaveCount(0);
  await card(p).locator('[data-action=close-results]').click();
  await expect(v.locator('#poll-closed-note')).toBeVisible();
  await expect(v.locator('#poll-mine-free')).toHaveText('Your answer: More demos');
  await expect(v.locator('#poll-verdict')).toBeHidden();
  await expect(v.locator('#poll-solution')).toBeHidden();
  await Promise.all([pc.close(), one.context.close()]);
});

test('the notes editor writes a number answer with its margin, and back to options', async ({ browser }) => {
  const { page, context } = await open(browser, '/admin/edit/demo', { cookie: adminCookie });
  await expect(page.locator('#counter')).toHaveText('1 / 7');
  await page.click('.e-step[data-index="4"]');
  await expect(page.locator('#poll-type')).toHaveValue('choice');
  await expect(page.locator('#poll-fixed')).toBeHidden();

  await page.selectOption('#poll-type', 'number');
  await expect(page.locator('#poll-options')).toBeHidden();
  await expect(page.locator('#poll-answer')).toBeVisible();
  await page.fill('#poll-answer', '12742');
  await page.fill('#poll-tolerance', '5');
  await expect(page.locator('#poll-tolerance-unit')).toHaveValue('percent');
  await expect(page.locator('#save-status')).toHaveText('Saved', { timeout: 5000 });
  await expect.poll(async () => (await deckJson()).slides.roles.poll)
    .toEqual({ question: 'Which role will you try first?', type: 'number', answer: 12742, tolerance: '5%' });

  await page.fill('#poll-answer', '12,7x');
  await expect(page.locator('#poll-answer-range')).toBeVisible();
  await page.fill('#poll-answer', '3,5');
  await page.selectOption('#poll-tolerance-unit', 'abs');
  await expect(page.locator('#save-status')).toHaveText('Saved', { timeout: 5000 });
  await expect.poll(async () => (await deckJson()).slides.roles.poll.tolerance).toBe(5);
  expect((await deckJson()).slides.roles.poll.answer).toBe(3.5);

  // A text answer with other accepted ones.
  await page.selectOption('#poll-type', 'text');
  await page.fill('#poll-answer', 'Júpiter');
  await page.click('#poll-accept-add');
  await page.keyboard.type('Jove');
  await expect(page.locator('#save-status')).toHaveText('Saved', { timeout: 5000 });
  await expect.poll(async () => (await deckJson()).slides.roles.poll)
    .toEqual({ question: 'Which role will you try first?', type: 'text', answer: 'Júpiter', accept: ['Jove'] });

  // Reloaded: the form shows it as saved, with no warning.
  await page.reload();
  await page.click('.e-step[data-index="4"]');
  await expect(page.locator('#poll-type')).toHaveValue('text');
  await expect(page.locator('#poll-answer')).toHaveValue('Júpiter');
  await expect(page.locator('#poll-accept input')).toHaveValue('Jove');
  await expect(page.locator('#poll-fixed')).toBeHidden();

  await page.selectOption('#poll-type', 'choice');
  await expect(page.locator('#poll-options input[type=text]')).toHaveCount(2);
  await page.fill('#poll-options li:nth-child(1) input[type=text]', 'Yes');
  await page.fill('#poll-options li:nth-child(2) input[type=text]', 'No');
  await expect(page.locator('#save-status')).toHaveText('Saved', { timeout: 5000 });
  await expect.poll(async () => (await deckJson()).slides.roles.poll)
    .toEqual({ question: 'Which role will you try first?', options: ['Yes', 'No'], multiple: false });
  await context.close();
});

test('the notes editor writes a text answer with accepted ones; an answer with no letter or digit is refused, not saved', async ({ browser }) => {
  // A hand-written text poll opens without the "fixed" warning.
  expect((await putPoll({ question: 'Largest planet?', type: 'text', answer: 'Júpiter', accept: ['Jove'] })).statusCode).toBe(200);
  const { page, context } = await open(browser, '/admin/edit/demo', { cookie: adminCookie });
  await page.click('.e-step[data-index="4"]');
  await expect(page.locator('#poll-type')).toHaveValue('text');
  await expect(page.locator('#poll-fixed')).toBeHidden();
  await expect(page.locator('#poll-accept input')).toHaveValue('Jove');

  await page.click('#poll-accept-add');
  await page.keyboard.type('Zeus');
  await page.keyboard.press('Enter'); // a third row
  await expect(page.locator('#poll-accept input')).toHaveCount(3);
  await page.keyboard.type('Dios del rayo');
  await page.click('#poll-accept li:nth-child(1) button'); // removes Jove
  await expect(page.locator('#poll-accept input')).toHaveCount(2);
  await expect(page.locator('#save-status')).toHaveText('Saved', { timeout: 5000 });
  await expect.poll(async () => (await deckJson()).slides.roles.poll)
    .toEqual({ question: 'Largest planet?', type: 'text', answer: 'Júpiter', accept: ['Zeus', 'Dios del rayo'] });

  // "%" has nothing to compare: marked, and the slide still saves its notes.
  await page.fill('#poll-answer', '%');
  await expect(page.locator('#poll-answer-range')).toBeVisible();
  await page.fill('#slide-notes', 'Notes saved anyway');
  await expect(page.locator('#save-status')).toHaveText('Saved', { timeout: 5000 });
  const roles = (await deckJson()).slides.roles;
  expect(roles.notes).toBe('Notes saved anyway');
  expect(roles.poll.answer).toBe('Júpiter');
  await page.fill('#poll-answer', 'Saturno');
  await expect(page.locator('#poll-answer-range')).toBeHidden();
  await expect(page.locator('#save-status')).toHaveText('Saved', { timeout: 5000 });
  await expect.poll(async () => (await deckJson()).slides.roles.poll.answer).toBe('Saturno');
  await context.close();
});
