// Jyoti UI: sources (camera, image, test card), settings, rendering and export.
import { RAMPS, toAscii, rowsFor, toText } from './ascii.js';

const $ = (s, r = document) => r.querySelector(s);

/* ---------------- settings ---------------- */
const STORE = 'jyoti-settings-v1';
const settings = {
  ramp: RAMPS.Classic, cols: 120, contrast: 20, brightness: 0, gamma: 1,
  invert: false, dither: false, mirror: true, mode: 'mono', tint: '#f2c230', bg: 'dark',
};
try { Object.assign(settings, JSON.parse(localStorage.getItem(STORE) || '{}')); } catch (e) { /* ignore */ }
function save() { try { localStorage.setItem(STORE, JSON.stringify(settings)); } catch (e) { /* ignore */ } }

/* ---------------- elements ---------------- */
const out = $('#out'), octx = out.getContext('2d');
const stage = $('#stage');
const video = $('#video');
const sample = document.createElement('canvas');
const sctx = sample.getContext('2d', { willReadFrequently: true });
const notice = $('#notice'), noticeText = $('#noticeText');
const toastEl = $('#toast');
let toastTimer = 0;
function toast(msg) {
  toastEl.textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.textContent = ''; }, 3000);
}

/* ---------------- source state ---------------- */
// kind: 'test' | 'image' | 'camera'
let source = { kind: 'test', el: null, w: 0, h: 0, label: 'Test card' };
let stream = null;
let frozen = false;
let latest = { lines: [], colors: null, cols: 0, rows: 0 };

function makeTestCard() {
  const c = document.createElement('canvas');
  c.width = 960; c.height = 600;
  const g = c.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, 600);
  sky.addColorStop(0, '#0d2742'); sky.addColorStop(1, '#3f79b0');
  g.fillStyle = sky; g.fillRect(0, 0, 960, 600);
  // sun
  const sun = g.createRadialGradient(640, 250, 10, 640, 250, 210);
  sun.addColorStop(0, '#fff7d1'); sun.addColorStop(0.35, '#f2c230'); sun.addColorStop(1, 'rgba(242,194,48,0)');
  g.fillStyle = sun; g.beginPath(); g.arc(640, 250, 210, 0, Math.PI * 2); g.fill();
  // hills
  g.fillStyle = '#071a2e';
  g.beginPath(); g.moveTo(0, 600); g.lineTo(0, 430);
  for (let x = 0; x <= 960; x += 20) g.lineTo(x, 430 - Math.sin(x / 130) * 60 - Math.sin(x / 47) * 14);
  g.lineTo(960, 600); g.closePath(); g.fill();
  // grey step wedge
  for (let i = 0; i < 10; i++) { const v = Math.round(i * 255 / 9); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(60 + i * 40, 500, 40, 60); }
  // title
  g.fillStyle = '#f3f7fa';
  g.font = '900 150px Archivo, Arial, sans-serif';
  g.textBaseline = 'top';
  g.fillText('JYOTI', 60, 70);
  return c;
}

function setSource(next) {
  if (source.kind === 'camera' && next.kind !== 'camera') stopCamera();
  source = next;
  $('#srcLabel').textContent = next.label;
  const isCam = next.kind === 'camera';
  $('#freezeBtn').disabled = !isCam;
  frozen = false;
  $('#freezeBtn').setAttribute('aria-pressed', 'false');
  $('#freezeBtn').textContent = 'Freeze frame';
  hideNotice();
  render();
}

/* ---------------- camera ---------------- */
function showNotice(text, canRetry = true) {
  noticeText.textContent = text;
  $('#retryCam').hidden = !canRetry;
  notice.hidden = false;
}
function hideNotice() { notice.hidden = true; }

function stopCamera() {
  if (stream) stream.getTracks().forEach(t => t.stop());
  stream = null;
  video.srcObject = null;
  $('#camBtn').textContent = 'Use camera';
}

