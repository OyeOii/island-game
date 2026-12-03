// Wind and foliage: one breeze for the whole island. Gusts roll across the island along the wind direction, so trees
// up-wind move first. Jungle canopies get leafy clumps; palm fronds, potted bushes and the new tropical shrubs sway;
// thin white wind lines drift past now and then.
import * as THREE from 'three';

export const WIND = {
  dir: new THREE.Vector2(0.86, 0.51).normalize(),      // the breeze blows this way (x, z) - same everywhere
  time: { value: 0 },
  dir3: new THREE.Vector3(),
};
WIND.dir3.set(WIND.dir.x, 0, WIND.dir.y);

// ---------------------------------------------------------------- shared GLSL
const NOISE = /* glsl */`
float lfHash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float lfNoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(lfHash(i), lfHash(i + vec3(1,0,0)), f.x), mix(lfHash(i + vec3(0,1,0)), lfHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(lfHash(i + vec3(0,0,1)), lfHash(i + vec3(1,0,1)), f.x), mix(lfHash(i + vec3(0,1,1)), lfHash(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;
// wind displacement in world space; mode 0 = canopy/bush (bends with height above its origin), 1 = palm fronds (bends with distance from the crown)
const WIND_VERT = /* glsl */`
uniform float uWindTime; uniform vec2 uWindDir; uniform float uWindAmp; uniform float uWindMode; uniform float uWindBase;
varying vec3 vLeafWorld;
${NOISE}
vec3 windOffset(vec3 wp, vec3 origin){
  float along = dot(wp.xz, uWindDir);
  float phase = along * 0.11 - uWindTime * 1.25;                       // gusts travel down-wind
  float gust = 0.55 + 0.45 * sin(along * 0.023 - uWindTime * 0.31);    // slow strong/soft rhythm across the island
  float sway = (sin(phase) * 0.7 + sin(phase * 2.3 + 1.7) * 0.3) * gust;
  float k;
  if (uWindMode > 0.5) { float r = length(wp.xz - origin.xz); k = r * r; }
  else { k = max(0.0, wp.y - origin.y + uWindBase); }
  vec3 off = vec3(uWindDir.x, 0.0, uWindDir.y) * (0.6 + sway) * k * uWindAmp;          // lean down-wind plus sway
  float flutter = sin(uWindTime * 3.1 + dot(wp, vec3(1.7, 2.3, 1.1))) * (lfNoise(wp * 0.7 + uWindTime * 0.4) - 0.3);
  off.y += flutter * k * uWindAmp * (uWindMode > 0.5 ? 0.9 : 0.35);
  return off;
}
`;

function patchWind(shader, { amp, mode = 0, base = 0 }) {
  Object.assign(shader.uniforms, { uWindTime: WIND.time, uWindDir: { value: WIND.dir }, uWindAmp: { value: amp }, uWindMode: { value: mode }, uWindBase: { value: base } });
  shader.vertexShader = WIND_VERT + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    {
      mat4 wm = modelMatrix;
      #ifdef USE_INSTANCING
        wm = modelMatrix * instanceMatrix;
      #endif
      vec3 wp = (wm * vec4(transformed, 1.0)).xyz;
      vLeafWorld = wp;
      vec3 off = windOffset(wp, wm[3].xyz);
      transformed += inverse(mat3(wm)) * off;
    }`);
}

