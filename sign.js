// A carved wooden signpost: arrow planks with burnt-in lettering and round icons, plus a story board underneath.
// Everything is drawn on canvases, so the letters stay sharp and the words can be changed in content.js.
import * as THREE from 'three';
import { SLAB_700, SLAB_500 } from './sign-fonts.js';

const FONT = 'IslandSlab';
let fontsReady = null;
export function loadSignFonts() {
  if (!fontsReady) {
    fontsReady = Promise.all([['700', SLAB_700], ['500', SLAB_500]].map(([w, b64]) =>
      new FontFace(FONT, `url(data:font/woff;base64,${b64})`, { weight: w }).load().then((f) => document.fonts.add(f)).catch(() => null)));
  }
  return fontsReady;
}

function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

// teak-coloured planed wood, grain running along the plank
function paintWood(x, w, h, seed, knots = 1, margins = false) {   // margins: keep knots in the top/bottom margin (boards full of text)
  const r = rng(seed);
  const g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#d4843f'); g.addColorStop(0.45, '#e39c55'); g.addColorStop(1, '#c97938');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 90; i++) {
    const y0 = r() * h, amp = 2 + r() * h * 0.05, f = 0.0015 + r() * 0.005, ph = r() * 6;
    x.strokeStyle = `rgba(${(115 + r() * 50) | 0},${(55 + r() * 25) | 0},20,${0.06 + r() * 0.16})`;
    x.lineWidth = 1 + r() * 3.5; x.beginPath();
    for (let px = 0; px <= w; px += 10) { const py = y0 + Math.sin(px * f + ph) * amp; if (px) x.lineTo(px, py); else x.moveTo(px, py); }
    x.stroke();
  }
  for (let k = 0; k < knots; k++) {
    const kx = w * (r() < 0.5 ? 0.04 + r() * 0.06 : 0.9 + r() * 0.06), ky = h * (margins ? (r() < 0.5 ? 0.09 : 0.91) : 0.25 + r() * 0.5), kr = h * (0.03 + r() * 0.04);   // knots near the ends, never behind the words
    for (let j = 0; j < 6; j++) { x.strokeStyle = `rgba(105,50,18,${0.4 - j * 0.06})`; x.lineWidth = 2.2; x.beginPath(); x.ellipse(kx, ky, kr * (1 + j * 1.1) * 2.2, kr * (1 + j * 0.55), 0, 0, Math.PI * 2); x.stroke(); }
    x.fillStyle = 'rgba(90,40,12,0.55)'; x.beginPath(); x.ellipse(kx, ky, kr * 1.6, kr * 0.8, 0, 0, Math.PI * 2); x.fill();
  }
  const s = x.createLinearGradient(0, 0, 0, h);                          // varnish sheen on top, a little shade at the bottom edge
  s.addColorStop(0, 'rgba(255,232,195,0.22)'); s.addColorStop(0.25, 'rgba(255,232,195,0)'); s.addColorStop(0.85, 'rgba(70,25,0,0)'); s.addColorStop(1, 'rgba(70,25,0,0.22)');
  x.fillStyle = s; x.fillRect(0, 0, w, h);
}

// burn-in look: a light lip under each cut, then the dark charred groove
function engrave(colorX, bumpX, draw) {
  colorX.save(); colorX.globalAlpha = 0.5; colorX.translate(0, 3); colorX.fillStyle = colorX.strokeStyle = '#f7c991'; draw(colorX); colorX.restore();
  colorX.save(); colorX.shadowColor = 'rgba(70,25,0,0.55)'; colorX.shadowBlur = 3; colorX.fillStyle = colorX.strokeStyle = '#4a210b'; draw(colorX); colorX.restore();
  bumpX.save(); bumpX.filter = 'blur(2px)'; bumpX.fillStyle = bumpX.strokeStyle = '#000'; draw(bumpX); bumpX.restore();
}

