// Room 1: a locked sliding door with a wall terminal beside it ("Hack the door").
// The door sits in the gap of the room's wall; until it is hacked the walk-grid cells in the doorway are switched off.
import * as THREE from 'three';

function rays(walls) {
  const rc = new THREE.Raycaster(), V = THREE.Vector3;
  const down = (x, z) => { const o = walls.localToWorld(new V(x, 3.2, z)), d = walls.localToWorld(new V(x, -1, z)).sub(o).normalize(); rc.set(o, d); rc.far = 6; return rc.intersectObject(walls, false)[0]; };
  const across = (x, y, fromZ, toZ) => { const o = walls.localToWorld(new V(x, y, fromZ)), d = walls.localToWorld(new V(x, y, toZ)).sub(o).normalize(); rc.set(o, d); rc.far = Math.abs(toZ - fromZ); const h = rc.intersectObject(walls, false)[0]; return h ? walls.worldToLocal(h.point.clone()).z : null; };
  return { down, across };
}

function screenTexture() {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 384; const x = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.encoding = THREE.sRGBEncoding;
  const draw = (open, t = 0) => {
    x.fillStyle = '#05140c'; x.fillRect(0, 0, 512, 384);
    x.fillStyle = 'rgba(0,255,120,.05)'; for (let j = 0; j < 384; j += 6) x.fillRect(0, j, 512, 2);
    x.font = '700 44px ui-monospace, Menlo, Consolas, monospace'; x.textAlign = 'left'; x.textBaseline = 'middle';
    x.fillStyle = open ? '#59ff9c' : '#ff5f56'; x.fillText(open ? 'ACCESS' : 'LOCKED', 36, 70); x.fillText(open ? 'GRANTED' : '', 36, 122);
    x.fillStyle = '#59ff9c'; x.font = '700 40px ui-monospace, Menlo, Consolas, monospace';
    if (!open) { x.fillText('> hack the', 36, 200); x.fillText('  door' + (Math.floor(t * 2) % 2 ? '_' : ' '), 36, 250); }
    else x.fillText('> welcome :)', 36, 220);
    x.fillStyle = 'rgba(89,255,156,.5)'; x.font = '600 26px ui-monospace, Menlo, monospace'; x.fillText('OYEOII-DOOR v1.0', 36, 340);
    tex.needsUpdate = true;
  };
  return { tex, draw };
}

