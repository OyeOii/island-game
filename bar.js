// The octagon restaurant's bar: a stocked back-bar (wine, spirits and liqueur bottles on the shelves), an espresso machine and
// a cash register on the counter, and a little chalkboard "Today's Menu" sign beside the register that carries the contact details.
// Numbers come from the Bar_Counter mesh in island.glb (world coordinates, the bar faces -z, towards the middle of the room).
import * as THREE from 'three';

const BAR = { x0: -3.0, x1: 3.0, floor: 2.78, topFront: 3.96, frontZ: [193.87, 194.82], backTop: 3.78, backZ: [196.33, 196.78],
              shelves: [4.4, 5.0, 5.6], shelfZ: [196.35, 196.75] };

function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });

// ---------------------------------------------------------------- bottles (instanced: one draw per shape)
function lathe(profile) { return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 16); }
const SHAPES = {
  wine: { geo: () => lathe([[0, 0], [0.037, 0], [0.038, 0.2], [0.034, 0.23], [0.014, 0.27], [0.013, 0.33], [0.015, 0.335], [0, 0.335]]), h: 0.335, colors: [0x123d1c, 0x2a0d14, 0x1e2b12, 0x3b0b16], labelY: [0.06, 0.15] },
  whisky: { geo: () => { const g = new THREE.BoxGeometry(0.075, 0.2, 0.05); g.translate(0, 0.1, 0); const n = new THREE.CylinderGeometry(0.014, 0.022, 0.07, 10); n.translate(0, 0.235, 0);
            const c = new THREE.CylinderGeometry(0.018, 0.018, 0.025, 10); c.translate(0, 0.28, 0); return mergeAll([g, n, c]); }, h: 0.29, colors: [0x9c5a12, 0xc27a1c, 0xd8e4e8, 0x7a3e0c], labelY: [0.05, 0.13], square: true },
  liqueur: { geo: () => lathe([[0, 0], [0.045, 0], [0.055, 0.05], [0.055, 0.1], [0.04, 0.15], [0.016, 0.18], [0.016, 0.22], [0.019, 0.225], [0, 0.225]]), h: 0.225, colors: [0x1d8fd6, 0x2fb84f, 0xf07a1a, 0xc4152b, 0x8a2bd6, 0xf2c230], labelY: [0.045, 0.1] },
  gin: { geo: () => lathe([[0, 0], [0.04, 0], [0.041, 0.17], [0.03, 0.2], [0.016, 0.22], [0.016, 0.26], [0, 0.26]]), h: 0.26, colors: [0xd9f0ee, 0x9fd7e8, 0xe8f6f0], labelY: [0.05, 0.13] },
};
function mergeAll(geos) {                                                     // tiny merge so we need no extra imports
  const pos = [], nor = [], idx = []; let off = 0;
  for (const g of geos) { const gi = g.index ? g : null; const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); }
    if (gi) for (const v of g.index.array) idx.push(v + off); else for (let i = 0; i < p.count; i++) idx.push(i + off);
    off += p.count; }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); out.setIndex(idx); return out;
}
function stockShelves(group) {
  const r = rng(42), slots = [];
  const rows = [...BAR.shelves.map((y) => ({ y, z: (BAR.shelfZ[0] + BAR.shelfZ[1]) / 2 + 0.05 })), { y: BAR.backTop, z: (BAR.backZ[0] + BAR.backZ[1]) / 2 + 0.08, sparse: true }];
  const kinds = Object.keys(SHAPES);
  for (const row of rows) {
    let x = BAR.x0 + 0.12;
    while (x < BAR.x1 - 0.1) {
      if (row.sparse && x > -1.0 && x < 1.2) { x += 0.3; continue; }            // leave room on the back counter for glasses
      const kind = row.y === BAR.shelves[0] && r() < 0.5 ? 'wine' : kinds[Math.floor(r() * kinds.length)];
      const s = SHAPES[kind], w = kind === 'whisky' ? 0.09 : kind === 'liqueur' ? 0.12 : 0.085;
      slots.push({ kind, x: x + w / 2, y: row.y, z: row.z + (r() - 0.5) * 0.06, color: s.colors[Math.floor(r() * s.colors.length)], rot: (r() - 0.5) * 0.5, label: r() });
      x += w + 0.035 + r() * 0.05;
      if (r() < 0.08) x += 0.12;                                                // the odd gap, as in a real bar
    }
  }
  const d = new THREE.Object3D(), c = new THREE.Color();
  for (const kind of kinds) {
    const list = slots.filter((s) => s.kind === kind); if (!list.length) continue;
    const glass = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.88 });
    const im = new THREE.InstancedMesh(SHAPES[kind].geo(), glass, list.length);
    const [ly0, ly1] = SHAPES[kind].labelY;
    const labelGeo = SHAPES[kind].square ? (() => { const g = new THREE.BoxGeometry(0.078, ly1 - ly0, 0.053); g.translate(0, (ly0 + ly1) / 2, 0); return g; })()
      : (() => { const g = new THREE.CylinderGeometry(1, 1, ly1 - ly0, 16, 1, true); g.translate(0, (ly0 + ly1) / 2, 0); return g; })();
    const labels = new THREE.InstancedMesh(labelGeo, std(0xffffff, { roughness: 0.8, side: THREE.DoubleSide }), list.length);
    list.forEach((s, i) => {
      d.position.set(s.x, s.y, s.z); d.rotation.set(0, s.rot, 0); d.scale.setScalar(1); d.updateMatrix(); im.setMatrixAt(i, d.matrix); im.setColorAt(i, c.set(s.color));
      const rad = kind === 'wine' ? 0.0385 : kind === 'liqueur' ? 0.0555 : kind === 'gin' ? 0.0415 : 1;
      d.scale.set(kind === 'whisky' ? 1 : rad, 1, kind === 'whisky' ? 1 : rad); d.updateMatrix(); labels.setMatrixAt(i, d.matrix);
      labels.setColorAt(i, c.setHSL(s.label, 0.35 + s.label * 0.3, 0.62 + (s.label > 0.5 ? 0.2 : 0)));
    });
    im.castShadow = true; group.add(im, labels);
  }
  // a row of upturned glasses on the back counter
  const gl = new THREE.MeshStandardMaterial({ color: 0xe8f4f8, roughness: 0.05, transparent: true, opacity: 0.45 });
  const tumbler = new THREE.CylinderGeometry(0.035, 0.03, 0.09, 14); tumbler.translate(0, 0.045, 0);
  const tg = new THREE.InstancedMesh(tumbler, gl, 10);
  for (let i = 0; i < 10; i++) { d.position.set(-0.85 + (i % 5) * 0.11, BAR.backTop, (BAR.backZ[0] + BAR.backZ[1]) / 2 + (i < 5 ? -0.06 : 0.08)); d.rotation.set(0, 0, 0); d.scale.setScalar(1); d.updateMatrix(); tg.setMatrixAt(i, d.matrix); }
  group.add(tg);
}
// the floating shelves become a proper back-bar: a back panel, uprights and a top
function backBarFrame(group, woodMat) {
  const z1 = BAR.shelfZ[1] + 0.02, H0 = BAR.backTop, H1 = BAR.shelves[2] + 0.42;
  const back = new THREE.Mesh(new THREE.BoxGeometry(BAR.x1 - BAR.x0 + 0.1, H1 - H0, 0.03), woodMat); back.position.set(0, (H0 + H1) / 2, z1); group.add(back);
  for (const x of [BAR.x0 - 0.02, -1.0, 1.0, BAR.x1 + 0.02]) { const u = new THREE.Mesh(new THREE.BoxGeometry(0.06, H1 - H0, 0.42), woodMat); u.position.set(x, (H0 + H1) / 2, (BAR.shelfZ[0] + BAR.shelfZ[1]) / 2); u.castShadow = true; group.add(u); }
  const top = new THREE.Mesh(new THREE.BoxGeometry(BAR.x1 - BAR.x0 + 0.2, 0.06, 0.48), woodMat); top.position.set(0, H1, (BAR.shelfZ[0] + BAR.shelfZ[1]) / 2); group.add(top);
  // warm yellow LED strips along the base of every shelf, shining up the bottles and washing the back panel with light
  const led = new THREE.MeshBasicMaterial({ color: 0xc07bff });   // purple LEDs
  const wc = document.createElement('canvas'); wc.width = 4; wc.height = 128; const wx = wc.getContext('2d');
  const gr = wx.createLinearGradient(0, 128, 0, 0); gr.addColorStop(0, 'rgba(170,90,255,0.85)'); gr.addColorStop(0.35, 'rgba(150,70,240,0.35)'); gr.addColorStop(1, 'rgba(140,60,230,0)');
  wx.fillStyle = gr; wx.fillRect(0, 0, 4, 128);
  const washTex = new THREE.CanvasTexture(wc);
  const wash = new THREE.MeshBasicMaterial({ map: washTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  for (const y of [BAR.backTop, ...BAR.shelves]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(BAR.x1 - BAR.x0 - 0.1, 0.012, 0.012), led); strip.position.set(0, y + 0.008, BAR.shelfZ[0] + 0.01); group.add(strip);
    const w = new THREE.Mesh(new THREE.PlaneGeometry(BAR.x1 - BAR.x0 - 0.1, 0.5), wash); w.rotation.y = Math.PI; w.position.set(0, y + 0.25, z1 - 0.02); group.add(w);
  }
  const lamp = new THREE.PointLight(0xa25cff, 1.1, 4.5, 2); lamp.position.set(0, BAR.shelves[1] + 0.1, BAR.shelfZ[0] - 0.3); group.add(lamp);
}

// ---------------------------------------------------------------- espresso machine
function espressoMachine() {
  const g = new THREE.Group();
  const steel = std(0xc9cdd2, { metalness: 0.55, roughness: 0.28 }), dark = std(0x2a2a2e, { roughness: 0.5 }), red = std(0xc0392b, { roughness: 0.4 }), black = std(0x111111, { roughness: 0.3 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.36, 0.42), steel); body.position.y = 0.06 + 0.18; g.add(body);
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.06, 0.46), dark); base.position.y = 0.03; g.add(base);
  const band = new THREE.Mesh(new THREE.BoxGeometry(0.622, 0.06, 0.422), red); band.position.y = 0.36; g.add(band);
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.02, 0.4), steel); top.position.y = 0.4; g.add(top);
  for (const x of [-0.12, 0.12]) {                                         // two group heads with portafilters, facing the room
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.06, 18), steel); head.position.set(x, 0.2, -0.24); g.add(head);
    const pf = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.035, 16), steel); pf.position.set(x, 0.155, -0.24); g.add(pf);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.13, 8), black); handle.rotation.x = Math.PI / 2 - 0.2; handle.position.set(x, 0.15, -0.32); g.add(handle);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.024, 0.05, 14), std(0xffffff, { roughness: 0.3 })); cup.position.set(x, 0.085, -0.24); g.add(cup);
  }
  const tray = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.02, 0.12), dark); tray.position.set(0, 0.065, -0.25); g.add(tray);
  for (const x of [-0.25, 0.25]) { const wand = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.2, 8), steel); wand.position.set(x, 0.18, -0.24); wand.rotation.z = x > 0 ? 0.2 : -0.2; g.add(wand); }
  for (const x of [-0.08, 0.08]) { const gauge = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.01, 18), std(0xf4f1e8)); gauge.rotation.x = Math.PI / 2; gauge.position.set(x, 0.3, -0.215); g.add(gauge); }
  const cups = std(0xffffff, { roughness: 0.3 });                           // cups warming on top
  for (let i = 0; i < 4; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.024, 0.05, 14), cups); c.position.set(-0.18 + i * 0.12, 0.435, 0.05); c.rotation.x = Math.PI; g.add(c); }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

