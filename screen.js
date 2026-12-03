// Project rooms (Rooms 2-6): a framed screen on the back wall for slides / a demo video, and a laptop on the desk that opens the GitHub repo.
// Everything comes from PROJECTS[i].media in content.js:  { slides: ['projects/p2/slide1.jpg', ...], video: 'projects/p2/demo.mp4' or a https link, github: 'https://github.com/...' }
// Empty fields show "coming soon", so a finished project only needs its files dropped in and the paths filled in.
import * as THREE from 'three';

const SW = 1280, SH = 720;                 // screen canvas (16:9)
const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

function woodTexture(seed) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; const x = cv.getContext('2d');
  let s = seed * 9301 + 49297; const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const g = x.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, '#9a6234'); g.addColorStop(1, '#7a4a24'); x.fillStyle = g; x.fillRect(0, 0, 256, 64);
  for (let i = 0; i < 36; i++) { x.strokeStyle = `rgba(40,18,5,${0.08 + r() * 0.15})`; x.lineWidth = 1 + r() * 2; x.beginPath(); const y = r() * 64; x.moveTo(0, y); x.bezierCurveTo(80, y + (r() - 0.5) * 8, 170, y + (r() - 0.5) * 8, 256, y + (r() - 0.5) * 4); x.stroke(); }
  const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; return t;
}

// the room's door is on the local +z or -z side (a gap in the wall row); the screen goes on the opposite wall
function backSide(walls) {
  const rc = new THREE.Raycaster(), V = THREE.Vector3;
  const gap = (zs) => { let miss = 0; for (let x = -1; x <= 1.001; x += 0.25) { const o = walls.localToWorld(new V(x, 2.3, zs * 3.5)), d = walls.localToWorld(new V(x, -1, zs * 3.5)).sub(o).normalize(); rc.set(o, d); if (!rc.intersectObject(walls, true).length) miss++; } return miss; };
  return gap(-1) > gap(1) ? 1 : -1;        // the side with fewer gaps is the back wall
}
// distance from the room centre to the inside face of the wall along local z (or x), at a given height
function wallFace(walls, dir, y) {
  const rc = new THREE.Raycaster(), o = walls.localToWorld(new THREE.Vector3(0, y, 0)), d = walls.localToWorld(dir.clone().setY(y)).sub(o).normalize();
  rc.set(o, d); rc.far = 6; const h = rc.intersectObject(walls, true)[0];
  return h ? walls.worldToLocal(h.point.clone()).dot(dir) : null;
}
function topAt(walls, x, z) {
  const rc = new THREE.Raycaster(), o = walls.localToWorld(new THREE.Vector3(x, 1.6, z)), d = walls.localToWorld(new THREE.Vector3(x, -1, z)).sub(o).normalize();
  rc.set(o, d); const h = rc.intersectObject(walls, true)[0]; return h ? walls.worldToLocal(h.point.clone()).y : null;
}

