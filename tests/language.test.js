import assert from 'node:assert/strict';
import test from 'node:test';
import { LANG, getUiLanguage } from '../js/lang.js';
import { languageSwitch, questionLanguage } from '../js/home.js';

test('each quiz retains its own valid question language', () => {
  const saved = new Map([['quiz-lang:ak', 'en'], ['quiz-lang:b', 'both']]);
  globalThis.window = {};
  globalThis.localStorage = { getItem: key => saved.get(key) };
  try {
    assert.equal(questionLanguage('ak'), 'en');
    assert.equal(questionLanguage('b'), 'both');
    assert.equal(questionLanguage('other'), 'np');
    saved.set('quiz-lang:ak', 'invalid');
    assert.equal(questionLanguage('ak'), 'np');
  } finally {
    delete globalThis.window;
    delete globalThis.localStorage;
  }
});

test('quiz interface translations cover every English label and bilingual mode uses English', () => {
  assert.deepEqual(Object.keys(LANG.np).sort(), Object.keys(LANG.en).sort());
  assert.equal(getUiLanguage('np'), 'np');
  assert.equal(getUiLanguage('en'), 'en');
  assert.equal(getUiLanguage('both'), 'en');
  assert.match(languageSwitch('ak', 'np'), /aria-label="प्रश्नको भाषा"/);
});
