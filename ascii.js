// Jyoti conversion core: RGBA pixels -> character grid. Pure functions, no DOM.

export const RAMPS = {
  Classic: ' .:-=+*#%@',
  Fine: ' .\'`^",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$',
  Blocks: ' ░▒▓█',
  Dots: ' ·:•●',
  Binary: ' #',
};

// Contrast in -100..100 mapped to the classic 259 formula on a 0..255 scale.
export function contrastFactor(c) {
  const v = Math.max(-99.5, Math.min(99.5, c)) * 2.55;
  return (259 * (v + 255)) / (255 * (259 - v));
}

/**
 * Convert RGBA pixel data (one pixel per output character) to a character grid.
 * @param {Uint8ClampedArray} data RGBA, length cols*rows*4
 * @param {number} cols
 * @param {number} rows
 * @param {object} o { ramp, contrast, brightness, gamma, invert, dither, lightBackground }
 * @returns {{ lines: string[], indices: Uint16Array }}
 */
export function toAscii(data, cols, rows, o) {
  const ramp = Array.from(o.ramp && o.ramp.length ? o.ramp : RAMPS.Classic);
  const levels = ramp.length - 1;
  const n = cols * rows;
  const lum = new Float32Array(n);
  const cf = contrastFactor(o.contrast || 0);
  const bright = (o.brightness || 0) / 100;
  const gamma = o.gamma > 0 ? o.gamma : 1;
  // On a light background a dense glyph reads as dark, so flip the mapping there.
  const flip = !!o.invert !== !!o.lightBackground;
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    let l = (0.2126 * data[p] + 0.7152 * data[p + 1] + 0.0722 * data[p + 2]) / 255;
    const a = data[p + 3] / 255;
    l = l * a; // transparent pixels count as black
    l = (cf * (l * 255 - 128) + 128) / 255 + bright;
    l = l < 0 ? 0 : l > 1 ? 1 : l;
    l = Math.pow(l, 1 / gamma);
    lum[i] = flip ? 1 - l : l;
  }
  const indices = new Uint16Array(n);
  if (o.dither && levels > 0) {
    // Floyd-Steinberg error diffusion onto the ramp levels
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        const v = Math.min(1, Math.max(0, lum[i]));
        const q = Math.round(v * levels);
        indices[i] = q;
        const err = v - q / levels;
        if (x + 1 < cols) lum[i + 1] += err * 7 / 16;
        if (y + 1 < rows) {
          if (x > 0) lum[i + cols - 1] += err * 3 / 16;
          lum[i + cols] += err * 5 / 16;
          if (x + 1 < cols) lum[i + cols + 1] += err * 1 / 16;
        }
      }
    }
  } else {
    for (let i = 0; i < n; i++) indices[i] = Math.min(levels, Math.round(lum[i] * levels));
  }
  const lines = new Array(rows);
  for (let y = 0; y < rows; y++) {
    let s = '';
    for (let x = 0; x < cols; x++) s += ramp[indices[y * cols + x]];
    lines[y] = s;
  }
  return { lines, indices, ramp };
}

// Rows needed so that characters of the given width/height ratio preserve the source aspect.
export function rowsFor(cols, srcW, srcH, charAspect) {
  if (!srcW || !srcH) return 1;
  return Math.max(1, Math.round(cols * (srcH / srcW) * charAspect));
}

export function toText(lines) {
  return lines.map(l => l.replace(/\s+$/, '')).join('\n') + '\n';
}