// ---------------------------------------------------------------- cash register
function cashRegister() {
  const g = new THREE.Group();
  const shell = std(0xe9e1cf, { roughness: 0.5 }), dark = std(0x333438, { roughness: 0.45 }), brass = std(0xc9a14a, { metalness: 0.6, roughness: 0.35 });
  const drawer = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.4), dark); drawer.position.y = 0.05; g.add(drawer);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.1, 0.3), shell); body.position.set(0, 0.15, 0.03); g.add(body);
  // keypad on a slope, facing the bartender (+z)
  const kc = document.createElement('canvas'); kc.width = 256; kc.height = 192; const k = kc.getContext('2d');
  k.fillStyle = '#d9d2c0'; k.fillRect(0, 0, 256, 192);
  const labels = ['7', '8', '9', '+', '4', '5', '6', '-', '1', '2', '3', 'x', '0', '.', 'C', '='];
  labels.forEach((t, i) => { const x = 14 + (i % 4) * 60, y = 12 + Math.floor(i / 4) * 44; k.fillStyle = i % 4 === 3 ? '#c0392b' : '#fafafa'; k.fillRect(x, y, 48, 36); k.fillStyle = '#333'; k.font = 'bold 22px sans-serif'; k.textAlign = 'center'; k.fillText(t, x + 24, y + 26); });
  const kt = new THREE.CanvasTexture(kc); kt.encoding = THREE.sRGBEncoding;
  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.015, 0.2), [shell, shell, new THREE.MeshStandardMaterial({ map: kt, roughness: 0.5 }), shell, shell, shell]);
  pad.position.set(0, 0.22, 0.06); pad.rotation.x = 0.35; g.add(pad);
  // display: green digits on a little tower, readable from both sides
  const dc = document.createElement('canvas'); dc.width = 256; dc.height = 96; const dx = dc.getContext('2d');
  dx.fillStyle = '#0b1a10'; dx.fillRect(0, 0, 256, 96); dx.fillStyle = '#5dff8a'; dx.font = 'bold 54px monospace'; dx.textAlign = 'right'; dx.fillText('0.00', 236, 66);
  const dt = new THREE.CanvasTexture(dc); dt.encoding = THREE.sRGBEncoding;
  const scr = new THREE.MeshStandardMaterial({ map: dt, emissive: 0xffffff, emissiveMap: dt, emissiveIntensity: 0.6 });
  const tower = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.05), shell); tower.position.set(0, 0.26, -0.08); g.add(tower);
  const disp = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.05), [shell, shell, shell, shell, scr, scr]); disp.position.set(0, 0.35, -0.08); g.add(disp);
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.03, 12), brass); knob.rotation.x = Math.PI / 2; knob.position.set(0, 0.05, -0.21); g.add(knob);
  const paper = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.002), std(0xffffff)); paper.position.set(0.14, 0.225, -0.08); paper.rotation.x = -0.2; g.add(paper);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

