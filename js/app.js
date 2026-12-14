import { LANG, getUiLanguage } from './lang.js';
import { QuizEngine } from './quiz-engine.js';

const APP = document.getElementById('app');
const LANGUAGE_SELECT = document.getElementById('languageSelect');
const THEME_TOGGLE = document.getElementById('themeToggle');
const SYSTEM_THEME_QUERY = window.matchMedia?.('(prefers-color-scheme: dark)') ?? null;
const THEME_COLOR_META = document.querySelector('meta[name="theme-color"]');
const STATE = {
  language: 'both',
  registry: null,
  activeQuizId: null,
  quiz: null,
  renderId: 0,
};

let registryPromise;
let timerInterval;
const questionDataCache = new Map();

function t(key) {
  return LANG[getUiLanguage(STATE.language)][key];
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

async function fetchJson(path) {
  const response = await fetch(new URL(path, document.baseURI));
  if (!response.ok) {
    throw new Error(`Could not load ${path} (${response.status}).`);
  }
  return response.json();
}

function buildRegistry(raw) {
  if (!Array.isArray(raw.quizzes)) {
    throw new TypeError('Quiz registry must contain a quizzes array.');
  }

  const categories = [];
  const quizzes = [];
  for (const category of raw.quizzes) {
    if (!category.id || !category.title?.en || !category.title?.np) {
      throw new TypeError('Each quiz category needs an id and bilingual title.');
    }
    categories.push(category);
    const subcategories = Array.isArray(category.subcategories) ? category.subcategories : [];
    const entries = subcategories.length ? subcategories : [category];
    for (const entry of entries) {
      if (!entry.id || !entry.title?.en || !entry.questionsFile || !Array.isArray(entry.sections)) {
        throw new TypeError(`Quiz in category ${category.id} is missing required configuration.`);
      }
      quizzes.push({
        ...entry,
        categoryId: category.id,
        timeLimitMinutes: entry.timeLimitMinutes ?? null,
        passPercent: entry.passPercent ?? 60,
        examQuestionCount: entry.examQuestionCount ?? entry.sections.reduce((sum, section) => sum + section.examCount, 0),
      });
    }
  }
  return { categories, quizzes };
}

function getRegistry() {
  if (!registryPromise) {
    registryPromise = fetchJson('data/quizzes.json')
      .then(buildRegistry)
      .then(registry => {
        STATE.registry = registry;
        return registry;
      })
      .catch(error => {
        registryPromise = null;
        throw error;
      });
  }
  return registryPromise;
}

function loadSavedLanguage() {
  try {
    const saved = localStorage.getItem('quiz-lang');
    if (['en', 'np', 'both'].includes(saved)) STATE.language = saved;
  } catch (error) {
    console.warn('Could not read the saved question language.', error);
  }
  LANGUAGE_SELECT.value = STATE.language;
  document.documentElement.lang = STATE.language === 'np' ? 'ne' : 'en';
}

function saveLanguage() {
  try {
    localStorage.setItem('quiz-lang', STATE.language);
  } catch (error) {
    console.warn('Could not save the selected question language.', error);
  }
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  THEME_TOGGLE.setAttribute('aria-pressed', String(theme === 'dark'));
  THEME_TOGGLE.textContent = t('darkMode');
  if (THEME_COLOR_META) {
    THEME_COLOR_META.content = theme === 'dark' ? '#101820' : '#f3f6fa';
  }
}

function saveTheme(theme) {
  try {
    localStorage.setItem('quiz-theme', theme);
  } catch (error) {
    console.warn('Could not save the selected color theme.', error);
  }
}

function handleSystemThemeChange(event) {
  if (document.documentElement.dataset.themePreference === 'system') {
    applyTheme(event.matches ? 'dark' : 'light');
  }
}

function parseRoute() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (parts.length === 0) return { view: 'home' };
  if (parts[0] === 'quiz' && parts[1] && parts[2] === 'all') return { view: 'allQuestions', quizId: parts[1] };
  if (parts[0] === 'category' && parts[1]) return { view: 'category', id: parts[1] };
  if (parts[0] === 'quiz' && parts[1]) return { view: 'quiz', id: parts[1] };
  if (parts[0] === 'results') return { view: 'results' };
  return { view: 'invalid' };
}

function localizedText(text, language = getUiLanguage(STATE.language)) {
  if (language === 'np') return text?.np || text?.en || t('unavailableTranslation');
  return text?.en || text?.np || t('unavailableTranslation');
}

