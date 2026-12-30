import { access, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = relativePath => readFile(path.join(root, relativePath), 'utf8');

async function requireFile(relativePath) {
  try {
    await access(path.join(root, relativePath));
  } catch {
    throw new Error(`Required static file is missing: ${relativePath}`);
  }
}

const html = await read('index.html');
const css = await read('css/style.css');
const registry = JSON.parse(await read('data/quizzes.json'));
await requireFile('js/app.js');
await requireFile('js/lang.js');
await requireFile('js/quiz-engine.js');
await requireFile('js/home.js');
for (const [, file] of css.matchAll(/url\("\.\.\/(fonts\/[^"]+)"\)/g)) {
  await requireFile(file);
}

for (const [, href] of html.matchAll(/<link[^>]+href="(css\/[^"]+)"/g)) {
  await requireFile(href);
}
for (const [, src] of html.matchAll(/<script[^>]+src="([^"]+)"/g)) {
  if (!/^https?:/.test(src)) await requireFile(src);
}
const icons = [...html.matchAll(/<link rel="(?:icon|apple-touch-icon)" href="([^"]+)"/g)].map(match => match[1]);
if (!icons.length) {
  throw new Error('Declare an icon to avoid an implicit /favicon.ico request.');
}
for (const icon of icons) await requireFile(icon);
if (!registry || !Array.isArray(registry.quizzes)) {
  throw new Error('data/quizzes.json must contain a quizzes array.');
}

let checkedQuestions = 0;
const quizIds = registry.quizzes.flatMap(category => (category.subcategories ?? [category]).map(quiz => quiz.id));
if (new Set(quizIds).size !== quizIds.length) {
  throw new Error('Quiz ids must be unique across categories.');
}
for (const category of registry.quizzes) {
  const entries = Array.isArray(category.subcategories) && category.subcategories.length
    ? category.subcategories
    : [category];
  for (const quiz of entries) {
    const data = JSON.parse(await read(quiz.questionsFile));
    const languages = quiz.languages || category.languages || ['en'];
    const sections = quiz.sections || [];
    const expectedExamCount = sections.reduce((total, section) => total + section.examCount, 0);
    const expected = quiz.check ?? {};
    const [firstDiagram, lastDiagram] = expected.diagramRange ?? [1, 0];
    if (expected.questions && Object.keys(data).length !== expected.questions) {
      throw new Error(`Quiz ${quiz.id} must include all ${expected.questions} source questions.`);
    }
    if (quiz.examQuestionCount !== undefined && expectedExamCount !== quiz.examQuestionCount) {
      throw new Error(`Exam counts do not match for quiz ${quiz.id}.`);
    }

    for (const section of sections) {
      const [start, end] = section.questionRange || [];
      if (!Number.isInteger(start) || !Number.isInteger(end) || end < start || end - start + 1 !== section.pool) {
        throw new Error(`Invalid question range for section ${section.id}.`);
      }
    }

    let imageCount = 0;
    for (const [number, question] of Object.entries(data)) {
      if (!Number.isInteger(Number(number)) || Number(number) < 1) {
        throw new Error(`Question number ${number} in ${quiz.id} is not a positive whole number.`);
      }
      const optionCount = Array.isArray(question.options_en) ? question.options_en.length : 0;
      if (optionCount < 2) {
        throw new Error(`Question ${number} in ${quiz.id} needs at least two English options.`);
      }
      const answer = Number(question.answer);
      if (!Number.isInteger(answer) || answer < 0 || answer >= optionCount) {
        throw new Error(`Question ${number} in ${quiz.id} has an invalid answer key.`);
      }
      if (languages.includes('en') && (!question.question_en?.trim() || question.options_en.some(option => !option.trim()))) {
        throw new Error(`Question ${number} in ${quiz.id} is missing English content.`);
      }
      if (languages.includes('np') && (!question.question_np?.trim() || !Array.isArray(question.options_np) || question.options_np.length !== optionCount || question.options_np.some(option => !option.trim()))) {
        throw new Error(`Question ${number} in ${quiz.id} is missing Nepali content.`);
      }
      if (Number(number) >= firstDiagram && Number(number) <= lastDiagram && !question.image) {
        throw new Error(`Question ${number} in ${quiz.id} is missing its source diagram.`);
      }
      if (question.image) {
        const { src, alt, width, height } = question.image;
        if (!src?.startsWith('data/') || src.includes('..') || !alt?.en?.trim() || !alt?.np?.trim()
            || !Number.isInteger(width) || width <= 0 || !Number.isInteger(height) || height <= 0) {
          throw new Error(`Question ${number} in ${quiz.id} has invalid image metadata.`);
        }
        await requireFile(src);
        imageCount++;
      }
      const matchingSections = sections.filter(section => {
        const [start, end] = section.questionRange;
        return Number(number) >= start && Number(number) <= end;
      });
      if (matchingSections.length !== 1) {
        throw new Error(`Question ${number} in ${quiz.id} must belong to one section.`);
      }
      checkedQuestions++;
    }
    if (expected.diagrams !== undefined && imageCount !== expected.diagrams) {
      throw new Error(`Quiz ${quiz.id} must include all ${expected.diagrams} source diagrams.`);
    }
  }
}

const contrastRatio = (foreground, background) => {
  const luminance = color => {
    const channels = color.match(/[a-f\d]{2}/gi).map(channel => parseInt(channel, 16) / 255);
    const linear = channels.map(channel => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
  };
  const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
};
const themeTokens = selector => {
  const rule = css.match(new RegExp(`${selector}\\s*\\{([^}]*)\\}`));
  if (!rule) throw new Error(`Missing color tokens for ${selector}.`);
  return Object.fromEntries([...rule[1].matchAll(/--([\w-]+):\s*(#[\da-f]{6})/gi)].map(([, name, value]) => [name, value]));
};
const contrastPairs = [
  ['text', 'surface'], ['text', 'page'], ['muted', 'surface'], ['muted', 'page'],
  ['text', 'blue-pale'], ['blue', 'surface'], ['blue-hover', 'surface'],
  ['green', 'surface'], ['red', 'surface'],
  ['text', 'green-pale'], ['green', 'green-pale'], ['text', 'red-pale'], ['red', 'red-pale'],
  ['blue', 'page'], ['blue', 'blue-pale'], ['blue-hover', 'page'], ['muted', 'green-pale'],
];
for (const [name, selector] of [['light', ':root'], ['dark', ':root\\[data-theme="dark"\\]']]) {
  const variables = themeTokens(selector);
  for (const [foreground, background] of contrastPairs) {
    if (contrastRatio(variables[foreground], variables[background]) < 4.5) {
      throw new Error(`WCAG AA contrast failed in ${name} mode for --${foreground} on --${background}.`);
    }
  }
  for (const buttonBackground of ['button-bg', 'button-hover', 'button-active']) {
    if (contrastRatio('#ffffff', variables[buttonBackground]) < 4.5) {
      throw new Error(`WCAG AA contrast failed in ${name} mode for white text on --${buttonBackground}.`);
    }
  }
}

console.log(`Static site check passed: ${checkedQuestions} questions, their local diagrams, and WCAG AA text pairs in both themes.`);

const { buildPages } = await import('../tools/build-pages.js');
for (const [file, content] of await buildPages()) {
  if (await read(file).catch(() => null) !== content) {
    throw new Error(`${file} is out of date. Run node tools/build-pages.js.`);
  }
}