// leafy canopy: a seamless leaf texture painted once at load, wrapped onto the canopies from three sides (triplanar, no UVs needed).
// Its brightness also bumps the lighting so clumps of leaves catch the sun; a slow tint drifts between yellow-green and deep green.
let leafTex = null;
function leafTexture() {
  if (leafTex) return leafTex;
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'); const rnd = seeded(7);
  x.fillStyle = '#3d4a3a'; x.fillRect(0, 0, N, N);
  const leaf = (cx, cy, len, wid, ang, light) => {
    for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) {                     // draw wrapped so the tile is seamless
      const px = cx + ox, py = cy + oy; if (px < -len || px > N + len || py < -len || py > N + len) continue;
      x.save(); x.translate(px, py); x.rotate(ang);
      const g = x.createLinearGradient(0, -wid, 0, wid); g.addColorStop(0, `hsl(${95 + light * 25},${45 + light * 15}%,${28 + light * 40}%)`); g.addColorStop(1, `hsl(${100 + light * 15},${40 + light * 10}%,${18 + light * 25}%)`);
      x.fillStyle = g; x.beginPath(); x.ellipse(0, 0, len, wid, 0, 0, Math.PI * 2); x.fill();
      x.strokeStyle = `rgba(20,40,15,${0.25 + (1 - light) * 0.2})`; x.lineWidth = 1; x.beginPath(); x.moveTo(-len * 0.9, 0); x.lineTo(len * 0.9, 0); x.stroke();
      x.restore();
    }
  };
  for (let layer = 0; layer < 3; layer++) {                                         // back leaves darker, front leaves lit
    for (let i = 0; i < 700; i++) leaf(rnd() * N, rnd() * N, 9 + rnd() * 9, 4 + rnd() * 3, rnd() * Math.PI, Math.min(1, layer * 0.33 + rnd() * 0.45));
  }
  leafTex = new THREE.CanvasTexture(c); leafTex.wrapS = leafTex.wrapT = THREE.RepeatWrapping; leafTex.encoding = THREE.sRGBEncoding;
  return leafTex;
}
const LEAF_FRAG_PARS = /* glsl */`
varying vec3 vLeafWorld; varying vec3 vLeafNormal; uniform float uLeafScale; uniform sampler2D uLeafTex;
float lfHash3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float lfNoise3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(lfHash3(i), lfHash3(i + vec3(1,0,0)), f.x), mix(lfHash3(i + vec3(0,1,0)), lfHash3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(lfHash3(i + vec3(0,0,1)), lfHash3(i + vec3(1,0,1)), f.x), mix(lfHash3(i + vec3(0,1,1)), lfHash3(i + vec3(1,1,1)), f.x), f.y), f.z); }
vec3 leafPerturb(vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDir){
  vec3 sx = dFdx(surf_pos), sy = dFdy(surf_pos), r1 = cross(sy, surf_norm), r2 = cross(surf_norm, sx);
  float det = dot(sx, r1) * faceDir; vec3 grad = sign(det) * (dHdxy.x * r1 + dHdxy.y * r2);
  return normalize(abs(det) * surf_norm - grad); }
`;
function patchLeafy(shader, { scale = 1.0, bump = 1.0 }) {
  shader.uniforms.uLeafScale = { value: scale }; shader.uniforms.uLeafTex = { value: leafTexture() };
  if (!/varying vec3 vLeafWorld/.test(shader.vertexShader)) {      // leafy without wind (the hill): still needs the world position
    shader.vertexShader = 'varying vec3 vLeafWorld;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLeafWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
  }
  shader.vertexShader = 'varying vec3 vLeafNormal;\n' + shader.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n vLeafNormal = normalize(mat3(modelMatrix) * objectNormal);');
  shader.fragmentShader = LEAF_FRAG_PARS + shader.fragmentShader
    .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 lp = vLeafWorld * uLeafScale * 0.2;
      vec3 bw = pow(abs(normalize(vLeafNormal)), vec3(4.0)); bw /= (bw.x + bw.y + bw.z);
      vec3 lt = texture2D(uLeafTex, lp.zy).rgb * bw.x + texture2D(uLeafTex, lp.xz).rgb * bw.y + texture2D(uLeafTex, lp.xy).rgb * bw.z;
      float leafH = dot(lt, vec3(0.3, 0.59, 0.11));
      float tint = lfNoise3(vLeafWorld * 0.035), clumpV = lfNoise3(vLeafWorld * 0.22);
      float under = smoothstep(-0.5, 0.7, normalize(vLeafNormal).y);        // undersides and deep folds in shade
      diffuseColor.rgb *= mix(vec3(0.42), lt * 2.0, 0.85);
      diffuseColor.rgb *= mix(0.62, 1.05, under) * mix(0.82, 1.1, clumpV);
      diffuseColor.rgb *= mix(vec3(0.86, 0.98, 0.8), vec3(1.1, 1.05, 0.78), tint);
      diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), diffuseColor.rgb, 0.8);   // a touch less saturated`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      normal = leafPerturb(-vViewPosition, normal, vec2(dFdx(leafH), dFdy(leafH)) * ${bump.toFixed(2)}, faceDirection);`);
}

