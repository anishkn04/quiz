// Generates the study pages, sitemap.xml and the home block of index.html from data/.
// Run `node tools/build-pages.js` after changing questions, then commit the output.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LANG } from '../js/lang.js';
import { escapeHtml, homeMarkup, quizDisplayTitle, quizzesOf } from '../js/home.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const themeButton = label => `<button class="theme-toggle" id="themeToggle" type="button" aria-pressed="false" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}"><svg class="icon-moon" aria-hidden="true" viewBox="0 0 24 24"><path d="M21 14.5A8.5 8.5 0 0 1 9.5 3 8.5 8.5 0 1 0 21 14.5z"/></svg><svg class="icon-sun" aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/></svg></button>`;
const SITE = 'https://anishkn.com.np/quiz/';
const read = async file => JSON.parse(await readFile(path.join(root, file), 'utf8'));
const LANGUAGES = ['ne', 'en'];

// Study page labels. Topic-specific text lives in data/quizzes.json.
const TEXT = {
  en: {
    key: 'en', other: 'नेपाली',
    languageHelp: `    <p>Choose <a href="driving-license/category-a-k/">A/K for motorcycles and scooters</a> or <a href="driving-license/category-b/">B for cars, jeeps and vans</a>. Both collections include picture questions. Use the <a href="driving-license/traffic-signs/">traffic sign gallery</a> to practise recognising signs without reading the answer first.</p>`,
    topicHelp: `    <p>Pick one topic in your category and cover the answers as you read. Note the numbers of questions you miss so you can find them again. When you can explain each answer, try a timed round of 25 questions in 30 minutes.</p>`,
    categoryHelp: `    <p>The 500 questions are grouped into six topics. Start with <a href="vehicle-operation/">vehicle operation</a>, then practise with the <a href="../traffic-signs/">traffic sign pictures</a>. Try explaining what you would do on the road when you see each sign.</p>`,
    breadcrumb: 'Breadcrumb',
    rootTitle: 'Nepal driving test study guides',
    rootDescription: 'Study for the Nepal driving license written exam. Find questions and answers by vehicle category, or review traffic signs and their meanings.',
    categoryTitle: name => `${name}: written exam questions`,
    categoryDescription: name => `Review written exam questions and answers for ${name} in Nepal, then take a timed driving license practice test.`,
    sectionTitle: section => `${section}: questions and answers`,
    sectionDescription: (section, name, count) => `Review ${count} questions and answers on ${section.toLowerCase()} for the ${name} driving license written exam in Nepal.`,
    quizPractice: name => `${name} practice test`,
    officialLink: name => `Official question collection for ${name}`,
    count: n => `${n} questions`,
    practise: 'Start a timed practice test',
    formatHeading: 'Exam format',
  },
  ne: {
    key: 'np', other: 'English',
    languageHelp: `    <p>मोटरसाइकल वा स्कुटरका लागि <a href="driving-license/category-a-k/">वर्ग क/ट</a> र कार, जिप वा भ्यानका लागि <a href="driving-license/category-b/">वर्ग ख</a> छान्नुहोस्। दुवै वर्गका लागि <a href="driving-license/traffic-signs/">ट्राफिक संकेतका चित्र</a> हेरेर अर्थ सम्झने अभ्यास गर्नुहोस्।</p>`,
    topicHelp: `    <p>पहिले आफ्नो वर्गको एउटा विषय छान्नुहोस्। उत्तर हेर्नुअघि आफैँ प्रयास गर्नुहोस्। गल्ती भएका प्रश्नको नम्बर टिपेर फेरि हेर्नुहोस्। अन्त्यमा ३० मिनेटमा २५ वटा प्रश्न हल गर्ने अभ्यास गर्नुहोस्।</p>`,
    categoryHelp: `    <p>५०० प्रश्नलाई छ वटा विषयमा बाँडिएको छ। सुरुमा <a href="vehicle-operation/">सवारी सञ्चालन</a> पढ्नुहोस्। त्यसपछि <a href="../traffic-signs/">चित्रमा देखिएका संकेत</a> को अर्थ सम्झेर आफ्नो उत्तर जाँच्नुहोस्।</p>`,
    breadcrumb: 'पृष्ठको बाटो',
    rootTitle: 'सवारी लाइसेन्स लिखित परीक्षाको अध्ययन सामग्री',
    rootDescription: 'नेपालको सवारी लाइसेन्स लिखित परीक्षाका प्रश्न र उत्तर सवारीको वर्गअनुसार पढ्नुहोस्। ट्राफिक संकेत र तिनका अर्थ पनि हेर्न सक्नुहुन्छ।',
    categoryTitle: name => `${name}: लिखित परीक्षाका प्रश्न`,
    categoryDescription: name => `${name} का लागि सवारी लाइसेन्स लिखित परीक्षाका प्रश्न र उत्तर पढ्नुहोस् र समय तोकिएको अभ्यास परीक्षा दिनुहोस्।`,
    sectionTitle: section => `${section}: प्रश्न र उत्तर`,
    sectionDescription: (section, name, count) => `${name} को सवारी लाइसेन्स लिखित परीक्षाका लागि ${section} सम्बन्धी ${count} प्रश्न र उत्तर पढ्नुहोस्।`,
    quizPractice: name => `${name} को अभ्यास परीक्षा`,
    officialLink: name => `${name} को आधिकारिक प्रश्न संग्रह`,
    count: n => `${n} प्रश्न`,
    practise: 'समय तोकिएको अभ्यास परीक्षा सुरु गर्नुहोस्',
    formatHeading: 'परीक्षाको ढाँचा',
  },
};

