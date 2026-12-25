// Generates the study pages, sitemap.xml and the home block of index.html from data/.
// Run `node tools/build-pages.js` after changing questions, then commit the output.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LANG } from '../js/lang.js';
import { escapeHtml, homeMarkup, quizzesOf } from '../js/home.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const themeButton = label => `<button class="theme-toggle" id="themeToggle" type="button" aria-pressed="false" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}"><svg class="icon-moon" aria-hidden="true" viewBox="0 0 24 24"><path d="M21 14.5A8.5 8.5 0 0 1 9.5 3 8.5 8.5 0 1 0 21 14.5z"/></svg><svg class="icon-sun" aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/></svg></button>`;
const SITE = 'https://anishkn.com.np/quiz/';
const read = async file => JSON.parse(await readFile(path.join(root, file), 'utf8'));
const LANGUAGES = ['ne', 'en'];

// Wording shared by every topic. Topic-specific text lives in data/quizzes.json.
const TEXT = {
  en: {
    key: 'en', other: 'नेपाली',
    categoryTitle: name => `${name} written exam questions`,
    categoryDescription: (topic, name) => `Subjects and questions for the ${topic} written exam, ${name}.`,
    sectionTitle: (section, name) => `${section}: ${name} questions and answers`,
    sectionDescription: (topic, section, name, count) => `${count} ${topic} questions with answers on ${section.toLowerCase()} for ${name}.`,
    rootDescription: 'Written exam questions and answers, arranged by topic and subject.',
    officialLink: name => `Official question collection for ${name}`,
    count: n => `${n} questions`,
    practise: 'Start a timed practice test',
    formatHeading: 'Exam format',
  },
  ne: {
    key: 'np', other: 'English',
    categoryTitle: name => `${name} लिखित परीक्षाका प्रश्न`,
    categoryDescription: (topic, name) => `${topic}: ${name} को लिखित परीक्षाका विषय र प्रश्नहरू।`,
    sectionTitle: (section, name) => `${section}: ${name} का प्रश्न र उत्तर`,
    sectionDescription: (topic, section, name, count) => `${topic}, ${name}: ${section} सम्बन्धी ${count} प्रश्न र तिनका उत्तर।`,
    rootDescription: 'लिखित परीक्षाका प्रश्न र उत्तर, विषय अनुसार।',
    officialLink: name => `${name} को आधिकारिक प्रश्न संग्रह`,
    count: n => `${n} प्रश्न`,
    practise: 'समय तोकिएको अभ्यास परीक्षा सुरु गर्नुहोस्',
    formatHeading: 'परीक्षाको ढाँचा',
  },
};

