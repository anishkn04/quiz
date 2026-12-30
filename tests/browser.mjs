// Node 22+: npm ci, npm run build, npm test, npm run test:browser.
// Set CHROMIUM_PATH if Chromium is outside /usr/bin.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { chromium } from 'playwright-core';

const types = {
  '.js': 'text/javascript', '.html': 'text/html', '.json': 'application/json',
  '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.webp': 'image/webp',
};
const server = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  const file = pathname.replace(/\/$/, '/index.html');
  if (!file.startsWith('/quiz/') || !types[extname(file)]) return res.writeHead(404).end();
  try {
    const data = await readFile(new URL(`..${file.slice(5)}`, import.meta.url));
    res.writeHead(200, { 'Content-Type': types[extname(file)] }).end(data);
  } catch {
    res.writeHead(404).end();
  }
});

let browser, url;
before(async () => {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium' });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${server.address().port}/quiz/`;
});
after(async () => {
  server.close();
  await browser?.close();
});

async function openPage(t, expectedErrors = []) {
  const page = await browser.newPage({ viewport: { width: 320, height: 640 }, colorScheme: 'light' });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => {
    if (msg.type() === 'error' && !expectedErrors.some(pattern => pattern.test(msg.text()))) errors.push(msg.text());
  });
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  return page;
}

async function checkWidth(page) {
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
}

const idle = page => page.waitForSelector('#app[aria-busy="false"]');
const focused = page => page.evaluate(() => document.activeElement.id);
const language = page => page.getAttribute('html', 'lang');

test('per-quiz preferences, history, all questions, footer and blocked fonts', async t => {
  const page = await openPage(t, [/ERR_FAILED/]);
  let blocked = 0;
  await page.route('**/*.woff2', route => {
    blocked++;
    return route.abort();
  });
  await page.goto(url);
  await idle(page);
  assert.equal(await page.locator('h1').count(), 1);
  for (const selector of ['link[rel=canonical]', 'meta[property="og:url"]']) {
    assert.equal(await page.getAttribute(selector, selector.startsWith('link') ? 'href' : 'content'), 'https://anishkn.com.np/quiz/');
  }
  await page.click('#themeToggle');
  await page.click('[data-quiz=b][data-lang=both]');
  await page.click('[data-quiz=ak][data-lang=en]');
  await page.reload();
  await idle(page);
  await checkWidth(page);
  assert.ok(blocked > 0);
  assert.equal(await page.getAttribute('html', 'data-theme'), 'dark');
  assert.deepEqual(await page.locator('[data-lang][aria-pressed=true]').evaluateAll(nodes => nodes.map(n => n.dataset.lang)), ['en', 'both']);
  await page.click('[href="#/quiz/b/all"]');
  await page.waitForSelector('.all-question-item');
  assert.equal(await page.locator('.all-answer-label').count(), 500);
  assert.equal(await page.locator('.all-question-prompt [lang=ne]').count(), 500);
  await page.click('[data-lang=np]');
  await page.waitForSelector('html[lang=ne] .all-question-item');
  assert.match(await page.title(), /नेपाल/);
  await checkWidth(page);
  const link = page.locator('.app-footer a');
  assert.match(await link.textContent(), /नयाँ ट्याब/);
  assert.equal(await link.getAttribute('rel'), 'noopener');
  await page.context().route('https://anishkn.com.np/', route => route.fulfill({ body: 'Portfolio' }));
  const popup = page.waitForEvent('popup');
  await link.click();
  const portfolio = await popup;
  assert.equal(portfolio.url(), 'https://anishkn.com.np/');
  assert.equal(await portfolio.evaluate(() => window.opener), null);
  await portfolio.close();
  await page.goBack();
  await page.waitForSelector('.choice-page');
  assert.equal(await language(page), 'en');
  await page.goForward();
  await page.waitForSelector('.all-question-item');
  assert.equal(await language(page), 'ne');
});

test('direct route, keyboard, changed answer, resume, score, review, restart and exit', async t => {
  const page = await openPage(t);
  await page.addInitScript(() => {
    Math.random = () => 0.5;
    localStorage.setItem('quiz-lang:ak', 'en');
  });
  await page.goto(url + '#/quiz/ak');
  await idle(page);
  await page.keyboard.press('Tab');
  assert.ok(await page.locator('.skip-link:focus-visible').count());
  await page.keyboard.press('Enter');
  assert.equal(await focused(page), 'app');
  for (const selector of ['#exitQuiz', 'summary', '[data-lang=np]', '[data-lang=en]', '[data-lang=both]', '[data-option="0"]']) {
    await page.keyboard.press('Tab');
    assert.ok(await page.locator(`${selector}:focus-visible`).count(), selector);
    assert.equal(await page.locator(selector).evaluate(node => getComputedStyle(node).outlineStyle), 'solid');
  }
  await page.keyboard.press('Space');
  assert.ok(await page.locator('.selected:focus').count());
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  for (let i = 0; i < 3; i++) await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  assert.equal(await focused(page), 'question-title');
  await page.click('[data-option="0"]');
  await page.reload();
  await idle(page);
  assert.equal(await page.textContent('.progress-label'), 'Question 2 of 25');
  await page.click('#previousQuestion');
  assert.equal(await page.getAttribute('.selected', 'data-option'), '3');
  await page.click('.app-title');
  await page.getByText('Resume test').click();
  await page.click('summary');
  await page.click('#finishEarly');
  await page.keyboard.press('Escape');
  await page.waitForSelector('dialog', { state: 'hidden' });
  await page.click('#finishEarly');
  await page.click('[value=ok]');
  await page.waitForSelector('.results-score');
  assert.equal(await page.textContent('.results-score'), 'Score: 4%');
  assert.match(await page.textContent('.results-summary'), /1 Correct ·\s+1 Incorrect ·\s+23 Unanswered/);
  assert.equal(await page.locator('.review-card').count(), 25);
  assert.equal(await page.locator('.is-selected-wrong strong').textContent(), 'Your answer');
  await page.click('#wrongOnly');
  assert.equal(await page.locator('.review-card:visible').count(), 24);
  await page.click('[data-lang=np]');
  await checkWidth(page);
  await page.click('#retryQuiz');
  await page.waitForSelector('.question-panel');
  assert.equal(await page.locator('.selected').count(), 0);
  await page.click('#exitQuiz');
  await page.click('[value=ok]');
  await page.waitForSelector('.choice-page');
  assert.equal(await page.evaluate(() => localStorage.getItem('quiz-progress:ak')), null);
});

