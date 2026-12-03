import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { UI, SPOTS as MAIN_SPOTS, ROOMS, PROJECTS, TIME, SIGN, CREDITS, CAT_BOARD, MENU, AUDIO } from './content.js';
import { buildBar } from './bar.js';
import { dressHall } from './hall.js';
import { buildSignpost, buildNoticeBoard, makePhotoFrame, loadSignFonts } from './sign.js';
import { WIND, windMaterial, lumpyCanopy, createShrubs, createWindStreaks, setWindBlockers } from './nature.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { plankDecks, barkTrunks, roundLandings } from './surfaces.js';
import { createIntroScene } from './intro.js';
import { buildProjectRoom } from './screen.js';
import { buildDoor } from './door.js';
import { openTerminal, isTerminalOpen } from './terminal.js';
import { sound } from './audio.js';
import { WATER_Y, waveY, createSky, createWater, measureShore, createFoam, createBoats, updateBoats, createDayNight } from './world.js';

const $ = (id) => document.getElementById(id);
const SPOTS = { ...MAIN_SPOTS, ...ROOMS };
const COUNTED = Object.keys(SPOTS).filter((k) => !SPOTS[k].placeholder);
const TOTAL = COUNTED.length;
const rand = (a, b) => a + Math.random() * (b - a);

// =========================================================== renderer / scene
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.68;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xd9876a, 500, 2600);   // warm haze
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 8000);
const controls = new OrbitControls(camera, renderer.domElement);
Object.assign(controls, { enableDamping: true, dampingFactor: 0.1, enablePan: false, minDistance: 3, maxDistance: 45,
  maxPolarAngle: THREE.MathUtils.degToRad(82), rotateSpeed: 0.7 });

const sky = createSky(scene);   // colours/sun come from the day-night cycle (world.js)
const hemi = new THREE.HemisphereLight(0xcfeeff, 0x2a8f8a, 0.6); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xff9a4d, 1.9);   // golden-hour sun
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 700 });
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.05;
scene.add(sun, sun.target);

// =========================================================== asset loading (works from a folder or from the artifact host)
async function getBuffer(name) {
  try { const r = await fetch(`./${name}.glb`); if (r.ok) return await r.arrayBuffer(); } catch (e) { /* fall through */ }
  const m = await import(`./${name}-data.js`);
  return Uint8Array.from(atob(m.default), (c) => c.charCodeAt(0)).buffer;
}
async function getNav() {
  try { const r = await fetch('./nav.json'); if (r.ok) return await r.json(); } catch (e) { /* fall through */ }
  return (await import('./nav-data.js')).default;
}
const loader = new GLTFLoader();
const parse = (buf) => new Promise((res, rej) => loader.parse(buf, './', res, rej));
let loaded = 0;
const tick = (p) => { loaded += p; $('bar').firstElementChild.style.width = Math.min(100, loaded) + '%'; };

// =========================================================== walk grid (made in Blender by build_nav.py)
class Nav {
  constructor(j) {
    Object.assign(this, { x0: j.x0, y0: j.y0, c: j.cell, w: j.w, h: j.h });
    this.d = Uint8Array.from(atob(j.data), (ch) => ch.charCodeAt(0));
  }
  toCell(X, Z) { return [Math.floor((X - this.x0) / this.c), Math.floor((-Z - this.y0) / this.c)]; }   // Blender y = -Z
  toWorld(i, j) { return [this.x0 + (i + 0.5) * this.c, -(this.y0 + (j + 0.5) * this.c)]; }
  ok(i, j) { return i >= 0 && j >= 0 && i < this.w && j < this.h && this.d[j * this.w + i] > 0; }
  okXZ(X, Z) { const [i, j] = this.toCell(X, Z); return this.ok(i, j); }
  hcell(i, j) { return (this.d[j * this.w + i] - 1) * 0.05 - 1; }
  height(X, Z) { const [i, j] = this.toCell(X, Z); return this.ok(i, j) ? this.hcell(i, j) : null; }
  nearest(X, Z, maxR = 12) {
    const [ci, cj] = this.toCell(X, Z);
    for (let r = 0; r <= maxR / this.c; r++)
      for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++)
        if ((Math.abs(di) === r || Math.abs(dj) === r) && this.ok(ci + di, cj + dj)) return [ci + di, cj + dj];
    return null;
  }
  los(a, b) {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 4);
    for (let k = 1; k < n; k++) {
      const t = k / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
      const x0 = Math.floor(x), x1 = Math.ceil(x), y0 = Math.floor(y), y1 = Math.ceil(y);
      if (!this.ok(x0, y0) || !this.ok(x1, y0) || !this.ok(x0, y1) || !this.ok(x1, y1)) return false;
    }
    return true;
  }
  path(s, g) {
    const W = this.w, N = W * this.h, gs = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
    const heap = []; const push = (f, k) => { heap.push([f, k]); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    const hfn = (i, j) => { const dx = Math.abs(i - g[0]), dy = Math.abs(j - g[1]); return dx + dy + (Math.SQRT2 - 2) * Math.min(dx, dy); };
    const sk = s[1] * W + s[0], gk = g[1] * W + g[0]; gs[sk] = 0; push(hfn(...s), sk);
    while (heap.length) {
      const [, k] = pop(); if (closed[k]) continue; closed[k] = 1; if (k === gk) break;
      const i = k % W, j = (k - i) / W;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue; const ni = i + di, nj = j + dj;
        if (!this.ok(ni, nj) || (di && dj && (!this.ok(i + di, j) || !this.ok(i, j + dj)))) continue;
        const nk = nj * W + ni, ng = gs[k] + (di && dj ? Math.SQRT2 : 1);
        if (ng < gs[nk]) { gs[nk] = ng; from[nk] = k; push(ng + hfn(ni, nj), nk); }
      }
    }
    if (from[gk] < 0 && gk !== sk) return null;
    const cells = []; for (let k = gk; k >= 0; k = from[k]) { cells.push([k % W, Math.floor(k / W)]); if (k === sk) break; }
    cells.reverse();
    const out = [cells[0]]; let a = 0;
    for (let b = 2; b < cells.length; b++) if (!this.los(cells[a], cells[b])) { out.push(cells[b - 1]); a = b - 1; }
    out.push(cells[cells.length - 1]);
    return out.map(([i, j]) => this.toWorld(i, j));
  }
}

