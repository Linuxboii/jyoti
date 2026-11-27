// Run with: node --test tests/ascii.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toAscii, rowsFor, toText, contrastFactor, RAMPS } from '../ascii.js';

function gradient(cols) {
  const d = new Uint8ClampedArray(cols * 4);
  for (let x = 0; x < cols; x++) { const v = Math.round(x * 255 / (cols - 1)); d.set([v, v, v, 255], x * 4); }
  return d;
}
const base = { ramp: RAMPS.Classic, contrast: 0, brightness: 0, gamma: 1, invert: false, dither: false, lightBackground: false };

test('black to white maps across the whole ramp', () => {
  const { lines } = toAscii(gradient(10), 10, 1, base);
  assert.equal(lines[0], ' .:-=+*#%@');
});

test('invert and light background each flip the mapping', () => {
  assert.equal(toAscii(gradient(10), 10, 1, { ...base, invert: true }).lines[0], '@%#*+=-:. ');
  assert.equal(toAscii(gradient(10), 10, 1, { ...base, lightBackground: true }).lines[0], '@%#*+=-:. ');
  assert.equal(toAscii(gradient(10), 10, 1, { ...base, invert: true, lightBackground: true }).lines[0], ' .:-=+*#%@');
});

test('contrast factor is neutral at zero', () => {
  assert.ok(Math.abs(contrastFactor(0) - 1) < 1e-12);
  assert.ok(contrastFactor(50) > 1 && contrastFactor(-50) < 1);
});

test('brightness pushes everything to the densest glyph', () => {
  assert.equal(toAscii(gradient(10), 10, 1, { ...base, brightness: 100 }).lines[0], '@'.repeat(10));
});

test('dithering keeps the average level of a flat grey', () => {
  const cols = 40, rows = 20;
  const d = new Uint8ClampedArray(cols * rows * 4).fill(128);
  for (let i = 3; i < d.length; i += 4) d[i] = 255; // opaque
  const { indices } = toAscii(d, cols, rows, { ...base, ramp: ' #', dither: true });
  const mean = indices.reduce((a, b) => a + b, 0) / indices.length;
  assert.ok(Math.abs(mean - 128 / 255) < 0.05, `mean ${mean}`);
});

test('unicode ramps index by code point', () => {
  const { lines } = toAscii(gradient(5), 5, 1, { ...base, ramp: RAMPS.Blocks });
  assert.equal(lines[0], ' ░▒▓█');
});

test('rows preserve aspect for 0.6 wide glyphs', () => {
  assert.equal(rowsFor(100, 1600, 900, 0.6), 34);
  assert.equal(toText(['ab  ', ' c ']), 'ab\n c\n');
});
