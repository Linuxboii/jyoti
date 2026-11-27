# Jyoti

Live ASCII art from your webcam or any image, right in the browser. Tune the characters, contrast and colour, then export as text or PNG.

## The name

*Jyoti* (ज्योति) is Sanskrit for light, flame or radiance. The tool reads light and writes it back as letters.

## Features

- **Webcam** via `getUserMedia`, mirrored by default, with a frame-rate readout and **Freeze frame**.
- **Image input** from a file picker, drag and drop onto the stage, or paste from the clipboard. A built-in **test card** (sun, hills and a ten-step grey wedge) means there is always something to look at.
- **Graceful camera failures**: separate, actionable messages for blocked permission, no camera, a camera busy in another app, and insecure pages (the camera needs `https` or `localhost`). Each offers a way forward: try again or open an image.
- **Character ramps**: Classic, Fine (70 levels), Blocks, Dots, Binary, or type your own sparse-to-dense ramp. Unicode ramps are handled per code point.
- **Image controls**: columns (24 to 240), contrast, brightness, gamma, invert, and optional Floyd-Steinberg **dithering** across the ramp levels.
- **Colour modes**: Mono, Source (each glyph takes the colour of its pixel, batched into runs to keep drawing fast) and Tint. Background can be light on dark or ink on paper; the brightness mapping flips automatically so dense glyphs always read as the stronger tone.
- **Export**: copy text, download `.txt`, or download a 2x PNG.
- Correct aspect ratio: the glyph width of the loaded monospace face is measured, so circles stay round.
- Everything runs locally in the tab. Nothing is uploaded.
- Light and dark interface, keyboard accessible, responsive to 375px, honours `prefers-reduced-motion`.

## Run locally

```sh
python -m http.server 8000
# then visit http://localhost:8000
```

Browsers only allow camera access on secure origins, and `http://localhost` counts as one. Opening `index.html` straight from disk will not load the ES modules, so use the server. The folder is GitHub Pages ready (Pages serves over https, so the camera works there too).

Run the conversion tests (Node 18 or newer, nothing to install):

```sh
npm test        # or: node --test tests/ascii.test.mjs
```

```
$ npm test
# tests 7
# pass 7
# fail 0
```

## Usage examples

1. Press **Use camera** and allow access. Slide **Columns** to 80 for chunky letters or 200 for detail.
2. No camera, or you said no? Press **Open image**, or drop a photo onto the stage.
3. Pick **Blocks** and **Source** colour for a mosaic look, or **Binary** with **Dither** on for a newspaper halftone.
4. **Freeze frame**, then **Download PNG** or **Download .txt**.

A lit sphere converted with the Classic ramp at 44 columns, contrast 20 (this is the `.txt` export format):

```
            #######***+++=
         %%%%@%%%%%###**++===
      #%%@@@@@@@@@@%%##**++==--:
     #%%@@@@@@@@@@@%%##**++==---:
    ###%%@@@@@@@@@@%%##**++==--::.
   ***##%%%%%@%%%%%###**++===--::..
  =++****##########***+++==---::..
  ===+++++********++++===---::...
  ----===============----:::...
   ::::--------------::::...
    .....::::::::::.....
```

The converter is a plain module you can reuse:

```js
import { toAscii, toText, RAMPS } from './ascii.js';

const { lines } = toAscii(imageData.data, cols, rows, {
  ramp: RAMPS.Classic, contrast: 20, brightness: 0, gamma: 1,
  invert: false, dither: false, lightBackground: false,
});
console.log(toText(lines));
```

## License

MIT, copyright 2026 Sushanth Kasturi. See [LICENSE](LICENSE).
