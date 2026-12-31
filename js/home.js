// Home view markup, shared by the app and tools/build-pages.js so the static
// page and the rendered one match. Everything comes from data/quizzes.json.
import { LANG } from './lang.js';

// The interface is English. Each quiz has its own question language, Nepali unless changed.
const DEFAULT_QUESTION_LANGUAGE = 'np';
export const QUESTION_LANGUAGES = [['np', 'नेपाली', 'ne'], ['en', 'English', 'en'], ['both', 'Both', 'en']];

export function questionLanguage(quizId) {
  // The page generator runs in Node, which has no saved choice.
  if (typeof window === 'undefined') return DEFAULT_QUESTION_LANGUAGE;
  try {
    const saved = localStorage.getItem(`quiz-lang:${quizId}`);
    if (QUESTION_LANGUAGES.some(([value]) => value === saved)) return saved;
  } catch {
    // Storage is blocked: use the default.
  }
  return DEFAULT_QUESTION_LANGUAGE;
}

export function languageSwitch(quizId, uiLanguage = 'en') {
  const current = questionLanguage(quizId);
  const buttons = QUESTION_LANGUAGES.map(([value, label, lang]) => `<button type="button" lang="${lang}" data-quiz="${escapeHtml(quizId)}" data-lang="${value}" aria-pressed="${value === current}">${label}</button>`).join('');
  return `<div class="language-switch" role="group" aria-label="${LANG[uiLanguage].questionLanguage}">${buttons}</div>`;
}

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

export function quizzesOf(category) {
  return category.subcategories?.length ? category.subcategories : [category];
}

export function quizDisplayTitle(quiz, key) {
  if (quiz.id !== 'ak') return quiz.title[key];
  return key === 'np' ? 'वर्ग क/ट (मोटरसाइकल र स्कुटर)' : 'Category A/K (Motorcycle and Scooter)';
}

export function homeMarkup(registry, { categoryId, inProgress = new Set() } = {}) {
  const text = LANG.en;
  const title = item => escapeHtml(item.en);
  const categories = registry.quizzes.filter(category => !categoryId || category.id === categoryId);

  const groups = categories.map(category => {
    const cards = quizzesOf(category).map(quiz => {
      const count = quiz.examQuestionCount ?? quiz.sections.reduce((sum, section) => sum + section.examCount, 0);
      const details = [
        `${count} questions`,
        quiz.timeLimitMinutes ? `${quiz.timeLimitMinutes} ${text.minutes}` : '',
      ].filter(Boolean).join(' · ');
      const id = encodeURIComponent(quiz.id);
      const guide = questionLanguage(quiz.id) === 'np' ? 'ne' : 'en';
      return `
        <article class="quiz-card">
          <div>
            <h3>${escapeHtml(quizDisplayTitle(quiz, 'en'))}</h3>
            <p class="choice-detail">${escapeHtml(details)}</p>
          </div>
          ${languageSwitch(quiz.id)}
          <div class="quiz-card-actions">
            <a class="button button-primary" href="#/quiz/${id}">${escapeHtml(inProgress.has(quiz.id) ? text.resumeTest : text.startTest)}</a>
            ${category.guide?.[guide] ? `<a class="button button-secondary" href="guide/${guide}/${category.slug}/${quiz.slug}/">${text.study}</a>` : ''}
            <a class="button button-secondary" href="#/quiz/${id}/all">${text.allQuestions}</a>
          </div>
        </article>`;
    }).join('');
    const signs = category.guide?.en?.diagramsTitle ? `
      <a class="choice-link signs-link" href="guide/en/${category.slug}/traffic-signs/">
        <span>${text.trafficSigns}</span>
        <span class="choice-detail">${text.trafficSignsDetail}</span>
      </a>` : '';
    return `
      <h2 class="section-heading">${title(category.title)}</h2>
      <div class="quiz-grid">${cards}</div>${signs}`;
  }).join('');
  const guideLinks = [['en', LANG.en], ['ne', LANG.np]]
    .filter(([lang]) => categories.some(category => category.guide?.[lang]))
    .map(([lang, labels]) => `<li><a href="guide/${lang}/" lang="${lang}" hreflang="${lang}">${escapeHtml(labels.guideLink)}</a></li>`)
    .join('\n        ');

  return `
    <section class="choice-page" aria-labelledby="page-title">
      ${categoryId ? `<a class="back-link" href="#/">${text.home}</a>` : ''}
      <h1 id="page-title">${escapeHtml(text.homeTitle)}</h1>
      <p>${escapeHtml(text.homeIntro)}</p>
      ${groups || `<p class="empty-state">${text.noQuizzes}</p>`}
      ${guideLinks ? `<ul class="study-links">
        ${guideLinks}
      </ul>` : ''}
      ${categoryId ? '' : `<details class="practice-help">
        <summary>How does the practice test work?</summary>
        <p>Choose A/K for motorcycles and scooters or B for cars, jeeps and vans. Each mock test gives you 30 minutes to answer 25 questions. Choose English, Nepali or both before you start.</p>
        <h3>Where do the questions come from?</h3>
        <p>Each category draws on 500 questions from Nepal’s Department of Transport Management 2082/83 question bank. Use All questions to work through the full set at your own pace.</p>
        <h3>How can I review before the written (likhit) exam?</h3>
        <p>Open the <a href="guide/en/driving-license/">English study guide</a> or <a lang="ne" href="guide/ne/driving-license/">लिखित परीक्षा अभ्यास</a> to review one topic at a time. For picture questions, try naming each traffic sign before reading its meaning.</p>
      </details>`}
    </section>`;
}