async function startCamera() {
  if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    showNotice('The camera only works on a secure page. Serve this folder with "python -m http.server" and open http://localhost:8000, or open an image instead.', false);
    return;
  }
  $('#camBtn').disabled = true;
  $('#camBtn').textContent = 'Waiting for permission';
  try {
    const s = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' }, audio: false });
    stopCamera();
    stream = s;
    video.srcObject = s;
    await video.play();
    await new Promise(res => (video.videoWidth ? res() : video.addEventListener('loadedmetadata', res, { once: true })));
    const track = s.getVideoTracks()[0];
    track.addEventListener('ended', () => {
      if (source.kind === 'camera') { showNotice('The camera stopped sending video. It may have been unplugged or taken by another app.'); stopCamera(); }
    });
    setSource({ kind: 'camera', el: video, w: video.videoWidth, h: video.videoHeight, label: track.label || 'Camera' });
    $('#camBtn').textContent = 'Stop camera';
    loop();
  } catch (err) {
    stopCamera();
    const name = err && err.name;
    if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') {
      showNotice('Camera access is blocked for this page. Allow the camera in your browser’s site settings, then try again. Or open an image to convert instead.');
    } else if (name === 'NotFoundError' || name === 'OverconstrainedError' || name === 'DevicesNotFoundError') {
      showNotice('No camera was found on this device. Open an image to convert instead.', false);
    } else if (name === 'NotReadableError' || name === 'TrackStartError') {
      showNotice('The camera is busy in another app. Close that app and try again, or open an image.');
    } else if (name === 'AbortError') {
      showNotice('The camera did not start. Try again, or open an image.');
    } else {
      showNotice(`The camera could not start (${name || 'unknown error'}). Try again, or open an image.`);
    }
  } finally {
    $('#camBtn').disabled = false;
    if (!stream) $('#camBtn').textContent = 'Use camera';
  }
}

$('#camBtn').addEventListener('click', () => {
  if (stream) { setSource({ kind: 'test', el: testCard, w: testCard.width, h: testCard.height, label: 'Test card' }); toast('Camera stopped.'); }
  else startCamera();
});
$('#retryCam').addEventListener('click', startCamera);

