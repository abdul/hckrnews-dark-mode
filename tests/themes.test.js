const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');

require('../themes.js');

const COLOR_KEYS = ['bg', 'surface', 'text', 'accent', 'link', 'visited', 'hover'];
const MIN_CONTRAST = 4.5; // WCAG 2.1 AA for normal text

function luminance(hex) {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

for (const [id, theme] of Object.entries(HCKR_THEMES)) {
  test(`theme ${id} is complete and readable`, () => {
    assert.deepEqual(Object.keys(theme), ['name', ...COLOR_KEYS]);
    for (const key of COLOR_KEYS) assert.match(theme[key], /^#[0-9a-f]{6}$/, key);
    assert.notEqual(theme.link, theme.visited);

    for (const key of ['text', 'accent', 'link', 'visited', 'hover']) {
      for (const background of ['bg', 'surface']) {
        const ratio = contrast(theme[key], theme[background]);
        assert.ok(ratio >= MIN_CONTRAST, `${key} on ${background} is ${ratio.toFixed(2)}:1, needs ${MIN_CONTRAST}:1`);
      }
    }
  });
}

test('README lists every theme and the right count', () => {
  const readme = readFileSync(join(__dirname, '../README.md'), 'utf8');
  for (const { name } of Object.values(HCKR_THEMES)) assert.ok(readme.includes(`**${name}**`), name);
  assert.ok(readme.includes(`**${Object.keys(HCKR_THEMES).length} themes**`));
});
