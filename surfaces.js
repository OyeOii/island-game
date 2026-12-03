// Surface detail without UVs: plank decks on the jetty and walkways, ringed bark on the coconut palms.
import * as THREE from 'three';

const NOISE = /* glsl */`
float sfHash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float sfHash1(float n){ return fract(sin(n * 127.1) * 43758.5453); }
float sfNoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(sfHash(i), sfHash(i + vec3(1,0,0)), f.x), mix(sfHash(i + vec3(0,1,0)), sfHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(sfHash(i + vec3(0,0,1)), sfHash(i + vec3(1,0,1)), f.x), mix(sfHash(i + vec3(0,1,1)), sfHash(i + vec3(1,1,1)), f.x), f.y), f.z); }
vec3 sfPerturb(vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDir){
  vec3 sx = dFdx(surf_pos), sy = dFdy(surf_pos), r1 = cross(sy, surf_norm), r2 = cross(surf_norm, sx);
  float det = dot(sx, r1) * faceDir; vec3 grad = sign(det) * (dHdxy.x * r1 + dHdxy.y * r2);
  return normalize(abs(det) * surf_norm - grad); }
`;

// ---------------------------------------------------------------- planked decks
// boards 22 cm wide run across the walkway; each board has its own shade, grain along its length, dark gaps between boards
// and staggered end joints. uAxis = the walkway's long direction (world x, z).
function plankMaterial(base, axis, hole) {
  const m = base.clone();
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uAxis = { value: axis }; sh.uniforms.uHole = { value: hole || new THREE.Vector4(0, 0, 0, 0) };
    sh.vertexShader = 'varying vec3 vDeckWorld;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vDeckWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'uniform vec2 uAxis; uniform vec4 uHole; varying vec3 vDeckWorld;\n' + NOISE + sh.fragmentShader
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if (uHole.z > 0.0) { vec2 h = abs(vDeckWorld.xz - uHole.xy); if (max(max(h.x, h.y), (h.x + h.y) * 0.70710678) < uHole.z && vDeckWorld.y > uHole.w) discard; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float u = dot(vDeckWorld.xz, uAxis) / 0.22;                         // across the boards
        float v = dot(vDeckWorld.xz, vec2(-uAxis.y, uAxis.x));               // along a board
        float id = floor(u), f = fract(u);
        float L = 2.6, off = sfHash1(id) * L, seg = floor((v + off) / L), fv = fract((v + off) / L);
        // fade the fine detail far away / at grazing angles, where boards shrink to a few pixels and would shimmer (moire)
        float wu = fwidth(u), wv = fwidth(v / L);
        float fadeG = 1.0 - smoothstep(0.12, 0.42, wu), fadeU = 1.0 - smoothstep(0.35, 1.1, wu), fadeV = 1.0 - smoothstep(0.012, 0.05, wv);
        float gap = mix(1.0, smoothstep(0.0, 0.05 + wu, f) * (1.0 - smoothstep(0.95 - wu, 1.0, f)), fadeG);
        float joint = mix(1.0, smoothstep(0.0, 0.008 + wv, fv) * (1.0 - smoothstep(0.992 - wv, 1.0, fv)), fadeV);
        float tone = 0.8 + 0.34 * sfHash1(id * 3.7 + seg * 11.3);
        float grain = mix(0.5, sfNoise(vec3(f * 3.0, v * 0.7, id)) * 0.75 + sfNoise(vec3(f * 9.0, v * 1.6, id + 7.0)) * 0.25, fadeU);
        tone = mix(0.97, tone, fadeU);
        float worn = sfNoise(vDeckWorld * 0.6);
        float deckH = gap * joint * (0.7 + grain * 0.3);
        diffuseColor.rgb *= tone * mix(0.86, 1.08, grain) * mix(0.92, 1.05, worn);
        diffuseColor.rgb *= mix(mix(0.8, 0.28, fadeG), 1.0, gap * joint);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = sfPerturb(-vViewPosition, normal, vec2(dFdx(deckH), dFdy(deckH)) * 0.9, faceDirection);`);
  };
  m.customProgramCacheKey = () => 'planks';
  return m;
}
export function plankDecks(root) {
  const re = /^(Jetty_(Main_A|Main_B|West|East|FarWest)|Walkway_.*|Octagon_Deck)$/;
  const size = new THREE.Vector3(), ex = new THREE.Vector3(), ez = new THREE.Vector3();
  let n = 0;
  root.traverse((o) => {
    if (!o.isMesh || !re.test(o.name)) return;
    // the decks are scaled cubes: measure each side after the object's own stretch and turn, and take the longer one
    o.geometry.computeBoundingBox(); o.geometry.boundingBox.getSize(size); o.updateWorldMatrix(true, false);
    ex.setFromMatrixColumn(o.matrixWorld, 0).multiplyScalar(size.x); ez.setFromMatrixColumn(o.matrixWorld, 2).multiplyScalar(size.z);
    const lx = Math.hypot(ex.x, ex.z), lz = Math.hypot(ez.x, ez.z), long = lx >= lz ? ex : ez;
    const axis = new THREE.Vector2(long.x, long.z).normalize();
    // the great hall's deck runs on under the light indoor floor: cut the boards out inside the octagon (top face only)
    let hole = null;
    if (o.name === 'Octagon_Deck') { const f = root.getObjectByName('Octagon_Floor');
      if (f) { const fb = new THREE.Box3().setFromObject(f), c = fb.getCenter(new THREE.Vector3()); hole = new THREE.Vector4(c.x, c.z, (fb.max.x - fb.min.x) / 2 - 0.05, fb.min.y - 0.2); } }
    o.material = plankMaterial(o.material, axis, hole);
    // where two decks overlap (jetty crossings, walkway ends, the ramp) their tops are at the same height and flicker (z-fighting):
    // a fixed priority decides which one is drawn on top, so a crossing shows one clean set of boards
    const prio = /^Octagon_Deck$/.test(o.name) ? 4 : /^Jetty_Main/.test(o.name) ? 3 : /^Jetty_/.test(o.name) ? 2 : /Ramp/.test(o.name) ? 0 : 1;
    o.material.polygonOffset = true; o.material.polygonOffsetFactor = -prio; o.material.polygonOffsetUnits = -prio * 4;
    n++;
  });
  return n;
}

// Round landings where jetties meet (the four-way crossing in front of the great hall, and the end of the far-west jetty
// in front of the Cat Room). The decks overlap there; a round platform, 1 cm higher, covers the overlap and the boards
// run in rings, so every jetty simply ends at the edge of a circle.
function deckEnds(o) {
  const g = o.geometry; g.computeBoundingBox(); const bb = g.boundingBox, c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
  o.updateWorldMatrix(true, false);
  const ax = new THREE.Vector3().setFromMatrixColumn(o.matrixWorld, 0).multiplyScalar(sz.x), az = new THREE.Vector3().setFromMatrixColumn(o.matrixWorld, 2).multiplyScalar(sz.z);
  const alongX = Math.hypot(ax.x, ax.z) >= Math.hypot(az.x, az.z), e1 = c.clone(), e2 = c.clone();
  if (alongX) { e1.x = bb.min.x; e2.x = bb.max.x; } else { e1.z = bb.min.z; e2.z = bb.max.z; }
  const ends = [o.localToWorld(e1), o.localToWorld(e2)];
  ends.halfW = Math.min(Math.hypot(ax.x, ax.z), Math.hypot(az.x, az.z)) / 2;
  return ends;
}
// the two corners of a deck at the end nearest to point p, plus the direction from that end back along the deck
function endCorners(o, p) {
  const e = deckEnds(o), near = e[0].distanceTo(p) < e[1].distanceTo(p) ? e[0] : e[1], far = near === e[0] ? e[1] : e[0];
  const dir = new THREE.Vector2(far.x - near.x, far.z - near.z).normalize(), perp = new THREE.Vector2(-dir.y, dir.x);
  return { end: near, dir, corners: [-1, 1].map((k) => new THREE.Vector2(near.x + perp.x * e.halfW * k, near.z + perp.y * e.halfW * k)) };
}
// smallest circle (searched on a 5 cm grid) that holds all the points
function coverCircle(pts) {
  const c0 = pts.reduce((a, q) => a.add(q), new THREE.Vector2()).multiplyScalar(1 / pts.length);
  let best = { c: c0, r: Infinity };
  for (let dx = -1.5; dx <= 1.5; dx += 0.05) for (let dz = -1.5; dz <= 1.5; dz += 0.05) {
    const c = new THREE.Vector2(c0.x + dx, c0.y + dz), r = Math.max(...pts.map((q) => q.distanceTo(c)));
    if (r < best.r) best = { c, r };
  }
  return best;
}
function ringMaterial(base, center) {
  const m = base.clone(); m.polygonOffset = true; m.polygonOffsetFactor = -8; m.polygonOffsetUnits = -40;   // above the jetty decks it covers (they carry their own offsets)
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uC = { value: center };
    sh.vertexShader = 'varying vec3 vRingW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRingW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'uniform vec2 uC; varying vec3 vRingW;\n' + NOISE + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 d = vRingW.xz - uC; float r = length(d), ang = atan(d.y, d.x);
        float u = r / 0.22, id = floor(u), f = fract(u);                     // one ring of boards every 22 cm
        float v = ang * max(r, 0.3);                                          // arc length along the ring
        float L = 1.6, off = sfHash1(id) * L, seg = floor((v + off) / L), fv = fract((v + off) / L);
        float wu = fwidth(u), wv = fwidth(v / L);
        float fadeG = 1.0 - smoothstep(0.12, 0.42, wu), fadeV = 1.0 - smoothstep(0.012, 0.05, wv);
        float hub = step(r, 0.55);                                            // a solid round medallion in the middle
        float gap = mix(1.0, smoothstep(0.0, 0.06 + wu, f) * (1.0 - smoothstep(0.94 - wu, 1.0, f)), fadeG * (1.0 - hub));
        float joint = mix(1.0, smoothstep(0.0, 0.01 + wv, fv) * (1.0 - smoothstep(0.99 - wv, 1.0, fv)), fadeV * (1.0 - hub));
        float tone = mix(0.8 + 0.34 * sfHash1(id * 3.7 + seg * 11.3), 0.88, hub);
        float grain = sfNoise(vec3(f * 3.0, v * 0.7, id)) * 0.75 + sfNoise(vec3(f * 9.0, v * 1.6, id + 7.0)) * 0.25;
        grain = mix(grain, sfNoise(vec3(r * 14.0, 0.0, 3.0)), hub);           // the medallion shows end grain rings
        float worn = sfNoise(vRingW * 0.6);
        float deckH = gap * joint * (0.7 + grain * 0.3);
        diffuseColor.rgb *= tone * mix(0.86, 1.08, grain) * mix(0.92, 1.05, worn);
        diffuseColor.rgb *= mix(mix(0.8, 0.28, fadeG), 1.0, gap * joint);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = sfPerturb(-vViewPosition, normal, vec2(dFdx(deckH), dFdy(deckH)) * 0.9, faceDirection);`);
  };
  m.customProgramCacheKey = () => 'ringdeck';
  return m;
}
export function roundLandings(root) {
  const get = (n) => root.getObjectByName(n), out = [];
  const mainA = get('Jetty_Main_A'), far = get('Jetty_FarWest'), walk = get('Walkway_Pavilion');
  const spots = [];
  if (mainA) { const [p, q] = deckEnds(mainA); spots.push({ key: 'crossing', c: p.z > q.z ? p : q, r: 3.2, from: mainA }); }   // the crossing: main A's far end
  if (far && walk) {   // in front of the Cat Room: a circle over the joint between the far-west jetty's end and the walkway's start
    const w = new THREE.Box3().setFromObject(walk).getCenter(new THREE.Vector3());
    const jf = endCorners(far, w), jw = endCorners(walk, jf.end);
    const { c, r } = coverCircle([...jf.corners, ...jw.corners]);
    spots.push({ key: 'catroom', c: new THREE.Vector3(c.x, 0, c.y), r: r + 0.3, from: far, dirs: { jetty: jf.dir, walkway: jw.dir } });
  }
  const postMat = (get('Jetty_Main_A_Posts') || {}).material || new THREE.MeshStandardMaterial({ color: 0x5b4a3a });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.8 });
  for (const { key, c, r, from, dirs } of spots) {
    const top = new THREE.Box3().setFromObject(from).max.y + 0.01, T = 0.16;
    const g = new THREE.Group(); g.name = 'Jetty_RoundLanding'; g.position.set(c.x, 0, c.z);
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(r, r, T, 72), ringMaterial(from.material, new THREE.Vector2(c.x, c.z)));
    deck.position.y = top - T / 2; deck.castShadow = deck.receiveShadow = true; deck.name = 'Jetty_RoundLanding_Deck'; g.add(deck);
    // a darker timber rim round the edge
    const rim = new THREE.Mesh(new THREE.TorusGeometry(r, 0.07, 8, 96), rimMat); rim.rotation.x = Math.PI / 2; rim.position.y = top - 0.03; rim.castShadow = true; g.add(rim);
    // posts under the rim, down into the water
    const n = Math.round(r * 3);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.3, post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 4, 8), postMat);
      post.position.set(Math.cos(a) * (r - 0.25), top - T - 2, Math.sin(a) * (r - 0.25)); post.castShadow = true; g.add(post);
    }
    root.add(g);
    out.push({ key, x: c.x, z: c.z, r, top, deck, dirs });
  }
  return out;
}