// =========================================================== state
let nav, cat, mixer, actions = {}, current = null;
const spots = {};                 // key -> { pos, cam, target, ring, label, room }
const rooms = [];                 // { walls, roof, key }
const clickable = [], occluders = [], groundMeshes = [], sandMeshes = [], seaMats = [], lampMats = [], propBlockers = [];
// solid things a pushed prop bounces off or slides along (walls, frames, posts, trunks, furniture, chests, signs, the picnic set)
const PROP_BLOCK = /_Walls$|^Octagon_(Wall|Frame|Glass)|^Island_Hill|^Bar_Counter|^Centre_Planter|^Lamp_|^Chest_|^Sign_|_Trunk$|^Tree_|_Posts$/;
let restaurantLamp = null, water = null, foam = null, boats = [], dayNight = null, worldT = 0;
let path = [], mode = 'intro';    // intro | play | panel | fly
let nearKey = null; const found = new Set();
let inRoom = null;
const keys = new Set(), joy = new THREE.Vector2();
const tmp = new THREE.Vector3(), catVel = new THREE.Vector3();
let stun = null;
let shakeUntil = 0;
const beachCells = [];
const chests = [];                // { base, lid, n, open, t }
let coins = 0; const unlocked = new Set();
const SAVE_KEY = 'oyeoii-island-v1';
function save() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify({ coins, unlocked: [...unlocked], opened: chests.filter((c) => c.open).map((c) => c.n), found: [...found] })); } catch (e) { /* storage may be off */ }
}
function loadSave() {
  try { return JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (e) { return null; }
}

Promise.all([loadSignFonts(), getBuffer('island').then(parse).then((g) => { tick(50); return g; }), getBuffer('cat').then((b) => { catBuffer = b; return parse(b); }), getNav()])
  .then(([, islandG, catG, navJ]) => { tick(50); setup(islandG, catG, navJ); })
  .catch((e) => { $('loadText').textContent = 'Could not load the island 😿'; console.error(e); });
let catBuffer = null, introScene = null;

function setup(islandG, catG, navJ) {
  nav = new Nav(navJ);
  const root = islandG.scene;
  root.traverse((o) => {
    if (!o.isMesh) return;
    const sea = /^(Sea_|Reef_)/.test(o.name);
    o.castShadow = !sea; o.receiveShadow = true; clickable.push(o);
    if (!sea && !/^Palm_|Planter_|Table_|Chair|Lamp_|Bar_Stool/.test(o.name)) occluders.push(o);   // jungle canopy counts too
    if (/^(Island_Sand|Picnic_Towel|Walkway_|Octagon_Deck|Octagon_Floor)|_Deck$|^Jetty_(Main_A|Main_B|West|East|FarWest)$/.test(o.name)) groundMeshes.push(o);
    if (/^Island_Sand/.test(o.name)) sandMeshes.push(o);
    if (PROP_BLOCK.test(o.name)) propBlockers.push(o);
    if (sea) for (const m of [].concat(o.material)) if (!seaMats.includes(m)) seaMats.push(m);
    for (const m of [].concat(o.material)) if (/Lamp_Warm/.test(m.name) && !lampMats.includes(m)) lampMats.push(m);
    for (const m of [].concat(o.material)) {
      if (m.transparent) { m.depthWrite = false; m.side = THREE.DoubleSide; }
      if (/Roof|Palm_Leaf/.test(m.name)) m.side = THREE.DoubleSide;
      if (/Sea_|Reef/.test(m.name)) { m.roughness = 0.3; m.metalness = 0; }
    }
  });
  scene.add(root); root.updateMatrixWorld(true);
  setupFoliage(root);
  const floor = root.getObjectByName('Octagon_Floor');
  if (floor) {
    const c = new THREE.Box3().setFromObject(floor).getCenter(new THREE.Vector3());
    restaurantLamp = new THREE.PointLight(0xffc98a, 1.4, 22, 2); restaurantLamp.position.copy(c).add(new THREE.Vector3(0, 3.4, 0)); scene.add(restaurantLamp);
    spots._octagon = c;
  }

  // ---- rooms: walls node + roof node (the roof hides while the cat is inside)
  ['Villa_00', 'Villa_01', 'Villa_02', 'Villa_03', 'Villa_04', 'Villa_05', 'Pavilion_FarWest'].forEach((n, i) => {
    const walls = root.getObjectByName(`${n}_Walls`), roof = root.getObjectByName(`${n}_Roof`);
    if (walls) rooms.push({ walls, roof, key: `Room${i + 1}` });
  });

  // ---- hotspots from the Blender empties HS_<key>, POI_<key>_cam, POI_<key>_target
  for (const key of Object.keys(SPOTS)) {
    const hs = root.getObjectByName(`HS_${key}`), c = root.getObjectByName(`POI_${key}_cam`), t = root.getObjectByName(`POI_${key}_target`);
    if (!hs) { console.warn('missing hotspot', key); continue; }
    const pos = hs.getWorldPosition(new THREE.Vector3());
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.5, 2.1, 48), new THREE.MeshBasicMaterial({ color: 0xffe28a, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -14, polygonOffsetUnits: -80 }));   // above the decks, which carry their own offsets (round landings: -8/-40)
    ring.rotation.x = -Math.PI / 2; ring.position.copy(pos).add(new THREE.Vector3(0, 0.06, 0)); scene.add(ring); drapeRing(ring);
    const label = makeLabel(`${SPOTS[key].icon} ${SPOTS[key].label}`); label.position.copy(pos); scene.add(label);
    spots[key] = { pos, cam: c && c.getWorldPosition(new THREE.Vector3()), target: t && t.getWorldPosition(new THREE.Vector3()), ring, label, room: key.startsWith('Room') };
  }

  // ---- treasure chests (Chest_<n>_Base with child Chest_<n>_Lid, hinged at the back)
  for (let n = 1; n <= 20; n++) {
    const base = root.getObjectByName(`Chest_${n}_Base`), lid = root.getObjectByName(`Chest_${n}_Lid`);
    if (!base) break;
    const pos = base.getWorldPosition(new THREE.Vector3());
    const glow = textSprite('✨', { bg: null, size: 90, w: 1.2 }); glow.position.copy(pos).y += 1.4; scene.add(glow);
    chests.push({ base, lid, n, pos, open: false, t: 0, glow });
  }
  const saved = loadSave();
  if (saved) {
    coins = saved.coins || 0; (saved.unlocked || []).forEach((i) => unlocked.add(i)); (saved.found || []).forEach((k) => SPOTS[k] && found.add(k));
    for (const c of chests) if ((saved.opened || []).includes(c.n)) { c.open = true; c.t = 1; if (c.lid) c.lid.rotation.x = LID_OPEN; c.glow.visible = false; }
  }

  // ---- beach cells (for crabs and props): sand height, on the island, not on decks/ramp
  for (let j = 0; j < nav.h; j += 2) for (let i = 0; i < nav.w; i += 2) {
    if (!nav.ok(i, j)) continue;
    const h = nav.hcell(i, j), [x, z] = nav.toWorld(i, j);
    if (h > 0.3 && h < 2.4 && Math.hypot(x, z) < 85 && !(Math.abs(x) < 2.5 && z > 46 && z < 63)) beachCells.push([x, z]);
  }

  // ---- the cat
  cat = new THREE.Group(); cat.add(catG.scene); scene.add(cat);
  { const bb = new THREE.Box3().setFromObject(cat); if (isFinite(bb.max.y)) catHeight = THREE.MathUtils.clamp(bb.max.y - bb.min.y, 0.4, 1.6); }
  catG.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; o.material.metalness = 0; o.material.roughness = 0.85; } });
  mixer = new THREE.AnimationMixer(catG.scene);
  for (const clip of catG.animations) {            // clips keep their timeline offset from Blender: start them at 0
    let t0 = Infinity, t1 = 0;
    for (const tr of clip.tracks) { t0 = Math.min(t0, tr.times[0]); t1 = Math.max(t1, tr.times[tr.times.length - 1]); }
    for (const tr of clip.tracks) for (let i = 0; i < tr.times.length; i++) tr.times[i] -= t0;
    clip.duration = t1 - t0;
    actions[clip.name] = mixer.clipAction(clip);
  }
  for (const n of ['waving', 'happy', 'yes', 'jump', 'dmg1', 'dmg2', 'falls1', 'wakesup']) if (actions[n]) { actions[n].setLoop(THREE.LoopOnce); actions[n].clampWhenFinished = true; }
  mixer.addEventListener('finished', () => { if (!stun) play(path.length ? 'walk' : 'idle1', 0.3); });
  const start = nav.nearest(0, 66);
  const [sx, sz] = nav.toWorld(...start);
  cat.position.set(sx, nav.height(sx, sz), sz); cat.rotation.y = Math.PI;
  play('idle1', 0);
  controls.target.copy(cat.position).add(new THREE.Vector3(0, 0.8, 0));
  camera.position.copy(cat.position).add(new THREE.Vector3(0, 6, 12));

  makeCrabs(7);
  makeSignpost(root);
  makeProps(); makePicnic(root); makeFurniture(root);
  { const pic = scene.getObjectByName('Picnic_Set');
    const avoid = [...chests.map((c) => c.pos), ...Object.values(spots).filter((s) => s.pos).map((s) => s.pos), ...(signpost ? [signpost.base] : []), ...(pic ? [pic.getWorldPosition(new THREE.Vector3())] : [])];
    if (NAT === 'all') shrubs = createShrubs(scene, { cells: beachCells, groundAt, trees: treeInfo, avoid }); }
  if (NAT === 'all') windStreaks = createWindStreaks(scene);
  { // the wind lines stay outside: the restaurant and the 7 rooms (seen from inside, the lines still drift past the windows)
    const list = [], q = new THREE.Quaternion(), ax = new THREE.Vector3();
    if (spots._octagon) { const o = spots._octagon; list.push({ x: o.x, z: o.z, ax: 1, az: 0, hx: 11.4, hz: 11.4, y0: o.y - 1, y1: o.y + 10 }); }
    for (const r of rooms) { const c = r.walls.getWorldPosition(new THREE.Vector3()); r.walls.getWorldQuaternion(q); ax.set(1, 0, 0).applyQuaternion(q);
      list.push({ x: c.x, z: c.z, ax: ax.x, az: ax.z, hx: 4.6, hz: 3.6, y0: c.y - 1, y1: c.y + 6 }); }
    setWindBlockers(list);
  }
  makePlanters(root);
  makeClutter();
  // ---- project rooms: a screen for slides/video on the back wall and a laptop that opens GitHub (content: PROJECTS[i].media)
  for (const r of rooms) {
    const pi = SPOTS[r.key] && SPOTS[r.key].project, p = PROJECTS[pi];
    if (!p || !p.media) continue;
    r.screen = buildProjectRoom(r.walls, { index: pi, project: p, ui: UI });
    r.screen.setLocked(!unlocked.has(pi)); r.screen.onChange = updateScreenHud; screens.push(r.screen);
  }
  { const r1 = rooms.find((r) => r.key === 'Room1');
    if (r1 && PROJECTS[0] && PROJECTS[0].hackDoor) {
      doorLabel = textSprite(`💻 ${UI.hackDoor}`, { w: 3.6 }); scene.add(doorLabel);
      door = buildDoor(r1.walls, nav, { label: doorLabel });
      doorLabel.position.copy(door.termWorld).y += 1.9;
      door.setOpen(unlocked.has(0), true);
    } }
  const sandAt = (x, z) => { rayO.set(x, 20, z); groundRay.set(rayO, DOWN); groundRay.far = 40; const h = groundRay.intersectObjects(sandMeshes, false)[0]; return h ? h.point.y : -5; };
  const shore = measureShore(sandAt);
  water = createWater(scene, 90);
  foam = createFoam(scene, shore, sandAt);
  // one boat always moored off the beach beside the About me sign (just east of it, clear of the jetty ramp); the other two land anywhere
  const aboutAng = spots.About ? Math.atan2(spots.About.pos.z, spots.About.pos.x) - 0.11 : null;
  boats = createBoats(scene, shore, 3, { pinned: aboutAng === null ? [] : [aboutAng] });
  dayNight = createDayNight({ sky, sun, hemi, scene, renderer, lamp: restaurantLamp, lampMats, seaMats, water, foam, TIME });
  dayNight.update(0);

  // ---- UI text
  $('introTitle').textContent = UI.title; $('introSub').textContent = UI.subtitle;
  $('introHelp').innerHTML = UI.introHelp.map((h) => `<li${h.kb ? ' class="kb"' : ''}>${h.html}</li>`).join('');
  $('help').innerHTML = UI.help.map((h) => `<div>${h}</div>`).join('');
  $('help').insertAdjacentHTML('beforeend', `<div class="reset"><button class="resetBtn">${UI.reset}</button></div>`);
  wireReset($('help'));
  makeSoundButtons();
  $('hudTitle').textContent = UI.title; $('nextBtn').textContent = UI.next; $('closeBtn').textContent = UI.close;
  updateFound(); updateCoins();
  $('startBtn').textContent = UI.start; $('startBtn').style.display = 'inline-block';
  $('startBtn').onclick = () => { sound.start({ phase: () => (dayNight ? dayNight.name : 'day'), file: AUDIO.musicFile }); sound.play('meow'); $('loader').classList.add('hide'); mode = 'play'; if (introScene) { setTimeout(() => { introScene.stop(); introScene = null; $('introBack').remove(); $('introFront').remove(); }, 600); } };
  // swap the running crab for the round island card; the card gets its own copy of the cat
  $('loading').hidden = true; $('islandCard').hidden = false;
  parse(catBuffer).then((c2) => { introScene = createIntroScene($('introBack'), $('introFront'), $('islandCard'), { catScene: c2.scene, catClips: c2.animations, crabMesh }); window.__intro = introScene; })
    .catch((e) => console.warn('intro scene', e));
  window.__game = { sound, get door() { return door; }, hackDoor, viewPhoto, screens, viewScreen, catFrames, signs, renderPanel, WIND, get shrubs() { return shrubs; }, get windStreaks() { return windStreaks; }, treeInfo, get signpost() { return signpost; }, readSign, propBlockers, RC: THREE.Raycaster, scene, camera, controls, nav, cat, spots, rooms, actions, crabs, props, chests, boats, goTo, openSpot, closeSpot, hurt, unlockProject,
    get dayNight() { return dayNight; }, get water() { return water; },
    get coins() { return coins; }, get unlocked() { return [...unlocked]; },
    get mode() { return mode; }, get near() { return nearKey; }, get found() { return [...found]; }, get path() { return path; },
    get inRoom() { return inRoom && inRoom.key; }, get stunned() { return !!stun; }, get anim() { return curName(); },
    // test hook: run the game logic for `sec` seconds without drawing frames; returns steps spent on blocked cells
    simulate(sec) { let bad = 0; for (let t = 0; t < sec; t += 0.05) { const p = cat.position.clone(); stepWorld(0.05, t); mixer.update(0.05); if (!stun && !nav.okXZ(cat.position.x, cat.position.z)) bad++; camera.position.add(p.subVectors(cat.position, p)); controls.target.copy(cat.position).y += 0.8; } return bad; } };
}

// =========================================================== small helpers: labels, particles, animation
function textSprite(text, { bg = 'rgba(255,255,255,0.92)', fg = '#0d2b33', size = 56, w = 4 } = {}) {
  const cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.width = 512; cv.height = 128;
  g.font = `800 ${size}px system-ui, sans-serif`; const tw = Math.min(500, g.measureText(text).width + 60);
  if (bg) { g.fillStyle = bg; g.beginPath(); g.roundRect ? g.roundRect((512 - tw) / 2, 14, tw, 100, 50) : g.rect((512 - tw) / 2, 14, tw, 100); g.fill(); }
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 66);
  const tex = new THREE.CanvasTexture(cv); tex.encoding = THREE.sRGBEncoding;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.scale.set(w, w / 4, 1); s.renderOrder = 10; return s;
}
const makeLabel = (t) => textSprite(t);
const dotTex = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv); })();
const particles = [];
function burst(pos, { n = 18, color = 0xffffff, speed = 3, up = 3, size = 0.35, life = 0.9, grav = 6 } = {}) {
  for (let i = 0; i < n; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex, color, transparent: true, depthWrite: false }));
    s.position.copy(pos); s.scale.setScalar(size); scene.add(s);
    const a = Math.random() * Math.PI * 2, sp = speed * rand(0.4, 1);
    particles.push({ s, v: new THREE.Vector3(Math.cos(a) * sp, up * rand(0.5, 1.2), Math.sin(a) * sp), life, t: 0, grav, size });
  }
}
const floaters = [];              // text / stars that follow the cat for a while
function floatText(text, color, secs) {
  const s = textSprite(text, { bg: null, fg: color, size: 84, w: 3.2 }); s.renderOrder = 30; scene.add(s);
  floaters.push({ s, t: 0, life: secs, kind: 'text' });
}
function starRing(secs) {
  const g = new THREE.Group();
  for (let i = 0; i < 5; i++) { const s = textSprite('⭐', { bg: null, size: 90, w: 1.4 }); s.renderOrder = 30; s.position.set(Math.cos(i * 1.256) * 0.55, 0, Math.sin(i * 1.256) * 0.55); g.add(s); }
  scene.add(g); floaters.push({ s: g, t: 0, life: secs, kind: 'stars' });
}
function updateFx(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i]; p.t += dt; p.v.y -= p.grav * dt; p.s.position.addScaledVector(p.v, dt);
    const k = p.t / p.life; p.s.material.opacity = 1 - k; p.s.scale.setScalar(p.size * (1 + k));
    if (k >= 1) { scene.remove(p.s); p.s.material.dispose(); particles.splice(i, 1); }
  }
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i]; f.t += dt; const k = f.t / f.life;
    if (f.kind !== 'coin') { f.s.position.copy(cat.position); f.s.position.y += f.kind === 'stars' ? 1.35 : 2.0 + k * 0.8; }
    if (f.kind === 'coin') { f.s.position.copy(f.from); f.s.position.y += k * 1.2; f.s.rotation.y = k * 14; f.s.scale.setScalar(1 - 0.6 * k * k); }
    else if (f.kind === 'stars') f.s.rotation.y += dt * 5; else f.s.material.opacity = Math.min(1, 3 * (1 - k));
    if (k >= 1) { scene.remove(f.s); floaters.splice(i, 1); }
  }
}
function play(name, fade = 0.25) {
  const a = actions[name]; if (!a || a === current) return;
  a.reset().play(); if (current) a.crossFadeFrom(current, fade, false); current = a;
}
const curName = () => current?.getClip().name;
function updateFound() { $('hudFound').textContent = UI.found([...found].filter((k) => COUNTED.includes(k)).length, TOTAL); }
function updateCoins() { $('hudCoins').innerHTML = `${UI.coins(coins)} · ${UI.chests(chests.filter((c) => c.open).length, chests.length)}`; }
function flyCoin(from3d) {
  const v = from3d.clone().project(camera), el = document.createElement('div'); el.className = 'flycoin coin';
  el.style.left = ((v.x + 1) / 2 * innerWidth - 17) + 'px'; el.style.top = ((1 - v.y) / 2 * innerHeight - 17) + 'px'; document.body.appendChild(el);
  const t = $('hudCoins').getBoundingClientRect();
  requestAnimationFrame(() => { el.style.transform = `translate(${t.left - parseFloat(el.style.left)}px, ${t.top - parseFloat(el.style.top)}px) scale(.6)`; el.style.opacity = '0.2'; });
  setTimeout(() => el.remove(), 950);
}
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 3200); }