// round line icons like the reference sign (drawn in a 100 x 100 box around 0,0)
const ICONS = {
  wave(x) {   // waving hand
    x.beginPath(); x.roundRect(-20, -4, 36, 36, 12); x.stroke();
    [[-14, -30], [-4, -36], [6, -34], [15, -26]].forEach(([fx, fy], i) => { x.beginPath(); x.moveTo(fx + (i === 3 ? -1 : 0), -2); x.lineTo(fx, fy); x.stroke(); });
    x.beginPath(); x.moveTo(15, 18); x.lineTo(30, 2); x.stroke();
    x.beginPath(); x.arc(-26, -26, 10, Math.PI * 0.95, Math.PI * 1.45); x.stroke();
    x.beginPath(); x.arc(-26, -26, 19, Math.PI * 0.95, Math.PI * 1.45); x.stroke();
  },
  shield(x) {
    x.beginPath(); x.moveTo(0, -34); x.lineTo(27, -24); x.lineTo(27, 0); x.bezierCurveTo(27, 20, 12, 31, 0, 37); x.bezierCurveTo(-12, 31, -27, 20, -27, 0); x.lineTo(-27, -24); x.closePath(); x.stroke();
    x.beginPath(); x.arc(0, -4, 7, 0, Math.PI * 2); x.fill(); x.beginPath(); x.moveTo(-4, 0); x.lineTo(-6, 16); x.lineTo(6, 16); x.lineTo(4, 0); x.closePath(); x.fill();
  },
  screen(x) {
    x.beginPath(); x.roundRect(-32, -28, 64, 44, 6); x.stroke();
    x.beginPath(); x.moveTo(0, 16); x.lineTo(0, 26); x.moveTo(-15, 28); x.lineTo(15, 28); x.stroke();
    x.beginPath(); x.moveTo(-7, -16); x.lineTo(11, -6); x.lineTo(-7, 4); x.closePath(); x.fill();
  },
  chat(x) {
    x.beginPath(); x.roundRect(-34, -30, 42, 28, 9); x.stroke(); x.beginPath(); x.moveTo(-24, -2); x.lineTo(-28, 9); x.lineTo(-14, -2); x.stroke();
    x.beginPath(); x.roundRect(-6, -8, 42, 28, 9); x.stroke(); x.beginPath(); x.moveTo(24, 20); x.lineTo(28, 31); x.lineTo(14, 20); x.stroke();
    [3, 15, 27].forEach((cx) => { x.beginPath(); x.arc(cx, 6, 3.2, 0, Math.PI * 2); x.fill(); });
  },
  paw(x) {
    x.beginPath(); x.ellipse(0, 10, 15, 12, 0, 0, Math.PI * 2); x.fill();
    [[-19, -6], [-7, -17], [7, -17], [19, -6]].forEach(([px, py]) => { x.beginPath(); x.ellipse(px, py, 6, 7.5, 0, 0, Math.PI * 2); x.fill(); });
  },
};
function drawIcon(x, name, cx, cy, size, ring = true) {
  x.save(); x.translate(cx, cy); x.scale(size / 100, size / 100); x.lineWidth = 6.5; x.lineCap = 'round'; x.lineJoin = 'round';
  if (ring) { x.beginPath(); x.arc(0, 0, 46, 0, Math.PI * 2); x.stroke(); x.scale(0.78, 0.78); }
  (ICONS[name] || ICONS.paw)(x); x.restore();
}

function canvases(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const b = document.createElement('canvas'); b.width = w; b.height = h;
  const bx = b.getContext('2d'); bx.fillStyle = '#fff'; bx.fillRect(0, 0, w, h);
  return [c, c.getContext('2d'), b, bx];
}
function fitFont(x, text, weight, maxW, px) {
  let s = px; x.font = `${weight} ${s}px ${FONT}, Georgia, serif`;
  while (x.measureText(text).width > maxW && s > 10) { s -= 2; x.font = `${weight} ${s}px ${FONT}, Georgia, serif`; }
  return s;
}
function wrap(x, text, maxW) {
  const out = []; let line = '';
  for (const word of text.split(/\s+/)) { const t = line ? `${line} ${word}` : word; if (x.measureText(t).width > maxW && line) { out.push(line); line = word; } else line = t; }
  if (line) out.push(line); return out;
}
function texturesFrom(c, b, W, H) {
  const map = new THREE.CanvasTexture(c), bump = new THREE.CanvasTexture(b);
  for (const t of [map, bump]) { t.repeat.set(1 / W, 1 / H); t.anisotropy = 8; }    // shape units are metres; map 0..W x 0..H onto the canvas
  map.encoding = THREE.sRGBEncoding;
  return { map, bump };
}