const SUBJECTS = {
  'vehicle-operation': { en: 'Vehicle operation', np: 'सवारी सञ्चालन' },
  'vehicle-laws': { en: 'Vehicle laws and rules', np: 'सवारी ऐन तथा नियम' },
  'technical-knowledge': { en: 'Vehicle mechanics', np: 'सवारी साधनको प्राविधिक तथा यान्त्रिक ज्ञान' },
  'environment-pollution': { en: 'Environmental pollution', np: 'वातावरण प्रदूषण' },
  'accident-awareness': { en: 'Accident awareness', np: 'दुर्घटना सचेतना' },
  'traffic-signals': { en: 'Traffic signs and signals', np: 'ट्राफिक संकेत' },
};

// `route` is the path below guide/<lang>/, either empty or ending in a slash.
function page(lang, route, { title, description, crumbs, current, body, languages, searchTitle, resource = false, disclaimer }) {
  const text = TEXT[lang];
  const labels = LANG[text.key];
  const file = `guide/${lang}/${route}`;
  const up = '../'.repeat(file.split('/').length - 1);
  const alternate = other => `${SITE}guide/${other}/${route}`;
  const otherLang = languages.find(other => other !== lang);
  const canonical = `${SITE}${file}`;
  const fullTitle = searchTitle ?? title;
  const parents = [[labels.home, up], ...crumbs];
  const trail = [
    ...parents.map(([label, href]) => `<a class="back-link" href="${href}">${escapeHtml(label)}</a>`),
    `<span aria-current="page">${escapeHtml(current)}</span>`,
  ].join(' <span aria-hidden="true">/</span> ');
  const breadcrumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [...parents, [current, canonical]].map(([name, href], index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name,
      item: new URL(href, canonical).href,
    })),
  };
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(fullTitle)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <link rel="canonical" href="${canonical}">
${languages.length > 1 ? `${languages.map(other => `  <link rel="alternate" hreflang="${other}" href="${alternate(other)}">`).join('\n')}
  <link rel="alternate" hreflang="x-default" href="${alternate(languages[0])}">\n` : ''}  <meta property="og:title" content="${escapeHtml(fullTitle)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${canonical}">
  <meta property="og:image" content="${SITE}icons/preview.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <script type="application/ld+json">${JSON.stringify(resource ? [breadcrumbs, {
    '@context': 'https://schema.org', '@type': 'LearningResource',
    name: fullTitle, url: canonical, description, inLanguage: lang,
    learningResourceType: 'Study guide', isAccessibleForFree: true,
  }] : breadcrumbs).replace(/</g, '\\u003c')}</script>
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
    <nav aria-label="${text.breadcrumb}">${trail}</nav>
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