function rounded(x, X, Y, W, H, R) { x.beginPath(); x.moveTo(X + R, Y); x.arcTo(X + W, Y, X + W, Y + H, R); x.arcTo(X + W, Y + H, X, Y + H, R); x.arcTo(X, Y + H, X, Y, R); x.arcTo(X, Y, X + W, Y, R); x.closePath(); }
function wrapText(x, text, maxW) { const out = []; let line = ''; for (const w of text.split(' ')) { const t = line ? line + ' ' + w : w; if (x.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t; } if (line) out.push(line); return out; }

// a card on the screen: big icon, title, one or two lines underneath
function card(x, { icon, title, lines = [], tag }) {
  const g = x.createLinearGradient(0, 0, 0, SH); g.addColorStop(0, '#1d3b4a'); g.addColorStop(1, '#10222c'); x.fillStyle = g; x.fillRect(0, 0, SW, SH);
  x.fillStyle = 'rgba(255,255,255,.05)'; for (let i = 0; i < SW; i += 48) x.fillRect(i, 0, 1, SH); for (let j = 0; j < SH; j += 48) x.fillRect(0, j, SW, 1);
  x.textAlign = 'center'; x.textBaseline = 'middle';
  if (tag) { x.font = `700 30px ${FONT}`; const w = x.measureText(tag).width + 44; x.fillStyle = '#f2c14e'; rounded(x, SW / 2 - w / 2, 74, w, 52, 26); x.fill(); x.fillStyle = '#10222c'; x.fillText(tag, SW / 2, 101); }
  x.font = `120px ${FONT}`; x.fillStyle = '#fff'; x.fillText(icon, SW / 2, 250);
  x.font = `800 64px ${FONT}`; const tl = wrapText(x, title, SW - 160); tl.forEach((l, i) => x.fillText(l, SW / 2, 395 + i * 74));
  x.font = `500 36px ${FONT}`; x.fillStyle = '#b9d6e0'; lines.forEach((l, i) => x.fillText(l, SW / 2, 395 + tl.length * 74 + 30 + i * 50));
}

export function buildProjectRoom(walls, { index, project, ui }) {
  const media = project.media || {}; const slides = media.slides || [];
  const side = backSide(walls);                                   // +1: back wall at local +z
  const face = wallFace(walls, new THREE.Vector3(0, 0, side), 1.5) ?? 3.4;
  // screen: 2.4 x 1.35 (16:9) with a 0.09 teak frame, centred on the wall opposite the door (the bed and desk stand against the side walls)
  const W = 2.4, H = W * 9 / 16, B = 0.09, D = 0.06, cx = 0, cy = 1.55;
  const g = new THREE.Group(); g.name = `ProjectScreen_${index + 1}`;
  g.position.set(cx, cy, side * (Math.abs(face) - 0.035)); g.rotation.y = side > 0 ? Math.PI : 0;  // faces the room
  const woodT = woodTexture(index + 3), wood = new THREE.MeshStandardMaterial({ map: woodT, roughness: 0.55 });
  const bar = (w, h, px, py) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, D), wood); m.position.set(px, py, D / 2); m.castShadow = true; g.add(m); };
  bar(W + 2 * B, B, 0, H / 2 + B / 2); bar(W + 2 * B, B, 0, -H / 2 - B / 2); bar(B, H, -W / 2 - B / 2, 0); bar(B, H, W / 2 + B / 2, 0);
  const backB = new THREE.Mesh(new THREE.BoxGeometry(W, H, 0.02), new THREE.MeshStandardMaterial({ color: 0x111111 })); backB.position.z = 0.01; g.add(backB);
  // a little ledge under the screen with the room number
  const ledge = new THREE.Mesh(new THREE.BoxGeometry(W * 0.55, 0.05, 0.16), wood); ledge.position.set(0, -H / 2 - B - 0.03, 0.08); g.add(ledge);

  const cv = document.createElement('canvas'); cv.width = SW; cv.height = SH; const x = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.encoding = THREE.sRGBEncoding; tex.anisotropy = 4;
  const screenMat = new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.75, roughness: 0.35 });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(W, H), screenMat); screen.position.z = 0.025; g.add(screen);
  walls.add(g);

  // laptop on the desk (local -x end of the back wall), lid open towards the room
  const lap = new THREE.Group(); lap.name = `ProjectLaptop_${index + 1}`;
  const lx = -3.95, lz = side * (Math.abs(face) - 0.75), ly = topAt(walls, lx, lz);
  const shell = new THREE.MeshStandardMaterial({ color: 0xc9ccd1, metalness: 0.6, roughness: 0.35 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.02, 0.32), shell); base.position.y = 0.01; lap.add(base);
  const kb = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.17), new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.8 })); kb.rotation.x = -Math.PI / 2; kb.position.set(0, 0.021, 0.02); lap.add(kb);
  const lid = new THREE.Group(); lid.position.set(0, 0.02, -0.16); lid.rotation.x = -0.28; lap.add(lid);
  const lidM = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.3, 0.014), shell); lidM.position.y = 0.15; lid.add(lidM);
  const lcv = document.createElement('canvas'); lcv.width = 512; lcv.height = 320; const lxc = lcv.getContext('2d');
  const ltex = new THREE.CanvasTexture(lcv); ltex.encoding = THREE.sRGBEncoding;
  const lscreen = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.26), new THREE.MeshStandardMaterial({ map: ltex, emissive: 0xffffff, emissiveMap: ltex, emissiveIntensity: 0.85 })); lscreen.position.set(0, 0.15, 0.0075); lid.add(lscreen);
  lap.position.set(lx, ly ?? 0.75, lz); lap.rotation.y = Math.PI / 2;      // keyboard towards the room (+x)
  lap.scale.setScalar(1.25);
  walls.add(lap);
  // a soft glow so the laptop catches the eye from the camera above
  const halo = new THREE.Mesh(new THREE.CircleGeometry(0.42, 32), new THREE.MeshBasicMaterial({ color: 0x8fd3ff, transparent: true, opacity: 0.22, depthWrite: false }));
  halo.rotation.x = -Math.PI / 2; halo.position.set(lx, (ly ?? 0.75) + 0.005, lz); walls.add(halo);

  let slide = 0, locked = true, video = null, vtex = null, playing = false;
  const imgs = slides.map((src) => { const im = new Image(); im.onload = () => { if (!locked && !playing && imgs[slide] === im) draw(); }; im.src = src; return im; });

  function drawLaptop() {
    lxc.fillStyle = '#0d1117'; lxc.fillRect(0, 0, 512, 320);
    lxc.textAlign = 'center'; lxc.textBaseline = 'middle'; lxc.fillStyle = '#e6edf3';
    lxc.font = `800 86px ui-monospace, Menlo, monospace`; lxc.fillText(locked ? '🔒' : '</>', 256, 120);
    lxc.font = `700 40px ${FONT}`; lxc.fillStyle = media.github && !locked ? '#7ee787' : '#8b949e';
    lxc.fillText(locked ? ui.lockedShort : media.github ? ui.codeOnGithub : ui.codeSoon, 256, 230);
    ltex.needsUpdate = true;
  }
  function draw() {
    if (locked) card(x, { icon: '🔒', title: `${ui.roomWord} ${index + 1}`, lines: [ui.screenLocked1, ui.screenLocked2] });
    else if (!imgs.length) card(x, { icon: '🖥️', title: project.title.replace(/^✏️\s*/, ''), lines: [ui.slidesSoon], tag: ui.inProgress });
    else {
      const im = imgs[slide]; x.fillStyle = '#000'; x.fillRect(0, 0, SW, SH);
      if (im.complete && im.naturalWidth) { const s = Math.min(SW / im.naturalWidth, SH / im.naturalHeight), w = im.naturalWidth * s, h = im.naturalHeight * s; x.drawImage(im, (SW - w) / 2, (SH - h) / 2, w, h); }
      else { x.fillStyle = '#fff'; x.font = `600 40px ${FONT}`; x.textAlign = 'center'; x.fillText('…', SW / 2, SH / 2); }
      if (imgs.length > 1) { const t = `${slide + 1} / ${imgs.length}`; x.font = `700 30px ${FONT}`; const w = x.measureText(t).width + 30; x.fillStyle = 'rgba(0,0,0,.55)'; rounded(x, SW - w - 20, SH - 64, w, 44, 22); x.fill(); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, SW - w / 2 - 20, SH - 42); }
    }
    tex.needsUpdate = true;
  }
  function stopVideo() {
    if (!video) return; video.pause(); playing = false;
    screenMat.map = tex; screenMat.emissiveMap = tex; screenMat.needsUpdate = true; if (api.onChange) api.onChange();
  }
  const api = {
    index, group: g, screen, laptop: lap, media,
    get slide() { return slide; }, get count() { return imgs.length; }, get playing() { return playing; }, get locked() { return locked; },
    hasVideo: () => !!media.video, hasGithub: () => !!media.github,
    setLocked(v) { locked = v; if (v) stopVideo(); draw(); drawLaptop(); },
    go(d) { if (locked || !imgs.length) return; stopVideo(); slide = (slide + d + imgs.length) % imgs.length; draw(); },
    // a video file plays on the screen itself; a web link (YouTube etc.) opens in a new tab
    toggleVideo() {
      if (locked || !media.video) return false;
      if (/^https?:/.test(media.video)) { window.open(media.video, '_blank', 'noopener'); return false; }
      if (playing) { stopVideo(); return false; }
      if (!video) {
        video = document.createElement('video'); video.src = media.video; video.playsInline = true; video.crossOrigin = 'anonymous'; video.loop = false;
        video.addEventListener('ended', stopVideo);
        vtex = new THREE.VideoTexture(video); vtex.encoding = THREE.sRGBEncoding;
      }
      screenMat.map = vtex; screenMat.emissiveMap = vtex; screenMat.needsUpdate = true;
      video.play().catch(() => {}); playing = true; return true;
    },
    stopVideo,
    size: { W: W + 2 * B, H: H + 2 * B },
  };
  draw(); drawLaptop();
  return api;
}
