import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const css = await readFile(new URL('../css/style.css', import.meta.url), 'utf8');
const labels = await readFile(new URL('../js/lang.js', import.meta.url), 'utf8');

function colorContrast(foreground, background) {
  const luminance = color => {
    const channels = color.match(/[a-f\d]{2}/gi).map(channel => parseInt(channel, 16) / 255);
    const values = channels.map(channel => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
    return 0.2126 * values[0] + 0.7152 * values[1] + 0.0722 * values[2];
  };
  const [light, dark] = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

test('static document has language, title, landmarks, and no zoom restriction', () => {
  assert.match(html, /<html lang="en">/);
  assert.match(html, /<title>[^<]+<\/title>/);
  for (const landmark of ['header', 'nav', 'main', 'footer']) assert.match(html, new RegExp(`<${landmark}\\b`));
  assert.doesNotMatch(html, /user-scalable\s*=\s*no|maximum-scale\s*=/i);
});

test('interactive controls have visible focus, hover, active, and disabled states', () => {
  assert.match(css, /:focus-visible\s*\{[^}]*outline:\s*3px/);
  assert.match(css, /\.choice-link:hover/);
  assert.match(css, /\.choice-link:active/);
  assert.match(css, /\.button:disabled/);
  assert.match(css, /select:hover/);
  assert.match(css, /select:active/);
  assert.match(css, /\.theme-toggle:hover/);
  assert.match(css, /\.theme-toggle:active/);
  assert.match(css, /\.theme-toggle\s*\{[^}]*min-height:\s*44px/);
  assert.match(css, /cursor:\s*not-allowed/);
  assert.match(css, /min-height:\s*(4[4-9]|[5-9]\d)px/);
});

test('review status labels appear below the answer text', () => {
  assert.match(css, /\.review-option\s*\{[^}]*display:\s*grid/);
  assert.match(css, /\.review-option\s*\{[^}]*grid-template-columns:\s*1\.75rem minmax\(0,\s*1fr\)/);
  assert.match(css, /\.review-option strong\s*\{[^}]*grid-column:\s*2/);
});

test('theme toggle is a localized native pressed button with persistent preference bootstrap', () => {
  assert.match(html, /<button[^>]*id="themeToggle"[^>]*type="button"[^>]*aria-pressed="false"/);
  assert.match(html, /localStorage\.getItem\('quiz-theme'\)/);
  assert.match(labels, /darkMode:\s*'Dark mode'/);
  assert.match(labels, /darkMode:\s*'गाढा मोड'/);
});

test('text color pairs used by both themes meet WCAG AA normal-text contrast', () => {
  const pairs = [
    ['text', 'surface'], ['text', 'page'], ['muted', 'surface'], ['muted', 'page'],
    ['text', 'blue-pale'], ['blue', 'surface'], ['blue-hover', 'surface'],
    ['green', 'surface'], ['red', 'surface'],
    ['text', 'green-pale'], ['green', 'green-pale'], ['text', 'red-pale'], ['red', 'red-pale'],
  ];
  const themeTokens = selector => {
    const rule = css.match(new RegExp(`${selector}\\s*\\{([^}]*)\\}`));
    assert.ok(rule, `color tokens exist for ${selector}`);
    return Object.fromEntries([...rule[1].matchAll(/--([\w-]+):\s*(#[\da-f]{6})/gi)].map(([, name, value]) => [name, value]));
  };
  for (const [name, selector] of [['light', ':root'], ['dark', ':root\\[data-theme="dark"\\]']]) {
    const variables = themeTokens(selector);
    for (const [foreground, background] of pairs) {
      assert.ok(colorContrast(variables[foreground], variables[background]) >= 4.5, `${name}: ${foreground} on ${background}`);
    }
    for (const buttonBackground of ['button-bg', 'button-hover', 'button-active']) {
      assert.ok(colorContrast('#ffffff', variables[buttonBackground]) >= 4.5, `${name}: white on ${buttonBackground}`);
    }
  }
});

test('visible interface labels contain no emoji or em dash', () => {
  assert.doesNotMatch(`${html}\n${labels}`, /\p{Extended_Pictographic}|—/u);
});