const practiceHref = (up, quiz) => `${up}#/quiz/${encodeURIComponent(quiz.id)}`;
const startButton = (text, up, quiz) => `    <a class="button button-primary guide-start" href="${practiceHref(up, quiz)}">${text.practise}</a>`;
const intro = description => `    <p>${escapeHtml(description)}</p>`;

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
    const labels = LANG[key];
    const topics = categories.filter(category => category.guide[lang]);
    if (!topics.length) continue;
    const add = (route, options) => files.set(`guide/${lang}/${route}index.html`, page(lang, route, options));

    add('', {
      title: text.rootTitle,
      description: text.rootDescription,
      crumbs: [],
      current: labels.allGuides,
      languages: LANGUAGES.filter(other => categories.some(category => category.guide[other])),
      body: [
        intro(text.rootDescription),
        text.languageHelp,
        links(topics.map(category => [category.guide[lang].indexTitle, `${category.slug}/`])),
      ].join('\n'),
    });

    for (const category of topics) {
      const meta = category.guide[lang];
      const common = {
        languages: LANGUAGES.filter(other => category.guide[other]),
        disclaimer: meta.disclaimer,
      };
      const base = `${category.slug}/`;
      const hasDiagrams = meta.diagramsTitle && category.quizzes.some(quiz => quiz.questions.some(([, q]) => q.image));
      const practiceLinks = up => links(category.quizzes.map(quiz => [
        text.quizPractice(quizDisplayTitle(quiz, key)), practiceHref(up, quiz),
      ]));

      add(base, {
        ...common,
        title: meta.indexTitle,
        description: meta.indexDescription,
        crumbs: [[labels.allGuides, '../']],
        current: meta.topic,
        body: [
          text.topicHelp,
          links([...category.quizzes.map(quiz => [quizDisplayTitle(quiz, key), `${quiz.slug}/`]), ...(hasDiagrams ? [[meta.diagramsTitle, 'traffic-signs/']] : [])]),
          practiceLinks('../../../'),
          meta.format ? `    <h2>${text.formatHeading}</h2>\n${meta.format.map(line => `    <p>${escapeHtml(line)}</p>`).join('\n')}` : '',
          ...category.quizzes.map(quiz => officialLink(text, quiz)),
        ].filter(Boolean).join('\n'),
      });

      for (const quiz of category.quizzes) {
        const name = quizDisplayTitle(quiz, key);
        const description = text.categoryDescription(name);
        const sections = quiz.sections.map(section => ({
          ...section,
          subject: SUBJECTS[section.slug]?.[key] ?? section.title[key],
          entries: quiz.questions.filter(([n]) => n >= section.questionRange[0] && n <= section.questionRange[1]),
        }));
        const crumbs = [[labels.allGuides, '../../'], [meta.topic, '../']];
        add(`${base}${quiz.slug}/`, {
          ...common,
          title: text.categoryTitle(name),
          searchTitle: lang === 'en' && quiz.slug === 'category-a-k'
            ? 'Category A/K written exam questions | Motorcycle & Scooter' : undefined,
          description,
          crumbs,
          current: name,
          body: [
            intro(description),
            text.categoryHelp,
            startButton(text, '../../../../', quiz),
            links(sections.map(s => [`${s.subject} (${text.count(s.entries.length)})`, `${s.slug}/`])),
            officialLink(text, quiz),
          ].filter(Boolean).join('\n'),
        });
        sections.forEach((section, index) => {
          const neighbours = [sections[index - 1], sections[index + 1]].filter(Boolean);
          add(`${base}${quiz.slug}/${section.slug}/`, {
            ...common,
            title: text.sectionTitle(section.subject),
            resource: true,
            searchTitle: lang === 'en'
              ? `${section.subject} questions | ${name.split(' (')[0]}`
              : `${section.subject.replace('सवारी साधनको प्राविधिक तथा यान्त्रिक ज्ञान', 'सवारीको यान्त्रिक ज्ञान')} प्रश्नोत्तर | ${name.split(' (')[0]}`,
            description: text.sectionDescription(section.subject, name, section.entries.length),
            crumbs: [[labels.allGuides, '../../../'], [meta.topic, '../../'], [name, '../']],
            current: section.subject,
            body: [
              startButton(text, '../../../../../', quiz),
              questionList(section.entries, key, '../../../../../'),
              links([
                ...neighbours.map(s => [s.subject, `../${s.slug}/`]),
                ...(hasDiagrams && section.slug === 'traffic-signals' ? [[meta.diagramsTitle, '../../traffic-signs/']] : []),
              ]),
            ].join('\n'),
          });
        });
      }

      if (hasDiagrams) {
        add(`${base}traffic-signs/`, {
          ...common,
          resource: true,
          title: meta.diagramsTitle,
          description: meta.diagramsDescription,
          crumbs: [[labels.allGuides, '../../'], [meta.topic, '../']],
          current: meta.diagramsLink || meta.diagramsTitle,
          // Categories that share one set of signs name the quiz to take it from, so none repeats.
          body: `${intro(meta.diagramsDescription)}
${practiceLinks('../../../../')}
    <ul class="sign-grid">\n${category.quizzes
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

  // Update the entry for each page when its content changes.
  const modified = await read('data/lastmod.json');
  const urls = [SITE, ...[...files.keys()].map(file => SITE + file.replace(/index\.html$/, ''))];
  files.set('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(url => `  <url><loc>${url}</loc>${modified[url.slice(SITE.length)] ? `<lastmod>${modified[url.slice(SITE.length)]}</lastmod>` : ''}</url>`).join('\n')}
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