// ---------------------------------------------------------------- chalkboard "Today's Menu" (the contact sign)
function chalkboard(cfg, FONT) {
  const g = new THREE.Group();
  const W = 0.34, H = 0.44, wood = std(0x8a5a2e, { roughness: 0.7 });
  const cw = 680, ch = 880, c = document.createElement('canvas'); c.width = cw; c.height = ch; const x = c.getContext('2d');
  const grd = x.createRadialGradient(cw / 2, ch / 2, 50, cw / 2, ch / 2, ch * 0.7); grd.addColorStop(0, '#2f3a33'); grd.addColorStop(1, '#1d2420');
  x.fillStyle = grd; x.fillRect(0, 0, cw, ch);
  const r = rng(9); for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(255,255,255,${r() * 0.05})`; x.fillRect(r() * cw, r() * ch, 30 + r() * 120, 2 + r() * 6); }   // old chalk smudges
  // chalk writing: drawn a few times with tiny offsets so the strokes look powdery
  const chalk = (txt, y, size, weight = 500, color = '255,255,255') => {
    x.textAlign = 'center'; x.textBaseline = 'middle';
    let s = size; x.font = `${weight} ${s}px ${FONT}, Georgia, serif`; while (x.measureText(txt).width > cw - 70 && s > 18) { s -= 2; x.font = `${weight} ${s}px ${FONT}, Georgia, serif`; }
    for (let k = 0; k < 5; k++) { x.fillStyle = `rgba(${color},${k ? 0.22 : 0.75})`; x.fillText(txt, cw / 2 + (r() - 0.5) * 3, y + (r() - 0.5) * 3); }
  };
  chalk(cfg.title, 95, 84, 700);
  x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 4; x.beginPath(); x.moveTo(150, 150); x.quadraticCurveTo(cw / 2, 168, cw - 150, 150); x.stroke();
  // a little coffee cup doodle
  x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = 5; x.beginPath(); x.moveTo(cw / 2 - 40, 200); x.lineTo(cw / 2 - 32, 255); x.lineTo(cw / 2 + 32, 255); x.lineTo(cw / 2 + 40, 200); x.closePath(); x.stroke();
  x.beginPath(); x.arc(cw / 2 + 48, 222, 14, -Math.PI / 2, Math.PI / 2); x.stroke();
  for (const sx of [-14, 2, 18]) { x.beginPath(); x.moveTo(cw / 2 + sx, 190); x.bezierCurveTo(cw / 2 + sx - 10, 178, cw / 2 + sx + 10, 168, cw / 2 + sx, 155); x.stroke(); }
  let y = 320;
  for (const ln of cfg.lines) {
    if (!ln) { y += 26; continue; }
    const head = ln.startsWith('#');
    chalk(head ? ln.slice(1) : ln, y, head ? 54 : 44, head ? 700 : 500, head ? '255,214,140' : '255,255,255');
    y += head ? 66 : 62;
  }
  const tex = new THREE.CanvasTexture(c); tex.encoding = THREE.sRGBEncoding; tex.anisotropy = 8;
  const board = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.18 }));
  // frame, a slight backward lean, and a back leg so it stands on the counter
  const easel = new THREE.Group(); easel.rotation.x = -0.16; g.add(easel);
  board.position.set(0, H / 2 + 0.03, 0.012); easel.add(board);
  const fw = 0.025;
  for (const [w, h, px, py] of [[W + 2 * fw, fw, 0, H + 0.03 + fw / 2], [W + 2 * fw, fw, 0, 0.03 - fw / 2], [fw, H, -W / 2 - fw / 2, H / 2 + 0.03], [fw, H, W / 2 + fw / 2, H / 2 + 0.03]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.02), wood); m.position.set(px, py, 0); m.castShadow = true; easel.add(m);
  }
  const ledge = new THREE.Mesh(new THREE.BoxGeometry(W, 0.012, 0.03), wood); ledge.position.set(0, 0.03, 0.02); easel.add(ledge);
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.05, 6), std(0xffffff)); stick.rotation.z = Math.PI / 2; stick.position.set(0.08, 0.042, 0.03); easel.add(stick);
  const leg = new THREE.Mesh(new THREE.BoxGeometry(0.02, H * 0.9, 0.015), wood); leg.position.set(0, H * 0.42, -0.16); leg.rotation.x = 0.3; g.add(leg);   // behind the board, its top resting against the back
  g.userData.frame = { center: new THREE.Vector3(0, H / 2 + 0.04, 0.03), width: W + 0.16, height: H + 0.12, bottom: 0 };
  return g;
}

// ---------------------------------------------------------------- tall potted plant beside the back-bar
function tallPlanter(seed) {
  const g = new THREE.Group(), r = rng(seed);
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.14, 0.7, 24), std(0x2f2f33, { roughness: 0.35, metalness: 0.2 })); pot.position.y = 0.35; g.add(pot);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.015, 8, 24), std(0xc9a14a, { metalness: 0.6, roughness: 0.35 })); rim.rotation.x = Math.PI / 2; rim.position.y = 0.7; g.add(rim);
  const leaf = new THREE.MeshStandardMaterial({ color: 0x2f8a3c, roughness: 0.6, side: THREE.DoubleSide }), leaf2 = new THREE.MeshStandardMaterial({ color: 0x46a650, roughness: 0.6, side: THREE.DoubleSide });
  const shape = new THREE.Shape(); shape.moveTo(0, 0); shape.bezierCurveTo(0.12, 0.25, 0.1, 0.6, 0, 0.8); shape.bezierCurveTo(-0.1, 0.6, -0.12, 0.25, 0, 0);
  const lg = new THREE.ShapeGeometry(shape, 8);
  for (let i = 0; i < 14; i++) {                                             // a tall sansevieria-like bunch of upright leaves
    const l = new THREE.Mesh(lg, i % 2 ? leaf : leaf2); const s = 0.9 + r() * 0.8;
    l.scale.set(0.6 + r() * 0.3, s, 1); l.position.set((r() - 0.5) * 0.16, 0.68, (r() - 0.5) * 0.16); l.rotation.set((r() - 0.5) * 0.35, r() * Math.PI, (r() - 0.5) * 0.35); g.add(l);
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}
// ---------------------------------------------------------------- a tiny christmas tree in a pot, next to the menu
function miniXmasTree() {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.06, 16), std(0x8e1f1a, { roughness: 0.5 })); pot.position.y = 0.03; g.add(pot);
  const green = std(0x0b3d1c, { roughness: 0.8 });
  [[0.09, 0.12, 0.1], [0.07, 0.1, 0.17], [0.045, 0.08, 0.235]].forEach(([rad, h, y]) => { const c = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 14), green); c.position.y = y; g.add(c); });
  const cols = [0xffd23f, 0xe8492f, 0x3fa7ff, 0xffffff];
  for (let i = 0; i < 12; i++) {                                            // baubles and fairy lights
    const t = i / 12, y = 0.07 + t * 0.17, a = i * 2.4, rad = 0.085 * (1 - t * 0.75);
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), new THREE.MeshStandardMaterial({ color: cols[i % 4], emissive: cols[i % 4], emissiveIntensity: 0.7 }));
    b.position.set(Math.cos(a) * rad, y, Math.sin(a) * rad); g.add(b);
  }
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.016), new THREE.MeshStandardMaterial({ color: 0xffd23f, emissive: 0xffc000, emissiveIntensity: 0.9 })); star.position.y = 0.285; g.add(star);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

// ---------------------------------------------------------------- a coffee and a glass of red waiting at one seat
function drinks() {
  const g = new THREE.Group();
  const china = std(0xffffff, { roughness: 0.25 });
  const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.055, 0.012, 24), china); saucer.position.set(-0.13, 0.006, 0); g.add(saucer);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.032, 0.07, 24, 1, true), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25, side: THREE.DoubleSide }));
  cup.position.set(-0.13, 0.047, 0); g.add(cup);
  const cupBase = new THREE.Mesh(new THREE.CircleGeometry(0.032, 20), china); cupBase.rotation.x = -Math.PI / 2; cupBase.position.set(-0.13, 0.013, 0); g.add(cupBase);
  const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.039, 24), std(0x3b2314, { roughness: 0.25 })); coffee.rotation.x = -Math.PI / 2; coffee.position.set(-0.13, 0.072, 0); g.add(coffee);
  const crema = new THREE.Mesh(new THREE.RingGeometry(0.018, 0.034, 24), std(0xb98a5a, { roughness: 0.4 })); crema.rotation.x = -Math.PI / 2; crema.position.set(-0.13, 0.0725, 0); g.add(crema);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.006, 8, 16, Math.PI), china); handle.position.set(-0.08, 0.05, 0); handle.rotation.z = -Math.PI / 2; g.add(handle);
  const spoon = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.003, 0.07), std(0xc9cdd2, { metalness: 0.7, roughness: 0.3 })); spoon.position.set(-0.19, 0.014, 0.01); spoon.rotation.y = 0.4; g.add(spoon);
  // wine glass: stem, bowl and the wine inside it
  const glass = new THREE.MeshStandardMaterial({ color: 0xeef6ff, roughness: 0.05, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false });
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.004, 20), glass); foot.position.set(0.12, 0.002, 0); g.add(foot);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.09, 8), glass); stem.position.set(0.12, 0.047, 0); g.add(stem);
  const bowl = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.025, 0.006], [0.042, 0.04], [0.04, 0.08], [0.032, 0.11]].map(([r, y]) => new THREE.Vector2(r, y)), 20), glass);
  bowl.position.set(0.12, 0.092, 0); g.add(bowl);
  const wine = new THREE.Mesh(new THREE.LatheGeometry([[0, 0.002], [0.024, 0.008], [0.038, 0.038], [0.0, 0.038]].map(([r, y]) => new THREE.Vector2(r, y)), 20), std(0x5a0a18, { roughness: 0.15, transparent: true, opacity: 0.92 }));
  wine.position.set(0.12, 0.092, 0); g.add(wine);
  g.traverse((o) => { if (o.isMesh && o.material !== glass) o.castShadow = true; });
  return g;
}

// Builds everything; returns the menu board group (facing -z, the room) so the caller can register it as the Blog & Contact sign.
export function buildBar(scene, menuCfg, FONT = 'IslandSlab') {
  const g = new THREE.Group(); g.name = 'BarDressing'; scene.add(g);
  const wood = std(0x5c3a22, { roughness: 0.75 });
  backBarFrame(g, wood);
  stockShelves(g);
  const zTop = (BAR.frontZ[0] + BAR.frontZ[1]) / 2;
  const esp = espressoMachine(); esp.position.set(-1.9, BAR.topFront, zTop); g.add(esp);
  const reg = cashRegister(); reg.position.set(1.35, BAR.topFront, zTop + 0.05); reg.rotation.y = -0.15; g.add(reg);
  for (const s of [-1, 1]) { const p = tallPlanter(s > 0 ? 3 : 8); p.position.set(s * 3.32, BAR.floor, (BAR.shelfZ[0] + BAR.shelfZ[1]) / 2 - 0.05); g.add(p); }   // either side of the shelves
  const dr = drinks(); dr.position.set(0, BAR.topFront, BAR.frontZ[0] + 0.2); g.add(dr);   // at the middle seat
  const tree = miniXmasTree(); tree.position.set(2.32, BAR.topFront, zTop - 0.12); g.add(tree);
  const menu = chalkboard(menuCfg, FONT); menu.position.set(1.9, BAR.topFront, zTop - 0.18);
  menu.rotation.y = Math.PI + 0.25;                                        // faces the room, turned a touch towards the door
  scene.add(menu);
  return { group: g, menu };
}