/* ---------------- images ---------------- */
function loadImageFile(file) {
  if (!file) return;
  if (!file.type.startsWith('image/')) { toast(`"${file.name}" is not an image. Choose a PNG, JPEG, GIF or WebP file.`); return; }
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    setSource({ kind: 'image', el: img, w: img.naturalWidth, h: img.naturalHeight, label: file.name });
    URL.revokeObjectURL(url);
  };
  img.onerror = () => { URL.revokeObjectURL(url); toast(`"${file.name}" could not be decoded. Try another image.`); };
  img.src = url;
}
for (const id of ['#fileInput', '#fileInput2']) {
  $(id).addEventListener('change', e => { loadImageFile(e.target.files[0]); e.target.value = ''; });
}
const drop = $('#drop');
let dragDepth = 0;
stage.addEventListener('dragenter', e => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); dragDepth++; drop.hidden = false; } });
stage.addEventListener('dragover', e => { if ([...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
stage.addEventListener('dragleave', () => { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) drop.hidden = true; });
stage.addEventListener('drop', e => {
  e.preventDefault(); dragDepth = 0; drop.hidden = true;
  loadImageFile(e.dataTransfer.files[0]);
});
window.addEventListener('paste', e => {
  const item = [...(e.clipboardData?.items || [])].find(i => i.type.startsWith('image/'));
  if (item) loadImageFile(item.getAsFile());
});

const testCard = makeTestCard();
$('#testBtn').addEventListener('click', () => setSource({ kind: 'test', el: testCard, w: testCard.width, h: testCard.height, label: 'Test card' }));

/* ---------------- rendering ---------------- */
let charAspect = 0.6; // glyph advance / line height, measured once fonts load
const LINE = 1.0;     // line height in ems
function measureFont() {
  octx.font = '100px "DM Mono", Consolas, monospace';
  const w = octx.measureText('M').width;
  if (w > 0) charAspect = (w / 100) / LINE;
}

const cssVar = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

function process() {
  if (!source.el || !source.w) return;
  const cols = settings.cols;
  const rows = rowsFor(cols, source.w, source.h, charAspect);
  if (sample.width !== cols || sample.height !== rows) { sample.width = cols; sample.height = rows; }
  sctx.save();
  sctx.clearRect(0, 0, cols, rows);
  if (source.kind === 'camera' && settings.mirror) { sctx.translate(cols, 0); sctx.scale(-1, 1); }
  sctx.imageSmoothingQuality = 'high';
  sctx.drawImage(source.el, 0, 0, cols, rows);
  sctx.restore();
  const { data } = sctx.getImageData(0, 0, cols, rows);
  const res = toAscii(data, cols, rows, {
    ramp: settings.ramp, contrast: settings.contrast, brightness: settings.brightness, gamma: settings.gamma,
    invert: settings.invert, dither: settings.dither, lightBackground: settings.bg === 'light',
  });
  latest = { lines: res.lines, ramp: res.ramp, indices: res.indices, colors: settings.mode === 'color' ? data : null, cols, rows };
  $('#dims').textContent = `${cols} by ${rows} characters`;
}

function paint(ctx, scale, fitWidth) {
  const { lines, cols, rows, colors, ramp, indices } = latest;
  if (!cols) return;
  const fontPx = fitWidth ? Math.max(4, Math.min(22, fitWidth / (cols * charAspect))) : 12;
  const cw = fontPx * charAspect, lh = fontPx * LINE;
  const w = Math.ceil(cols * cw), h = Math.ceil(rows * lh);
  ctx.canvas.width = Math.round(w * scale); ctx.canvas.height = Math.round(h * scale);
  ctx.canvas.style.width = w + 'px';
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  const light = settings.bg === 'light';
  ctx.fillStyle = light ? cssVar('--stage-light') : cssVar('--stage-dark');
  ctx.fillRect(0, 0, w, h);
  ctx.font = `${fontPx}px "DM Mono", Consolas, monospace`;
  ctx.textBaseline = 'top';
  const asciiOnly = ramp.every(ch => ch.charCodeAt(0) < 128);
  const top = (lh - fontPx) / 2;
  if (!colors) {
    ctx.fillStyle = settings.mode === 'tint' ? settings.tint : light ? cssVar('--glyph-light') : cssVar('--glyph-dark');
    for (let y = 0; y < rows; y++) {
      if (asciiOnly) ctx.fillText(lines[y], 0, y * lh + top);
      else for (let x = 0; x < cols; x++) { const ch = ramp[indices[y * cols + x]]; if (ch !== ' ') ctx.fillText(ch, x * cw, y * lh + top); }
    }
  } else {
    // group runs of similar colour to keep the number of fillText calls down
    for (let y = 0; y < rows; y++) {
      let x = 0;
      while (x < cols) {
        const p = (y * cols + x) * 4;
        const key = (colors[p] >> 3) << 10 | (colors[p + 1] >> 3) << 5 | (colors[p + 2] >> 3);
        let run = '', x2 = x;
        while (x2 < cols) {
          const q = (y * cols + x2) * 4;
          if (((colors[q] >> 3) << 10 | (colors[q + 1] >> 3) << 5 | (colors[q + 2] >> 3)) !== key) break;
          run += ramp[indices[y * cols + x2]];
          x2++;
          if (!asciiOnly) break;
        }
        if (run.trim()) {
          ctx.fillStyle = `rgb(${colors[p]},${colors[p + 1]},${colors[p + 2]})`;
          ctx.fillText(run, x * cw, y * lh + top);
        }
        x = x2;
      }
    }
  }
}

function render() {
  process();
  stage.classList.toggle('light', settings.bg === 'light');
  const avail = stage.clientWidth - 32;
  paint(octx, Math.min(window.devicePixelRatio || 1, 2), Math.max(200, avail));
}

let rafId = 0, frames = 0, fpsT = performance.now();
function loop() {
  cancelAnimationFrame(rafId);
  const tick = now => {
    if (source.kind !== 'camera') { $('#fps').textContent = ''; return; }
    if (!frozen && video.readyState >= 2) {
      render();
      frames++;
      if (now - fpsT > 1000) { $('#fps').textContent = `${Math.round(frames * 1000 / (now - fpsT))} fps`; frames = 0; fpsT = now; }
    }
    rafId = requestAnimationFrame(tick);
  };
  rafId = requestAnimationFrame(tick);
}
new ResizeObserver(() => { if (source.kind !== 'camera' || frozen) render(); }).observe(stage);

$('#freezeBtn').addEventListener('click', () => {
  frozen = !frozen;
  $('#freezeBtn').setAttribute('aria-pressed', String(frozen));
  $('#freezeBtn').textContent = frozen ? 'Resume' : 'Freeze frame';
  toast(frozen ? 'Frame frozen. Export it, or press Resume.' : 'Live again.');
});

/* ---------------- export ---------------- */
function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const stamp = () => new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
$('#copyBtn').addEventListener('click', async () => {
  const text = toText(latest.lines);
  try { await navigator.clipboard.writeText(text); toast(`Copied ${latest.cols} by ${latest.rows} characters.`); }
  catch (e) { toast('The clipboard is blocked here. Use Download .txt instead.'); }
});
$('#txtBtn').addEventListener('click', () => {
  download(new Blob([toText(latest.lines)], { type: 'text/plain;charset=utf-8' }), `jyoti-${stamp()}.txt`);
  toast('Saved text file.');
});
$('#pngBtn').addEventListener('click', () => {
  const c = document.createElement('canvas');
  const cx = c.getContext('2d');
  paint(cx, 2, null); // 12px glyphs at 2x for a crisp file
  c.toBlob(b => {
    if (b) { download(b, `jyoti-${stamp()}.png`); toast('Saved PNG.'); }
    else toast('The PNG could not be created. Try fewer columns.');
  }, 'image/png');
});

/* ---------------- controls ---------------- */
const rampInput = $('#ramp');
const presets = $('#rampPresets');
function syncRampChips() {
  presets.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', String(RAMPS[c.dataset.name] === settings.ramp)));
}
for (const name of Object.keys(RAMPS)) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'chip'; b.dataset.name = name; b.textContent = name;
  b.addEventListener('click', () => { settings.ramp = RAMPS[name]; rampInput.value = settings.ramp; syncRampChips(); changed(); });
  presets.append(b);
}
rampInput.value = settings.ramp;
rampInput.addEventListener('input', () => {
  if (Array.from(rampInput.value).length < 2) { toast('A ramp needs at least two characters.'); return; }
  settings.ramp = rampInput.value; syncRampChips(); changed();
});

function bindRange(id, key, fmt = v => String(v)) {
  const input = $('#' + id), outEl = $('#' + id + 'Out');
  input.value = settings[key];
  outEl.textContent = fmt(+input.value);
  input.addEventListener('input', () => { settings[key] = +input.value; outEl.textContent = fmt(settings[key]); changed(); });
}
bindRange('cols', 'cols');
bindRange('contrast', 'contrast');
bindRange('brightness', 'brightness');
bindRange('gamma', 'gamma', v => v.toFixed(2));
for (const key of ['invert', 'dither', 'mirror']) {
  const el = $('#' + key);
  el.checked = settings[key];
  el.addEventListener('change', () => { settings[key] = el.checked; changed(); });
}
document.querySelectorAll('input[name="mode"]').forEach(r => {
  r.checked = r.value === settings.mode;
  r.addEventListener('change', () => { settings.mode = r.value; $('#tintRow').hidden = settings.mode !== 'tint'; changed(); });
});
$('#tintRow').hidden = settings.mode !== 'tint';
const tint = $('#tint');
tint.value = settings.tint;
tint.addEventListener('input', () => { settings.tint = tint.value; changed(); });
document.querySelectorAll('input[name="bg"]').forEach(r => {
  r.checked = r.value === settings.bg;
  r.addEventListener('change', () => { settings.bg = r.value; changed(); });
});

function changed() {
  save();
  if (source.kind !== 'camera' || frozen) render();
}

/* ---------------- theme ---------------- */
const themeBtn = $('#themeToggle');
const isDark = () => { const t = document.documentElement.dataset.theme; return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; };
function paintTheme() {
  themeBtn.textContent = isDark() ? 'Light interface' : 'Dark interface';
  themeBtn.setAttribute('aria-pressed', String(isDark()));
}
themeBtn.addEventListener('click', () => {
  const next = isDark() ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('jyoti-theme', next); } catch (e) { /* ignore */ }
  paintTheme();
});
paintTheme();

/* ---------------- boot ---------------- */
syncRampChips();
measureFont();
setSource({ kind: 'test', el: testCard, w: testCard.width, h: testCard.height, label: 'Test card' });
document.fonts.ready.then(() => {
  measureFont();
  // redraw the test card so the title uses the loaded display face
  const fresh = makeTestCard();
  testCard.getContext('2d').drawImage(fresh, 0, 0);
  if (source.kind !== 'camera') render();
});
window.addEventListener('pagehide', stopCamera);