// split an ExtrudeGeometry's cap group into back cap (plain wood) and front cap (the carved face)
function splitCaps(geo) {
  const caps = geo.groups.find((gr) => gr.materialIndex === 0), half = caps.count / 2;
  geo.groups = geo.groups.filter((gr) => gr !== caps);
  geo.addGroup(caps.start, half, 2); geo.addGroup(caps.start + half, half, 0);
}

function plankMesh(shape, W, H, faceMat, plainMat, depth) {
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2, curveSegments: 6 });
  splitCaps(geo);
  const m = new THREE.Mesh(geo, [faceMat, plainMat, plainMat]); m.castShadow = true; m.receiveShadow = true; return m;
}

export function buildSignpost(cfg, seed = 7) {
  const g = new THREE.Group(); g.name = 'Signpost_About';
  const PW = 1.62, PH = 0.3, GAP = 0.05, DEPTH = 0.04, POST_R = 0.11;
  const boardW = 1.72, boardH = 0.86, boardY = 0.42;
  const planks = cfg.planks || [];
  const plankY0 = boardY + boardH + 0.1;                                 // the lowest plank sits a hand above the story board
  const topY = plankY0 + planks.length * (PH + GAP);

  // ---- rough old post with a chopped top
  const bark = document.createElement('canvas'); bark.width = 256; bark.height = 1024; const bk = bark.getContext('2d'); const r = rng(seed + 99);
  bk.fillStyle = '#5b3a24'; bk.fillRect(0, 0, 256, 1024);
  for (let i = 0; i < 160; i++) { bk.strokeStyle = `rgba(${(30 + r() * 60) | 0},${(18 + r() * 30) | 0},10,${0.25 + r() * 0.5})`; bk.lineWidth = 1 + r() * 4; const x0 = r() * 256; bk.beginPath(); bk.moveTo(x0, r() * 1024); bk.lineTo(x0 + (r() - 0.5) * 12, r() * 1024); bk.stroke(); }
  const barkTex = new THREE.CanvasTexture(bark); barkTex.encoding = THREE.sRGBEncoding; barkTex.wrapS = barkTex.wrapT = THREE.RepeatWrapping;
  const barkMat = new THREE.MeshStandardMaterial({ map: barkTex, roughness: 0.95 });
  const postH = topY + 0.25 + 0.2;
  const postGeo = new THREE.CylinderGeometry(POST_R * 0.9, POST_R * 1.1, postH, 10, 12);
  const pp = postGeo.attributes.position;
  for (let i = 0; i < pp.count; i++) { const k = 1 + (r() - 0.5) * 0.16; pp.setX(i, pp.getX(i) * k); pp.setZ(i, pp.getZ(i) * k); }
  postGeo.computeVertexNormals();
  const post = new THREE.Mesh(postGeo, barkMat); post.position.y = postH / 2 - 0.2; post.castShadow = true; post.receiveShadow = true; g.add(post);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(POST_R * 0.9, 0.16, 10), barkMat); cap.position.y = postH - 0.2 + 0.08; cap.rotation.z = 0.25; g.add(cap);

  const plainCv = document.createElement('canvas'); plainCv.width = 512; plainCv.height = 128; paintWood(plainCv.getContext('2d'), 512, 128, seed + 3, 0);
  const plainTex = new THREE.CanvasTexture(plainCv); plainTex.encoding = THREE.sRGBEncoding; plainTex.wrapS = plainTex.wrapT = THREE.RepeatWrapping; plainTex.repeat.set(1 / PW, 1 / PH);
  const plainMat = new THREE.MeshStandardMaterial({ map: plainTex, roughness: 0.7 });
  const screwMat = new THREE.MeshStandardMaterial({ color: 0xc9ccd1, metalness: 0.8, roughness: 0.35 });
  const zFront = POST_R + 0.005;
  const addScrews = (y0, h) => { for (const s of [1, -1]) { const sc = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.006, 10), screwMat); sc.rotation.x = Math.PI / 2; sc.position.set(0, y0 + h / 2 + s * h * 0.37, zFront + DEPTH + 0.019); g.add(sc); } };

  // ---- arrow planks
  const PX = 512 / PH;                                                    // canvas pixels per metre
  planks.forEach((pl, i) => {
    const y0 = topY - (i + 1) * (PH + GAP) + GAP;
    const tip = PH * 0.5, shape = new THREE.Shape();
    shape.moveTo(0, 0); shape.lineTo(PW - tip, 0); shape.lineTo(PW, PH / 2); shape.lineTo(PW - tip, PH); shape.lineTo(0, PH); shape.closePath();
    const cw = Math.round(PW * PX), ch = 512; const [c, x, b, bx] = canvases(cw, ch);
    paintWood(x, cw, ch, seed + i * 17, i % 2 ? 1 : 0);
    const iconC = cw - tip * PX - ch * 0.52;
    const textMaxW = iconC - ch * 0.55 - ch * 0.22;
    const fs = fitFont(x, pl.text, 700, textMaxW, ch * 0.4); bx.font = x.font;
    const tx = ch * 0.22 + (textMaxW - x.measureText(pl.text).width) / 2;
    engrave(x, bx, (k) => { k.font = `700 ${fs}px ${FONT}, Georgia, serif`; k.textBaseline = 'middle'; k.fillText(pl.text, tx, ch * 0.53); });
    engrave(x, bx, (k) => drawIcon(k, pl.icon, iconC, ch / 2, ch * 0.62));
    const { map, bump } = texturesFrom(c, b, PW, PH);
    const face = new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 0.9, roughness: 0.62 });
    const m = plankMesh(shape, PW, PH, face, plainMat, DEPTH); m.name = `Signpost_Plank_${i + 1}`;
    const off = -PW * 0.42 + (rng(seed + i)() - 0.5) * 0.06;            // post sits a little left of centre, planks a touch uneven
    m.position.set(off, y0, zFront); m.rotation.z = (rng(seed + i * 5)() - 0.5) * 0.035;
    g.add(m); addScrews(y0, PH);
  });

  // ---- story board: one wide rounded board under the arrows
  const bs = new THREE.Shape(), rr = 0.05;
  bs.moveTo(rr, 0); bs.lineTo(boardW - rr, 0); bs.quadraticCurveTo(boardW, 0, boardW, rr); bs.lineTo(boardW, boardH - rr); bs.quadraticCurveTo(boardW, boardH, boardW - rr, boardH);
  bs.lineTo(rr, boardH); bs.quadraticCurveTo(0, boardH, 0, boardH - rr); bs.lineTo(0, rr); bs.quadraticCurveTo(0, 0, rr, 0);
  const BPX = 2048 / boardW, bw = 2048, bh = Math.round(boardH * BPX);
  const [c, x, b, bx] = canvases(bw, bh);
  paintWood(x, bw, bh, seed + 51, 2, true);
  engrave(x, bx, (k) => { k.lineWidth = 7; k.beginPath(); k.roundRect(44, 44, bw - 88, bh - 88, 34); k.stroke(); });
  const pad = 120, maxW = bw - pad * 2;
  let size = 84, lines;
  for (;;) { x.font = `500 ${size}px ${FONT}, Georgia, serif`; lines = wrap(x, cfg.story || '', maxW); if (lines.length * size * 1.32 <= bh - 250 || size <= 40) break; size -= 4; }
  const lh = size * 1.32, startY = (bh - 90 - lines.length * lh) / 2 + lh / 2 + 10;
  engrave(x, bx, (k) => { k.font = `500 ${size}px ${FONT}, Georgia, serif`; k.textBaseline = 'middle'; k.textAlign = 'center'; lines.forEach((ln, i) => k.fillText(ln, bw / 2, startY + i * lh)); });
  engrave(x, bx, (k) => { drawIcon(k, 'paw', bw - 210, bh - 120, 70, false); drawIcon(k, 'paw', bw - 130, bh - 175, 58, false); });
  const { map, bump } = texturesFrom(c, b, boardW, boardH);
  const face = new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 0.9, roughness: 0.62 });
  const board = plankMesh(bs, boardW, boardH, face, plainMat, DEPTH + 0.01); board.name = 'Signpost_Story';
  board.position.set(-boardW / 2, boardY, zFront); g.add(board); addScrews(boardY, boardH);
  // two short legs under the board, into the sand
  for (const s of [-1, 1]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, boardY + 0.25, 0.06), barkMat); leg.position.set(s * (boardW / 2 - 0.12), (boardY - 0.25) / 2 + 0.02, zFront + 0.03); leg.castShadow = true; g.add(leg); }

  // what the camera needs to frame the whole sign (local coordinates; the sign faces +z)
  g.userData.frame = { center: new THREE.Vector3(-0.05, (boardY + topY) / 2, 0), width: Math.max(PW, boardW) + 0.2, height: topY - boardY + 0.3, bottom: boardY };
  return g;
}

