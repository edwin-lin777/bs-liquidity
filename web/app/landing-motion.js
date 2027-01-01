/* eslint-disable @typescript-eslint/no-unused-vars, @typescript-eslint/no-unused-expressions --
   a few leftovers from earlier design rounds are kept so this stays a straight copy of the saved page. */
// The Depth landing page's motion, generated from design/landing-2026-11-24.html.
// Plain DOM and canvas code. It starts once the page is in the browser and returns a function that stops it.
export function startLanding() {
  const ac = new AbortController();
  const on = (target, type, fn, opts) => target.addEventListener(type, fn, { ...opts, signal: ac.signal });
  const timers = [];
  const every = (fn, ms) => timers.push(setInterval(fn, ms));
  const root = document.querySelector('.lp');

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // next/font may rename the family, so read the real name from the CSS variable.
  const MONO = getComputedStyle(document.documentElement).getPropertyValue('--font-geist-mono').trim() || '"Geist Mono"';
  const FONT = '11px ' + MONO + ', ui-monospace, monospace';

  // ASCII renderer: characters go into one row buffer per colour, then every row is drawn as a single string.
  function ascii(canvas, colors, bold) {
    const ctx = canvas.getContext('2d');
    const A = { cols: 0, rows: 0, cw: 6.6, ch: 13, layers: [], free: [] };
    A.size = function () {
      const dpr = Math.min(2, devicePixelRatio || 1), W = canvas.clientWidth, H = canvas.clientHeight;
      canvas.width = Math.max(1, W * dpr);
      canvas.height = Math.max(1, H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.font = FONT;
      A.cw = ctx.measureText('M').width || 6.6;
      A.cols = Math.ceil(W / A.cw) + 1;
      A.rows = Math.ceil(H / A.ch) + 1;
      A.W = W; A.H = H;
      A.layers = colors.map(() => Array.from({ length: A.rows }, () => new Array(A.cols).fill(' ')));
    };
    A.set = function (x, y, c, l) {
      if (x < 0 || y < 0 || x >= A.cols || y >= A.rows) return;
      for (let i = 0; i < A.layers.length; i++) A.layers[i][y][x] = ' ';
      A.layers[l][y][x] = c;
    };
    A.text = function (x, y, s, l) { for (let i = 0; i < s.length; i++) A.set(x + i, y, s[i], l); };
    A.put = function (px, py, s, l) { A.free.push(s, px, py, l); };
    A.paint = function (draw, t) {
      for (const L of A.layers) for (const r of L) r.fill(' ');
      A.free.length = 0;
      draw(A, t);
      ctx.clearRect(0, 0, A.W, A.H);
      ctx.textBaseline = 'top';
      A.layers.forEach((L, i) => {
        ctx.fillStyle = colors[i];
        ctx.font = (bold && bold.includes(i) ? '600 ' : '') + FONT;
        for (let y = 0; y < A.rows; y++) { const s = L[y].join(''); if (s.trim()) ctx.fillText(s, 0, y * A.ch + 1); }
        for (let j = 0; j < A.free.length; j += 4) if (A.free[j + 3] === i) ctx.fillText(A.free[j], A.free[j + 1], A.free[j + 2]);
      });
    };
    return A;
  }

  // ---- hero: a quiet sea. The waterline is the current price. The animals live on their own fixed layer (see swimmers). ----
  const hero = document.getElementById('top'), seaC = document.getElementById('sea'), picC = document.getElementById('pic');
  const sea = ascii(seaC, ['#0b62c4', '#b9c9e4', '#5c8fd6', '#2f6fd0', '#9aa4b2', '#16233f', '#d93d42'], [0]);
  const PRICE = 21467.75, PER_ROW = 11;
  const fmt = (p) => (Math.round(p * 4) / 4).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const LEVELS = [[21705, 1], [21612.5, 1], [21480.25, 1], [21402.5, -1], [21318, -1], [21244.75, -1]];
  const ss = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  let mouse = { x: -9999, y: -9999 }, shoal = [], prog = 0, lastT = 0;
  // The picture layer: the scene is drawn in greys on a small hidden canvas, then every cell becomes one character.
  const pic = picC.getContext('2d'), sc = document.createElement('canvas'), sg = sc.getContext('2d', { willReadFrequently: true });
  const FINE = '500 7px ' + MONO + ', ui-monospace, monospace', FCH = 8, RAMP = ' .:-=+*#%@', TONE = ['#9db7dc', '#4f7fc4', '#16233f'];
  let fw = 4.2, fcols = 0, frows = 0, PW = 0, PH = 0;
  function sizePic() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    PW = picC.clientWidth; PH = picC.clientHeight;
    picC.width = Math.max(1, PW * dpr); picC.height = Math.max(1, PH * dpr);
    pic.setTransform(dpr, 0, 0, dpr, 0, 0);
    pic.font = FINE;
    fw = pic.measureText('M').width || 4.2;
    fcols = Math.ceil(PW / fw) + 1; frows = Math.ceil(PH / FCH) + 1;
    placeBoat();
  }
  // ---- fishing boat: it sits on the waterline in the gap between the Buyside label and the inbox picture, and
  // rides the water up as you scroll. Drawn in greys like the sharks, then turned into characters. Not in the design. ----
  const boat = { x: 0, w: 0 }, upEl = hero.querySelector('.wl .up'), mailEl = hero.querySelector('.mail');
  const BOAT_INK = [TONE[0], TONE[1], TONE[2], '#e07f1f', '#d39b00'], WARM_KEY = 'rgb(70,200,0)', COAT_KEY = 'rgb(70,0,200)';
  const B_HULL = new Path2D('M4 60L40 70L164 70L158 96C156 101 152 104 146 104L46 104C28 100 12 82 4 60Z');
  function placeBoat() {
    const left = hero.getBoundingClientRect().left, a = upEl ? upEl.getBoundingClientRect().right - left : 0;
    const shown = mailEl && mailEl.offsetWidth > 0, b = shown ? mailEl.getBoundingClientRect().left - left : PW;
    if (shown) { boat.w = clamp(b - a - 50, 0, 250); boat.x = (a + b) / 2; }
    else { boat.w = clamp(PW * 0.3, 96, 170); boat.x = Math.max(a + boat.w / 2 + 30, PW * 0.62); }
    // No room, no boat.
    if (boat.w < 90 || boat.x + boat.w / 2 > PW - 8) boat.w = 0;
  }
  function paintBoat(t, surfPx) {
    const w = boat.w, s = w / 200, yw = surfPx(boat.x), ang = Math.sin(t * 0.55) * 0.028;
    const c0 = Math.floor((boat.x - w / 2) / fw) - 1, n = Math.ceil(w / fw) + 3, r0 = Math.floor((yw - 100 * s) / FCH) - 1, m = Math.ceil(116 * s / FCH) + 3;
    if (sc.width !== n * 2 || sc.height !== m * 2) { sc.width = n * 2; sc.height = m * 2; }
    const g = sg;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#fff'; g.fillRect(0, 0, sc.width, sc.height);
    // Two scratch pixels per character each way. The boat's own drawing is 200 wide with the waterline at y = 96.
    g.setTransform(2 / fw, 0, 0, 2 / FCH, -c0 * 2, -r0 * 2);
    g.translate(boat.x, yw); g.rotate(ang); g.scale(s, s); g.translate(-100, -96);
    g.lineCap = 'round';
    g.strokeStyle = '#262626'; g.lineWidth = 4; g.beginPath(); g.moveTo(146, 60); g.lineTo(196, 22); g.stroke();
    g.strokeStyle = '#1c1c1c'; g.lineWidth = 6; g.beginPath(); g.moveTo(104, 38); g.lineTo(104, 4); g.stroke();
    g.fillStyle = WARM_KEY; g.beginPath(); g.moveTo(104, 3); g.lineTo(132, 10); g.lineTo(104, 18); g.fill();
    g.fillStyle = '#161616'; g.fillRect(72, 33, 60, 7);
    g.fillStyle = '#6e6e6e'; g.fillRect(78, 40, 48, 30);
    g.strokeStyle = '#1c1c1c'; g.lineWidth = 3; g.strokeRect(78, 40, 48, 30);
    g.fillStyle = '#fff'; g.fillRect(84, 46, 13, 11); g.fillRect(104, 46, 13, 11);
    g.fillStyle = COAT_KEY; g.fillRect(137, 50, 13, 20);
    g.fillStyle = '#222'; g.beginPath(); g.arc(143.5, 44, 5.5, 0, 7); g.fill();
    const gr = g.createLinearGradient(0, 60, 0, 104);
    gr.addColorStop(0, '#161616'); gr.addColorStop(1, '#5a5a5a');
    g.fillStyle = gr; g.fill(B_HULL);
    g.lineCap = 'butt'; g.strokeStyle = WARM_KEY; g.lineWidth = 8; g.beginPath(); g.moveTo(20, 80); g.lineTo(161, 80); g.stroke();
    const img = g.getImageData(0, 0, n * 2, m * 2).data, W2 = n * 8, lines = BOAT_INK.map(() => new Array(n));
    for (let r = 0; r < m; r++) {
      for (const line of lines) line.fill(' ');
      for (let c = 0; c < n; c++) {
        const o = r * 2 * W2 + c * 8, lum = (img[o] + img[o + 4] + img[o + W2] + img[o + W2 + 4]) / 4, gn = (img[o + 1] + img[o + 5] + img[o + W2 + 1] + img[o + W2 + 5]) / 4, bl = (img[o + 2] + img[o + 6] + img[o + W2 + 2] + img[o + W2 + 6]) / 4, ch = RAMP[Math.min(9, Math.floor((255 - lum) / 25.6))];
        if (ch !== ' ') lines[gn - lum > 45 ? 3 : bl - lum > 45 ? 4 : lum < 96 ? 2 : lum < 176 ? 1 : 0][c] = ch;
      }
      lines.forEach((line, k) => { const str = line.join(''); if (str.trim()) { pic.fillStyle = BOAT_INK[k]; pic.fillText(str, c0 * fw, (r0 + r) * FCH); } });
    }
    // The fishing line drops from the tip of the rod to a hook under the water.
    const dx = 96 * s, dy = -74 * s, tx = boat.x + dx * Math.cos(ang) - dy * Math.sin(ang), ty = yw + dx * Math.sin(ang) + dy * Math.cos(ang), end = yw + clamp(PH * 0.17, 80, 140);
    pic.fillStyle = TONE[1];
    for (let y = ty + 5; y < end; y += FCH) pic.fillText('|', tx - fw / 2, y);
    pic.font = '600 ' + FONT; pic.fillStyle = TONE[2];
    pic.fillText('J', tx - 4, end - 2);
    // the float, where the line meets the water
    pic.fillStyle = BOAT_INK[3]; pic.fillText('o', tx - 3.4, surfPx(tx) - 9);
    pic.font = FINE;
  }
  const S_BODY = new Path2D('M198 36C185 26 165 22 140 20L128 20L112 2C114 12 108 18 98 21C70 24 50 27 34 29L34 39C60 42 80 46 100 46L96 62C108 56 116 50 122 46C150 48 180 46 198 36Z');
  const S_TAIL = new Path2D('M40 28L8 4C14 22 16 30 18 34L6 56C18 48 28 42 40 40Z');
  function paintShark(g, t, sh, y) {
    const s = bigW(sh) / 200;
    g.save();
    g.translate(sh.px, y); g.scale(sh.dir * s, s); g.rotate(Math.sin(t * 0.9 + sh.k * 5) * 0.02); g.translate(-100, -34);
    g.save(); g.translate(36, 34); g.rotate(Math.sin(t * 2.2 + sh.k * 3) * 0.2); g.translate(-36, -34); g.fillStyle = '#1c1c1c'; g.fill(S_TAIL); g.restore();
    const gr = g.createLinearGradient(0, 18, 0, 50);
    gr.addColorStop(0, '#161616'); gr.addColorStop(0.55, '#4a4a4a'); gr.addColorStop(1, '#c6c6c6');
    g.fillStyle = gr; g.fill(S_BODY);
    g.strokeStyle = '#111'; g.lineWidth = 1.6; g.stroke(S_BODY);
    g.strokeStyle = '#eee'; g.lineWidth = 1.4;
    for (const x of [148, 154, 160]) { g.beginPath(); g.moveTo(x, 28); g.lineTo(x - 2, 40); g.stroke(); }
    g.strokeStyle = '#111'; g.beginPath(); g.moveTo(192, 40); g.lineTo(174, 44); g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(178, 31, 2.6, 0, 7); g.fill();
    g.restore();
  }
  function paintPic(t, base, surfPx) {
    pic.clearRect(0, 0, PW, PH);
    // Not in the design: a faint blue that comes in below the waterline, so the water is not the page's off-white.
    const wash = pic.createLinearGradient(0, base, 0, base + 110);
    wash.addColorStop(0, 'rgba(26,127,240,0)'); wash.addColorStop(1, 'rgba(26,127,240,.1)');
    pic.fillStyle = wash; pic.fillRect(0, base, PW, PH - base);
    pic.font = FINE; pic.textBaseline = 'top';
    const wave = new Map(), foam = new Map(), cell = (m, r, c, ch) => { let a = m.get(r); if (!a) m.set(r, a = new Array(fcols).fill(' ')); a[c] = ch; };
    // The water is left out under the hull, so the boat reads as sitting in it.
    const h0 = boat.w ? Math.floor((boat.x - 0.37 * boat.w) / fw) : -1, h1 = boat.w ? Math.ceil((boat.x + 0.3 * boat.w) / fw) : -1;
    for (let c = 0; c < fcols; c++) { if (c > h0 && c < h1) continue; const r = Math.round(surfPx(c * fw) / FCH); cell(wave, r, c, '~'); if (c % 3 === 0) cell(foam, r + 1, c, '.'); }
    pic.fillStyle = TONE[1]; for (const [r, a] of wave) pic.fillText(a.join(''), 0, r * FCH);
    pic.fillStyle = TONE[0]; for (const [r, a] of foam) pic.fillText(a.join(''), 0, r * FCH);
    if (boat.w) paintBoat(t, surfPx);
  }
  function drawSea(A, t) {
    const dt = clamp(t - lastT, 0.001, 0.05);
    lastT = t;
    const basePx = PH * ((PW < 700 ? 0.7 : 0.5) - 0.3 * prog), depth = PH - basePx;
    const surfPx = (x) => basePx + Math.sin(x * 0.008 + t * 0.4) * 4 + Math.sin(x * 0.021 - t * 0.27) * 2;
    paintPic(t, basePx, surfPx);
    const base = basePx / A.ch;
    for (const [price, side] of LEVELS) {
      const y = Math.round(base - (price - PRICE) / PER_ROW);
      if (y < 1 || y >= A.rows - 1) continue;
      const label = (side > 0 ? 'EQH ' : 'EQL ') + fmt(price), xe = A.cols - label.length - 2, layer = side > 0 ? 0 : 6;
      for (let x = Math.min(Math.floor(A.cols * 0.8), xe - 6); x < xe - 1; x += 2) A.set(x, y, '-', layer);
      A.text(xe, y, label, layer);
    }
  }
  on(window, 'pointermove', (e) => { mouse = { x: e.clientX, y: e.clientY }; }, { passive: true });
  on(document.documentElement, 'pointerleave', () => { mouse = { x: -9999, y: -9999 }; });

  // ---- sea floor: the sand and kelp are one dense ASCII picture, like the sharks at the top, so they read as soft
  // shapes instead of outlines. Bubbles and fish are placed by the pixel on a layer above. ----
  const floor = document.getElementById('cta'), bedC = document.getElementById('bed'), bpC = document.getElementById('bedpic');
  const bed = ascii(bedC, ['#c7d3e6', '#5d7fb2', '#2c4470', '#f0868a']);
  const bp = bpC.getContext('2d'), bsc = document.createElement('canvas'), bsg = bsc.getContext('2d', { willReadFrequently: true }), BTONE = ['#2c4674', '#5d7fb2', '#a9bfe2'];
  let bubbles = [], fish = [], kelp = [], bm = { x: -9999, y: -9999 }, bedT = 0, BW = 0, BH = 0, bfw = 4.2, bcols = 0, brows = 0;
  function seed() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    BW = bpC.clientWidth; BH = bpC.clientHeight;
    bpC.width = Math.max(1, BW * dpr); bpC.height = Math.max(1, BH * dpr);
    bp.setTransform(dpr, 0, 0, dpr, 0, 0);
    bp.font = FINE;
    bfw = bp.measureText('M').width || 4.2;
    bcols = Math.ceil(BW / bfw) + 1; brows = Math.ceil(BH / FCH) + 1;
    bsc.width = bcols * 2; bsc.height = brows * 2;
    const nk = Math.max(5, Math.round(BW / 115));
    kelp = Array.from({ length: nk }, (_, i) => ({ x: (i + 0.5) * BW / nk + ((i * 53) % 44) - 22, len: 80 + (i * 37) % 90, ph: i * 1.9, w: 4 + (i % 3) }));
    bubbles = Array.from({ length: Math.round(BW / 90) }, (_, i) => ({ x: (i * 97.3) % BW, y: (i * 61.7) % BH, v: 8 + (i * 7) % 11, c: 'o.°o.'[i % 5], ph: i * 1.7, l: i % 2 ? 2 : 0 }));
    fish = Array.from({ length: Math.max(4, Math.round(BW / 210)) }, (_, i) => ({ x: (i * 353.7) % BW, y: 70 + (i * 91.3) % Math.max(60, BH - 330), v: 9 + (i % 5) * 2.5, dir: i % 3 === 0 ? 1 : -1, gold: i % 6 === 2, ox: 0, oy: 0, ph: i * 2.3 }));
  }
  const duneY = (x) => BH - 62 - 16 * Math.sin(x * 0.006 + 1) - 8 * Math.sin(x * 0.017), ridgeY = (x) => BH - 142 - 20 * Math.sin(x * 0.004 + 2.2) - 9 * Math.sin(x * 0.011);
  function paintBedPic(t) {
    const g = bsg;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#fff'; g.fillRect(0, 0, bsc.width, bsc.height);
    g.setTransform(2 / bfw, 0, 0, 2 / FCH, 0, 0);
    const hill = (fy) => { g.beginPath(); g.moveTo(-20, BH + 20); for (let x = -20; x <= BW + 20; x += 16) g.lineTo(x, fy(x)); g.lineTo(BW + 20, BH + 20); g.closePath(); };
    let gr = g.createLinearGradient(0, BH - 172, 0, BH - 50);
    gr.addColorStop(0, '#b0b0b0'); gr.addColorStop(1, '#f2f2f2');
    g.fillStyle = gr; hill(ridgeY); g.fill();
    g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#262626';
    for (const k of kelp) {
      // a strand is a chain of points; the tip swings widest and lags behind the root
      const y0 = duneY(k.x) + 8, at = (f) => [k.x + Math.sin(t * 0.6 + k.ph - f * 2.6) * f * f * 26 + Math.sin(t * 0.23 + k.ph) * f * 10, y0 - f * k.len];
      g.lineWidth = k.w + 3.5;
      g.beginPath(); g.moveTo(k.x, y0);
      for (let i = 1; i <= 14; i++) { const q = at(i / 14); g.lineTo(q[0], q[1]); }
      g.stroke();
      g.lineWidth = k.w + 1;
      for (let i = 3; i <= 12; i += 3) { const q = at(i / 14), sd = i % 2 ? 1 : -1; g.beginPath(); g.moveTo(q[0], q[1]); g.quadraticCurveTo(q[0] + sd * 12, q[1] - 5, q[0] + sd * (20 + Math.sin(t * 0.7 + i + k.ph) * 3), q[1] - 17); g.stroke(); }
    }
    gr = g.createLinearGradient(0, BH - 96, 0, BH);
    gr.addColorStop(0, '#5a5a5a'); gr.addColorStop(0.4, '#8e8e8e'); gr.addColorStop(1, '#d2d2d2');
    g.fillStyle = gr; hill(duneY); g.fill();
    g.strokeStyle = '#1e1e1e'; g.lineWidth = 5; g.beginPath();
    for (let x = -20; x <= BW + 20; x += 16) x === -20 ? g.moveTo(x, duneY(x)) : g.lineTo(x, duneY(x));
    g.stroke();
    const img = g.getImageData(0, 0, bsc.width, bsc.height).data, W2 = bsc.width * 4, lines = [new Array(bcols), new Array(bcols), new Array(bcols)];
    bp.clearRect(0, 0, BW, BH);
    bp.font = FINE; bp.textBaseline = 'top';
    for (let r = Math.max(0, Math.floor((BH - 360) / FCH)); r < brows; r++) {
      for (let k = 0; k < 3; k++) lines[k].fill(' ');
      for (let c = 0; c < bcols; c++) {
        const o = r * 2 * W2 + c * 8, lum = (img[o] + img[o + 4] + img[o + W2] + img[o + W2 + 4]) / 4, ch = RAMP[Math.min(9, Math.floor((255 - lum) / 25.6))];
        if (ch !== ' ') lines[lum < 96 ? 2 : lum < 176 ? 1 : 0][c] = ch;
      }
      for (let k = 0; k < 3; k++) { const str = lines[k].join(''); if (str.trim()) { bp.fillStyle = BTONE[k]; bp.fillText(str, 0, r * FCH); } }
    }
  }
  function drawBed(A, t) {
    const dt = clamp(t - bedT, 0.001, 0.05);
    bedT = t;
    paintBedPic(t);
    for (const b of bubbles) {
      b.y -= b.v * dt;
      if (b.y < -14) { b.y = BH - 80; b.x = (b.x + 173.3) % BW; }
      A.put(b.x + Math.sin(t * 0.8 + b.ph) * 7, b.y, b.c, b.l);
    }
  }
  on(floor, 'pointermove', (e) => { const r = bedC.getBoundingClientRect(); bm = { x: e.clientX - r.left, y: e.clientY - r.top }; });
  on(floor, 'pointerleave', () => { bm = { x: -9999, y: -9999 }; });

  // ---- swimmers: fish, two sharks and one whale share one fixed layer, so they stay with you down the whole page.
  // They keep below the waterline while the hero is on screen and above the sand at the bottom. ----
  const swC = document.getElementById('swim'), swx = swC.getContext('2d'), wsc = document.createElement('canvas'), wsg = wsc.getContext('2d', { willReadFrequently: true });
  const LIGHT = [[157, 183, 220], [79, 127, 196], [22, 35, 63]], DARK = [[44, 70, 116], [93, 127, 178], [169, 191, 226]], FISH = [[47, 111, 208], [199, 211, 230]], FISH_WARM = [[224, 127, 31], [247, 186, 110]];
  let SWW = 0, SWH = 0, sfw = 4.2, scols = 0, srows = 0, swT = 0;
  // x: where it starts across the page, d: how deep it swims, v: pixels a second, k: size
  const bigs = [{ whale: 0, x: 0.72, d: 0.06, dir: 1, v: 22, k: 1 }, { whale: 0, x: 0.8, d: 0.97, dir: -1, v: 15, k: 0.68 }, { whale: 1, x: 0.56, d: 0.56, dir: -1, v: 10, k: 1 }];
  const bigW = (b) => b.whale ? clamp(SWW * 0.34, 220, 520) : clamp(SWW * 0.2, 170, 300) * b.k;
  const bigH = (b) => bigW(b) * (b.whale ? 0.34 : 0.31);
  function sizeSwim() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    SWW = swC.clientWidth; SWH = swC.clientHeight;
    swC.width = Math.max(1, SWW * dpr); swC.height = Math.max(1, SWH * dpr);
    swx.setTransform(dpr, 0, 0, dpr, 0, 0);
    swx.font = FINE;
    sfw = swx.measureText('M').width || 4.2;
    scols = Math.ceil(SWW / sfw) + 1; srows = Math.ceil(SWH / FCH) + 1;
    wsc.width = scols * 2; wsc.height = srows * 2;
    for (const b of bigs) if (b.px == null) b.px = b.x * SWW;
  }
  function seedSea() {
    shoal = [];
    [[0.1, 1, 12], [0.38, -1, 9], [0.68, 1, 8], [0.94, -1, 10]].forEach(([d, dir, v], si) => {
      for (let i = 0, n = SWW < 700 ? 3 : 5; i < n; i++) shoal.push({ x: ((si * 0.37 + 0.14) % 1) * SWW - dir * (i * 44 + (i * 37) % 19), d: d + ((i * 7) % 5 - 2) * 0.016, dir, v: v + (i % 3) * 0.8, big: si === 1 && i === 0, warm: si === 2, par: 0.05 + si * 0.02, ox: 0, oy: 0 });
    });
  }
  const W_BODY = new Path2D('M78 72C120 62 170 44 230 34C290 26 345 30 378 50C392 60 396 72 390 80C372 104 330 122 280 124C220 124 150 104 78 80Z');
  const W_FIN = new Path2D('M140 59L135 42C150 44 162 50 171 53Z');
  const W_TAIL = new Path2D('M84 75C64 66 44 44 16 30C24 50 30 64 34 76C30 88 24 104 14 122C44 110 64 90 84 79Z');
  const W_FLIP = new Path2D('M304 112C286 130 256 146 222 150C244 134 262 120 280 104Z');
  function paintWhale(g, t, b, y) {
    const s = bigW(b) / 400;
    g.save();
    g.translate(b.px, y); g.scale(b.dir * s, s); g.rotate(Math.sin(t * 0.45) * 0.03); g.translate(-205, -78);
    g.save(); g.translate(82, 77); g.rotate(Math.sin(t * 1.1) * 0.16); g.translate(-82, -77); g.fillStyle = '#1a1a1a'; g.fill(W_TAIL); g.restore();
    const gr = g.createLinearGradient(0, 28, 0, 124);
    gr.addColorStop(0, '#141414'); gr.addColorStop(0.46, '#383838'); gr.addColorStop(0.72, '#8a8a8a'); gr.addColorStop(1, '#d6d6d6');
    g.fillStyle = gr; g.fill(W_BODY);
    g.fillStyle = '#161616'; g.fill(W_FIN);
    g.strokeStyle = '#111'; g.lineWidth = 2.2; g.stroke(W_BODY);
    g.strokeStyle = '#f4f4f4'; g.lineWidth = 1.7;
    for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(384 - i * 5, 87 + i * 5); g.bezierCurveTo(350, 106 + i * 3.6, 310, 113 + i * 2.6, 266 + i * 5, 111 + i * 2.4); g.stroke(); }
    g.save(); g.translate(296, 110); g.rotate(Math.sin(t * 0.7) * 0.1); g.translate(-296, -110); g.fillStyle = '#1c1c1c'; g.fill(W_FLIP); g.restore();
    g.strokeStyle = '#0c0c0c'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(392, 74); g.bezierCurveTo(374, 84, 352, 88, 326, 81); g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(333, 70, 3.2, 0, 7); g.fill();
    g.restore();
  }
  function paintSwim(t) {
    const dt = clamp(t - swT, 0.001, 0.05);
    swT = t;
    const top = Math.max(68, hero.getBoundingClientRect().top + PH * ((PW < 700 ? 0.7 : 0.5) - 0.3 * prog) + 14 + 52 * ss(clamp(1 - prog * 1.8, 0, 1))), bot = Math.max(top + 150, Math.min(SWH, floor.getBoundingClientRect().bottom - 260)), H = bot - top;
    const lvr = secLevels.getBoundingClientRect(), bigA = 1 - 0.5 * ss((Math.min(SWH, lvr.bottom) - Math.max(0, lvr.top)) / SWH * 1.4);
    const q = pgC ? clamp((pgC[1][0] - 18) / 237, 0, 1) : 0, blend = (a, b) => 'rgb(' + a.map((v, i) => Math.round(v + (b[i] - v) * q)).join(',') + ')';
    swx.clearRect(0, 0, SWW, SWH);
    wsg.setTransform(1, 0, 0, 1, 0, 0);
    wsg.fillStyle = '#fff'; wsg.fillRect(0, 0, wsc.width, wsc.height);
    wsg.setTransform(2 / sfw, 0, 0, 2 / FCH, 0, 0);
    const boxes = [];
    for (const b of bigs) {
      const w = bigW(b), h = bigH(b);
      b.px += b.dir * b.v * dt;
      if (b.dir > 0 && b.px > SWW + w) b.px = -w;
      if (b.dir < 0 && b.px < -w) b.px = SWW + w;
      b.cy = null;
      if (b.px < -w * 0.6 || b.px > SWW + w * 0.6 || (SWW < 700 && b.k < 1)) continue;
      const y = b.cy = top + h * 0.5 + 8 + b.d * Math.max(0, H - h - 16) + Math.sin(t * 0.35 + b.k * 9 + b.whale * 2) * (b.whale ? 4 : 6);
      (b.whale ? paintWhale : paintShark)(wsg, t, b, y);
      boxes.push([b.px - w * 0.62, y - h * 0.95, b.px + w * 0.62, y + h * 0.95]);
    }
    swx.font = FINE; swx.textBaseline = 'top'; swx.globalAlpha = bigA;
    for (const bx of boxes) {
      const c0 = clamp(Math.floor(bx[0] / sfw), 0, scols), c1 = clamp(Math.ceil(bx[2] / sfw), 0, scols), r0 = clamp(Math.floor(bx[1] / FCH), 0, srows), r1 = clamp(Math.ceil(bx[3] / FCH), 0, srows);
      if (c1 <= c0 || r1 <= r0) continue;
      const n = c1 - c0, img = wsg.getImageData(c0 * 2, r0 * 2, n * 2, (r1 - r0) * 2).data, W2 = n * 8, lines = [new Array(n), new Array(n), new Array(n)];
      for (let r = 0; r < r1 - r0; r++) {
        for (let k = 0; k < 3; k++) lines[k].fill(' ');
        for (let c = 0; c < n; c++) { const o = r * 2 * W2 + c * 8, lum = (img[o] + img[o + 4] + img[o + W2] + img[o + W2 + 4]) / 4, ch = RAMP[Math.min(9, Math.floor((255 - lum) / 25.6))]; if (ch !== ' ') lines[lum < 96 ? 2 : lum < 176 ? 1 : 0][c] = ch; }
        for (let k = 0; k < 3; k++) { const str = lines[k].join(''); if (str.trim()) { swx.fillStyle = blend(LIGHT[k], DARK[k]); swx.fillText(str, c0 * sfw, (r0 + r) * FCH); } }
      }
    }
    swx.globalAlpha = 1; swx.font = '600 ' + FONT;
    const cool = blend(FISH[0], FISH[1]), warm = blend(FISH_WARM[0], FISH_WARM[1]);
    const ease = 1 - Math.exp(-dt / 0.4), span = Math.max(40, H - 40);
    for (const fi of shoal) {
      fi.x += fi.dir * fi.v * dt;
      if (fi.dir > 0 && fi.x > SWW + 70) fi.x = -70;
      if (fi.dir < 0 && fi.x < -70) fi.x = SWW + 70;
      const yy = ((fi.d * span - scrollY * fi.par) % span + span) % span, y = top + 16 + yy + Math.sin(t * 0.5 + fi.x * 0.012) * 3;
      const dx = fi.x - mouse.x, dy = y - mouse.y, dist = Math.hypot(dx, dy) || 1, push = dist < 120 ? (1 - dist / 120) * 28 : 0;
      let tx = dx / dist * push, ty = dy / dist * push;
      // fish give the big animals room instead of swimming through them
      for (const b of bigs) {
        if (b.cy == null) continue;
        const rx = bigW(b) * 0.56 + 24, ry = bigH(b) * 0.5 + 16, ex = (fi.x - b.px) / rx, ey = (y - b.cy) / ry, e2 = ex * ex + ey * ey;
        if (e2 < 1) ty += (ey < 0 ? -1 : 1) * (1 - Math.sqrt(e2)) * ry * 1.5;
      }
      fi.ox += (tx - fi.ox) * ease; fi.oy += (ty - fi.oy) * ease;
      swx.globalAlpha = clamp(Math.min(yy, span - yy) / 20, 0, 1);
      swx.fillStyle = fi.warm ? warm : cool;
      swx.fillText(fi.big ? (fi.dir > 0 ? '><(((*>' : '<*)))><') : (fi.dir > 0 ? '><>' : '<><'), fi.x + fi.ox, y + fi.oy);
    }
    swx.globalAlpha = 1;
  }

  // ---- candles: a still ASCII chart behind the ladder. It is redrawn only when the step changes. ----
  const cdl = ascii(document.getElementById('cdl'), ['#93cf9b', '#f29aa5', '#1a7ff0', '#a6c9f5', '#e5484d', '#f2b0b3', '#8b95a5', '#43a64d']);
  // The series is built to fit however many candles the screen has room for: three equal highs, three equal lows,
  // then one candle that wicks through the highs.
  const candleSeries = (() => {
    const cache = {};
    return (M) => {
      if (cache[M]) return cache[M];
      let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
      const fr = [0, 0.11, 0.23, 0.31, 0.43, 0.54, 0.63, 0.74, 0.86, 0.89, 0.94, 1], cl = [50, 60, 74, 36, 73, 35, 74, 36, 69, 71, 62, 56];
      const idx = fr.map((f) => Math.round(f * (M - 1))), hi = [idx[2], idx[4], idx[6]], lo = [idx[3], idx[5], idx[7]], sw = idx[9], main = [];
      let prev = 48;
      for (let i = 0; i < M; i++) {
        let k = 0; while (k < idx.length - 2 && idx[k + 1] < i) k++;
        const base = cl[k] + (cl[k + 1] - cl[k]) * (i - idx[k]) / Math.max(1, idx[k + 1] - idx[k]);
        const c = idx.includes(i) ? base : clamp(base + (rnd() - 0.5) * 7, 36.5, 72.5), o = prev;
        let h = Math.min(74.5, Math.max(o, c) + 0.8 + rnd() * 3.5), l = Math.max(33.5, Math.min(o, c) - 0.8 - rnd() * 3.5);
        if (hi.includes(i)) h = 78;
        if (lo.includes(i)) l = 30;
        if (i === sw) h = 86;
        main.push([o, Math.max(h, o, c), Math.min(l, o, c), c]);
        prev = c;
      }
      const pad = [];
      let c = 48;
      for (let i = 0; i < 130; i++) { const o = clamp(c + (rnd() - 0.5) * 7, 41, 66); pad.unshift([o, Math.min(70, Math.max(o, c) + 0.8 + rnd() * 3), Math.max(37, Math.min(o, c) - 0.8 - rnd() * 3), c]); c = o; }
      return (cache[M] = { main, pad, hi, lo, sw });
    };
  })();
  function drawCandles(A) {
    const step = +document.getElementById('ladder').dataset.step || 1, pitch = 2, n = Math.floor((A.cols - 3) / pitch), M = clamp(n - 8, 24, 84), S = candleSeries(M);
    const all = S.pad.slice(S.pad.length - Math.min(S.pad.length, n - M)).concat(S.main), off = all.length - M;
    const top = 6, bot = A.rows - 7, rowOf = (v) => Math.round(top + (100 - v) / 100 * (bot - top)), xOf = (i) => A.cols - 3 - (M - i) * pitch;
    const last = off + (step < 3 ? S.sw - 1 : M - 1);
    for (let j = 0; j <= last; j++) {
      const [o, h, l, c] = all[j], x = A.cols - 3 - (all.length - j) * pitch, layer = step === 3 && j === off + S.sw ? 7 : c >= o ? 0 : 1, b0 = rowOf(Math.max(o, c)), b1 = rowOf(Math.min(o, c));
      if (x < 0) continue;
      for (let r = rowOf(h); r <= rowOf(l); r++) A.set(x, r, r >= b0 && r <= b1 ? '#' : '|', layer);
    }
    const level = (v, dir, idx, layer, label, endIdx) => {
      const r = rowOf(v) + dir, x0 = Math.max(1, xOf(idx[0]) - 2), x1 = endIdx == null ? A.cols - label.length - 4 : xOf(endIdx) - 1;
      for (let x = x0 + (x0 % 2 ? 0 : 1); x < x1; x += 2) A.set(x, r, '-', layer);
      for (const i of idx) { const x = xOf(i); if (x > 0 && off + i <= last) A.set(x, r, 'o', layer); }
      if (endIdx == null) A.text(x1 + 1, r, label, layer); else A.text(Math.max(1, x1 - label.length - 1), r - 1, label, layer);
    };
    if (step < 3) level(78, -1, S.hi, step === 1 ? 2 : 3, 'EQH 21,480.25');
    else level(78, -1, S.hi, 6, 'swept', S.sw);
    if (step > 1) level(30, 1, S.lo, step === 2 ? 4 : 5, 'EQL 21,318.00');
  }
  const paintCandles = () => cdl.paint(drawCandles, 0);

  // ---- markets marquee: one row, right to left, slows under the cursor, nudged by page scroll ----
  const MK = [
    ['Forex', [['EURUSD', 'Euro', '€', '$'], ['GBPUSD', 'Pound', '£', '$'], ['USDJPY', 'Yen', '$', '¥'], ['USDCHF', 'Swiss franc', '$', 'Fr'], ['AUDUSD', 'Aussie', 'A$', '$'], ['USDCAD', 'Loonie', '$', 'C$'], ['NZDUSD', 'Kiwi', 'N$', '$']]],
    ['Crosses', [['EURGBP', 'Euro pound', '€', '£'], ['EURJPY', 'Euro yen', '€', '¥'], ['GBPJPY', 'Pound yen', '£', '¥'], ['AUDJPY', 'Aussie yen', 'A$', '¥'], ['EURAUD', 'Euro Aussie', '€', 'A$'], ['CADJPY', 'Loonie yen', 'C$', '¥']]],
    ['Indices', [['NQ', 'Nasdaq 100', '100'], ['ES', 'S&amp;P 500', '500'], ['YM', 'Dow Jones', '30'], ['RTY', 'Russell 2000', '2000'], ['FDAX', 'DAX', '40']]],
    ['Commodities', [['GC', 'Gold', 'Au'], ['SI', 'Silver', 'Ag'], ['CL', 'Crude oil', 'WTI'], ['NG', 'Natural gas', 'Gas']]],
    ['Crypto', [['BTC', 'Bitcoin', '₿'], ['ETH', 'Ether', 'Ξ'], ['SOL', 'Solana', '◎']]]
  ];
  const row = MK.map(([g, list]) => '<span class="grp">' + g + '</span>' + list.map(([sym, nm, a, b]) => '<span class="mkt"><span class="mark' + (b ? '' : ' sq') + '"><i>' + a + '</i>' + (b ? '<i>' + b + '</i>' : '') + '</span><span class="nm"><b>' + sym + '</b><small>' + nm + '</small></span></span>').join('')).join('');
  const tracks = [['tk1', row]].map(([id, html]) => {
    const el = document.getElementById(id);
    el.innerHTML = html + html;
    const tr = { el, speed: +el.dataset.speed, hover: false, k: 1, rate: 1, dur: 0, anim: null };
    on(el.parentNode, 'pointerenter', () => { tr.hover = true; });
    on(el.parentNode, 'pointerleave', () => { tr.hover = false; });
    return tr;
  });
  const measure = () => tracks.forEach((tr) => {
    const dur = (tr.el.scrollWidth / 2 || 1) / tr.speed * 1000;
    if (reduce || !tr.el.animate || (tr.anim && Math.abs(dur - tr.dur) < 2)) return;
    const at = tr.anim ? (tr.anim.currentTime % tr.dur) / tr.dur : 0;
    if (tr.anim) tr.anim.cancel();
    tr.dur = dur;
    tr.anim = tr.el.animate([{ transform: 'translate3d(0,0,0)' }, { transform: 'translate3d(-50%,0,0)' }], { duration: dur, iterations: Infinity });
    tr.anim.currentTime = at * dur;
  });

  // ---- feature cards: each one comes up as you scroll and settles on top of the one before ----
  const pile = document.getElementById('pile'), ps = [...pile.querySelectorAll('.ps')], fcs = ps.map((x) => x.firstElementChild), picks = [...document.querySelectorAll('.picks button')];
  let PV = { top: 112, peek: 60, ch: 344 }, curCard = -2;
  function measurePile() {
    const cs = getComputedStyle(pile);
    PV = { top: parseFloat(cs.getPropertyValue('--top')), peek: parseFloat(cs.getPropertyValue('--peek')), ch: parseFloat(cs.getPropertyValue('--ch')) };
  }
  function pileScroll() {
    const vh = innerHeight, tops = ps.map((x) => x.getBoundingClientRect().top);
    let cur = -1;
    fcs.forEach((c, i) => {
      // e: how far the card has come up into view. q: how far the next card has slid over it.
      const e = ss((vh * 0.97 - tops[i]) / (vh * 0.34)), q = i < ps.length - 1 ? clamp(1 - (tops[i + 1] - (PV.top + (i + 1) * PV.peek)) / (PV.ch - PV.peek), 0, 1) : 0;
      c.style.setProperty('--op', e.toFixed(3));
      c.style.setProperty('--ty', ((1 - e) * 52).toFixed(1) + 'px');
      c.style.setProperty('--sc', ((0.93 + 0.07 * e) * (1 - 0.035 * q)).toFixed(4));
      c.style.setProperty('--dim', (0.5 * q).toFixed(3));
      if (e > 0.6) cur = i;
    });
    if (cur !== curCard) { curCard = cur; picks.forEach((b, i) => b.setAttribute('aria-pressed', i === cur ? 'true' : 'false')); }
  }
  picks.forEach((b, i) => on(b, 'click', () => {
    const gap = parseFloat(getComputedStyle(ps[0]).marginBottom) || 0;
    let off = 0;
    for (let j = 0; j < i; j++) off += PV.ch + (ps.length - 1 - j) * PV.peek + gap;
    scrollTo({ top: pile.getBoundingClientRect().top + scrollY + off - (PV.top + i * PV.peek) + 6, behavior: reduce ? 'auto' : 'smooth' });
  }));
  // the small chart on the last card: three equal highs with a line across them
  function drawMini() {
    const el = document.getElementById('mini'), W = el.clientWidth || 400, H = el.clientHeight || 92, n = Math.max(14, Math.floor(W / 15)), gap = W / (n + 1);
    const y = (v) => H - 8 - (v - 30) / 52 * (H - 22), peaks = [Math.round(n * 0.22), Math.round(n * 0.55), Math.round(n * 0.86)];
    let seed = 5, prev = 44, out = '';
    const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
    for (let i = 0; i < n; i++) {
      const near = Math.min(...peaks.map((k) => Math.abs(k - i))), c = peaks.includes(i) ? 70 : clamp(68 - near * 6.5 + (rnd() - 0.5) * 6, 38, 67), o = prev;
      const hi = peaks.includes(i) ? 76 : Math.min(72, Math.max(o, c) + 1 + rnd() * 3), lo = Math.min(o, c) - 1 - rnd() * 4, x = gap * (i + 1), col = c >= o ? '#4bb46a' : '#f0616d';
      out += '<line x1="' + x + '" x2="' + x + '" y1="' + y(hi) + '" y2="' + y(lo) + '" stroke="' + col + '" stroke-width="1.4"/><rect x="' + (x - 3.5) + '" y="' + y(Math.max(o, c)) + '" width="7" height="' + Math.max(1.5, Math.abs(y(o) - y(c))) + '" fill="' + col + '"/>';
      prev = c;
    }
    out += '<line x1="' + (gap * (peaks[0] + 1) - 8) + '" x2="' + (W - 70) + '" y1="' + (y(76) - 3) + '" y2="' + (y(76) - 3) + '" stroke="#6eaaff" stroke-width="1.5" stroke-dasharray="4 4"/><text x="' + (W - 64) + '" y="' + (y(76) + 1) + '" fill="#9cc4f6" style="font-family:var(--font-geist-mono),monospace" font-size="10.5">21,480.25</text>';
    el.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    el.innerHTML = out;
  }

  // ---- one loop: ticker every frame, ASCII about 30 times a second and only while on screen ----
  const seen = new Map();
  const io = new IntersectionObserver((es) => es.forEach((e) => seen.set(e.target, e.isIntersecting)));
  io.observe(hero); io.observe(floor);
  function sizeAll() { sea.size(); sizePic(); sizeSwim(); bed.size(); cdl.size(); paintCandles(); seed(); seedSea(); measure(); measurePile(); drawMini(); pileScroll(); }
  let lastPaint = 0, lastMs = 0, lastY = scrollY, boost = 0;
  function loop(ms) {
    const dt = Math.min(0.05, (ms - lastMs) / 1000 || 0);
    lastMs = ms;
    boost = boost * 0.9 + Math.min(1400, Math.abs(scrollY - lastY) * 50) * 0.1;
    lastY = scrollY;
    for (const tr of tracks) {
      tr.k += ((tr.hover ? 0.16 : 1) - tr.k) * Math.min(1, dt * 5);
      if (tr.anim && Math.abs(tr.k - tr.rate) > 0.015) { tr.rate = tr.k; tr.anim.updatePlaybackRate(tr.k); }
    }
    easePage(dt);
    paintSwim(ms / 1000);
    if (seen.get(hero) !== false) sea.paint(drawSea, ms / 1000);
    if (seen.get(floor)) bed.paint(drawBed, ms / 1000);
  }
  on(window, 'resize', sizeAll);
  sizeAll();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (!alive) return; sizeAll(); if (reduce) onScroll(); });
  // Frames normally come from requestAnimationFrame. If the host page holds those back, a timer keeps things moving.
  let lastFrame = 0;
  const frame = (ms) => { lastFrame = performance.now(); try { loop(ms); } catch (err) { console.error(err); } };
  let alive = true, rafId = 0;
  const raf = (ms) => { if (!alive) return; rafId = requestAnimationFrame(raf); frame(ms); };
  if (!reduce) {
    rafId = requestAnimationFrame(raf);
    every(() => { const now = performance.now(); if (!document.hidden && now - lastFrame > 300) frame(now); }, 40);
  }

  // ---- page colour: one background for the whole page, mixed from how far each section has come into view ----
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), rgb = (c) => 'rgb(' + c.map(Math.round).join(',') + ')';
  const PG = { top: hex('#f6f7f9'), lad: hex('#edf2fa'), mk: hex('#e2ebf9'), mid: hex('#4a7cc4'), navy: hex('#13233f'), deep: hex('#0b1424'), ink: hex('#121826'), white: hex('#ffffff'), mut: hex('#5b6472'), soft: hex('#c7d3e6'), line: hex('#d5deea'), lineD: hex('#2b3d60') };
  const secLevels = document.getElementById('levels'), secMk = document.getElementById('markets'), secFeat = document.getElementById('features');
  let pgT = null, pgC = null;
  function paintPage() {
    const vh = innerHeight, enter = (el, a, b) => ss((vh * a - el.getBoundingClientRect().top) / (vh * (a - b)));
    let c = mix(PG.top, PG.lad, enter(secLevels, 1.1, 0.25));
    c = mix(c, PG.mk, enter(secMk, 1.2, 0.5));
    const d = enter(secFeat, 1.1, 0.3), q = ss((d - 0.38) / 0.22);
    c = d < 0.5 ? mix(c, PG.mid, d * 2) : mix(PG.mid, PG.navy, d * 2 - 1);
    c = mix(c, PG.deep, enter(floor, 1, 0.15));
    pgT = [c, mix(PG.ink, PG.white, q), mix(PG.mut, PG.soft, q), mix(PG.line, PG.lineD, q)];
    if (!pgC) { pgC = pgT.map((v) => v.slice()); writePage(); }
  }
  const PGV = ['--pg', '--pg-ink', '--pg-mut', '--pg-line'];
  function writePage() { PGV.forEach((n, i) => root.style.setProperty(n, rgb(pgC[i]))); }
  function easePage(dt) {
    if (!pgT) return;
    const k = 1 - Math.exp(-dt / 0.11);
    let moved = 0;
    pgC.forEach((v, i) => v.forEach((x, j) => { const n = x + (pgT[i][j] - x) * k; moved += Math.abs(n - x); v[j] = Math.abs(pgT[i][j] - n) < 0.2 ? pgT[i][j] : n; }));
    if (moved > 0.05) writePage();
  }

  // ---- scroll: page progress line, hero water level, hero copy fades as the water comes up ----
  const heroCopy = hero.querySelector('.wrap');
  let tick = false;
  function onScroll() {
    tick = false;
    const y = scrollY, max = document.documentElement.scrollHeight - innerHeight;
    document.documentElement.style.setProperty('--p', max > 0 ? (y / max).toFixed(4) : 0);
    prog = clamp(y / (hero.offsetHeight * 0.9), 0, 1);
    heroCopy.style.opacity = clamp(1 - prog * 1.8, 0, 1);
    pickStep();
    paintPage();
    pileScroll();
    if (reduce) { easePage(1); paintSwim(0); sea.paint(drawSea, 0); bed.paint(drawBed, 0); }
  }
  on(window, 'scroll', () => { if (!tick) { tick = true; requestAnimationFrame(onScroll); } }, { passive: true });
  on(window, 'resize', onScroll);

  // ---- ladder steps: the step nearest the middle of the window is the active one ----
  const ladder = document.getElementById('ladder'), steps = [...document.querySelectorAll('.step')];
  let curStep = null;
  function pickStep() {
    const mid = innerHeight / 2;
    let best = steps[0], bd = Infinity;
    for (const st of steps) { const r = st.getBoundingClientRect(), d = Math.abs((r.top + r.bottom) / 2 - mid); if (d < bd) { bd = d; best = st; } }
    if (best === curStep) return;
    curStep = best;
    steps.forEach((st) => st.classList.toggle('on', st === best));
    ladder.dataset.step = best.dataset.s;
    paintCandles();
  }
  onScroll();

  // ---- spotlight cards: one listener for the whole page ----
  const glows = [...document.querySelectorAll('.glow')];
  on(window, 'pointermove', (e) => {
    if (!e.target.closest || !e.target.closest('#features')) return;
    for (const c of glows) {
      const r = c.getBoundingClientRect(), k = r.width / c.offsetWidth || 1, x = (e.clientX - r.left) / k;
      const y = (e.clientY - r.top) / k;
      c.style.setProperty('--x', x.toFixed(1));
      c.style.setProperty('--y', y.toFixed(1));
      c.style.setProperty('--xp', (e.clientX / innerWidth).toFixed(3));
    }
  }, { passive: true });

  // ---- tolerance slider ----
  const tol = document.getElementById('tol'), tolr = document.getElementById('tolr');
  const OFF = [0.5, -1.5, 3, -4.5, 7, -9];
  const dots = OFF.map((o, i) => { const d = document.createElement('i'); d.style.left = 10 + i * 16 + '%'; d.style.top = 50 - o * 4.4 + '%'; tol.appendChild(d); return d; });
  function setTol() {
    const v = +tolr.value;
    tol.querySelector('.bandz').style.height = v * 8.8 + '%';
    let k = 0;
    dots.forEach((d, i) => { const ok = Math.abs(OFF[i]) <= v; d.classList.toggle('hit', ok); if (ok) k++; });
    document.getElementById('tolo').textContent = '± ' + v + ' pips';
    document.getElementById('tolh').textContent = k + (k === 1 ? ' touch lines up' : ' touches line up');
  }
  on(tolr, 'input', setTol);
  setTol();

  // ---- typed search ----
  const type = document.getElementById('type'), hits = document.getElementById('hits');
  // Symbols only: that is what the board's search matches. The saved design typed whole phrases.
  const Q = [
    ['gc', [['GC', '15m', 'lo', '2,651.4'], ['GC', '1h', 'lo', '2,638.0']]],
    ['nq', [['NQ', '1h', 'hi', '21,480.25'], ['NQ', '1h', 'hi', '21,612.50']]],
    ['eurusd', [['EURUSD', '4h', 'hi', '1.0842'], ['EURUSD', '4h', 'lo', '1.0795']]]
  ];
  const showHits = (rows) => { hits.innerHTML = rows.map(([sym, tf, side, px]) => '<div class="st"><b>' + sym + ' <span class="mono tf">' + tf + '</span></b><span class="chip ' + side + '">' + (side === 'hi' ? 'EQH' : 'EQL') + '</span><span class="mono">' + px + '</span></div>').join(''); hits.style.opacity = 1; };
  showHits(Q[Q.length - 1][1]);
  if (reduce) type.textContent = Q[Q.length - 1][0]; else { let qi = 0, ci = 0, dir = 1, hold = 0;
    every(() => {
      if (hold > 0) { hold--; return; }
      ci += dir;
      type.textContent = Q[qi][0].slice(0, ci);
      if (ci === Q[qi][0].length) { dir = -1; hold = 40; showHits(Q[qi][1]); }
      if (ci === 0) { dir = 1; qi = (qi + 1) % Q.length; hold = 4; }
    }, 60); }

  // ---- status pills ----
  const pills = [...document.querySelectorAll('#status .pill')], ST = ['untouched', 'tapped', 'swept'];
  let sn = 0;
  if (!reduce) every(() => {
    sn++;
    pills.forEach((p, i) => { const s = ST[clamp(Math.floor(((sn - i * 2) % 9) / 2.4), 0, 2)]; p.className = 'pill ' + (s === 'untouched' ? '' : s); p.textContent = s; });
  }, 1300);

  // ---- copy button ----
  const copy = document.getElementById('copy');
  on(copy, 'click', () => {
    copy.textContent = 'Copied 21,480.25';
    copy.classList.add('ok');
    setTimeout(() => { copy.textContent = 'Copy level'; copy.classList.remove('ok'); }, 1600);
  });

  // Section links scroll there instead of jumping.
  on(root, 'click', (e) => {
    const a = e.target.closest && e.target.closest('a[href^="#"]');
    const target = a && document.getElementById(a.getAttribute('href').slice(1));
    if (!target) return;
    e.preventDefault();
    target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
  });

  return () => {
    alive = false;
    cancelAnimationFrame(rafId);
    ac.abort();
    timers.forEach(clearInterval);
    io.disconnect();
    tracks.forEach((tr) => { if (tr.anim) tr.anim.cancel(); tr.el.innerHTML = ''; });
    dots.forEach((d) => d.remove());
    hits.innerHTML = '';
    type.textContent = '';
    document.getElementById('mini').innerHTML = '';
    PGV.forEach((n) => root.style.removeProperty(n));
    document.documentElement.style.removeProperty('--p');
  };
}