// =========================================================== moving the cat
function goTo(X, Z) {
  if (stun) return false;
  const s = nav.nearest(cat.position.x, cat.position.z, 3), g = nav.nearest(X, Z, 6);
  if (!s || !g) return false;
  const p = nav.path(s, g); if (!p) return false;
  path = p.slice(1).map(([x, z]) => new THREE.Vector2(x, z));
  showMarker(...p[p.length - 1]);
  return true;
}
const marker = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.55, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false }));
marker.rotation.x = -Math.PI / 2; marker.visible = false; scene.add(marker);
function showMarker(x, z) { marker.position.set(x, nav.height(x, z) + 0.05, z); marker.visible = true; }

const WALK = 3.2, RUN = 8.5, NOSE = 0.35;
const fwd = new THREE.Vector3(), right = new THREE.Vector3(), move = new THREE.Vector3();
function updateCat(dt) {
  if (stun) return updateStun(dt);
  if (signWalk) return updateSignWalk(dt);
  if (mode !== 'play') { if (!/waving|happy|yes/.test(curName())) play('idle1'); catVel.set(0, 0, 0); return; }
  camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize(); right.crossVectors(fwd, THREE.Object3D.DefaultUp);
  move.set(0, 0, 0);
  if (keys.has('KeyW') || keys.has('ArrowUp')) move.add(fwd);
  if (keys.has('KeyS') || keys.has('ArrowDown')) move.sub(fwd);
  if (keys.has('KeyD') || keys.has('ArrowRight')) move.add(right);
  if (keys.has('KeyA') || keys.has('ArrowLeft')) move.sub(right);
  if (joy.lengthSq() > 0.01) move.addScaledVector(fwd, -joy.y).addScaledVector(right, joy.x);
  const before = cat.position.clone();
  let speed = 0;
  if (move.lengthSq() > 0.0001) {
    path = []; marker.visible = false;
    const mag = Math.min(1, move.length()); move.normalize();
    speed = (keys.has('ShiftLeft') || keys.has('ShiftRight') || (mag > 0.95 && joy.lengthSq() > 0.8)) ? RUN : WALK * Math.max(mag, 0.4);
    step(move.x, move.z, speed * dt);
  } else if (path.length) {
    const target = path[0], dx = target.x - cat.position.x, dz = target.y - cat.position.z, d = Math.hypot(dx, dz);
    const remaining = path.reduce((s, p, i) => s + (i ? p.distanceTo(path[i - 1]) : d), 0);
    speed = remaining > 14 ? RUN : WALK;
    if (d < speed * dt + 0.05) { cat.position.x = target.x; cat.position.z = target.y; path.shift(); if (!path.length) marker.visible = false; }
    else step(dx / d, dz / d, speed * dt, true);
  }
  catVel.subVectors(cat.position, before).divideScalar(Math.max(dt, 1e-3)); catVel.y = 0;
  if (speed > 0) play(speed > WALK + 0.1 ? 'run' : 'walk');
  else if (!/waving|happy|yes|jump/.test(curName())) play('idle1');
  const h = nav.height(cat.position.x, cat.position.z);
  if (h !== null) cat.position.y += (h - cat.position.y) * Math.min(1, dt * 12);
}
const turnQ = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
function step(dx, dz, dist, followingPath = false) {
  turnQ.setFromAxisAngle(up, Math.atan2(dx, dz)); cat.quaternion.slerp(turnQ, 0.25);
  const free = (x, z, ux, uz) => nav.okXZ(x, z) && nav.okXZ(x + ux * NOSE, z + uz * NOSE);
  const nx = cat.position.x + dx * dist, nz = cat.position.z + dz * dist;
  if (followingPath) {
    if (nav.okXZ(nx, nz)) { cat.position.x = nx; cat.position.z = nz; return true; }
    path = []; marker.visible = false; return false;
  }
  if (free(nx, nz, dx, dz)) { cat.position.x = nx; cat.position.z = nz; return true; }
  if (dx && free(nx, cat.position.z, Math.sign(dx), 0)) { cat.position.x = nx; return true; }
  if (dz && free(cat.position.x, nz, 0, Math.sign(dz))) { cat.position.z = nz; return true; }
  return false;
}

// =========================================================== getting hurt (crabs)
// 'ouch': short knock-back + stars, ~1.5 s   |   'boom': flung through the air, falls, gets up, ~3.2 s
function hurt(from, kind = Math.random() < 0.25 ? 'boom' : 'ouch') {
  if (stun || mode !== 'play') return;
  sound.play('ouch');
  path = []; marker.visible = false;
  const away = new THREE.Vector3(cat.position.x - from.x, 0, cat.position.z - from.z);
  if (away.lengthSq() < 1e-4) away.set(Math.random() - 0.5, 0, Math.random() - 0.5);
  away.normalize();
  const dist = kind === 'boom' ? 4.5 : 1.6;
  const land = cat.position.clone();                         // furthest walkable point along the knock direction
  for (let d = 0.25; d <= dist; d += 0.25) {
    const x = cat.position.x + away.x * d, z = cat.position.z + away.z * d;
    if (!nav.okXZ(x, z)) break; land.set(x, nav.height(x, z), z);
  }
  cat.rotation.set(0, Math.atan2(-away.x, -away.z), 0);      // face what hit us
  stun = { kind, t: 0, from: cat.position.clone(), to: land, phase: 0, dur: kind === 'boom' ? 3.2 : 1.5 };
  if (kind === 'boom') {
    burst(cat.position.clone().setY(cat.position.y + 0.3), { n: 26, color: 0xf3e3b5, speed: 5, up: 5, size: 0.6, life: 1.1 });
    burst(cat.position.clone().setY(cat.position.y + 0.6), { n: 10, color: 0xffb347, speed: 3, up: 3, size: 0.8, life: 0.5, grav: 0 });
    shakeUntil = performance.now() / 1000 + 0.6; floatText(UI.boom, '#ff5a3c', 1.6); play('falls1', 0.1);
  } else {
    burst(cat.position.clone().setY(cat.position.y + 0.2), { n: 10, color: 0xf3e3b5, speed: 2, up: 2, size: 0.3, life: 0.6 });
    floatText(UI.ouch, '#ff3c7a', 1.4); starRing(1.5); play(Math.random() < 0.5 ? 'dmg1' : 'dmg2', 0.05);
  }
}
function updateStun(dt) {
  stun.t += dt; catVel.set(0, 0, 0);
  const knockDur = stun.kind === 'boom' ? 0.9 : 0.3, k = Math.min(1, stun.t / knockDur), e = 1 - Math.pow(1 - k, 2);
  cat.position.x = THREE.MathUtils.lerp(stun.from.x, stun.to.x, e);
  cat.position.z = THREE.MathUtils.lerp(stun.from.z, stun.to.z, e);
  cat.position.y = THREE.MathUtils.lerp(stun.from.y, stun.to.y, e) + Math.sin(Math.PI * k) * (stun.kind === 'boom' ? 2.6 : 0.4);
  if (stun.kind === 'boom' && stun.phase === 0 && stun.t > 2.0) { stun.phase = 1; play('wakesup', 0.2); }
  if (stun.t >= stun.dur) { stun = null; play('idle1', 0.3); }
}

// =========================================================== crabs (built from primitives, they walk sideways)
const crabs = [];
function crabMesh() {
  const g = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: 0xd2240f, roughness: 0.55 }), dark = new THREE.MeshStandardMaterial({ color: 0x7a1608, roughness: 0.6 });
  const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 }), black = new THREE.MeshBasicMaterial({ color: 0x111111 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 10), red); body.scale.set(1.25, 0.55, 0.95); body.position.y = 0.2; g.add(body);
  const legs = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const pivot = new THREE.Group(); pivot.position.set(side * 0.24, 0.2, (i - 1) * 0.13);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.018, 0.32, 5), dark);
      leg.rotation.z = side * 1.0; leg.position.set(side * 0.12, -0.06, 0); pivot.add(leg); g.add(pivot); legs.push({ pivot, side, i });
    }
    const arm = new THREE.Group(); arm.position.set(side * 0.2, 0.24, 0.2); arm.rotation.y = side * -0.5; g.add(arm);
    const claw = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), red); claw.scale.set(1, 0.7, 1.3); claw.position.z = 0.15; arm.add(claw);
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.14, 5), dark); stalk.position.set(side * 0.08, 0.36, 0.14); g.add(stalk);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), white); eye.position.set(side * 0.08, 0.44, 0.15); g.add(eye);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 4), black); pupil.position.set(side * 0.08, 0.445, 0.185); g.add(pupil);
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.scale.setScalar(1.3);
  return { g, legs };
}
function makeCrabs(n) {
  for (let i = 0; i < n && beachCells.length; i++) {
    const { g, legs } = crabMesh(); const [x, z] = beachCells[Math.floor(Math.random() * beachCells.length)];
    g.position.set(x, nav.height(x, z) ?? 1, z); scene.add(g);
    crabs.push({ g, legs, target: null, wait: rand(0, 2), flee: 0, cool: 0, phase: Math.random() * 6 });
  }
}
function updateCrabs(dt) {
  for (const c of crabs) {
    c.cool = Math.max(0, c.cool - dt); c.flee = Math.max(0, c.flee - dt);
    let speed = 0;
    if (c.wait > 0 && !c.flee) c.wait -= dt;
    else {
      if (!c.target) { const [x, z] = beachCells[Math.floor(Math.random() * beachCells.length)];
        if (Math.hypot(x - c.g.position.x, z - c.g.position.z) < 14) c.target = new THREE.Vector2(x, z); }
      if (c.target) {
        const dx = c.target.x - c.g.position.x, dz = c.target.y - c.g.position.z, d = Math.hypot(dx, dz);
        speed = c.flee ? 3.2 : 1.3;
        if (d < 0.2) { c.target = null; c.wait = rand(0.8, 3); }
        else {
          const nx = c.g.position.x + dx / d * speed * dt, nz = c.g.position.z + dz / d * speed * dt;
          if (nav.okXZ(nx, nz)) { c.g.position.x = nx; c.g.position.z = nz; } else { c.target = null; c.wait = 0.5; }
          c.g.rotation.y = Math.atan2(dx, dz) + Math.PI / 2;
        }
      }
    }
    const h = nav.height(c.g.position.x, c.g.position.z); if (h !== null) c.g.position.y += (h - c.g.position.y) * Math.min(1, dt * 10);
    c.phase += dt * (speed ? 18 : 2);
    for (const L of c.legs) L.pivot.rotation.x = Math.sin(c.phase + L.i * 2.1 + (L.side > 0 ? Math.PI : 0)) * (speed ? 0.45 : 0.05);
    if (cat && !c.cool && !stun && mode === 'play') {
      const d = Math.hypot(cat.position.x - c.g.position.x, cat.position.z - c.g.position.z);
      if (d < 0.95 && Math.abs(cat.position.y - c.g.position.y) < 1) {
        hurt(c.g.position);
        c.cool = 5; c.flee = 2.5;
        const ax = c.g.position.x - cat.position.x, az = c.g.position.z - cat.position.z, l = Math.hypot(ax, az) || 1;
        c.target = new THREE.Vector2(c.g.position.x + ax / l * 6, c.g.position.z + az / l * 6);
      }
    }
  }
}