function formatContent(text) {
  if (STATE.language === 'en') {
    return `<span lang="en">${escapeHtml(text.en || text.np || t('unavailableTranslation'))}</span>`;
  }
  if (STATE.language === 'np') {
    const content = text.np || text.en || t('unavailableTranslation');
    return `<span lang="${text.np ? 'ne' : 'en'}">${escapeHtml(content)}</span>`;
  }
  return `
    <span class="language-piece" lang="en">${escapeHtml(text.en || t('unavailableTranslation'))}</span>
    <span class="language-piece" lang="ne">${escapeHtml(text.np || t('unavailableTranslation'))}</span>
  `;
}

function renderLoading(message = t('loading')) {
  APP.innerHTML = `<p class="loading" role="status" aria-live="polite">${escapeHtml(message)}</p>`;
}

function renderQuestionImage(image) {
  if (!image) return '';
  const alt = STATE.language === 'np' ? image.alt.np : image.alt.en;
  return `<img class="question-image" src="${escapeHtml(image.src)}" alt="${escapeHtml(alt)}" width="${image.width}" height="${image.height}" loading="lazy" decoding="async">`;
}

function renderError(error, retry) {
  console.error(error);
  APP.innerHTML = `
    <section class="error-state" role="alert">
      <h1>${escapeHtml(t('loadError'))}</h1>
      <button class="button button-primary" id="retryLoad" type="button">${escapeHtml(t('retryLoad'))}</button>
    </section>
  `;
  document.getElementById('retryLoad').addEventListener('click', retry);
}

function renderHome(registry) {
  const cards = registry.categories.map(category => `
    <a class="choice-link" href="#/category/${encodeURIComponent(category.id)}">
      <span>${escapeHtml(localizedText(category.title))}</span>
      <span class="choice-detail">${category.subcategories?.length || 1}</span>
    </a>
  `).join('');
  APP.innerHTML = `
    <section class="choice-page" aria-labelledby="page-title">
      <h1 id="page-title">${escapeHtml(t('chooseQuiz'))}</h1>
      ${cards ? `<div class="choice-list">${cards}</div>` : `<p class="empty-state">${escapeHtml(t('noQuizzes'))}</p>`}
    </section>
  `;
}

function renderCategory(registry, categoryId) {
  const category = registry.categories.find(item => item.id === categoryId);
  if (!category) {
    location.hash = '#/';
    return;
  }
  const quizzes = registry.quizzes.filter(quiz => quiz.categoryId === categoryId);
  const cards = quizzes.map(quiz => {
    const details = [
      quiz.examQuestionCount ? `${quiz.examQuestionCount} ${t('question').toLowerCase()}` : '',
      quiz.timeLimitMinutes ? `${quiz.timeLimitMinutes} min` : '',
    ].filter(Boolean).join(' · ');
    return `
      <a class="choice-link" href="#/quiz/${encodeURIComponent(quiz.id)}">
        <span>${escapeHtml(localizedText(quiz.title))}</span>
        ${details ? `<span class="choice-detail">${escapeHtml(details)}</span>` : ''}
      </a>
    `;
  }).join('');
  APP.innerHTML = `
    <section class="choice-page" aria-labelledby="page-title">
      <a class="back-link" href="#/">${escapeHtml(t('home'))}</a>
      <h1 id="page-title">${escapeHtml(localizedText(category.title))}</h1>
      <h2 class="section-heading">${escapeHtml(t('chooseSubcategory'))}</h2>
      ${cards ? `<div class="choice-list">${cards}</div>` : `<p class="empty-state">${escapeHtml(t('noQuizzes'))}</p>`}
    </section>
  `;
}

function getQuestionData(path) {
  if (!questionDataCache.has(path)) {
    const promise = fetchJson(path).catch(error => {
      questionDataCache.delete(path);
      throw error;
    });
    questionDataCache.set(path, promise);
  }
  return questionDataCache.get(path);
}

async function renderAllQuestions(registry, quizId, renderId) {
  const config = registry.quizzes.find(q => q.id === quizId);
  if (!config) {
    location.hash = '#/';
    return;
  }

  renderLoading(t('loadingQuestions'));
  const questions = await getQuestionData(config.questionsFile);
  if (renderId !== STATE.renderId) return;

  const total = Object.keys(questions).length;

  const items = Object.entries(questions)
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([num, q]) => {
      const qTextEn = q.question_en || '';
      const qTextNp = q.question_np || '';
      const optsEn = q.options_en || [];
      const optsNp = q.options_np || [];

      const options = optsEn.map((opt, i) => {
        const isCorrect = i === Number(q.answer);
        return `
          <li class="all-option${isCorrect ? ' is-correct' : ''}">
            <span class="all-option-letter" aria-hidden="true">${String.fromCharCode(65 + i)}.</span>
            <div class="all-option-text">${formatContent({ en: opt, np: optsNp[i] || '' })}</div>
            ${isCorrect ? `<span class="all-answer-label">${escapeHtml(t('correctAnswer'))}</span>` : ''}
          </li>
        `;
      }).join('');

      return `
        <li class="all-question-item">
          <div class="all-question-heading">
            <span class="all-question-number">${escapeHtml(num)}</span>
            <h2 class="all-question-prompt">${formatContent({ en: qTextEn, np: qTextNp })}</h2>
            ${renderQuestionImage(q.image)}
          </div>
          <ol class="all-options" type="A" aria-label="${escapeHtml(t('options'))}">
            ${options}
          </ol>
        </li>
      `;
    }).join('');

  APP.innerHTML = `
    <section class="all-questions-page" aria-labelledby="all-title">
      <header class="all-questions-header">
        <a class="back-link" href="#/quiz/${encodeURIComponent(quizId)}">${escapeHtml(t('backToQuiz'))}</a>
        <h1 id="all-title">${escapeHtml(localizedText(config.title))}</h1>
        <p class="all-questions-count">${escapeHtml(t('allQuestions'))} (${total})</p>
      </header>
      <ol class="all-question-list" aria-label="${escapeHtml(t('allQuestions'))}">
        ${items}
      </ol>
    </section>
  `;
}