// `route` is the path below guide/<lang>/, either empty or ending in a slash.
function page(lang, route, { title, description, crumbs, body, languages, topic, disclaimer }) {
  const text = TEXT[lang];
  const labels = LANG[text.key];
  const file = `guide/${lang}/${route}`;
  const up = '../'.repeat(file.split('/').length - 1);
  const alternate = other => `${SITE}guide/${other}/${route}`;
  const otherLang = languages.find(other => other !== lang);
  const fullTitle = topic ? `${title} | ${topic}` : title;
  const trail = [[labels.home, `${up}`], ...crumbs]
    .map(([label, href]) => `<a class="back-link" href="${href}">${escapeHtml(label)}</a>`).join(' / ');
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(fullTitle)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <link rel="canonical" href="${SITE}${file}">
${languages.length > 1 ? `${languages.map(other => `  <link rel="alternate" hreflang="${other}" href="${alternate(other)}">`).join('\n')}
  <link rel="alternate" hreflang="x-default" href="${alternate(languages[0])}">\n` : ''}  <meta property="og:title" content="${escapeHtml(fullTitle)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${SITE}${file}">
  <meta property="og:image" content="${SITE}icons/preview.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <script>
    try {
      const saved = localStorage.getItem('quiz-theme');
      document.documentElement.dataset.theme = saved || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    } catch (error) {
      console.warn('Could not read the saved color theme.', error);
    }
  </script>
  <link rel="icon" href="${up}icons/icon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="${up}icons/apple-touch-icon.png">
  <link rel="stylesheet" href="${up}css/style.css">
</head>
<body>
  <header class="app-header">
    <nav aria-label="${escapeHtml(labels.allGuides)}"><a class="app-title" href="${up}">${escapeHtml(labels.siteName)}</a></nav>
    <div class="header-controls">
      ${themeButton(labels.darkMode)}
      ${otherLang ? `<a class="button button-secondary button-small" href="${up}guide/${otherLang}/${route}" hreflang="${otherLang}" lang="${otherLang}">${escapeHtml(text.other)}</a>` : ''}
    </div>
  </header>
  <main class="app-main guide">
    <nav aria-label="breadcrumb">${trail}</nav>
    <h1>${escapeHtml(title)}</h1>
${body}
  </main>
  <footer class="app-footer">
    ${disclaimer ? `<p>${escapeHtml(disclaimer)}</p>\n    ` : ''}<p>${escapeHtml(labels.builtByBefore)} <a href="https://anishkn.com.np/" target="_blank" rel="noopener">Anish Kumar Neupane<span class="visually-hidden"> ${escapeHtml(labels.newTab)}</span></a>${escapeHtml(labels.builtByAfter)}</p>
  </footer>
  <script type="module" src="${up}js/guide-theme.js"></script>
</body>
</html>
`;
}

const startButton = (text, href) => `    <a class="button button-primary guide-start" href="${href}">${text.practise}</a>`;

const officialLink = (text, quiz) => quiz.officialUrl
  ? `    <p><a href="${escapeHtml(quiz.officialUrl)}" rel="noopener">${escapeHtml(text.officialLink(quiz.title[text.key]))}</a></p>`
  : '';

const links = items => `    <ul class="study-links">\n${items.map(([label, href]) => `      <li><a href="${href}">${escapeHtml(label)}</a></li>`).join('\n')}\n    </ul>`;

function image(question, key, up) {
  if (!question.image) return '';
  const { src, alt, width, height } = question.image;
  return `<img class="question-image" src="${up}${escapeHtml(src)}" alt="${escapeHtml(alt[key])}" width="${width}" height="${height}" loading="lazy" decoding="async">`;
}

function questionList(entries, key, up) {
  const items = entries.map(([number, q]) => {
    const options = q[`options_${key}`].map((option, index) => {
      const correct = index === Number(q.answer);
      return `<li class="all-option${correct ? ' is-correct' : ''}"><span class="all-option-letter" aria-hidden="true">${String.fromCharCode(65 + index)}.</span><div class="all-option-text">${escapeHtml(option)}</div>${correct ? `<span class="all-answer-label">${escapeHtml(LANG[key].correctAnswer)}</span>` : ''}</li>`;
    }).join('');
    return `      <li class="all-question-item">
        <div class="all-question-heading"><span class="all-question-number">${number}</span><h2 class="all-question-prompt">${escapeHtml(q[`question_${key}`])}</h2>${image(q, key, up)}</div>
        <ol class="all-options" type="A">${options}</ol>
      </li>`;
  });
  return `    <ol class="all-question-list">\n${items.join('\n')}\n    </ol>`;
}

export async function buildPages() {
  const registry = await read('data/quizzes.json');
  const categories = await Promise.all(registry.quizzes.filter(category => category.guide).map(async category => ({
    ...category,
    quizzes: await Promise.all(quizzesOf(category).map(async quiz => ({
      ...quiz,
      questions: Object.entries(await read(quiz.questionsFile)).sort(([a], [b]) => a - b),
    }))),
  })));
  const files = new Map();

  for (const lang of LANGUAGES) {
    const text = TEXT[lang];
    const { key } = text;
    const topics = categories.filter(category => category.guide[lang]);
    if (!topics.length) continue;
    const add = (route, options) => files.set(`guide/${lang}/${route}index.html`, page(lang, route, options));

    add('', {
      title: LANG[key].allGuides,
      description: text.rootDescription,
      crumbs: [],
      languages: LANGUAGES.filter(other => categories.some(category => category.guide[other])),
      body: links(topics.map(category => [category.guide[lang].indexTitle, `${category.slug}/`])),
    });

    for (const category of topics) {
      const meta = category.guide[lang];
      const common = {
        languages: LANGUAGES.filter(other => category.guide[other]),
        topic: meta.topic,
        disclaimer: meta.disclaimer,
      };
      const base = `${category.slug}/`;
      const hasDiagrams = meta.diagramsTitle && category.quizzes.some(quiz => quiz.questions.some(([, q]) => q.image));
      const home = [LANG[key].allGuides, '../'];

      add(base, {
        ...common,
        title: meta.indexTitle,
        description: meta.indexDescription,
        crumbs: [home],
        body: [
          links([...category.quizzes.map(quiz => [quiz.title[key], `${quiz.slug}/`]), ...(hasDiagrams ? [[meta.diagramsTitle, 'traffic-signs/']] : [])]),
          meta.format ? `    <h2>${text.formatHeading}</h2>\n${meta.format.map(line => `    <p>${escapeHtml(line)}</p>`).join('\n')}` : '',
          ...category.quizzes.map(quiz => officialLink(text, quiz)),
        ].filter(Boolean).join('\n'),
      });

      for (const quiz of category.quizzes) {
        const name = quiz.title[key];
        const sections = quiz.sections.map(section => ({
          ...section,
          entries: quiz.questions.filter(([n]) => n >= section.questionRange[0] && n <= section.questionRange[1]),
        }));
        const crumbs = [[LANG[key].allGuides, '../../'], [meta.topic, '../']];
        add(`${base}${quiz.slug}/`, {
          ...common,
          title: text.categoryTitle(name),
          description: text.categoryDescription(meta.topic, name),
          crumbs,
          body: [
            startButton(text, `../../../../#/quiz/${quiz.id}`),
            links(sections.map(s => [`${s.title[key]} (${text.count(s.entries.length)})`, `${s.slug}/`])),
            officialLink(text, quiz),
          ].filter(Boolean).join('\n'),
        });
        sections.forEach((section, index) => {
          const neighbours = [sections[index - 1], sections[index + 1]].filter(Boolean);
          add(`${base}${quiz.slug}/${section.slug}/`, {
            ...common,
            title: text.sectionTitle(section.title[key], name),
            description: text.sectionDescription(meta.topic, section.title[key], name, section.entries.length),
            crumbs: [[LANG[key].allGuides, '../../../'], [meta.topic, '../../'], [name, '../']],
            body: [
              startButton(text, `../../../../../#/quiz/${quiz.id}`),
              questionList(section.entries, key, '../../../../../'),
              links(neighbours.map(s => [s.title[key], `../${s.slug}/`])),
            ].join('\n'),
          });
        });
      }

      if (hasDiagrams) {
        add(`${base}traffic-signs/`, {
          ...common,
          title: meta.diagramsTitle,
          description: meta.diagramsDescription,
          crumbs: [[LANG[key].allGuides, '../../'], [meta.topic, '../']],
          // Categories that share one set of signs name the quiz to take it from, so none repeats.
          body: `    <ul class="sign-grid">\n${category.quizzes
            .filter(quiz => !category.signSource || quiz.id === category.signSource)
            .flatMap(quiz => quiz.questions.filter(([, q]) => q.image))
            .map(([, q]) => `      <li>${image(q, key, '../../../../')}<p><strong>${escapeHtml(q[`options_${key}`][q.answer])}</strong></p></li>`)
            .join('\n')}\n    </ul>`,
        });
      }
    }
  }

  // The static copy of the home view in index.html, so it shows before the script runs.
  const index = await readFile(path.join(root, 'index.html'), 'utf8');
  const markers = /(<!-- home:start -->)[\s\S]*?(\n {4}<!-- home:end -->)/;
  if (!markers.test(index)) throw new Error('index.html is missing the home markers.');
  const home = homeMarkup(registry).replace(/[ \t]+$/gm, '');

  const urls = [SITE, ...[...files.keys()].map(file => SITE + file.replace(/index\.html$/, ''))];
  files.set('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(url => `  <url><loc>${url}</loc></url>`).join('\n')}
</urlset>
`);
  files.set('index.html', index.replace(markers, (match, start, end) => `${start}${home}${end}`));
  return files;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const files = await buildPages();
  await rm(path.join(root, 'guide'), { recursive: true, force: true });
  for (const [file, content] of files) {
    await mkdir(path.dirname(path.join(root, file)), { recursive: true });
    await writeFile(path.join(root, file), content);
  }
  console.log(`Wrote ${files.size} files.`);
}