// =========================================================== beach props the cat can push into the sea
const props = [];
const groundRay = new THREE.Raycaster(), DOWN = new THREE.Vector3(0, -1, 0), rayO = new THREE.Vector3();
// lay a spot ring over the ground under it (on the sloping beach a flat ring sinks half into the sand)
function drapeRing(ring) {
  const g = ring.geometry, p = g.attributes.position, base = ring.position.y, c = ring.position;
  if (!g.userData.flat) g.userData.flat = p.array.slice();
  const f = g.userData.flat;
  for (let i = 0; i < p.count; i++) {
    const x = f[i * 3], y = f[i * 3 + 1];                                   // ring plane: local x = world x, local y = -world z
    const h = groundAt(c.x + x, c.z - y);
    p.setZ(i, Math.max(0, (h ?? -99) + 0.07 - base));                       // lift each vertex to 7 cm over the ground, never below the ring's own height
  }
  p.needsUpdate = true; g.computeBoundingSphere();
}
function groundAt(x, z) {
  rayO.set(x, 20, z); groundRay.set(rayO, DOWN); groundRay.far = 40;
  const h = groundRay.intersectObjects(groundMeshes, false)[0];
  return h ? h.point.y : -5;
}
function propMesh(kind) {
  const std = (c, r = 0.8) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
  const g = new THREE.Group(); let r = 0.3;
  if (kind === 'driftwood') {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 1.7, 7), std(0x9b8467)); m.rotation.z = Math.PI / 2; g.add(m);
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.6, 5), std(0x9b8467)); b.position.set(0.3, 0.12, 0.12); b.rotation.set(0.6, 0, 1.0); g.add(b); r = 0.55;
  } else if (kind === 'coconut') { g.add(new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 9), std(0x5a3b1e))); r = 0.2; }
  else if (kind === 'shell') { const m = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.28, 9), std(0xf7c6c7, 0.5)); m.rotation.x = Math.PI / 2; g.add(m); r = 0.18; }
  else if (kind === 'bucket') { g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.2, 0.42, 14), std(0x2f8fd6, 0.5))); r = 0.27; }
  else if (kind === 'starfish') {
    const sh = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, rr = i % 2 ? 0.09 : 0.24; i ? sh.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : sh.moveTo(rr, 0); }
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 }), std([0xff8a3d, 0xff5f6d, 0xffb347][Math.floor(Math.random() * 3)], 0.7));
    m.rotation.x = -Math.PI / 2; g.add(m); r = 0.22;
  } else if (kind === 'rock') {
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.38, 0), std(0x8d8a84, 0.95)); m.scale.set(1, 0.7, 0.85); g.add(m); r = 0.36;
  } else if (kind === 'ring') {
    const m = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.11, 10, 20), std([0xff4d4d, 0xff9f1c, 0x2ec4b6][Math.floor(Math.random() * 3)], 0.5)); m.rotation.x = Math.PI / 2; g.add(m); r = 0.42;
  } else if (kind === 'flipflop') {
    const c = [0x3fa7ff, 0xff6fae, 0xffd23f][Math.floor(Math.random() * 3)];
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 0.3), std(c, 0.7)); g.add(sole);
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 5, 10, Math.PI), std(0xffffff, 0.6)); strap.position.set(0, 0.01, 0.02); g.add(strap); r = 0.17;
  } else if (kind === 'bottle') {
    const glass = new THREE.MeshStandardMaterial({ color: 0x4caf6a, roughness: 0.15, transparent: true, opacity: 0.75 });
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.3, 10), glass); const n = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.06, 0.12, 8), glass); n.position.y = 0.21;
    const note = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.2, 6), std(0xf4ecd8)); g.add(b, n, note); g.rotation.z = Math.PI / 2; r = 0.18;
  } else if (kind === 'ball') {
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 64; const x = cv.getContext('2d');
    ['#ffffff', '#ff4d4d', '#ffffff', '#ffd23f', '#ffffff', '#3fa7ff'].forEach((c, i) => { x.fillStyle = c; x.fillRect(i * 128 / 6, 0, 128 / 6 + 1, 64); });
    const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding;
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.35, 20, 14), new THREE.MeshStandardMaterial({ map: t, roughness: 0.4 }))); r = 0.35;
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { g, r };
}
function makeProps() {
  const counts = { driftwood: 6, coconut: 8, shell: 6, starfish: 6, bucket: 3, ball: 4, rock: 5, ring: 3, flipflop: 4, bottle: 3 };   // 48 things
  const kinds = Object.entries(counts).flatMap(([k, n]) => Array(n).fill(k));
  const nearSea = beachCells.filter(([x, z]) => { const h = nav.height(x, z); return h !== null && h < 1.2; });
  const picnic = scene.getObjectByName('Picnic_Set');
  const avoid = [...chests.map((c) => c.pos), ...Object.values(spots).filter((s) => s.pos).map((s) => s.pos), ...(picnic ? [picnic.getWorldPosition(new THREE.Vector3())] : [])];
  const taken = [];
  const pick = () => {                     // 60 % near the water, 40 % anywhere on the sand; keep clear of chests, signs and each other
    for (let tries = 0; tries < 60; tries++) {
      const pool = Math.random() < 0.6 && nearSea.length > 30 ? nearSea : beachCells;
      const [x, z] = pool[Math.floor(Math.random() * pool.length)];
      if (avoid.some((a) => Math.hypot(a.x - x, a.z - z) < 3) || taken.some(([tx, tz]) => Math.hypot(tx - x, tz - z) < 1.6)) continue;
      taken.push([x, z]); return [x, z];
    }
    return beachCells[Math.floor(Math.random() * beachCells.length)];
  };
  for (const kind of kinds) {
    const { g, r } = propMesh(kind); const [x, z] = pick();
    const home = new THREE.Vector3(x, groundAt(x, z) + r * 0.6, z);
    g.position.copy(home); g.rotation.y = Math.random() * 6; scene.add(g);
    props.push({ g, r, kind, home, lift: r * 0.6, v: new THREE.Vector3(), vy: 0, state: 'ground', t: 0 });
  }
}
// ---- foliage: leafy lumpy jungle, palms and potted bushes in the breeze
let treeInfo = [], shrubs = [], windStreaks = null;
const NAT = new URLSearchParams(location.search).get('nat') || 'all';   // test switch: all / none / wind / leafy / lumpy
function setupFoliage(root) {
  plankDecks(root); barkTrunks(root);
  // round landings at the jetty crossings: walkable all the way to the rim
  landings = roundLandings(root);
  for (const L of landings) {
    clickable.push(L.deck); groundMeshes.push(L.deck);
    const [ci, cj] = nav.toCell(L.x, L.z), v = nav.d[cj * nav.w + ci] || nav.d[nav.nearest(L.x, L.z, 2).reduce((i, j) => j * nav.w + i)];
    for (let j = -12; j <= 12; j++) for (let i = -12; i <= 12; i++) {
      const [x, z] = nav.toWorld(ci + i, cj + j);
      if (Math.hypot(x - L.x, z - L.z) < L.r - 0.45 && ci + i >= 0 && cj + j >= 0 && ci + i < nav.w && cj + j < nav.h) nav.d[(cj + j) * nav.w + ci + i] = v;
    }
  }   // boards across the jetty, ringed bark on the palms
  if (NAT === 'none') return;
  const jungle = new Set(), done = new Set(); let hill = null, n = 0;
  const wp = new THREE.Vector3(), ws = new THREE.Vector3();
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (/^Tree_\d+$/.test(o.name)) {
      if (NAT === 'all' || NAT === 'lumpy') lumpyCanopy(o, n++, mergeVertices); [].concat(o.material).forEach((m) => jungle.add(m));
      o.getWorldPosition(wp); o.getWorldScale(ws); treeInfo.push({ x: wp.x, z: wp.z, r: Math.max(ws.x, ws.z) });
    }
    if (o.name === 'Island_Hill') hill = o;
    for (const m of [].concat(o.material)) {
      if (done.has(m)) continue;
      if (m.name === 'Palm_Leaf') { windMaterial(m, { amp: 0.02, mode: 1 }); done.add(m); }
      else if (/^(Leaf_Green|Bougainvillea)$/.test(m.name)) { windMaterial(m, { amp: 0.06, base: -0.6 }); done.add(m); }
    }
  });
  if (NAT === 'lumpy') return;
  if (hill && NAT !== 'wind') { hill.material = hill.material.clone(); windMaterial(hill.material, { amp: 0, leafy: { scale: 1.4, bump: 0.7 } }); }   // the hill floor: leafy, but it does not sway
  for (const m of jungle) windMaterial(m, { amp: NAT === 'leafy' ? 0 : 0.018, base: 5, leafy: NAT === 'wind' ? null : { scale: 1, bump: 1.2 } });
}

