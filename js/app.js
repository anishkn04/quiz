import { LANG, getUiLanguage } from './lang.js';
import { QuizEngine } from './quiz-engine.js';
import { escapeHtml, homeMarkup, languageSwitch, questionLanguage } from './home.js';

const APP = document.getElementById('app');
const THEME_TOGGLE = document.getElementById('themeToggle');
const SYSTEM_THEME_QUERY = window.matchMedia?.('(prefers-color-scheme: dark)') ?? null;
const STATUS = document.getElementById('status');
const CONFIRM = document.getElementById('confirmDialog');
const THEME_COLOR_META = document.querySelector('meta[name="theme-color"]');
const STATE = {
  // Question language of the quiz on screen.
  language: 'np',
  uiLanguage: 'en',
  registry: null,
  activeQuizId: null,
  quiz: null,
  renderId: 0,
};

let registryPromise;
let timerInterval;
const questionDataCache = new Map();

function t(key) {
  return LANG[STATE.uiLanguage][key] ?? LANG.en[key];
}

function applyLanguage(route) {
  const quizId = route.view === 'quiz' ? route.id
    : route.view === 'allQuestions' ? route.quizId
      : route.view === 'results' ? STATE.activeQuizId : null;
  STATE.language = quizId ? questionLanguage(quizId) : 'en';
  STATE.uiLanguage = getUiLanguage(STATE.language);
  document.documentElement.lang = STATE.uiLanguage === 'np' ? 'ne' : 'en';
  document.title = t('pageTitle');
  document.querySelector('.app-title').textContent = t('siteName');
  document.querySelector('.app-header nav').setAttribute('aria-label', t('navigation'));
  document.querySelector('.skip-link').textContent = t('skip');
  const footer = document.querySelector('.app-footer p');
  footer.replaceChildren(
    document.createTextNode(t('builtByBefore') ? `${t('builtByBefore')} ` : ''),
    Object.assign(document.createElement('a'), {
      href: 'https://anishkn.com.np/', target: '_blank', rel: 'noopener',
    }),
    document.createTextNode(t('builtByAfter')),
  );
  const link = footer.querySelector('a');
  link.append(Object.assign(document.createElement('span'), { lang: 'en', textContent: 'Anish Kumar Neupane' }));
  const notice = document.createElement('span');
  notice.className = 'visually-hidden';
  notice.textContent = ` ${t('newTab')}`;
  link.append(notice);
  applyTheme(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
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
      // Quiz ids are used in URLs and saved progress, so they must not repeat.
      if (quizzes.some(quiz => quiz.id === entry.id)) {
        throw new TypeError(`Quiz id ${entry.id} is used more than once.`);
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
  return { raw, categories, quizzes };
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

function saveLanguage(quizId, language) {
  try {
    localStorage.setItem(`quiz-lang:${quizId}`, language);
  } catch (error) {
    console.warn('Could not save the selected question language.', error);
  }
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  THEME_TOGGLE.setAttribute('aria-pressed', String(theme === 'dark'));
  THEME_TOGGLE.setAttribute('aria-label', t('darkMode'));
  THEME_TOGGLE.title = t('darkMode');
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

function localizedText(text) {
  return text?.[STATE.uiLanguage] || text?.en || text?.np || t('unavailableTranslation');
}

function formatContent(text) {
  if (STATE.language === 'en') {
    return `<span lang="${!text.en && text.np ? 'ne' : 'en'}">${escapeHtml(text.en || text.np || t('unavailableTranslation'))}</span>`;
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
  STATUS.textContent = message;
  APP.innerHTML = `<p class="loading">${escapeHtml(message)}</p>`;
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

// Saved attempts that still have time left, so the home view can offer to resume them.
function quizzesInProgress(registry) {
  return new Set(registry.quizzes.filter(quiz => {
    const saved = loadProgress(quiz.id);
    return saved && (quiz.timeLimitMinutes === null || Date.now() - saved.startTime < quiz.timeLimitMinutes * 60000);
  }).map(quiz => quiz.id));
}

function renderHome(registry, categoryId) {
  if (categoryId && !registry.categories.some(category => category.id === categoryId)) {
    location.hash = '#/';
    return;
  }
  // The static home is already usable while the registry is in flight.
  const controls = '.choice-page :is(a, button)';
  const index = [...APP.querySelectorAll(controls)].indexOf(document.activeElement);
  APP.innerHTML = homeMarkup(registry.raw, { categoryId, inProgress: quizzesInProgress(registry) });
  if (index >= 0) APP.querySelectorAll(controls)[index]?.focus({ preventScroll: true });
}

// Keep the static cards usable even before the registry has arrived.
function syncCardLanguage(card) {
  const lang = questionLanguage(card.querySelector('[data-quiz]').dataset.quiz);
  for (const item of card.querySelectorAll('[data-lang]')) {
    item.setAttribute('aria-pressed', String(item.dataset.lang === lang));
  }
  const study = card.querySelector('a[href^="guide/"]');
  if (study) {
    const path = study.getAttribute('href');
    study.setAttribute('href', path.replace(/^guide\/(en|ne)\//, `guide/${lang === 'np' ? 'ne' : 'en'}/`));
  }
}

const progressKey = quizId => `quiz-progress:${quizId}`;

function loadProgress(quizId) {
  try {
    return JSON.parse(localStorage.getItem(progressKey(quizId)));
  } catch (error) {
    console.warn('Could not read the saved test.', error);
    return null;
  }
}

function saveProgress() {
  try {
    if (STATE.quiz.submitted) localStorage.removeItem(progressKey(STATE.activeQuizId));
    else localStorage.setItem(progressKey(STATE.activeQuizId), JSON.stringify(STATE.quiz.snapshot()));
  } catch (error) {
    console.warn('Could not save the test in progress.', error);
  }
}

function confirmAction(message, confirmLabel) {
  CONFIRM.querySelector('p').textContent = message;
  CONFIRM.querySelector('[value="cancel"]').textContent = t('cancel');
  CONFIRM.querySelector('[value="ok"]').textContent = confirmLabel;
  CONFIRM.returnValue = '';
  CONFIRM.showModal();
  return new Promise(resolve => {
    CONFIRM.addEventListener('close', () => resolve(CONFIRM.returnValue === 'ok'), { once: true });
  });
}

function getQuestionData(path) {
  if (!questionDataCache.has(path)) {
    const promise = fetchJson(path).then(data => {
      if (!data || Array.isArray(data) || !Object.keys(data).length) throw new Error('Empty question bank.');
      return data;
    }).catch(error => {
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
  STATE.language = questionLanguage(config.id);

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
        <a class="back-link" href="#/">${escapeHtml(t('home'))}</a>
        <h1 id="all-title">${escapeHtml(localizedText(config.title))}</h1>
        <p class="all-questions-count">${escapeHtml(t('allQuestions'))} (${total})</p>
        ${languageSwitch(config.id, STATE.uiLanguage)}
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
  // A finished attempt is never reused: opening the test again starts a new one.
  if (STATE.activeQuizId !== config.id || !STATE.quiz || STATE.quiz.submitted) {
    renderLoading(t('loadingQuestions'));
    const questions = await getQuestionData(config.questionsFile);
    if (renderId !== STATE.renderId) return;
    const saved = loadProgress(config.id);
    STATE.quiz = (saved && QuizEngine.restore(questions, config, saved)) || new QuizEngine(questions, config);
    STATE.activeQuizId = config.id;
    STATE.gridOpen = false;
    STATE.wrongOnly = false;
    saveProgress();
  }
  STATE.language = questionLanguage(config.id);
  renderQuizUI();
}

async function finishQuiz() {
  const quiz = STATE.quiz;
  const unanswered = quiz.totalQuestions - quiz.answeredCount;
  if (unanswered && !await confirmAction(`${unanswered} ${t('unansweredConfirm')}`, t('finishNow'))) return;
  quiz.submit();
}

async function exitQuiz() {
  if (!await confirmAction(t('exitConfirm'), t('exitTest'))) return;
  clearInterval(timerInterval);
  try {
    localStorage.removeItem(progressKey(STATE.activeQuizId));
  } catch (error) {
    console.warn('Could not discard the saved test.', error);
  }
  STATE.quiz = null;
  STATE.activeQuizId = null;
  location.hash = '#/';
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
  const jumps = quiz.answers.map((answer, index) => `
    <button type="button" data-jump="${index}" class="${answer === null ? '' : 'answered'}"${index === current.index ? ' aria-current="step"' : ''}
      aria-label="${escapeHtml(t('question'))} ${index + 1}, ${escapeHtml(t(answer === null ? 'unanswered' : 'answered'))}">${index + 1}</button>
  `).join('');
  const timeLeft = quiz.getTimeLeft();
  const focused = APP.contains(document.activeElement) ? document.activeElement : null;
  const focusedOption = focused?.dataset.option;
  const focusedId = focused?.id;
  const focusedJump = focused?.dataset.jump;
  const focusedLanguage = focused?.dataset.lang;

  APP.innerHTML = `
    <section class="quiz-page" aria-labelledby="question-title">
      <div class="quiz-meta">
        <button class="button button-secondary button-small" id="exitQuiz" type="button">${escapeHtml(t('exitTest'))}</button>
        <p class="progress-label">${escapeHtml(t('question'))} ${current.index + 1} ${escapeHtml(t('of'))} ${quiz.totalQuestions}</p>
        ${timeLeft === null ? '' : `
          <p role="timer" class="timer${timeLeft <= 60 ? ' timer-warning' : ''}" id="quizTimer" aria-label="${escapeHtml(t('timeLeft'))}">
            <span id="timerText">${formatTime(timeLeft)}</span>
          </p>
        `}
      </div>
      <details class="question-grid"${STATE.gridOpen ? ' open' : ''}>
        <summary>${escapeHtml(t('answered'))}: ${quiz.answeredCount}/${quiz.totalQuestions}</summary>
        <div class="question-grid-list">${jumps}</div>
        <button class="button button-secondary button-small" id="finishEarly" type="button">${escapeHtml(t('finishNow'))}</button>
      </details>
      <progress class="quiz-progress" value="${quiz.answeredCount}" max="${quiz.totalQuestions}" aria-label="${escapeHtml(t('answered'))}"></progress>
      <article class="question-panel">
        ${languageSwitch(STATE.activeQuizId, STATE.uiLanguage)}
        <p class="question-number">${escapeHtml(t('question'))} ${current.number}</p>
        <h1 id="question-title" tabindex="-1">${questionText}</h1>
        ${renderQuestionImage(current.image)}
        <div class="answer-list">${options}</div>
      </article>
      <nav class="quiz-actions quiz-actions-fixed" aria-label="${escapeHtml(t('question'))}">
        ${current.index > 0 ? `<button class="button button-secondary" id="previousQuestion" type="button">${escapeHtml(t('previous'))}</button>` : ''}
        <button class="button button-primary" id="nextQuestion" type="button">${escapeHtml(current.isLast ? t('submit') : t('next'))}</button>
      </nav>
    </section>
  `;

  APP.querySelectorAll('.answer-option').forEach(button => {
    button.addEventListener('click', () => quiz.answer(Number(button.dataset.option)));
  });
  APP.querySelectorAll('[data-jump]').forEach(button => {
    button.addEventListener('click', () => {
      STATE.gridOpen = false;
      if (Number(button.dataset.jump) === quiz.currentIndex) renderQuizUI();
      else quiz.goTo(Number(button.dataset.jump));
    });
  });
  const grid = APP.querySelector('.question-grid');
  grid.addEventListener('toggle', () => { STATE.gridOpen = grid.open; });
  document.getElementById('exitQuiz').addEventListener('click', exitQuiz);
  document.getElementById('finishEarly').addEventListener('click', finishQuiz);
  document.getElementById('previousQuestion')?.addEventListener('click', () => quiz.prev());
  document.getElementById('nextQuestion').addEventListener('click', () => {
    if (current.isLast) finishQuiz();
    else quiz.next();
  });
  if (focusedLanguage !== undefined) {
    APP.querySelector(`[data-lang="${focusedLanguage}"]`).focus();
  } else if (focusedOption !== undefined) {
    APP.querySelector(`[data-option="${focusedOption}"]`).focus();
  } else if (focusedJump !== undefined || focusedId === 'previousQuestion' || focusedId === 'nextQuestion') {
    document.getElementById('question-title').focus();
  }
  quiz.onUpdate = () => {
    saveProgress();
    renderQuizUI();
  };
  quiz.onComplete = () => {
    clearInterval(timerInterval);
    saveProgress();
    if (CONFIRM.open) CONFIRM.close();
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
  STATE.language = questionLanguage(STATE.activeQuizId);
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
      <article class="review-card${detail.correct ? ' is-right' : ''}">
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
      ${languageSwitch(STATE.activeQuizId, STATE.uiLanguage)}
      <button class="button button-secondary button-small" id="wrongOnly" type="button" aria-pressed="${STATE.wrongOnly}">${escapeHtml(t('wrongOnly'))}</button>
      ${result.correct === result.total ? `<p class="nothing-wrong">${escapeHtml(t('nothingWrong'))}</p>` : ''}
      <div class="review-list${STATE.wrongOnly ? ' wrong-only' : ''}">${detailMarkup}</div>
    </section>
  `;
  document.getElementById('wrongOnly').addEventListener('click', event => {
    STATE.wrongOnly = !STATE.wrongOnly;
    event.currentTarget.setAttribute('aria-pressed', String(STATE.wrongOnly));
    APP.querySelector('.review-list').classList.toggle('wrong-only', STATE.wrongOnly);
  });
  document.getElementById('retryQuiz').addEventListener('click', () => {
    const quizId = STATE.activeQuizId;
    STATE.quiz = null;
    STATE.activeQuizId = null;
    location.hash = `#/quiz/${encodeURIComponent(quizId)}`;
  });
}

async function render({ moveFocus = false } = {}) {
  clearInterval(timerInterval);
  const renderId = ++STATE.renderId;
  const route = parseRoute();
  applyLanguage(route);
  APP.setAttribute('aria-busy', 'true');
  if (!STATE.registry) {
    if (route.view === 'home' && APP.querySelector('.choice-page')) {
      APP.querySelectorAll('.quiz-card').forEach(syncCardLanguage);
      STATUS.textContent = t('loading');
    } else renderLoading();
  }
  try {
    const registry = await getRegistry();
    if (renderId !== STATE.renderId) return;
    if (route.view === 'home') renderHome(registry);
    else if (route.view === 'category') renderHome(registry, route.id);
    else if (route.view === 'allQuestions') await renderAllQuestions(registry, route.quizId, renderId);
    else if (route.view === 'quiz') await renderQuiz(registry, route.id, renderId);
    else if (route.view === 'results') renderResults();
    else location.hash = '#/';
    if (renderId !== STATE.renderId) return;
    STATUS.textContent = APP.querySelector('h1')?.textContent ?? '';
    if (moveFocus) {
      APP.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  } catch (error) {
    if (renderId === STATE.renderId) {
      STATUS.textContent = '';
      renderError(error, () => render({ moveFocus: true }));
      document.getElementById('retryLoad').focus();
    }
  } finally {
    if (renderId === STATE.renderId) APP.setAttribute('aria-busy', 'false');
  }
}

// One handler for every language switch. Each switch names its own quiz.
APP.addEventListener('click', async event => {
  const button = event.target.closest('[data-lang]');
  if (!button) return;
  const { quiz, lang } = button.dataset;
  saveLanguage(quiz, lang);
  const card = button.closest('.quiz-card');
  if (card) return syncCardLanguage(card);
  const scroll = window.scrollY;
  const pending = render();
  const renderId = STATE.renderId;
  await pending;
  if (renderId !== STATE.renderId) return;
  window.scrollTo(0, scroll);
  APP.querySelector(`[data-quiz="${quiz}"][data-lang="${lang}"]`)?.focus({ preventScroll: true });
});
THEME_TOGGLE.addEventListener('click', () => {
  const nextTheme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  delete document.documentElement.dataset.themePreference;
  applyTheme(nextTheme);
  saveTheme(nextTheme);
});
if (SYSTEM_THEME_QUERY?.addEventListener) SYSTEM_THEME_QUERY.addEventListener('change', handleSystemThemeChange);
else SYSTEM_THEME_QUERY?.addListener(handleSystemThemeChange);
window.addEventListener('hashchange', () => {
  if (CONFIRM.open) CONFIRM.close();
  render({ moveFocus: true });
});
// The router owns the URL hash, so the skip link must not change it.
document.querySelector('.skip-link').addEventListener('click', event => {
  event.preventDefault();
  APP.focus();
});
applyTheme(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
// The static page already shows the home view.
render();