// A big notice board on two posts with a little roof plank: an engraved title and centred lines (the credits).
export function buildNoticeBoard(cfg, seed = 21) {
  const g = new THREE.Group(); g.name = 'NoticeBoard';
  const W = 2.4, H = 1.55, Y0 = 0.5, DEPTH = 0.05, POST = 0.075;
  const r = rng(seed + 5);
  // posts and roof
  const bark = document.createElement('canvas'); bark.width = 128; bark.height = 512; const bk = bark.getContext('2d');
  bk.fillStyle = '#5b3a24'; bk.fillRect(0, 0, 128, 512);
  for (let i = 0; i < 90; i++) { bk.strokeStyle = `rgba(${(30 + r() * 60) | 0},${(18 + r() * 30) | 0},10,${0.25 + r() * 0.5})`; bk.lineWidth = 1 + r() * 3; const x0 = r() * 128; bk.beginPath(); bk.moveTo(x0, r() * 512); bk.lineTo(x0 + (r() - 0.5) * 8, r() * 512); bk.stroke(); }
  const barkTex = new THREE.CanvasTexture(bark); barkTex.encoding = THREE.sRGBEncoding;
  const barkMat = new THREE.MeshStandardMaterial({ map: barkTex, roughness: 0.95 });
  const postH = Y0 + H + 0.45;
  const sink = cfg.postDepth ?? 3.4;                                       // posts run down past the deck into the water, like the jetty piles
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(POST * 2, postH + sink, POST * 2), barkMat); p.position.set(s * (W / 2 + POST * 0.4), (postH - sink) / 2, 0); p.castShadow = true; g.add(p); }
  const plainCv = document.createElement('canvas'); plainCv.width = 512; plainCv.height = 128; paintWood(plainCv.getContext('2d'), 512, 128, seed + 3, 0);
  const plainTex = new THREE.CanvasTexture(plainCv); plainTex.encoding = THREE.sRGBEncoding; plainTex.wrapS = plainTex.wrapT = THREE.RepeatWrapping;
  const plainMat = new THREE.MeshStandardMaterial({ map: plainTex, roughness: 0.7 });
  for (const s of [-1, 1]) {                                              // a small gable roof keeps the rain off the board
    const roof = new THREE.Mesh(new THREE.BoxGeometry(W + 0.5, 0.04, 0.42), plainMat);
    roof.position.set(0, postH + 0.08, s * 0.13); roof.rotation.x = s * 0.42; roof.castShadow = true; g.add(roof);
  }
  // the board
  const bs = new THREE.Shape(), rr = 0.06;
  bs.moveTo(rr, 0); bs.lineTo(W - rr, 0); bs.quadraticCurveTo(W, 0, W, rr); bs.lineTo(W, H - rr); bs.quadraticCurveTo(W, H, W - rr, H);
  bs.lineTo(rr, H); bs.quadraticCurveTo(0, H, 0, H - rr); bs.lineTo(0, rr); bs.quadraticCurveTo(0, 0, rr, 0);
  const cw = 2048, ch = Math.round(H / W * cw); const [c, x, b, bx] = canvases(cw, ch);
  paintWood(x, cw, ch, seed + 51, 2, true);
  engrave(x, bx, (k) => { k.lineWidth = 7; k.beginPath(); k.roundRect(40, 40, cw - 80, ch - 80, 30); k.stroke(); });
  // title with a star either side
  const tfs = fitFont(x, cfg.title, 700, cw * 0.6, 112);
  engrave(x, bx, (k) => { k.font = `700 ${tfs}px ${FONT}, Georgia, serif`; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText(cfg.title, cw / 2, 150); });
  const tw = x.measureText(cfg.title).width;
  const star = (k, sx, sy, R) => { k.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr2 = i % 2 ? R * 0.45 : R; k.lineTo(sx + Math.cos(a) * rr2, sy + Math.sin(a) * rr2); } k.closePath(); k.fill(); };
  engrave(x, bx, (k) => { star(k, cw / 2 - tw / 2 - 80, 150, 34); star(k, cw / 2 + tw / 2 + 80, 150, 34); });
  engrave(x, bx, (k) => { k.lineWidth = 5; k.beginPath(); k.moveTo(cw * 0.3, 238); k.lineTo(cw * 0.7, 238); k.stroke(); });
  // the lines: "Label: value" engraved as one line, centred; shrink everything together until it fits
  const lines = cfg.lines || [], top = 300, bottom = ch - 110;
  let fs = 70; for (;;) { x.font = `500 ${fs}px ${FONT}, Georgia, serif`; const wMax = Math.max(...lines.map((l) => x.measureText(l).width)); if ((wMax < cw - 240 && lines.length * fs * 1.42 <= bottom - top) || fs < 30) break; fs -= 2; }
  const lh = fs * 1.42, y0 = top + (bottom - top - lines.length * lh) / 2 + lh / 2;
  engrave(x, bx, (k) => { k.font = `500 ${fs}px ${FONT}, Georgia, serif`; k.textAlign = 'center'; k.textBaseline = 'middle'; lines.forEach((l, i) => k.fillText(l, cw / 2, y0 + i * lh)); });
  engrave(x, bx, (k) => { drawIcon(k, 'paw', 150, ch - 120, 56, false); drawIcon(k, 'paw', cw - 150, ch - 120, 56, false); });
  const { map, bump } = texturesFrom(c, b, W, H);
  const face = new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 0.9, roughness: 0.62 });
  const board = plankMesh(bs, W, H, face, plainMat, DEPTH); board.name = 'NoticeBoard_Face';
  board.position.set(-W / 2, Y0, -DEPTH / 2); g.add(board);
  g.userData.frame = { center: new THREE.Vector3(0, Y0 + H / 2 + 0.05, 0), width: W + 0.45, height: H + 0.35, bottom: Y0 };
  return g;
}