// the carved About-me signpost replaces the plain Blender sign; the Blender boxes stay (hidden) as its collision for props
let signpost = null, signWalk = null;
const signs = {};
// Place the Cat Room board on the landing in front of the Cat Room: as square-on to the incoming jetty as it can be
// while both ends stay clear of the path (jetty in, walkway out). The walk grid is closed under the board.
function catSignPlace() {
  const L = landings.find((l) => l.key === 'catroom'); if (!L || !L.dirs) return null;
  const C = new THREE.Vector2(L.x, L.z), dJ = L.dirs.jetty, dW = L.dirs.walkway, hw = 1.43;
  const segDist = (q, d) => { const v = q.clone().sub(C), t = Math.max(0, Math.min(6, v.dot(d))); return v.sub(d.clone().multiplyScalar(t)).length(); };
  const viewer = C.clone().add(dJ.clone().multiplyScalar(4));
  let best = null;
  for (let deg = -60; deg <= 60; deg += 2) {
    const a = THREE.MathUtils.degToRad(deg), n = new THREE.Vector2(dJ.x * Math.cos(a) - dJ.y * Math.sin(a), dJ.x * Math.sin(a) + dJ.y * Math.cos(a)), sd = new THREE.Vector2(-n.y, n.x);
    for (let dx = -3.5; dx <= 3.5; dx += 0.1) for (let dz = -3.5; dz <= 3.5; dz += 0.1) {
      const P = new THREE.Vector2(C.x + dx, C.y + dz), dc = P.distanceTo(C);
      if (dc > L.r - 0.2) continue;
      const ends = [P.clone().add(sd.clone().multiplyScalar(hw)), P.clone().sub(sd.clone().multiplyScalar(hw))];
      if (ends.some((q) => q.distanceTo(C) > L.r + 0.6)) continue;
      if ([...ends, P].some((q) => segDist(q, dJ) < 1.2 || segDist(q, dW) < 1.5)) continue;
      if (viewer.clone().sub(P).dot(n) <= 0) continue;
      const score = Math.abs(deg) * 10 + dc;
      if (!best || score < best.score) best = { score, P, n, sd };
    }
  }
  if (!best) return null;
  const { P, n, sd } = best;
  for (let t = -hw - 0.2; t <= hw + 0.2; t += 0.2) for (let u = -0.3; u <= 0.3; u += 0.2) {        // close the walk grid under the board
    const [i, j] = nav.toCell(P.x + sd.x * t + n.x * u, P.y + sd.y * t + n.y * u); if (i >= 0 && j >= 0 && i < nav.w && j < nav.h) nav.d[j * nav.w + i] = 0;
  }
  const spot = new THREE.Vector3(P.x + n.x * 1.7, L.top - 0.04, P.y + n.y * 1.7);
  return { base: new THREE.Vector3(P.x, 0, P.y), top: L.top, rotY: Math.atan2(n.x, n.y), spot };
}
function moveSpot(key, pos) {
  const s = spots[key]; if (!s) return;
  s.pos.copy(pos); s.ring.position.copy(pos).add(new THREE.Vector3(0, 0.06, 0)); s.label.position.copy(pos); drapeRing(s.ring);
}
function makeSign(root, key, postName, boardName, build) {
  const post = root.getObjectByName(postName), board = root.getObjectByName(boardName), hs = spots[key];
  if (!post || !hs) return null;
  for (const o of [post, board]) if (o) { o.visible = false; const i = clickable.indexOf(o); if (i >= 0) clickable.splice(i, 1); const k = occluders.indexOf(o); if (k >= 0) occluders.splice(k, 1); }
  const place = key === 'Cat' ? catSignPlace() : null;                     // the Cat Room board stands on the round landing, turned to the jetty
  if (place) moveSpot(key, place.spot);
  const base = place ? place.base : post.getWorldPosition(new THREE.Vector3()); base.y = place ? place.top : groundAt(base.x, base.z);
  const g = build(); g.position.copy(base);
  g.rotation.y = place ? place.rotY : Math.atan2(hs.pos.x - base.x, hs.pos.z - base.z);         // the carved side faces its circle
  scene.add(g); g.updateMatrixWorld(true);
  g.traverse((o) => { if (o.isMesh) { occluders.push(o); propBlockers.push(o); } });
  const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(g.quaternion).setY(0).normalize();
  const f = g.userData.frame;
  return (signs[key] = { key, g, base, normal, bottom: f.bottom, side: new THREE.Vector3(normal.z, 0, -normal.x), center: g.localToWorld(f.center.clone()), w: f.width, h: f.height });
}
// ---- Cat Room: real photos in wooden frames at the anchors placed in Blender (CatFrame_NN_<photo>), loaded after the island is up
function catName(file) {                                                    // "NalaXBahamas2" -> "Nala x Bahamas"
  return file.replace(/\d+$/, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/([A-Z])([A-Z][a-z])/g, '$1 $2').replace(/\bX\b/g, 'x');
}
function makeCatFrames(root) {
  const anchors = []; root.traverse((o) => { const m = /^CatFrame_(\d+)_(\w+)$/.exec(o.name); if (m) anchors.push({ o, n: +m[1], photo: m[2] }); });
  if (!anchors.length) return;
  import('./cats-data.js').then(({ default: photos }) => {
    for (const a of anchors) {
      const src = photos[a.photo]; if (!src) continue;
      const img = new Image();
      img.onload = () => {
        const p = a.o.getWorldPosition(new THREE.Vector3()), q = a.o.getWorldQuaternion(new THREE.Quaternion()), s = a.o.getWorldScale(new THREE.Vector3());
        const f = makePhotoFrame(img, { height: s.x * (a.n >= 8 ? 1 : 1.2), seed: a.n, name: catName(a.photo) });   // the two by the door stay smaller, clear of the door frame
        f.position.copy(p); f.quaternion.copy(q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI));   // the anchor's -Z points into the room
        scene.add(f); catFrames.push(f);
      };
      img.src = src;
    }
  }).catch((e) => console.warn('cat photos', e));
}
const catFrames = [];
const screens = [];
let door = null, doorLabel = null, landings = [];    // Room 1: hack the door (door.js + terminal.js)                // the slide screens + laptops in Rooms 2-6 (screen.js)
// fly the camera straight in front of one framed photo so it fills the screen; click, tap or E steps back
function viewPhoto(f) {
  if (mode !== 'play' || stun) return;
  mode = 'fly'; path = []; marker.visible = false; $('prompt').classList.remove('show');
  back = { p: camera.position.clone(), t: controls.target.clone() };
  const { W, H } = f.userData.size, n = new THREE.Vector3(0, 0, 1).applyQuaternion(f.quaternion).setY(0).normalize();
  const target = f.position.clone().add(new THREE.Vector3(0, -0.07, 0));      // a touch low, so the name plaque shows too
  const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const d = Math.max((H + 0.4) / 2 / tanV, (W + 0.2) / 2 / (tanV * camera.aspect)) * 1.08;
  fly(target.clone().addScaledVector(n, d), target, 1300, () => { mode = 'panel'; reading = 'photo'; signHint(true, 'photo'); });
}
// Rooms 2-6: fly up to the screen; buttons underneath flip slides, play the video and open GitHub
let screenView = null, screenHud = null;
function viewScreen(sc) {
  if (mode !== 'play' || stun) return;
  if (sc.locked) return toast(UI.screenIsLocked);
  mode = 'fly'; path = []; marker.visible = false; $('prompt').classList.remove('show');
  back = { p: camera.position.clone(), t: controls.target.clone() };
  sc.group.updateMatrixWorld(true);
  const q = sc.group.getWorldQuaternion(new THREE.Quaternion()), n = new THREE.Vector3(0, 0, 1).applyQuaternion(q).setY(0).normalize();
  const target = sc.group.getWorldPosition(new THREE.Vector3());
  const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), { W, H } = sc.size;
  const d = Math.max((H + 0.5) / 2 / tanV, (W + 0.2) / 2 / (tanV * camera.aspect)) * 1.06;
  const from = target.clone().addScaledVector(n, d); from.y -= 0.12;
  cat.visible = false;                                                       // the cat stands in the middle of the room, right in front of the screen
  fly(from, target.clone().setY(target.y - 0.1), 1300, () => { mode = 'panel'; reading = 'screen'; screenView = sc; updateScreenHud(); });
}
function openGithub(sc) {
  if (sc.locked) return toast(UI.screenIsLocked);
  if (!sc.media.github) return toast(UI.githubSoon);
  window.open(sc.media.github, '_blank', 'noopener');
}
function updateScreenHud() {
  if (!screenHud) {
    screenHud = document.createElement('div'); screenHud.id = 'screenHud';
    screenHud.style.cssText = 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);display:none;gap:6px;align-items:center;flex-wrap:wrap;justify-content:center;max-width:96vw;padding:7px 8px;border-radius:20px;background:rgba(255,255,255,.88);backdrop-filter:blur(6px);box-shadow:0 2px 12px rgba(0,0,0,.18);z-index:21;font:600 14px system-ui,sans-serif;color:#2b2b2b';
    document.body.appendChild(screenHud);
  }
  const sc = screenView;
  if (!sc || reading !== 'screen') { screenHud.style.display = 'none'; $('joy').style.visibility = ''; if ($('help')) $('help').style.visibility = ''; return; }
  const btn = (label, fn, on = true) => { const b = document.createElement('button'); b.textContent = label; b.disabled = !on;
    const narrow = innerWidth < 480; b.style.cssText = `border:0;border-radius:999px;padding:${narrow ? '7px 9px' : '7px 13px'};font:600 ${narrow ? 13 : 14}px system-ui,sans-serif;white-space:nowrap;cursor:${on ? 'pointer' : 'default'};background:${on ? '#7a4a24' : '#d9d2c8'};color:${on ? '#fff' : '#8a8178'}`;
    b.onclick = (e) => { e.stopPropagation(); fn(); }; return b; };
  screenHud.innerHTML = '';
  if (sc.count > 1) { screenHud.append(btn(UI.prev, () => { sc.go(-1); updateScreenHud(); })); const c = document.createElement('span'); c.textContent = `${sc.slide + 1} / ${sc.count}`; c.style.cssText = 'min-width:46px;text-align:center'; screenHud.append(c); screenHud.append(btn(UI.next, () => { sc.go(1); updateScreenHud(); })); }
  screenHud.append(btn(sc.hasVideo() ? (sc.playing ? UI.stopVideo : UI.playVideo) : UI.videoSoon, () => { sc.toggleVideo(); updateScreenHud(); }, sc.hasVideo()));
  screenHud.append(btn(sc.hasGithub() ? UI.github : UI.githubSoon, () => openGithub(sc), sc.hasGithub()));
  screenHud.append(btn(UI.close, closeSpot));
  screenHud.style.display = 'flex'; $('joy').style.visibility = 'hidden'; if ($('help')) $('help').style.visibility = 'hidden';
}
const screenParts = () => (inRoom && inRoom.screen ? [inRoom.screen.group, inRoom.screen.laptop] : []);
function makeSignpost(root) {
  signpost = makeSign(root, 'About', 'Sign_About_Post', 'Sign_About_Board', () => buildSignpost(SIGN));
  makeSign(root, 'Credit', 'Sign_Credit_Post', 'Sign_Credit_Board', () => buildNoticeBoard(CREDITS));
  makeSign(root, 'Cat', 'Sign_Cat_Post', 'Sign_Cat_Board', () => buildNoticeBoard(CAT_BOARD));
  makeCatFrames(root);
  // the bar: bottles on the back shelves, espresso machine, cash register and the chalkboard menu that holds the contact details
  dressHall(root, scene, { renderer, catBuffer, parse });
  const { menu } = buildBar(scene, MENU); menu.updateMatrixWorld(true);
  { const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(menu.quaternion).setY(0).normalize(), f = menu.userData.frame;
    signs.Blog = { key: 'Blog', g: menu, base: menu.position.clone(), normal, bottom: f.bottom, side: new THREE.Vector3(normal.z, 0, -normal.x), center: menu.localToWorld(f.center.clone()), w: f.width, h: f.height }; }
}
// About me: the cat trots up to the sign and looks up at it; the camera comes over its shoulder until the sign fills the view
function readSign(k) {
  const sp = signs[k];
  mode = 'fly'; path = []; marker.visible = false; $('prompt').classList.remove('show');
  back = { p: camera.position.clone(), t: controls.target.clone() };
  const newly = !found.has(k); found.add(k); updateFound(); save();
  if (newly && COUNTED.every((c) => found.has(c))) setTimeout(() => toast(UI.allFound), 2200);
  // the cat stands just off the left edge of the board, turned to the sign, so it never hides the words
  // (open sand beside the board; the walk map keeps a wide margin there, so this short scripted walk does not use it, and the cat walks back afterwards)
  const sw = sp.w < 0.8 ? 1.9 : sp.w / 2 + 0.45;                       // a small sign: the camera comes close, so the cat waits well off to the side                             // small signs: stand further aside so the cat stays out of the close-up
  const cands = [[0.6, -sw], [0.6, sw], [1.0, -(sw - 0.25)], [1.0, sw - 0.25], [1.6, -0.6]];
  let to = null;
  for (const [n, sd] of cands) { const t = sp.base.clone().addScaledVector(sp.normal, n).addScaledVector(sp.side, sd); if (nav.okXZ(t.x, t.z) || Math.abs(groundAt(t.x, t.z) - sp.base.y) < 0.3) { to = t; break; } }
  if (!to) to = cat.position.clone();
  to.y = groundAt(to.x, to.z);
  readFrom = cat.position.clone();
  const dist = to.distanceTo(cat.position);
  signWalk = { from: cat.position.clone(), to, t: 0, dur: Math.max(0.35, dist / 2.4), face: Math.atan2(sp.center.x - to.x, sp.center.z - to.z) };
  if (dist > 0.05) { cat.rotation.set(0, Math.atan2(to.x - cat.position.x, to.z - cat.position.z), 0); play('walk'); }
  // camera straight in front, a little above the middle of the sign, backed off until the whole sign fits the screen
  const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const d = Math.max((sp.h / 2) / tanV, (sp.w / 2 + 0.3) / (tanV * camera.aspect)) * 1.1;
  const target = sp.center.clone().addScaledVector(sp.side, -0.2);
  const camPos = target.clone().addScaledVector(sp.normal, d); camPos.y += Math.min(0.35, sp.h * 0.4);   // small signs: a gentler tilt
  fly(camPos, target, 1600, () => { mode = 'panel'; reading = sp.key; signHint(true, sp.key); });
}
let reading = null, hintEl = null, catHeight = 0.9, readFrom = null;
function signHint(on, key) {
  if (!hintEl) {
    hintEl = document.createElement('div');
    hintEl.style.cssText = 'position:fixed;left:50%;bottom:22px;transform:translateX(-50%);padding:8px 16px;border-radius:18px;text-align:center;max-width:92vw;background:rgba(255,255,255,.82);backdrop-filter:blur(6px);font:600 14px system-ui,sans-serif;color:#2b2b2b;box-shadow:0 2px 10px rgba(0,0,0,.15);transition:opacity .4s;opacity:0;pointer-events:none;z-index:20';
    document.body.appendChild(hintEl);
  }
  if (on) {                                                                  // the credits board gets its links as small buttons
    hintEl.innerHTML = '';
    const t = document.createElement('div'); t.textContent = matchMedia('(pointer: coarse)').matches ? SIGN.hintTouch : SIGN.hint; hintEl.appendChild(t);
    const links = { Credit: CREDITS.links, Cat: CAT_BOARD.links, Blog: MENU.links }[key];
    if (links) {
      const row = document.createElement('div'); row.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin-top:6px';
      for (const l of links) { const a = document.createElement('a'); a.href = l.url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = l.label;
        a.style.cssText = 'pointer-events:auto;padding:3px 9px;border-radius:999px;background:#7a4a24;color:#fff;text-decoration:none;font-weight:600;font-size:12px;white-space:nowrap'; row.appendChild(a); }
      hintEl.appendChild(row);
    }
  }
  hintEl.style.opacity = on ? '1' : '0';
  if (!on) hintEl.querySelectorAll('a').forEach((x) => { x.style.pointerEvents = 'none'; });   // hidden links must not catch taps
  for (const id of ['joy', 'nextBtn']) { const el = $(id); if (el) el.style.visibility = on ? 'hidden' : ''; }   // nothing on top of the sign while reading
}
function updateSignWalk(dt) {
  if (!signWalk) return;
  const w = signWalk; w.t += dt; const k = Math.min(1, w.t / w.dur);
  cat.position.lerpVectors(w.from, w.to, k);
  if (k >= 1) { cat.rotation.set(0, w.face, 0); signWalk = null; play('yes'); }
}
// the picnic set on the beach (from Blender): basket and wine bucket slide, glasses tip over and spill
const picnicItems = [];
function makePicnic(root) {
  const take = (name) => root.getObjectByName(name) || scene.getObjectByName(name);
  const wrap = (meshes, kind, r) => {
    const box = new THREE.Box3(); meshes.forEach((m) => box.expandByObject(m));
    const c = box.getCenter(new THREE.Vector3()); const g = new THREE.Group(); g.position.set(c.x, box.min.y, c.z); scene.add(g);
    for (const m of meshes) { g.attach(m); m.traverse((o) => { if (o.isMesh) { o.castShadow = true; const i = clickable.indexOf(o); if (i >= 0) clickable.splice(i, 1); const k = occluders.indexOf(o); if (k >= 0) occluders.splice(k, 1); } }); }
    const p = { g, r, kind, home: g.position.clone(), lift: 0, homeQ: g.quaternion.clone(), v: new THREE.Vector3(), vy: 0, state: 'ground', t: 0, picnic: true, noRespawn: true };
    props.push(p); picnicItems.push(p); return p;
  };
  root.updateMatrixWorld(true);
  const basket = take('Picnic_Basket'), bucket = take('Picnic_Bucket'), bottle = take('Picnic_Bottle');
  if (basket) wrap([basket], 'basket', 0.32);
  if (bucket) wrap(bottle ? [bucket, bottle] : [bucket], 'winebucket', 0.2);    // the bottle stays in its ice bucket
  for (const n of ['Picnic_Glass_1', 'Picnic_Glass_2']) { const m = take(n); if (m) wrap([m], 'glass', 0.06); }
}
const tipAxis = new THREE.Vector3(), tipQ = new THREE.Quaternion(), tipBox = new THREE.Box3();
// restaurant tables, chairs and bar stools: pivot at the middle so they can tip over in place; once moved they stay put until the page is reloaded
function makeFurniture(root) {
  const list = []; root.traverse((o) => { if (/^(Table_\d+(_Chair_\d+)?|Bar_Stool_\d+)$/.test(o.name) && !list.some((l) => o.parent === l)) list.push(o); });   // a chair with two materials loads as a group
  for (const m of list) {
    const box = new THREE.Box3().setFromObject(m), c = box.getCenter(new THREE.Vector3());
    const g = new THREE.Group(); g.position.copy(c); scene.add(g); g.attach(m);
    m.traverse((o) => { if (!o.isMesh) return; o.castShadow = true; const i = clickable.indexOf(o); if (i >= 0) clickable.splice(i, 1); const k = occluders.indexOf(o); if (k >= 0) occluders.splice(k, 1); });
    const kind = /_Chair_/.test(m.name) ? 'chair' : /^Bar_Stool/.test(m.name) ? 'stool' : 'table';
    props.push({ g, r: kind === 'table' ? 0.55 : kind === 'chair' ? 0.26 : 0.22, kind, home: c.clone(), lift: c.y - box.min.y, homeQ: g.quaternion.clone(),
                 v: new THREE.Vector3(), vy: 0, state: 'ground', t: 0, noRespawn: true, furniture: true, fixed: kind === 'stool' });   // bar stools are bolted to the floor
  }
}
// tip a prop onto its side, away from (nx, nz); works out how high it must sit afterwards so it rests on the floor, not in it
function tipOver(p, nx, nz) {
  if (p.tipped) return; p.tipped = true;
  if (p.g.position.distanceTo(cat.position) < 25) sound.play(p.furniture ? 'woodfall' : p.kind === 'glass' ? 'clink' : 'thud', p.kind === 'table' ? 1 : 0.6);
  tipAxis.set(nz, 0, -nx).normalize(); tipQ.setFromAxisAngle(tipAxis, Math.PI / 2);
  p.tipFrom = p.g.quaternion.clone(); p.tipTo = tipQ.clone().multiply(p.g.quaternion);
  const ground = p.g.position.y - p.lift;
  p.g.quaternion.copy(p.tipTo); p.g.updateMatrixWorld(true); tipBox.setFromObject(p.g); p.g.quaternion.copy(p.tipFrom); p.g.updateMatrixWorld(true);
  p.liftFrom = p.lift; p.liftTo = p.g.position.y - tipBox.min.y + (p.lift - (p.g.position.y - ground)); p.tip = 0;
  if (p.kind === 'table') { p.r = 0.6; p.vy = Math.max(p.vy, 0.6); }
}
// the bougainvillea pots on the jetty (from Blender): heavy, slide instead of rolling, float half-sunk
function makePlanters(root) {
  const pots = []; root.traverse((o) => { if (/^Planter_\d+$/.test(o.name)) pots.push(o); });
  for (const o of pots) {
    scene.attach(o);                                    // keep its world transform, move it out of the island group
    o.traverse((m) => { if (m.isMesh) { m.castShadow = true; const i = clickable.indexOf(m); if (i >= 0) clickable.splice(i, 1); } });
    const p = { g: o, r: 0.55, kind: 'planter', home: null, lift: 0, homeQ: o.quaternion.clone(), v: new THREE.Vector3(), vy: 0, state: 'ground', t: 0 };
    pushOut(p, blockersNear(o.position, 3));                                   // start clear of the railing, not with the bush in it
    p.home = o.position.clone(); props.push(p);
  }
}
const spinAxis = new THREE.Vector3(), spinQ = new THREE.Quaternion(), UP_Y = new THREE.Vector3(0, 1, 0);
const wallRay = new THREE.Raycaster(), wDir = new THREE.Vector3(), wSide = new THREE.Vector3(), wN = new THREE.Vector3(), wO = new THREE.Vector3();
// move a prop by (dx, dz) without going through anything solid: three rays across its width find the first wall,
// the prop stops at the wall, its velocity reflects off the wall (a little bounce) and what is left of the move slides along it
function propShape(p) {   // [height above the prop's base, how wide it is there]: a planter is a 0.55 m stone pot under a bush up to 0.9 m wide
  const r = p.r;
  return p.kind === 'planter' ? [[0.15, r], [0.45, r], [0.75, 0.9], [1.0, 0.9], [1.3, 0.85], [1.7, 0.7]]
    : p.furniture ? [[-0.25, r], [0, r], [0.25, r]] : /basket|winebucket/.test(p.kind) ? [[0.15, r]] : [[0.05, r]];
}
// only test against blockers whose bounding sphere is near the prop (cheap)
const blockerSpheres = [], nearBlockers = [];
function blockersNear(pos, reach) {
  if (!blockerSpheres.length) for (const o of propBlockers) { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); blockerSpheres.push(o.geometry.boundingSphere.clone().applyMatrix4(o.matrixWorld)); }
  nearBlockers.length = 0;
  for (let i = 0; i < propBlockers.length; i++) { const b = blockerSpheres[i]; if (b.center.distanceTo(pos) < b.radius + reach) nearBlockers.push(propBlockers[i]); }
  return nearBlockers;
}
const RADIAL = Array.from({ length: 24 }, (_, k) => new THREE.Vector3(Math.cos(k / 24 * Math.PI * 2), 0, Math.sin(k / 24 * Math.PI * 2)));
// after a move: look all round the prop at every height; if anything is inside its outline, push it straight back out and bounce
function pushOut(p, near) {
  const pos = p.g.position; let px = 0, pz = 0;
  for (const [hy, R] of propShape(p)) {
    wO.set(pos.x, pos.y + hy, pos.z);
    for (const d of RADIAL) {
      wallRay.set(wO, d); wallRay.far = R;
      const h = wallRay.intersectObjects(near, false)[0]; if (!h) continue;
      const need = -(R - h.distance + 0.01), cur = px * d.x + pz * d.z;   // must end up at least this far back along d
      if (cur > need) { px += d.x * (need - cur); pz += d.z * (need - cur); }
    }
  }
  if (!px && !pz) return;
  pos.x += px; pos.z += pz;
  const l = Math.hypot(px, pz), nx = px / l, nz = pz / l, vn = p.v.x * nx + p.v.z * nz;
  if (vn < 0) { const e = p.kind === 'planter' ? 0.3 : 0.4; p.v.x -= (1 + e) * vn * nx; p.v.z -= (1 + e) * vn * nz; }
}
function moveProp(p, dx, dz) {
  const pos = p.g.position, r = p.r;
  const near = blockersNear(pos, Math.hypot(dx, dz) + 2.5);
  let len = Math.hypot(dx, dz);
  for (let iter = 0; iter < 3 && len > 1e-5; iter++) {
    wDir.set(dx / len, 0, dz / len); wSide.set(-wDir.z, 0, wDir.x);
    // tall pots check low, middle and rail height so a railing's bars stop them even between the posts
    const heights = propShape(p);
    let best = null, bestGo = Infinity;
    for (const [hy, R] of heights) for (const [off, ahead] of [[0, R], [0.7 * R, 0.71 * R], [-0.7 * R, 0.71 * R], [0.95 * R, 0.31 * R], [-0.95 * R, 0.31 * R]]) {
      wO.set(pos.x + wSide.x * off, pos.y + hy, pos.z + wSide.z * off);
      wallRay.set(wO, wDir); wallRay.far = len + ahead;
      const h = wallRay.intersectObjects(near, false)[0];
      if (h && h.distance - ahead < bestGo) { bestGo = h.distance - ahead; best = h; }
    }
    if (!best) { pos.x += dx; pos.z += dz; break; }
    wN.copy(best.face.normal).transformDirection(best.object.matrixWorld); wN.y = 0;
    if (wN.lengthSq() < 1e-4) wN.copy(wDir).negate();
    wN.normalize(); if (wN.dot(wDir) > 0) wN.negate();                    // faces can be seen from behind
    const go = Math.max(0, bestGo); pos.x += wDir.x * go; pos.z += wDir.z * go;
    const vn = p.v.x * wN.x + p.v.z * wN.z;
    if (vn < 0) {
      const e = p.kind === 'ball' ? 0.75 : p.kind === 'planter' ? 0.3 : p.kind === 'rock' ? 0.15 : 0.45;   // how bouncy
      p.v.x -= (1 + e) * vn * wN.x; p.v.z -= (1 + e) * vn * wN.z;
      if (-vn > 1.2) { p.thud = (p.thud || 0) + 1; burst(pos.clone().addScaledVector(wDir, r).setY(pos.y + 0.3), { n: 6, color: 0xe9dcc0, speed: 1.2, up: 1.2, size: 0.15, life: 0.4 }); }
    }
    const rest = len - go, rn = (wDir.x * wN.x + wDir.z * wN.z) * rest;
    dx = wDir.x * rest - rn * wN.x; dz = wDir.z * rest - rn * wN.z;      // the leftover glides along the wall
    len = Math.hypot(dx, dz);
    pos.x += wN.x * 0.002; pos.z += wN.z * 0.002;                          // keep a hair off the surface
  }
  pushOut(p, near);                                                         // never end a move inside a railing post or a wall
}
function updateProps(dt) {
  for (const p of props) {
    const pos = p.g.position;
    if (p.state === 'ground') {
      const dx = pos.x - cat.position.x, dz = pos.z - cat.position.z, d = Math.hypot(dx, dz), reach = p.r + 0.45;
      if (d < reach && !stun && Math.abs(pos.y - cat.position.y) < 1.2) {             // the cat bumps it
        const nx = dx / (d || 1), nz = dz / (d || 1);
        if (p.fixed) {                                                                   // bolted down: the cat slides round it instead
          const tx = pos.x - nx * reach, tz = pos.z - nz * reach;
          if (nav.okXZ(tx, tz)) { cat.position.x = tx; cat.position.z = tz; }
          continue;
        }
        if (p.furniture && worldT - (p._snd || -9) > 0.35) { p._snd = worldT; sound.play('knock', p.kind === 'table' ? 1 : 0.7); }
        const push = Math.max(1.5, catVel.length() * 1.25) * ({ rock: 0.3, planter: 0.55, basket: 0.7, winebucket: 0.6, glass: 0.8, table: 0.45, chair: 0.8, stool: 0.85 }[p.kind] ?? 1);
        const catSp = catVel.length();
        if (p.kind === 'table' && catSp > 1.0) tipOver(p, nx, nz);                     // walk into a table and it goes over
        if ((p.kind === 'stool' && Math.random() < 0.5) || (p.kind === 'chair' && catSp > 3.5 && Math.random() < 0.5)) tipOver(p, nx, nz);   // stools wobble over; chairs only when the cat runs
        if (p.kind === 'glass' && !p.tipped) {                                          // knock the glass over and spill the wine
          tipOver(p, nx, nz);
          burst(pos.clone().add(new THREE.Vector3(nx * 0.12, 0.1, nz * 0.12)), { n: 10, color: 0x7a0f1e, speed: 1.1, up: 1.4, size: 0.1, life: 0.6 });
        }
        p.v.x = nx * push + catVel.x * 0.4; p.v.z = nz * push + catVel.z * 0.4; p.vy = p.kind === 'ball' ? 2.5 : /planter|basket|winebucket|table|chair|stool/.test(p.kind) ? Math.max(p.vy, 0.25) : p.kind === 'glass' ? 0.4 : 0.6;
        moveProp(p, cat.position.x + nx * reach - pos.x, cat.position.z + nz * reach - pos.z);   // out of the cat's way, but never into a wall
      }
      const sp = Math.hypot(p.v.x, p.v.z);
      if (sp > 0.02 || p.vy) {
        if (p.furniture && sp > 0.7 && worldT - (p._scr || -9) > 0.28 && pos.distanceTo(cat.position) < 20) { p._scr = worldT; sound.play('scrape'); }
        moveProp(p, p.v.x * dt, p.v.z * dt);
        const fr = p.kind === 'ball' ? 0.6 : p.kind === 'rock' ? 6 : /planter|basket|winebucket/.test(p.kind) ? 3.2 : p.kind === 'table' ? (p.tipped ? 6 : 4) : /chair|stool/.test(p.kind) ? (p.tipped ? 5 : 3.5) : p.kind === 'driftwood' ? 3.5 : p.kind === 'glass' ? 2.6 : 2.2;      // ground friction
        const k = Math.max(0, 1 - fr * dt); p.v.x *= k; p.v.z *= k;
        if (sp > 0.02 && !/starfish|flipflop|ring|planter|basket|winebucket|glass|table|chair|stool/.test(p.kind)) { spinAxis.set(p.v.z, 0, -p.v.x).normalize(); spinQ.setFromAxisAngle(spinAxis, sp * dt / p.r); p.g.quaternion.premultiply(spinQ); }
        else if (sp > 0.02) { spinQ.setFromAxisAngle(UP_Y, sp * dt * 1.5); p.g.quaternion.premultiply(spinQ); }   // spin about the world vertical, even when tipped over   // flat things slide and spin instead of rolling
        const ground = groundAt(pos.x, pos.z), overSea = ground < WATER_Y + 0.02;
        p.vy -= 12 * dt; pos.y += p.vy * dt;                                           // gravity: things fall off decks and jetties
        if (overSea && pos.y <= WATER_Y + p.lift) {                                    // splash into the sea
          p.state = 'water'; p.t = 0; if (pos.distanceTo(cat.position) < 30) sound.play('splash'); burst(pos.clone().setY(WATER_Y + 0.1), { n: p.kind === 'planter' ? 26 : 16, color: 0xe8fbff, speed: 2.2, up: p.kind === 'planter' ? 5 : 3.5, size: 0.3, life: 0.8 });
          p.v.multiplyScalar(0.5); p.vy = 0;
        } else if (!overSea && pos.y <= ground + p.lift) {
          pos.y = ground + p.lift; p.vy = p.kind === 'ball' && Math.abs(p.vy) > 1.5 ? -p.vy * 0.45 : 0;
        }
      }
    } else if (p.state === 'water') {
      p.t += dt; moveProp(p, p.v.x * dt, p.v.z * dt); p.v.multiplyScalar(Math.max(0, 1 - 0.6 * dt));
      const sink = /shell|bucket|rock/.test(p.kind) ? Math.max(0, p.t - (p.kind === 'rock' ? 0.3 : 3)) * 0.25 : 0;   // shells, buckets and rocks sink; the rest float
      const settle = p.kind === 'planter' ? -0.55 * Math.min(1, p.t / 1.5) - Math.max(0, p.t - 5) * 0.08 : 0;          // pots float almost under, then go down
      pos.y = WATER_Y + waveY(pos.x, pos.z, worldT) - sink + settle;
      p.g.rotation.z = Math.sin(p.t * 1.7) * (p.kind === 'planter' ? 0.12 : 0.2);
      if (p.t > (p.kind === 'planter' ? 11 : 8)) { p.state = 'gone'; p.t = 0; p.g.visible = false; }
    } else if (p.state === 'gone') {
      p.t += dt;
      if (!p.noRespawn && p.t > 6 && Math.hypot(p.home.x - cat.position.x, p.home.z - cat.position.z) > 6) {   // washes back up where it started
        p.state = 'ground'; p.g.visible = true; p.g.position.copy(p.home); p.v.set(0, 0, 0); p.vy = 0; p.g.scale.setScalar(0.01); p.pop = 0;
        if (p.homeQ) p.g.quaternion.copy(p.homeQ); else p.g.rotation.z = 0;
        p.tipped = false; if (p.picnic) p.lift = 0;
      }
    }
    if (p.tip !== undefined) { p.tip = Math.min(1, p.tip + dt * 5); p.g.quaternion.slerpQuaternions(p.tipFrom, p.tipTo, p.tip); p.lift = p.liftFrom + (p.liftTo - p.liftFrom) * p.tip; if (p.tip >= 1) delete p.tip; }
    if (p.pop !== undefined) { p.pop += dt * 3; p.g.scale.setScalar(Math.min(1, p.pop)); if (p.pop >= 1) delete p.pop; }
  }
}