export function windMaterial(mat, opts) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, r) => { if (prev) prev(shader, r); if (opts.amp) patchWind(shader, opts); if (opts.leafy) patchLeafy(shader, opts.leafy); };
  mat.customProgramCacheKey = () => `wind:${opts.amp}:${opts.mode || 0}:${opts.base || 0}:${opts.leafy ? opts.leafy.scale : 'x'}`;
  mat.needsUpdate = true;
  return mat;
}

// ---------------------------------------------------------------- lumpy canopies
// the jungle blobs were plain spheres: give every tree its own cauliflower outline of leaf clumps (upper half only, so nothing hangs lower)
function seeded(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
export function lumpyCanopy(mesh, seed, mergeVertices) {
  const rnd = seeded(seed * 9973 + 17);
  let g = new THREE.IcosahedronGeometry(1, 5); g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g);
  const bumps = [];
  for (let i = 0; i < 11; i++) {
    const v = new THREE.Vector3(rnd() * 2 - 1, rnd() * 1.2 - 0.25, rnd() * 2 - 1).normalize();
    bumps.push({ v, a: 0.07 + rnd() * 0.12, w: 0.18 + rnd() * 0.2 });
  }
  const p = g.attributes.position, n = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    n.fromBufferAttribute(p, i).normalize();
    let r = 0.93;
    for (const b of bumps) { const d = 1 - n.dot(b.v); r += b.a * Math.exp(-(d * d) / (b.w * b.w * 0.5)); }
    r += (Math.sin(n.x * 9 + seed) * Math.sin(n.y * 11 + seed * 0.7) * Math.sin(n.z * 10 - seed)) * 0.035;
    if (n.y < -0.2) r *= 0.94 + 0.06 * (1 + n.y);            // tuck the underside in a little
    p.setXYZ(i, n.x * r, n.y * r, n.z * r);
  }
  g.computeVertexNormals(); g.computeBoundingSphere(); g.computeBoundingBox();
  mesh.geometry = g;
}

// ---------------------------------------------------------------- tropical shrubs (instanced)
function shrubGeometry(kind) {
  const pos = [], col = [], idx = [];
  const rnd = seeded(kind === 'ti' ? 11 : 5);
  const blades = kind === 'ti' ? 11 : 16, segs = 7;
  const base = kind === 'ti' ? new THREE.Color(0x3a1424) : new THREE.Color(0x1f5a1c);
  const tip = kind === 'ti' ? new THREE.Color(0xb3244a) : new THREE.Color(0x6fb83a);
  const mid = kind === 'ti' ? new THREE.Color(0x7a1e45) : new THREE.Color(0x3f8a2a);
  for (let b = 0; b < blades; b++) {
    const ang = (b / blades) * Math.PI * 2 + rnd() * 0.5, len = (kind === 'ti' ? 0.75 : 0.9) + rnd() * 0.55, rise = 0.95 + rnd() * 0.5;
    const width = kind === 'ti' ? 0.11 : 0.085, dx = Math.cos(ang), dz = Math.sin(ang), sx = -dz, sz = dx;
    const start = pos.length / 3;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const out = len * t, up = rise * Math.sin(t * Math.PI * 0.62) * len - t * t * 0.35 * len;      // arches up then droops
      const w = width * Math.sin(Math.PI * Math.min(1, t * 1.08 + 0.04)) * (kind === 'ti' ? 1.1 : 1);
      const cx = dx * out, cz = dz * out, cy = up + 0.05;
      const c = t < 0.5 ? base.clone().lerp(mid, t * 2) : mid.clone().lerp(tip, (t - 0.5) * 2);
      for (const side of [-1, 1]) { pos.push(cx + sx * w * side, cy + w * 0.25, cz + sz * w * side); col.push(c.r, c.g, c.b); }
    }
    for (let s = 0; s < segs; s++) { const a = start + s * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  g.computeVertexNormals(); return g;
}
// places: sand cells along the jungle edge, away from things the player needs to see or reach
export function createShrubs(scene, { cells, groundAt, trees, avoid }) {
  const edge = [];
  for (const [x, z] of cells) {
    let near = false;
    for (const t of trees) { const d = Math.hypot(t.x - x, t.z - z); if (d < t.r + 3.5 && d > t.r * 0.55) { near = true; break; } }
    if (near && !avoid.some((a) => Math.hypot(a.x - x, a.z - z) < 3.2)) edge.push([x, z]);
  }
  const rnd = seeded(42), out = [];
  const make = (kind, count) => {
    const mat = windMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.7 }), { amp: kind === 'ti' ? 0.12 : 0.15, base: 0 });
    const m = new THREE.InstancedMesh(shrubGeometry(kind), mat, count); m.castShadow = true; m.receiveShadow = true; m.name = `Shrubs_${kind}`;
    const d = new THREE.Object3D(); let n = 0;
    for (let tries = 0; n < count && tries < count * 40 && edge.length; tries++) {
      const [x, z] = edge[Math.floor(rnd() * edge.length)];
      if (out.some(([ox, oz]) => Math.hypot(ox - x, oz - z) < 1.4)) continue;
      out.push([x, z]);
      const jx = x + (rnd() - 0.5) * 0.4, jz = z + (rnd() - 0.5) * 0.4;
      d.position.set(jx, groundAt(jx, jz) - 0.03, jz); d.rotation.set(0, rnd() * 6.28, 0); d.scale.setScalar(0.75 + rnd() * 0.65); d.updateMatrix();
      m.setMatrixAt(n++, d.matrix);
    }
    m.count = n; m.instanceMatrix.needsUpdate = true; m.frustumCulled = false; scene.add(m); return m;
  };
  return [make('fern', 70), make('ti', 30)];
}