// A wooden picture frame for one photo, facing +z, centred on the origin, with an engraved name plaque under it.
// height = outside height of the frame in metres; the width follows the photo.
export function makePhotoFrame(img, { height = 1, seed = 1, name = '' } = {}) {
  const g = new THREE.Group();
  const r = rng(seed * 31 + 7);
  const aspect = img.width / img.height;
  const border = 0.05 + r() * 0.045, mat = r() < 0.6 ? 0.04 + r() * 0.04 : 0;      // some frames have a white mount, some don't
  const ih = height - 2 * border, iw = ih * aspect, W = iw + 2 * border, H = height, D = 0.045 + r() * 0.02;
  // timber for this frame: a light teak, a warm honey or a dark walnut
  const tones = [['#d4843f', '#e39c55'], ['#b8743a', '#cf8e4c'], ['#6b3f22', '#87532e']];
  const [c0, c1] = tones[Math.floor(r() * tones.length)];
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; const x = cv.getContext('2d');
  const grd = x.createLinearGradient(0, 0, 0, 64); grd.addColorStop(0, c1); grd.addColorStop(1, c0); x.fillStyle = grd; x.fillRect(0, 0, 256, 64);
  for (let i = 0; i < 40; i++) { x.strokeStyle = `rgba(40,18,5,${0.08 + r() * 0.15})`; x.lineWidth = 1 + r() * 2; x.beginPath(); const y = r() * 64; x.moveTo(0, y); x.bezierCurveTo(80, y + (r() - 0.5) * 8, 170, y + (r() - 0.5) * 8, 256, y + (r() - 0.5) * 4); x.stroke(); }
  const tex = new THREE.CanvasTexture(cv); tex.encoding = THREE.sRGBEncoding;
  const wood = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 });
  const bar = (w, h, px, py, rotate) => { const t = tex.clone(); t.needsUpdate = true; if (rotate) { t.rotation = Math.PI / 2; t.center.set(0.5, 0.5); }
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, D), new THREE.MeshStandardMaterial({ map: t, roughness: 0.55 })); m.position.set(px, py, D / 2); m.castShadow = true; g.add(m); };
  bar(W, border, 0, H / 2 - border / 2); bar(W, border, 0, -H / 2 + border / 2);
  bar(border, H - 2 * border, -W / 2 + border / 2, 0, true); bar(border, H - 2 * border, W / 2 - border / 2, 0, true);
  // a thin inner lip
  const lip = new THREE.Mesh(new THREE.BoxGeometry(iw + 0.012, ih + 0.012, 0.01), new THREE.MeshStandardMaterial({ color: 0x2b1a0e, roughness: 0.6 })); lip.position.z = 0.012; g.add(lip);
  // mount and photo (the photo glows a little so it reads in the shade of the room)
  if (mat) { const m = new THREE.Mesh(new THREE.PlaneGeometry(iw, ih), new THREE.MeshStandardMaterial({ color: 0xf4efe4, roughness: 0.9 })); m.position.z = 0.018; g.add(m); }
  const ptex = new THREE.Texture(img); ptex.encoding = THREE.sRGBEncoding; ptex.anisotropy = 4; ptex.needsUpdate = true;
  const pw = iw - 2 * mat, ph = ih - 2 * mat * (1 / aspect > 1 ? 1 : 1);
  const photo = new THREE.Mesh(new THREE.PlaneGeometry(pw, pw / aspect), new THREE.MeshStandardMaterial({ map: ptex, emissive: 0xffffff, emissiveMap: ptex, emissiveIntensity: 0.32, roughness: 0.5 }));
  photo.position.z = 0.02; g.add(photo);
  // back board, so the frame is solid from the side
  const backB = new THREE.Mesh(new THREE.BoxGeometry(W - 0.01, H - 0.01, 0.01), wood); backB.position.z = 0.005; g.add(backB);
  // engraved name plaque
  if (name) {
    const pwid = Math.min(W * 0.95, 0.24 + name.length * 0.062), phgt = 0.15;
    const [pc, px, pb, pbx] = canvases(512, 146); paintWood(px, 512, 146, seed + 3, 0);
    const fs = fitFont(px, name, 700, 470, 96);
    engrave(px, pbx, (k) => { k.font = `700 ${fs}px ${FONT}, Georgia, serif`; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText(name, 256, 78); });
    const ptx = new THREE.CanvasTexture(pc); ptx.encoding = THREE.sRGBEncoding; const pbm = new THREE.CanvasTexture(pb);
    const plaque = new THREE.Mesh(new THREE.BoxGeometry(pwid, phgt, 0.02), [wood, wood, wood, wood, new THREE.MeshStandardMaterial({ map: ptx, bumpMap: pbm, bumpScale: 0.6, roughness: 0.6 }), wood]);
    plaque.position.set(0, -H / 2 - 0.13, 0.01); g.add(plaque);
  }
  g.userData.size = { W, H };
  return g;
}