// things knock into each other: heavier things shove lighter ones; a hard knock tips a table or a glass
const MASS = { planter: 4, table: 3, chair: 1.2, stool: 1, basket: 1, winebucket: 1.2, rock: 2, driftwood: 1, ball: 0.4, glass: 0.2 };
function collideProps() {
  for (const a of props) {
    if (a.state !== 'ground' || Math.hypot(a.v.x, a.v.z) < 0.05) continue;
    const pa = a.g.position, ga = pa.y - a.lift, ma = MASS[a.kind] ?? 0.5;
    for (const b of props) {
      if (b === a || b.state !== 'ground') continue;
      const pb = b.g.position, rr = a.r + b.r, dx = pb.x - pa.x, dz = pb.z - pa.z;
      if (Math.abs(dx) > rr || Math.abs(dz) > rr || Math.abs(pb.y - b.lift - ga) > 0.6) continue;
      const d = Math.hypot(dx, dz); if (d >= rr || d < 1e-4) continue;
      const nx = dx / d, nz = dz / d, mb = b.fixed ? 1e6 : MASS[b.kind] ?? 0.5, over = rr - d, sa = mb / (ma + mb), sb = ma / (ma + mb);
      moveProp(b, nx * over * sb, nz * over * sb); moveProp(a, -nx * over * sa, -nz * over * sa);
      const rel = (a.v.x - b.v.x) * nx + (a.v.z - b.v.z) * nz; if (rel <= 0) continue;
      if (rel > 0.8 && worldT - (b._snd || -9) > 0.25 && pb.distanceTo(cat.position) < 20) { b._snd = worldT; sound.play(b.kind === 'glass' ? 'clink' : 'knock', b.kind === 'table' ? 1 : 0.7); }
      const j = 1.3 * rel / (1 / ma + 1 / mb);
      a.v.x -= j / ma * nx; a.v.z -= j / ma * nz; b.v.x += j / mb * nx; b.v.z += j / mb * nz; b.vy = Math.max(b.vy, 0.05);
      if (b.fixed) { b.v.set(0, 0, 0); b.vy = 0; continue; }
      if ((b.kind === 'table' && rel > 2.2) || (b.kind === 'glass' && rel > 0.4) || (/chair|stool/.test(b.kind) && rel > 3)) tipOver(b, nx, nz);
    }
  }
}