async function renderQuiz(registry, quizId, renderId) {
  const config = registry.quizzes.find(quiz => quiz.id === quizId);
  if (!config) {
    location.hash = '#/';
    return;
  }
  if (STATE.activeQuizId !== config.id || !STATE.quiz) {
    renderLoading(t('loadingQuestions'));
    const questions = await getQuestionData(config.questionsFile);
    if (renderId !== STATE.renderId) return;
    STATE.quiz = new QuizEngine(questions, config);
    STATE.activeQuizId = config.id;
  }
  renderQuizUI();
}

function renderQuizUI() {
  const quiz = STATE.quiz;
  const current = quiz.getCurrent();
  if (!current) {
    location.hash = '#/results';
    return;
  }
  const questionText = formatContent(current.question);
  const options = current.options.map((option, index) => {
    const selected = current.userAnswer === index;
    return `
      <button class="answer-option${selected ? ' selected' : ''}" type="button"
        data-option="${index}" aria-pressed="${selected}">
        <span class="option-marker">${String.fromCharCode(65 + index)}</span>
        <span class="option-copy">${formatContent(option)}</span>
      </button>
    `;
  }).join('');
  const timeLeft = quiz.getTimeLeft();

  APP.innerHTML = `
    <section class="quiz-page" aria-labelledby="question-title">
      <div class="quiz-meta">
        <p class="progress-label">${escapeHtml(t('question'))} ${current.index + 1} ${escapeHtml(t('of'))} ${quiz.totalQuestions}</p>
        ${timeLeft === null ? '' : `
          <p class="timer${timeLeft <= 60 ? ' timer-warning' : ''}" id="quizTimer" aria-label="${escapeHtml(t('timeLeft'))}">
            <span id="timerText">${formatTime(timeLeft)}</span>
          </p>
        `}
      </div>
      <progress class="quiz-progress" value="${current.index + 1}" max="${quiz.totalQuestions}" aria-label="${escapeHtml(t('question'))} ${current.index + 1} ${escapeHtml(t('of'))} ${quiz.totalQuestions}"></progress>
      <article class="question-panel">
        <p class="question-number">${escapeHtml(t('question'))} ${current.number}</p>
        <h1 id="question-title">${questionText}</h1>
        ${renderQuestionImage(current.image)}
        <div class="answer-list">${options}</div>
      </article>
      <nav class="quiz-actions" aria-label="${escapeHtml(t('question'))}">
        ${current.index > 0 ? `<button class="button button-secondary" id="previousQuestion" type="button">${escapeHtml(t('previous'))}</button>` : ''}
        <button class="button button-primary" id="nextQuestion" type="button">${escapeHtml(current.isLast ? t('submit') : t('next'))}</button>
      </nav>
    </section>
  `;

  APP.querySelectorAll('.answer-option').forEach(button => {
    button.addEventListener('click', () => quiz.answer(Number(button.dataset.option)));
  });
  document.getElementById('previousQuestion')?.addEventListener('click', () => quiz.prev());
  document.getElementById('nextQuestion').addEventListener('click', () => {
    if (current.isLast) quiz.submit();
    else quiz.next();
  });
  quiz.onUpdate = renderQuizUI;
  quiz.onComplete = () => {
    clearInterval(timerInterval);
    location.hash = '#/results';
  };
  startTimer();
}

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, '0');
  const remainder = (seconds % 60).toString().padStart(2, '0');
  return `${minutes}:${remainder}`;
}