// A single carved plank with centred lettering (front faces +z), e.g. the "OYEOII ISLAND" name board on the restaurant gable.
export function makeEngravedPlank(text, { W = 2, H = 0.35, seed = 5 } = {}) {
  const s = new THREE.Shape(), rr = Math.min(0.05, H * 0.2);
  s.moveTo(rr, 0); s.lineTo(W - rr, 0); s.quadraticCurveTo(W, 0, W, rr); s.lineTo(W, H - rr); s.quadraticCurveTo(W, H, W - rr, H);
  s.lineTo(rr, H); s.quadraticCurveTo(0, H, 0, H - rr); s.lineTo(0, rr); s.quadraticCurveTo(0, 0, rr, 0);
  const cw = 2048, ch = Math.round(H / W * cw); const [c, x, b, bx] = canvases(cw, ch);
  paintWood(x, cw, ch, seed, 0);
  engrave(x, bx, (k) => { k.lineWidth = 5; k.beginPath(); k.roundRect(18, 18, cw - 36, ch - 36, 14); k.stroke(); });
  const fs = fitFont(x, text, 700, cw * 0.86, ch * 0.62);
  engrave(x, bx, (k) => { k.font = `700 ${fs}px ${FONT}, Georgia, serif`; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText(text, cw / 2, ch * 0.54); });
  const { map, bump } = texturesFrom(c, b, W, H);
  const plainCv = document.createElement('canvas'); plainCv.width = 256; plainCv.height = 64; paintWood(plainCv.getContext('2d'), 256, 64, seed + 1, 0);
  const plainTex = new THREE.CanvasTexture(plainCv); plainTex.encoding = THREE.sRGBEncoding;
  const plain = new THREE.MeshStandardMaterial({ map: plainTex, roughness: 0.7 });
  const m = plankMesh(s, W, H, new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 0.9, roughness: 0.62 }), plain, 0.05);
  m.position.set(-W / 2, -H / 2, 0);
  const g = new THREE.Group(); g.add(m); return g;
}