function makeClutter() {
  const dummy = new THREE.Object3D();
  const pebble = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.08, 0), new THREE.MeshStandardMaterial({ color: 0xb9b2a5, roughness: 1 }), 250);
  const put = (mesh, count, pool, fn) => { for (let i = 0; i < count; i++) { const [x, z] = pool[Math.floor(Math.random() * pool.length)]; fn(dummy, x, (nav.height(x, z) ?? 0.5), z); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); } mesh.instanceMatrix.needsUpdate = true; mesh.receiveShadow = true; scene.add(mesh); };
  put(pebble, 250, beachCells, (d, x, y, z) => { d.position.set(x + rand(-0.4, 0.4), y + 0.03, z + rand(-0.4, 0.4)); d.rotation.set(rand(0, 3), rand(0, 3), 0); d.scale.setScalar(rand(0.6, 2.2)); });
}

// =========================================================== rooms: hide the roof + look from above while inside
const local = new THREE.Vector3();
function updateRooms() {
  let now = null;
  for (const r of rooms) {
    local.copy(cat.position); r.walls.worldToLocal(local);       // room box: x ±4.5, z ±3.5 (Blender y -> -z), floor at 0
    if (Math.abs(local.x) < 4.4 && Math.abs(local.z) < 3.4 && local.y > -1 && local.y < 2.5) now = r;
  }
  if (now !== inRoom) {
    if (inRoom && inRoom.roof) inRoom.roof.visible = true;
    inRoom = now;
    if (inRoom && inRoom.roof) inRoom.roof.visible = false;
  }
}

// =========================================================== hotspots
const LID_OPEN = 1.9;   // radians the lid swings back
const coinMat = new THREE.MeshStandardMaterial({ color: 0xffc629, metalness: 0.35, roughness: 0.3, emissive: 0x7a5200, emissiveIntensity: 0.6 });
const coinRim = new THREE.MeshStandardMaterial({ color: 0xe0a000, metalness: 0.35, roughness: 0.35, emissive: 0x5a3c00, emissiveIntensity: 0.5 });
function goldCoin() {
  const g = new THREE.Group();
  const face = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.05, 28), [coinRim, coinMat, coinMat]); face.rotation.x = Math.PI / 2; g.add(face);
  const star = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.062, 5), coinRim); star.rotation.x = Math.PI / 2; g.add(star);
  return g;
}
function openChest(c) {
  if (c.open || stun) return;
  c.open = true; c.t = 0; c.glow.visible = false; path = []; marker.visible = false; sound.play('chest');
  const dx = c.pos.x - cat.position.x, dz = c.pos.z - cat.position.z; cat.rotation.set(0, Math.atan2(dx, dz), 0);
  play('happy', 0.1);
  burst(c.pos.clone().setY(c.pos.y + 0.6), { n: 24, color: 0xffd34d, speed: 1.6, up: 4, size: 0.28, life: 1.2, grav: 4 });
  const coin = goldCoin(); coin.position.copy(c.pos).y += 0.7; scene.add(coin);
  floaters.push({ s: coin, t: 0, life: 1.1, kind: 'coin', from: coin.position.clone() });
  setTimeout(() => { flyCoin(c.pos.clone().setY(c.pos.y + 1.6)); coins++; updateCoins(); save(); toast(UI.gotCoin); sound.play('coin'); }, 700);
  nearKey = null; $('prompt').classList.remove('show');
}
function updateChests(dt) {
  for (const c of chests) {
    if (c.open && c.t < 1) { c.t = Math.min(1, c.t + dt / 0.6); if (c.lid) c.lid.rotation.x = LID_OPEN * (1 - Math.pow(1 - c.t, 3)); }
    if (!c.open) { c.glow.position.y = c.pos.y + 1.3 + Math.sin(performance.now() / 400 + c.n) * 0.12; c.glow.visible = mode === 'play' && camera.position.distanceTo(c.pos) < 40; }
  }
}
const LABEL_FAR = 20;   // metres from the camera
function updateSpots(t) {
  let near = null;
  for (const [k, s] of Object.entries(spots)) {
    if (k.startsWith('_')) continue;
    s.ring.scale.setScalar((1 + Math.sin(t * 3) * 0.06) * (s.room ? 0.6 : 1));
    s.ring.material.color.set(found.has(k) ? 0x9be7c4 : SPOTS[k].placeholder ? 0xd9d9ff : 0xffe28a);
    const roomInside = s.room && inRoom && inRoom.key === k;
    s.label.position.set(s.pos.x, s.pos.y + (s.room ? (roomInside ? 2.6 : 7.8) : 3.2) + Math.sin(t * 2 + s.pos.x) * 0.12, s.pos.z);
    { const dl = camera.position.distanceTo(s.label.position); s.label.visible = mode === 'play' && dl > 6 && dl < LABEL_FAR; }   // far labels hide, so they don't cover the OYEOII ISLAND plank and each other
    if (cat && Math.hypot(cat.position.x - s.pos.x, cat.position.z - s.pos.z) < (s.room ? 1.6 : 2.6) && Math.abs(cat.position.y - s.pos.y) < 1.5) near = k;
  }
  for (const c of chests) {             // an unopened chest next to the cat wins over everything else
    if (!c.open && cat && Math.hypot(cat.position.x - c.pos.x, cat.position.z - c.pos.z) < 2.2 && Math.abs(cat.position.y - c.pos.y) < 1.5) near = `chest:${c.n}`;
  }
  if (door && !door.open && cat && Math.hypot(cat.position.x - door.stand.x, cat.position.z - door.stand.z) < 1.9 && Math.abs(cat.position.y - door.stand.y) < 1.5) near = 'door';
  if (doorLabel) doorLabel.visible = !door.open && mode === 'play' && near !== 'door' && camera.position.distanceTo(doorLabel.position) < LABEL_FAR;
  if (near !== nearKey) {
    nearKey = near;
    const p = $('prompt');
    if (near && mode === 'play') {
      if (near.startsWith('chest:')) p.innerHTML = `🧰 ${UI.openChest}<kbd>E</kbd>`;
      else if (near === 'door') p.innerHTML = `💻 ${UI.hackDoor}<kbd>E</kbd>`;
      else { p.innerHTML = `${SPOTS[near].icon} ${UI.open(SPOTS[near].label)}<kbd>E</kbd>`; if (!found.has(near) && !stun) play('waving'); }
      p.classList.add('show');
    } else p.classList.remove('show');
  }
}
let flight = null;
function fly(toPos, toTarget, ms, done) {
  flight = { p0: camera.position.clone(), t0: controls.target.clone(), p1: toPos.clone(), t1: toTarget.clone(), start: performance.now(), ms, done };
  const move = camera.position.distanceTo(toPos) + controls.target.distanceTo(toTarget);   // every camera flight (to a sign, photo, screen or spot, and back) gets a swoosh
  if (move > 0.5) sound.play('pan', ms / 1000, Math.min(1, move / 12));
}
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
let back = null;
function openSpot(k) {
  if (k && k.startsWith('chest:')) { const c = chests.find((x) => `chest:${x.n}` === k); return c && openChest(c); }
  if (k === 'door') return hackDoor();
  const s = spots[k]; if (!s || mode !== 'play' || stun) return;
  if (SPOTS[k].sign && signs[k]) return readSign(k);
  mode = 'fly'; path = []; marker.visible = false; $('prompt').classList.remove('show');
  back = { p: camera.position.clone(), t: controls.target.clone() };
  const newly = !found.has(k); found.add(k); updateFound(); save();
  if (s.cam) { const dx = s.cam.x - cat.position.x, dz = s.cam.z - cat.position.z; cat.rotation.set(0, Math.atan2(dx, dz), 0); }
  play(newly && !SPOTS[k].placeholder ? 'happy' : 'yes'); if (newly) sound.play('meow');
  fly(s.cam || camera.position, s.target || cat.position, 1400, () => {
    mode = 'panel'; renderPanel(k); $('panel').classList.add('show');
    if (newly && !SPOTS[k].placeholder && COUNTED.every((c) => found.has(c))) setTimeout(() => toast(UI.allFound), 600);
  });
}
// Room 1: the cat walks up to the wall terminal and the player hacks in (or takes the recruiter pass)
function hackDoor() {
  if (!door || door.open || mode !== 'play' || stun) return;
  path = []; marker.visible = false; $('prompt').classList.remove('show');
  const tw = door.termWorld; cat.rotation.set(0, Math.atan2(tw.x - cat.position.x, tw.z - cat.position.z), 0); play('yes');
  mode = 'panel'; reading = 'terminal';
  const done = () => { if (reading === 'terminal') { reading = null; mode = 'play'; nearKey = null; } };
  openTerminal({ ui: UI, sfx: (n) => sound.play(n), onClose: done, onSuccess: () => doorOpened('hack'), onSkip: () => doorOpened('skip') });
}
function doorOpened(how) {
  unlocked.add(0); save(); door.setOpen(true); sound.play('granted'); setTimeout(() => sound.play('door'), 300);
  for (const sc of screens) if (sc.index === 0) sc.setLocked(false);
  play('happy', 0.1);
  burst(door.termWorld.clone().setY(door.termWorld.y + 0.4), { n: 30, color: how === 'hack' ? 0x59ff9c : 0xffd34d, speed: 1.8, up: 3, size: 0.25, life: 1.3, grav: 3 });
  toast(how === 'hack' ? UI.doorHacked : UI.doorSkipped);
}
// "Reset progress": first click arms the button, a second click within 6 s clears coins, chests, rooms and the door, then restarts
// two small buttons under the score card: all sound on/off, music on/off (remembered in this browser)
function makeSoundButtons() {
  const bar = document.createElement('div'); bar.id = 'soundBar'; bar.className = 'glass';
  const mk = (id, title) => { const b = document.createElement('button'); b.id = id; b.title = title; b.setAttribute('aria-label', title); bar.appendChild(b); return b; };
  const sb = mk('soundBtn', UI.soundToggle), mb = mk('musicBtn', UI.musicToggle);
  const paint = () => { const p = sound.prefs; sb.textContent = p.mute ? '🔇' : '🔊'; mb.textContent = '🎵'; mb.classList.toggle('off', !p.music || p.mute); sb.classList.toggle('off', p.mute); };
  sb.onclick = (e) => { e.stopPropagation(); sound.setMute(!sound.prefs.mute); paint(); sound.play('click'); };
  mb.onclick = (e) => { e.stopPropagation(); sound.setMusicOn(!sound.prefs.music); paint(); sound.play('click'); };
  paint(); document.body.appendChild(bar);
}
function wireReset(root) {
  for (const b of root.querySelectorAll('.resetBtn')) {
    b.onclick = (e) => {
      e.stopPropagation();
      if (b.dataset.armed) { try { localStorage.removeItem(SAVE_KEY); } catch (err) { /* storage off */ } location.reload(); return; }
      b.dataset.armed = '1'; b.textContent = UI.resetConfirm; b.classList.add('armed');
      clearTimeout(b._t); b._t = setTimeout(() => { delete b.dataset.armed; b.textContent = UI.reset; b.classList.remove('armed'); }, 6000);
    };
  }
}
function renderPanel(k) {
  const pi = SPOTS[k].project;
  if (pi !== undefined) {                                                    // a guest room: its project, once unlocked at the Projects plant
    const p = PROJECTS[pi];
    const extra = p.media ? `<p class="where">🖥️ ${UI.screenHint}</p>` + (p.media.github ? `<p><a href="${p.media.github}" target="_blank" rel="noopener">${UI.github}</a></p>` : '') : '';
    $('panelBody').innerHTML = unlocked.has(pi) ? `<h2>${p.title}</h2>${p.html}${extra}` : `<h2>🔒 ${UI.locked} ${pi + 1}</h2>${UI.roomLocked(pi + 1, coins)}`;
    return;
  }
  if (!SPOTS[k].checkIn) { $('panelBody').innerHTML = SPOTS[k].html; return; }
  const cards = PROJECTS.map((p, i) => unlocked.has(i)
    ? `<div class="card"><h3>${p.title}</h3>${p.html}<p class="where">${UI.inRoom(i + 1)}</p></div>`
    : p.hackDoor ? `<div class="card locked"><h3>🔒 ${UI.locked} ${i + 1}</h3><p>${UI.hackToOpen}</p><p class="where">${UI.unlocksRoom(i + 1)}</p></div>`
    : `<div class="card locked"><h3>🔒 ${UI.locked} ${i + 1}</h3>
         <button class="unlock" data-i="${i}" ${coins ? '' : 'disabled'}>${coins ? UI.unlock : UI.needCoin}</button><p class="where">${UI.unlocksRoom(i + 1)}</p></div>`).join('');
  $('panelBody').innerHTML = `<h2>${UI.checkInTitle}</h2><p>${UI.checkInIntro(coins)}</p>${cards}`;
  $('panelBody').querySelectorAll('.unlock').forEach((b) => { b.onclick = () => unlockProject(+b.dataset.i); });
  $('panelBody').insertAdjacentHTML('beforeend', `<p class="reset"><button class="resetBtn">${UI.reset}</button></p>`); wireReset($('panelBody'));
}
function unlockProject(i) {
  if (coins < 1 || unlocked.has(i) || i < 0 || i >= PROJECTS.length || PROJECTS[i].hackDoor) return false;
  coins--; unlocked.add(i); updateCoins(); save(); sound.play('unlock');
  for (const sc of screens) if (sc.index === i) sc.setLocked(false);
  play('yes', 0.1); renderPanel('Projects'); return true;
}
function closeSpot() {
  if (mode !== 'panel') return;
  $('panel').classList.remove('show'); mode = 'fly';
  if (reading === 'screen') { if (screenView) screenView.stopVideo(); reading = null; screenView = null; updateScreenHud(); cat.visible = true; }
  if (reading) {                                                          // step back: the cat walks back to where it stood
    reading = null; signHint(false);
    if (readFrom) { const to = readFrom.clone(); signWalk = { from: cat.position.clone(), to, t: 0, dur: Math.max(0.35, to.distanceTo(cat.position) / 2.4), face: Math.atan2(cat.position.x - to.x, cat.position.z - to.z) + Math.PI }; cat.rotation.set(0, Math.atan2(to.x - cat.position.x, to.z - cat.position.z), 0); play('walk'); readFrom = null; }
  }
  fly(back.p, back.t, 1100, () => { mode = 'play'; nearKey = null; });
}
function nextSpot() {
  if (mode !== 'play' || stun) return;
  const all = Object.entries(spots).filter(([k]) => !k.startsWith('_'));
  const real = all.filter(([k]) => !found.has(k) && !SPOTS[k].placeholder), any = all.filter(([k]) => !found.has(k));
  const pool = real.length ? real : any.length ? any : all;
  pool.sort((a, b) => a[1].pos.distanceTo(cat.position) - b[1].pos.distanceTo(cat.position));
  if (pool[0]) goTo(pool[0][1].pos.x, pool[0][1].pos.z);
}