function startTimer() {
  clearInterval(timerInterval);
  if (STATE.quiz?.getTimeLeft() === null) return;
  timerInterval = setInterval(() => {
    const seconds = STATE.quiz?.getTimeLeft();
    const text = document.getElementById('timerText');
    const timer = document.getElementById('quizTimer');
    if (seconds === null || seconds === undefined || !text || !timer) {
      clearInterval(timerInterval);
      return;
    }
    text.textContent = formatTime(seconds);
    timer.classList.toggle('timer-warning', seconds <= 60);
    if (seconds === 0) STATE.quiz.submit();
  }, 1000);
}

function renderResults() {
  clearInterval(timerInterval);
  if (!STATE.quiz?.submitted) {
    location.hash = '#/';
    return;
  }
  const result = STATE.quiz.getResults();
  const detailMarkup = result.details.map((detail, index) => {
    const options = detail.question.options.map((option, optionIndex) => {
      const classes = ['review-option'];
      if (optionIndex === detail.question.answer) classes.push('is-correct');
      if (optionIndex === detail.userAnswer && optionIndex !== detail.question.answer) classes.push('is-selected-wrong');
      return `
        <li class="${classes.join(' ')}">
          <span class="option-marker">${String.fromCharCode(65 + optionIndex)}</span>
          <span>${formatContent(option)}</span>
          ${optionIndex === detail.question.answer && optionIndex === detail.userAnswer
            ? `<strong>${escapeHtml(t('correctSelectedAnswer'))}</strong>`
            : optionIndex === detail.question.answer
              ? `<strong>${escapeHtml(t('correctAnswer'))}</strong>`
              : optionIndex === detail.userAnswer
                ? `<strong>${escapeHtml(t('selectedAnswer'))}</strong>`
                : ''}
        </li>
      `;
    }).join('');
    return `
      <article class="review-card">
        <h2>${escapeHtml(t('question'))} ${index + 1}</h2>
        <p class="review-question">${formatContent(detail.question.question)}</p>
        ${renderQuestionImage(detail.question.image)}
        <ul class="review-options">${options}</ul>
      </article>
    `;
  }).join('');

  APP.innerHTML = `
    <section class="results-page" aria-labelledby="results-title">
      <h1 id="results-title">${escapeHtml(result.passed ? t('passed') : t('notPassed'))}</h1>
      <p class="results-score">${escapeHtml(t('score'))}: ${result.score}%</p>
      <p class="results-summary">
        ${result.correct} ${escapeHtml(t('correct'))} ·
        ${result.incorrect} ${escapeHtml(t('incorrect'))} ·
        ${result.unanswered} ${escapeHtml(t('unanswered'))}
      </p>
      <div class="results-actions">
        <button class="button button-primary" id="retryQuiz" type="button">${escapeHtml(t('retry'))}</button>
        <a class="button button-secondary" href="#/">${escapeHtml(t('home'))}</a>
      </div>
      <h2 class="section-heading">${escapeHtml(t('review'))}</h2>
      <div class="review-list">${detailMarkup}</div>
    </section>
  `;
  document.getElementById('retryQuiz').addEventListener('click', () => {
    const quizId = STATE.activeQuizId;
    STATE.quiz = null;
    STATE.activeQuizId = null;
    location.hash = `#/quiz/${encodeURIComponent(quizId)}`;
  });
}

async function render() {
  const renderId = ++STATE.renderId;
  APP.setAttribute('aria-busy', 'true');
  try {
    const registry = await getRegistry();
    if (renderId !== STATE.renderId) return;
    const route = parseRoute();
    if (route.view === 'home') renderHome(registry);
    else if (route.view === 'category') renderCategory(registry, route.id);
    else if (route.view === 'allQuestions') await renderAllQuestions(registry, route.quizId, renderId);
    else if (route.view === 'quiz') await renderQuiz(registry, route.id, renderId);
    else if (route.view === 'results') renderResults();
    else location.hash = '#/';
  } catch (error) {
    if (renderId === STATE.renderId) renderError(error, render);
  } finally {
    if (renderId === STATE.renderId) APP.setAttribute('aria-busy', 'false');
  }
}

LANGUAGE_SELECT.addEventListener('change', () => {
  STATE.language = LANGUAGE_SELECT.value;
  document.documentElement.lang = STATE.language === 'np' ? 'ne' : 'en';
  saveLanguage();
  applyTheme(document.documentElement.dataset.theme);
  render();
});
THEME_TOGGLE.addEventListener('click', () => {
  const nextTheme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  delete document.documentElement.dataset.themePreference;
  applyTheme(nextTheme);
  saveTheme(nextTheme);
});
if (SYSTEM_THEME_QUERY?.addEventListener) SYSTEM_THEME_QUERY.addEventListener('change', handleSystemThemeChange);
else SYSTEM_THEME_QUERY?.addListener(handleSystemThemeChange);
window.addEventListener('hashchange', render);
loadSavedLanguage();
applyTheme(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
renderLoading();
render();