export function buildDoor(walls, nav, { label } = {}) {
  walls.updateMatrixWorld(true);
  const { down, across } = rays(walls);
  // which side has the doorway, and how wide is it
  const gapAt = (zs) => { const xs = []; for (let x = -3; x <= 3.001; x += 0.05) if (!down(x, zs * 3.5)) xs.push(x); return xs; };
  const gp = gapAt(1), gm = gapAt(-1), side = gp.length > gm.length ? 1 : -1, xs = side > 0 ? gp : gm;
  const gx0 = Math.min(...xs), gx1 = Math.max(...xs), gw = gx1 - gx0, gc = (gx0 + gx1) / 2;
  // wall faces (inside and outside) at the doorway's edge
  const inner = across(gx1 + 0.3, 1.2, 0, side * 5) ?? side * 3.4, outer = across(gx1 + 0.3, 1.2, side * 5.5, 0) ?? side * 3.6;
  const zMid = (inner + outer) / 2, thick = Math.max(0.06, Math.abs(outer - inner));
  // wall height: highest wall point next to the door
  let wallTop = 2.4; { const h = down(gx1 + 0.3, zMid); if (h) wallTop = walls.worldToLocal(h.point.clone()).y; }
  const H = Math.min(2.35, wallTop - 0.05);

  const g = new THREE.Group(); g.name = 'Room1_Door'; walls.add(g);
  // four slatted teak leaves on two tracks (telescoping sliding door): they stack at both edges of the doorway when open
  const wood = new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: 0.6 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x3b2413, roughness: 0.7 });
  const panels = [], lw = gw / 4 + 0.03;
  for (let i = 0; i < 4; i++) {
    const p = new THREE.Group(), s = i < 2 ? -1 : 1, inner = i === 1 || i === 2;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(lw, H, 0.045), wood); slab.position.y = H / 2; slab.castShadow = true; p.add(slab);
    for (let k = 0; k < 7; k++) { const sl = new THREE.Mesh(new THREE.BoxGeometry(lw - 0.1, 0.035, 0.065), dark); sl.position.y = 0.25 + k * (H - 0.5) / 6; p.add(sl); }
    if (inner) { const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.4, 0.09), new THREE.MeshStandardMaterial({ color: 0xc9b37a, metalness: 0.8, roughness: 0.3 })); handle.position.set(-s * (lw / 2 - 0.07), 1.05, 0); p.add(handle); }
    p.userData.closedX = gx0 + (i + 0.5) * gw / 4;
    p.userData.openX = s < 0 ? gx0 + gw / 8 + (inner ? 0.06 : 0) : gx1 - gw / 8 - (inner ? 0.06 : 0);
    p.position.set(p.userData.closedX, 0, zMid + (inner ? side * 0.07 : 0)); g.add(p); panels.push(p);
  }
  // red / green light bar over the doorway
  const lightMat = new THREE.MeshStandardMaterial({ color: 0xff3b30, emissive: 0xff3b30, emissiveIntensity: 1.6 });
  const bar = new THREE.Mesh(new THREE.BoxGeometry(gw * 0.6, 0.05, 0.05), lightMat); bar.position.set(gc, H + 0.04, outer + side * 0.03); g.add(bar);
  // wall terminal on the outside, right of the door (seen from outside)
  const tx = gx1 + 0.42, term = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.38, 0.07), new THREE.MeshStandardMaterial({ color: 0x23262b, metalness: 0.4, roughness: 0.5 })); term.add(box);
  const scr = screenTexture();
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.3), new THREE.MeshStandardMaterial({ map: scr.tex, emissive: 0xffffff, emissiveMap: scr.tex, emissiveIntensity: 1 })); screen.position.z = 0.036; term.add(screen);
  term.position.set(tx, 1.25, outer + side * 0.045); term.rotation.y = side > 0 ? 0 : Math.PI; g.add(term);
  scr.draw(false);
  const glow = new THREE.PointLight(0x59ff9c, 0.6, 2.2, 2); glow.position.copy(term.position).add(new THREE.Vector3(0, 0, side * 0.3)); g.add(glow);

  // where the cat stands to use the terminal (outside, in front of the door)
  const stand = walls.localToWorld(new THREE.Vector3(gc, 0, outer + side * 1.0));
  { const c = nav.nearest(stand.x, stand.z, 2); if (c) { const [x, z] = nav.toWorld(...c); stand.set(x, nav.height(x, z), z); } }
  const termWorld = term.getWorldPosition(new THREE.Vector3());

  // walk grid: switch off the doorway cells while locked
  const cells = new Map();
  for (let x = gx0 - 0.35; x <= gx1 + 0.351; x += 0.2) for (let z = Math.min(inner, outer) - 0.35; z <= Math.max(inner, outer) + 0.351; z += 0.2) {
    const w = walls.localToWorld(new THREE.Vector3(x, 0, z)), [i, j] = nav.toCell(w.x, w.z), k = j * nav.w + i;
    if (i >= 0 && j >= 0 && i < nav.w && j < nav.h && !cells.has(k)) cells.set(k, { val: nav.d[k], edge: x < gx0 + gw / 4 + 0.1 || x > gx1 - gw / 4 - 0.1 });
  }
  let isOpen = false, t = 0, anim = 1;
  const api = {
    group: g, stand, terminal: term, termWorld, side, gap: [gx0, gx1],
    get open() { return isOpen; },
    setOpen(v, instant = false) {
      isOpen = v; anim = instant ? 1 : 0;
      for (const [k, c] of cells) nav.d[k] = v && !c.edge ? c.val : 0;
      lightMat.color.set(v ? 0x34c759 : 0xff3b30); lightMat.emissive.set(v ? 0x34c759 : 0xff3b30);
      scr.draw(v); if (label) label.visible = !v;
    },
    update(dt) {
      t += dt; if (!isOpen && Math.floor(t * 2) !== Math.floor((t - dt) * 2)) scr.draw(false, t);
      if (anim < 1) anim = Math.min(1, anim + dt / 1.6);
      const e = isOpen ? 1 - Math.pow(1 - anim, 3) : 0;
      for (const p of panels) p.position.x = p.userData.closedX + (p.userData.openX - p.userData.closedX) * e;
    },
  };
  api.setOpen(false, true);
  return api;
}