// =========================================================== input
addEventListener('keydown', (e) => {
  if (isTerminalOpen()) return;                                           // typing in the door terminal
  if (e.code === 'Escape') return closeSpot();
  if (reading === 'screen' && screenView && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) { screenView.go(e.code === 'ArrowLeft' ? -1 : 1); updateScreenHud(); e.preventDefault(); return; }
  if (e.code === 'KeyT' && dayNight) { dayNight.skip(); return; }
  if (e.code === 'KeyE' || e.code === 'Enter') { if (mode === 'panel') return closeSpot(); if (nearKey) return openSpot(nearKey); }
  keys.add(e.code);
  if (e.code.startsWith('Arrow')) e.preventDefault();
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
$('prompt').onclick = () => nearKey && openSpot(nearKey);
$('closeBtn').onclick = closeSpot;
$('nextBtn').onclick = nextSpot;

const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
const isChildOf = (o, p) => { for (; o; o = o.parent) if (o === p) return true; return false; };
let downAt = null;
renderer.domElement.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener('pointermove', (e) => {          // a pointing hand over the Cat Room photos
  if (e.pointerType !== 'mouse') return;
  let over = false;
  if (mode === 'play' && inRoom && inRoom.key === 'Room7' && catFrames.length) {
    ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
    over = ray.intersectObjects(catFrames, true).length > 0;
  } else if (mode === 'play' && screenParts().length) {
    ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
    over = ray.intersectObjects(screenParts(), true).length > 0;
  }
  renderer.domElement.style.cursor = over ? 'pointer' : '';
});
renderer.domElement.addEventListener('pointerup', (e) => {
  if (reading === 'screen' && mode === 'panel' && downAt && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) < 6 && screenView && screenView.count > 1) {   // a click on the screen = next slide
    ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
    if (ray.intersectObject(screenView.screen, false).length) { screenView.go(1); return updateScreenHud(); }
  }
  if (reading && mode === 'panel' && downAt && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) < 6) return closeSpot();
  if (!downAt || mode !== 'play' || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) return;
  ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  if (inRoom && inRoom.key === 'Room7' && catFrames.length) {               // Cat Room: a click on a photo frame zooms in on it
    const fh = ray.intersectObjects(catFrames, true)[0];
    if (fh) { let f = fh.object; while (f && !catFrames.includes(f)) f = f.parent; if (f) return viewPhoto(f); }
  }
  if (inRoom && inRoom.screen) {                                            // Rooms 2-6: the screen zooms in, the laptop opens GitHub
    const sc = inRoom.screen, h = ray.intersectObjects([sc.group, sc.laptop], true)[0];
    if (h) return isChildOf(h.object, sc.laptop) ? openGithub(sc) : viewScreen(sc);
  }
  const hit = ray.intersectObjects(clickable, false).find((h) => h.object.visible && !(inRoom && inRoom.roof && isChildOf(h.object, inRoom.roof)));
  if (hit) goTo(hit.point.x, hit.point.z);
});

const joyEl = $('joy'), knob = joyEl.firstElementChild; let joyId = null;
const joyMove = (e) => {
  const r = joyEl.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, R = r.width / 2;
  joy.set((e.clientX - cx) / R, (e.clientY - cy) / R); if (joy.length() > 1) joy.normalize();
  knob.style.transform = `translate(${joy.x * R * 0.6}px, ${joy.y * R * 0.6}px)`;
};
joyEl.addEventListener('pointerdown', (e) => { joyId = e.pointerId; joyEl.setPointerCapture(joyId); joyMove(e); e.stopPropagation(); });
joyEl.addEventListener('pointermove', (e) => { if (e.pointerId === joyId) joyMove(e); });
const joyEnd = () => { joyId = null; joy.set(0, 0); knob.style.transform = ''; };
joyEl.addEventListener('pointerup', joyEnd); joyEl.addEventListener('pointercancel', joyEnd);

addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

// =========================================================== loop
function stepWorld(dt, t) { worldT += dt; if (door) door.update(dt); updateCat(dt); updateRooms(); updateSpots(t); updateChests(dt); updateCrabs(dt); updateProps(dt); collideProps(); updateFx(dt); }
const clock = new THREE.Clock(), lastCat = new THREE.Vector3(), camRay = new THREE.Raycaster();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  if (cat) {
    lastCat.copy(cat.position);
    stepWorld(dt, t);
    mixer.update(dt);
    marker.scale.setScalar(1 + Math.sin(t * 6) * 0.1);
    const inside = spots._octagon && Math.hypot(cat.position.x - spots._octagon.x, cat.position.z - spots._octagon.z) < 12;
    // camera limits: rooms = look down from above, restaurant = stay under the roof, outside = free
    const gallery = inRoom && inRoom.key === 'Room7';                  // the Cat Room: look at the photos at eye level
    const lim = gallery ? { max: 5, min: 2.2, polar: 80 } : inRoom ? { max: 13, min: 8, polar: 38 } : inside ? { max: 7, min: 3, polar: 72 } : { max: 45, min: 3, polar: 82 };
    controls.maxDistance = THREE.MathUtils.lerp(controls.maxDistance, lim.max, 0.08);
    controls.minDistance = THREE.MathUtils.lerp(controls.minDistance, lim.min, 0.08);
    controls.maxPolarAngle = THREE.MathUtils.lerp(controls.maxPolarAngle, THREE.MathUtils.degToRad(lim.polar), 0.08);
    if (flight) {
      const k = Math.min(1, (performance.now() - flight.start) / flight.ms), e = ease(k);
      camera.position.lerpVectors(flight.p0, flight.p1, e); controls.target.lerpVectors(flight.t0, flight.t1, e); camera.lookAt(controls.target);
      if (k === 1) { const d = flight.done; flight = null; d && d(); }
    } else if (mode === 'play' && !window.__freezeCam) {          // (__freezeCam: test screenshots only)
      camera.position.add(tmp.subVectors(cat.position, lastCat));
      controls.target.lerp(tmp.copy(cat.position).add(new THREE.Vector3(0, 0.8, 0)), 0.2);
      controls.update();
      if (!inRoom || gallery) {                        // keep walls/roofs from getting between the camera and the cat
        const eye = controls.target, dir = tmp.subVectors(camera.position, eye), dist = dir.length();
        camRay.set(eye, dir.normalize()); camRay.far = dist;
        const block = camRay.intersectObjects(occluders, false)[0];
        if (block) camera.position.copy(eye).addScaledVector(dir, Math.max(1.2, block.distance - 0.4));
      }
      if (camera.position.y < 1) camera.position.y = 1;
      if (performance.now() / 1000 < shakeUntil) camera.position.add(tmp.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(0.25));
    }
    if (dayNight) {
      dayNight.update(dt); WIND.time.value = worldT; if (windStreaks) windStreaks.update(dt, cat.position, Math.min(1, sun.intensity / 1.9), camera); water.u.time.value = worldT; foam.u.time.value = worldT; updateBoats(boats, worldT);
      sun.position.copy(cat.position).addScaledVector(dayNight.lightDir, 200); sun.target.position.copy(cat.position);
    }
  }
  renderer.render(scene, camera);
});