// ---------------------------------------------------------------- coconut palm trunks
// a rounder trunk with a flared foot and a slight swelling at every leaf scar; the bark shows the scar rings, fibres between them,
// and a lighter, greyer tone low down where the sun and salt have bleached it
export function barkTrunks(root) {
  let n = 0, mat = null;
  root.traverse((o) => {
    if (!o.isMesh || !/^Palm_\d+_Trunk$/.test(o.name)) return;
    const g = o.geometry; g.computeBoundingBox();
    const bb = g.boundingBox, h = bb.max.y - bb.min.y;
    const pos = g.attributes.position; let rb = 0, rt = 0; const cx = (bb.min.x + bb.max.x) / 2, cz = (bb.min.z + bb.max.z) / 2;
    for (let i = 0; i < pos.count; i++) { const r = Math.hypot(pos.getX(i) - cx, pos.getZ(i) - cz); if (pos.getY(i) < bb.min.y + h * 0.5) rb = Math.max(rb, r); else rt = Math.max(rt, r); }
    const cyl = new THREE.CylinderGeometry(rt, rb, h, 16, 60, true); const p = cyl.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) + h / 2;                                       // 0 at the foot
      const ring = Math.pow(Math.abs(Math.sin(y * Math.PI * 6.5)), 6) * 0.06; // a little swelling at each leaf scar
      const flare = 1 + 0.45 * Math.exp(-y / 0.45);                      // the foot spreads into the sand
      const k = flare + ring;
      p.setXYZ(i, p.getX(i) * k + cx, p.getY(i) + bb.min.y + h / 2, p.getZ(i) * k + cz);
    }
    cyl.computeVertexNormals();
    o.geometry = cyl;
    if (!mat) mat = barkMaterial(o.material);
    o.material = mat; n++;
  });
  return n;
}
function barkMaterial(base) {
  const m = base.clone(); m.color = new THREE.Color(0xa88a68); m.map = null; m.emissive = new THREE.Color(0x1c1209);   // warm in the shade too, not teal m.roughness = 0.95; m.side = THREE.FrontSide;
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying vec3 vBark;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vBark = vec3(atan(position.z, position.x), position.y, 0.0);');
    sh.fragmentShader = 'varying vec3 vBark;\n' + NOISE + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float ang = vBark.x, y = vBark.y;
        float wob = sfNoise(vec3(ang * 1.5, y * 0.8, 3.0)) * 0.35;
        float r = fract(y * 6.5 + wob);                                     // leaf-scar rings, slightly wavy
        float scar = smoothstep(0.0, 0.07, r) * (1.0 - smoothstep(0.82, 1.0, r));
        float fib = sfNoise(vec3(ang * 5.0, y * 9.0, 1.0)) * 0.7 + sfNoise(vec3(ang * 11.0, y * 20.0, 5.0)) * 0.3;
        float blotch = sfNoise(vec3(ang * 2.0, y * 1.3, 9.0));
        float barkH = scar * 0.75 + fib * 0.25;
        vec3 low = vec3(1.12, 1.08, 1.02), high = vec3(0.9, 0.82, 0.72);   // bleached grey near the sand, browner up top
        diffuseColor.rgb *= mix(low, high, smoothstep(0.5, 6.0, y));
        diffuseColor.rgb *= mix(0.52, 1.0, scar) * mix(0.93, 1.05, fib) * mix(0.95, 1.04, blotch);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = sfPerturb(-vViewPosition, normal, vec2(dFdx(barkH), dFdy(barkH)) * 1.4, faceDirection);`);
  };
  m.customProgramCacheKey = () => 'bark';
  return m;
}