test('slow registry, lazy banks, in-flight reuse and stale response after switching', async t => {
  const page = await openPage(t);
  const registry = Promise.withResolvers();
  const bank = Promise.withResolvers();
  const requests = [];
  await page.route('**/quizzes.json', async route => {
    await registry.promise;
    await route.continue();
  });
  await page.route('**/questions.json', async route => {
    const id = route.request().url().split('/').at(-2);
    requests.push(id);
    if (id === 'ak') await bank.promise;
    await route.continue();
  });
  await page.goto(url);
  await page.waitForSelector('#status:text("Loading")', { state: 'attached' });
  await page.click('[data-quiz=ak][data-lang=en]');
  assert.equal(await page.getAttribute('[data-quiz=ak][data-lang=en]', 'aria-pressed'), 'true');
  registry.resolve();
  await idle(page);
  assert.equal(await page.getAttribute(':focus', 'data-lang'), 'en');
  assert.deepEqual(requests, []);
  await page.click('[href="#/quiz/ak"]');
  await page.waitForSelector('.loading');
  await page.evaluate(() => new Promise(resolve => {
    addEventListener('hashchange', () => resolve(), { once: true });
    location.hash = '#/quiz/ak/all';
  }));
  assert.equal(await page.textContent('#status'), 'Loading questions');
  await page.evaluate(() => location.hash = '#/quiz/b');
  await page.waitForSelector('.question-panel');
  const response = page.waitForResponse('**/ak/questions.json');
  bank.resolve();
  await (await response).finished();
  await page.waitForSelector('.question-panel');
  assert.equal(await language(page), 'ne');
  assert.equal(await page.getAttribute('[data-lang=np]', 'data-quiz'), 'b');
  await page.evaluate(() => location.hash = '#/quiz/ak');
  await page.waitForSelector('.question-panel [data-quiz=ak]');
  assert.deepEqual(requests, ['ak', 'b']);
});

test('fixed 25-question attempt passes at exactly 60% without an early finish dialog', async t => {
  const page = await openPage(t);
  await page.addInitScript(() => {
    Math.random = () => 0.5;
    localStorage.setItem('quiz-lang:ak', 'en');
  });
  await page.goto(url + '#/quiz/ak');
  const choices = [3, 2, 1, 0, 1, 1, 0, 0, 2, 0, 2, 0, 2, 2, 1, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0];
  for (const choice of choices) {
    await page.click(`[data-option="${choice}"]`);
    await page.click('#nextQuestion');
  }
  await page.waitForSelector('.results-score');
  assert.equal(await page.textContent('#results-title'), 'Passed');
  assert.equal(await page.textContent('.results-score'), 'Score: 60%');
  assert.equal(await page.locator('.review-card.is-right').count(), 15);
  assert.equal(await page.locator('.is-selected-wrong').count(), 10);
});

test('translated failures, keyboard retry and 200% zoom with local fonts', async t => {
  const page = await openPage(t, [/503/, /Could not load/]);
  for (const path of ['quizzes.json', 'questions.json']) {
    await page.route(`**/${path}`, route => route.fulfill({ status: 503 }), { times: 1 });
  }
  await page.goto(url + '#/quiz/b');
  for (let attempt = 0; attempt < 2; attempt++) {
    await page.waitForSelector('#retryLoad:focus');
    assert.match(await page.textContent('[role=alert]'), /लोड हुन सकेन/);
    await page.keyboard.press('Enter');
  }
  await page.waitForSelector('.question-panel');
  assert.equal(await focused(page), 'app');
  await checkWidth(page);
  await page.setViewportSize({ width: 640, height: 900 });
  await page.addStyleTag({ content: 'html { zoom: 200% }' });
  await checkWidth(page);
  assert.equal(await page.evaluate(() => document.fonts.check('700 20px "Noto Sans Devanagari"', 'प्रश्न परीक्षा क्षि')), true);
  await page.click('[data-lang=both]');
  await checkWidth(page);
  await page.click('#nextQuestion');
  await checkWidth(page);
});