// ---------------------------------------------------------------- white wind lines
// buildings the wind lines must not enter: oriented boxes (centre x/z, local x axis, half sizes, top height), set once the island has loaded
const BLOCK_MAX = 10;
const blockers = { uBA: { value: Array.from({ length: BLOCK_MAX }, () => new THREE.Vector4()) }, uBB: { value: Array.from({ length: BLOCK_MAX }, () => new THREE.Vector4()) }, uBN: { value: 0 } };
export function setWindBlockers(list) {
  list.slice(0, BLOCK_MAX).forEach((b, i) => { blockers.uBA.value[i].set(b.x, b.z, b.ax, b.az); blockers.uBB.value[i].set(b.hx, b.hz, b.y0, b.y1); });
  blockers.uBN.value = Math.min(list.length, BLOCK_MAX);
}
export function createWindStreaks(scene, count = 7) {
  const SEG = 80, pos = [], side = [], s = [], idx = [];
  for (let i = 0; i <= SEG; i++) for (const sd of [-1, 1]) { pos.push(0, 0, 0); side.push(sd); s.push(i / SEG); }
  for (let i = 0; i < SEG; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('side', new THREE.Float32BufferAttribute(side, 1)); geo.setAttribute('s', new THREE.Float32BufferAttribute(s, 1)); geo.setIndex(idx);
  const streaks = [];
  for (let i = 0; i < count; i++) {
    const u = { ...blockers, uStart: { value: new THREE.Vector3() }, uDir: { value: WIND.dir3.clone() }, uLen: { value: 8 }, uWidth: { value: 0.05 }, uLife: { value: 1 }, uTime: WIND.time,
                uPhase: { value: Math.random() * 6 }, uCurl: { value: 0.3 }, uOpacity: { value: 0.55 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: /* glsl */`
        attribute float side; attribute float s; uniform vec3 uStart, uDir; uniform float uLen, uWidth, uTime, uPhase, uCurl, uLife; varying float vS; varying float vEdge; varying vec3 vW;
        void main(){
          vec3 across = normalize(vec3(-uDir.z, 0.0, uDir.x));
          float head = uLife * 1.35;                               // the line draws itself in, then trails away
          float w = s * uLen;
          vec3 p = uStart + uDir * w + vec3(0.0, sin(s * 9.0 + uTime * 1.6 + uPhase) * uCurl, 0.0) + across * sin(s * 5.0 + uTime * 0.9 + uPhase) * uCurl * 1.3;
          vec3 toCam = normalize(cameraPosition - p);
          vec3 tangent = normalize(uDir + vec3(0.0, cos(s * 9.0 + uTime * 1.6 + uPhase) * uCurl * 9.0 / uLen, 0.0));
          vec3 sideV = normalize(cross(tangent, toCam));
          p += sideV * side * uWidth * sin(3.14159 * s);
          vS = s; vEdge = side; vW = p;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform float uLife, uOpacity; varying float vS; varying float vEdge; varying vec3 vW;
        uniform vec4 uBA[${BLOCK_MAX}]; uniform vec4 uBB[${BLOCK_MAX}]; uniform int uBN;
        float outside(){                                             // 0 inside any building, fading to 1 just outside its walls
          float k = 1.0;
          for (int i = 0; i < ${BLOCK_MAX}; i++) { if (i >= uBN) break;
            vec2 d = vW.xz - uBA[i].xy, ax = uBA[i].zw, az = vec2(-ax.y, ax.x);
            vec2 q = abs(vec2(dot(d, ax), dot(d, az))) - uBB[i].xy;
            float inside = max(q.x, q.y);                            // < 0 within the footprint
            if (vW.y > uBB[i].z && vW.y < uBB[i].w) k = min(k, smoothstep(-0.2, 0.3, inside));
          }
          return k; }
        void main(){
          float head = uLife * 1.7, tail = head - 1.05;                 // a moving window: the line draws itself in, then trails away
          float a = smoothstep(tail, tail + 0.3, vS) * (1.0 - smoothstep(head - 0.25, head, vS));
          a *= smoothstep(0.0, 0.08, vS) * (1.0 - smoothstep(0.92, 1.0, vS));
          float e = abs(vEdge);                                          // white core, a soft grey-blue rim so it reads on white sand too
          vec3 col = mix(vec3(1.0), vec3(0.6, 0.7, 0.8), smoothstep(0.35, 1.0, e));
          gl_FragColor = vec4(col, a * uOpacity * (1.0 - 0.3 * smoothstep(0.7, 1.0, e)) * outside());
        }`,
    });
    const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.visible = false; m.renderOrder = 5; scene.add(m);
    streaks.push({ m, u, t: 0, life: 0, wait: 0.5 + i * 1.3 + Math.random() * 2, speed: 2.5 });
  }
  const tmp = new THREE.Vector3(), fwd = new THREE.Vector3(), right = new THREE.Vector3();
  return {
    streaks,
    update(dt, focus, light = 1, camera = null) {
      for (const st of streaks) {
        if (st.wait > 0) { st.wait -= dt; if (st.wait <= 0) {          // spawn up-wind of the player, drifting across the view
          // somewhere in front of the camera, starting a little up-wind so it drifts across the view
          if (camera) { camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize(); right.set(-fwd.z, 0, fwd.x);
            const dist = 7 + Math.random() * 14; tmp.copy(camera.position).addScaledVector(fwd, dist).addScaledVector(right, (Math.random() - 0.5) * dist * 0.9); }
          else { const ang = Math.random() * Math.PI * 2, r = 4 + Math.random() * 16; tmp.set(focus.x + Math.cos(ang) * r, 0, focus.z + Math.sin(ang) * r); }
          st.u.uLen.value = 6 + Math.random() * 7; tmp.addScaledVector(WIND.dir3, -st.u.uLen.value * 0.6);
          st.u.uStart.value.set(tmp.x, focus.y + 1.6 + Math.random() * 3.8, tmp.z);
          st.u.uWidth.value = 0.08 + Math.random() * 0.06; st.u.uCurl.value = 0.15 + Math.random() * 0.35;
          st.u.uPhase.value = Math.random() * 6; st.life = 4.5 + Math.random() * 3; st.t = 0; st.speed = 2.2 + Math.random() * 1.5; st.m.visible = true;
        } continue; }
        st.t += dt; st.u.uStart.value.addScaledVector(WIND.dir3, st.speed * dt);
        st.u.uLife.value = st.t / st.life; st.u.uOpacity.value = 0.95 * (0.3 + 0.7 * light);
        if (st.t >= st.life) { st.m.visible = false; st.wait = 2 + Math.random() * 5; }
      }
    },
  };
}
