// Sky, sea waves, shore foam, long-tail boats and the day/night cycle for OYEOII Island.
import * as THREE from 'three';

export const WATER_Y = -0.12;

// ---------------------------------------------------------------- waves (same formula in the shader and in JS)
const WAVES = [  // [dirX, dirZ, wavelength m, amplitude m, speed]
  [1.0, 0.3, 11, 0.055, 1.1],
  [-0.4, 1.0, 17, 0.045, 0.8],
  [0.7, -0.7, 6.5, 0.022, 1.6],
];
export function waveY(x, z, t) {
  let y = 0;
  for (const [dx, dz, L, A, s] of WAVES) { const l = Math.hypot(dx, dz), k = 2 * Math.PI / L; y += A * Math.sin(k * (dx * x + dz * z) / l + t * s); }
  return y;
}
const waveGLSL = `
  vec3 waveH(vec2 p, float t){            // height + d/dx + d/dz
    vec3 r = vec3(0.0);
    ${WAVES.map(([dx, dz, L, A, s]) => { const l = Math.hypot(dx, dz); const kx = (2 * Math.PI / L * dx / l).toFixed(5), kz = (2 * Math.PI / L * dz / l).toFixed(5);
      return `{ float ph = ${kx}*p.x + ${kz}*p.y + t*${s.toFixed(3)}; r.x += ${A.toFixed(4)}*sin(ph); r.y += ${A.toFixed(4)}*${kx}*cos(ph); r.z += ${A.toFixed(4)}*${kz}*cos(ph); }`; }).join('\n    ')}
    return r;
  }`;

// ---------------------------------------------------------------- sky dome (colours are driven by the day/night cycle)
export function createSky(scene) {
  const u = {
    sunDir: { value: new THREE.Vector3(0, 1, 0) }, moonDir: { value: new THREE.Vector3(0, 1, 0) },
    cHorizon: { value: new THREE.Color() }, cPink: { value: new THREE.Color() }, cViolet: { value: new THREE.Color() }, cZenith: { value: new THREE.Color() },
    glow: { value: 0.4 }, sunDisc: { value: 1 }, stars: { value: 0 }, moon: { value: 0 }, time: { value: 0 },
  };
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(6000, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false, uniforms: u,
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform vec3 sunDir, moonDir, cHorizon, cPink, cViolet, cZenith; uniform float glow, sunDisc, stars, moon, time; varying vec3 vDir;
      float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      void main(){
        vec3 d = normalize(vDir); float h = d.y; float s = max(dot(d, normalize(sunDir)), 0.0);
        vec3 horizon = mix(cHorizon, cHorizon * 1.15 + vec3(0.05, 0.04, 0.0), pow(s, 3.0));
        vec3 col = mix(horizon, cPink,   smoothstep(0.02, 0.14, h));
        col      = mix(col,     cViolet, smoothstep(0.12, 0.35, h));
        col      = mix(col,     cZenith, smoothstep(0.30, 0.80, h));
        col += vec3(1.0, 0.6, 0.3) * pow(s, 8.0) * glow + vec3(1.0, 0.93, 0.75) * pow(s, 400.0) * 2.0 * sunDisc;
        if (stars > 0.0 && h > 0.04) {                                   // twinkling star field
          vec3 g = floor(d * 180.0); float r = hash(g);
          if (r > 0.9965) col += vec3(0.9, 0.93, 1.0) * stars * (0.6 + 0.4 * sin(time * 2.0 + r * 60.0)) * smoothstep(0.04, 0.2, h);
        }
        float m = dot(d, normalize(moonDir));
        col += moon * (vec3(0.95, 0.95, 1.0) * smoothstep(0.99955, 0.9997, m) + vec3(0.35, 0.4, 0.6) * pow(max(m, 0.0), 60.0) * 0.6);
        if (h < 0.0) col = mix(horizon * 0.85, horizon * 0.55, smoothstep(0.0, -0.2, h));
        gl_FragColor = vec4(col, 1.0);
      }`,
  }));
  scene.add(mesh);
  return { mesh, u };
}

// ---------------------------------------------------------------- gentle waves on the sea (a see-through layer over the coloured lagoon)
export function createWater(scene, centerZ) {
  const u = { time: { value: 0 }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color(1, 1, 1) }, tint: { value: new THREE.Color(1, 1, 1) }, bright: { value: 1 } };
  const geo = new THREE.PlaneGeometry(1500, 1500, 240, 240); geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, uniforms: u,
    vertexShader: `${waveGLSL}
      uniform float time; varying vec3 vN; varying vec3 vW;
      void main(){
        vec4 w = modelMatrix * vec4(position, 1.0);
        vec3 h = waveH(w.xz, time); w.y += h.x;
        vN = normalize(vec3(-h.y, 1.0, -h.z)); vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      uniform vec3 sunDir, sunCol, tint; uniform float bright; varying vec3 vN; varying vec3 vW;
      void main(){
        vec3 V = normalize(cameraPosition - vW); vec3 N = normalize(vN);
        float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
        vec3 R = reflect(-normalize(sunDir), N); float spec = pow(max(dot(R, V), 0.0), 120.0);
        float crest = smoothstep(0.82, 1.0, N.y) < 0.5 ? 0.0 : 0.0;
        float dist = length(cameraPosition.xz - vW.xz);
        float a = (0.05 + 0.22 * fres) * bright + spec * 0.9;
        a *= 1.0 - smoothstep(450.0, 700.0, dist);                       // fade out far away (hides the square edge)
        gl_FragColor = vec4(tint * (0.55 + 0.45 * fres) * bright + sunCol * spec, clamp(a, 0.0, 0.9));
      }`,
  }));
  mesh.position.set(0, WATER_Y + 0.025, centerZ); mesh.renderOrder = 2;
  scene.add(mesh);
  return { mesh, u };
}

// ---------------------------------------------------------------- shoreline: where the sand meets the sea, measured from the island centre
export function measureShore(groundAt, steps = 180) {
  const out = [];
  for (let i = 0; i < steps; i++) {
    const a = i / steps * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a);
    let r = 30; while (r < 120 && groundAt(dx * r, dz * r) > WATER_Y) r += 0.5;
    out.push({ a, r, dx, dz });
  }
  return out;
}

// ---------------------------------------------------------------- foam washing up and down the beach
export function createFoam(scene, shore, groundAt) {
  const ROWS = 8, N = shore.length, pos = [], uv = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const s = shore[i % N];
    for (let k = 0; k < ROWS; k++) {
      const u = k / (ROWS - 1), r = s.r - 4.0 + u * 5.5, x = s.dx * r, z = s.dz * r;
      pos.push(x, Math.max(groundAt(x, z), WATER_Y) + 0.04, z); uv.push(u, i / N);
    }
  }
  for (let i = 0; i < N; i++) for (let k = 0; k < ROWS - 1; k++) {
    const a = i * ROWS + k, b = (i + 1) * ROWS + k;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
  const u = { time: { value: 0 }, bright: { value: 1 } };
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, uniforms: u,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float time, bright; varying vec2 vUv;
      void main(){
        float ang = vUv.y * 6.2831853;
        float wash = 0.5 + 0.5 * sin(time * 0.75 + sin(ang * 3.0) * 1.3);          // the wave runs up (0) and back (1)
        float front = mix(0.18, 0.62, wash) + 0.03 * sin(ang * 41.0 + time * 1.7) + 0.02 * sin(ang * 97.0 - time);
        float u = vUv.x;
        float line = smoothstep(front - 0.06, front, u) * (1.0 - smoothstep(front, front + 0.05, u));   // bright foam edge
        float sheet = smoothstep(front, front + 0.35, u) * 0.28;                                       // thin water behind it
        float wet = (1.0 - smoothstep(0.0, 0.6, abs(u - front))) * 0.1;
        float a = (line * 0.85 + sheet + wet) * (1.0 - smoothstep(0.85, 1.0, u));
        gl_FragColor = vec4(vec3(1.0) * bright, a * bright);
      }`,
  }));
  mesh.renderOrder = 3; scene.add(mesh);
  return { mesh, u };
}

// ---------------------------------------------------------------- Thai long-tail boats (เรือหางยาว)
function boatGeometry() {
  const L = 9, N = 28, sec = [[-1, 1], [-0.85, 0.35], [-0.45, 0], [0, -0.05], [0.45, 0], [0.85, 0.35], [1, 1]]; // half-section: [x, y] (x * beam, y * depth)
  const pos = [], col = [], idx = [];
  const wood = new THREE.Color(0x8b5a2b), dark = new THREE.Color(0x5c3a1c), stripe = new THREE.Color(0xa86f3a);   // all timber, lighter at the rail
  for (let i = 0; i <= N; i++) {
    const t = i / N, z = (t - 0.5) * L;
    const beam = 0.68 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.05 + 0.02)), 0.6) + 0.05;
    const sheer = 0.55 + 1.25 * Math.pow(Math.max(0, (t - 0.72) / 0.28), 2.2) + 0.12 * Math.pow(Math.max(0, (0.15 - t) / 0.15), 2);
    const depth = 0.55 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.95 + 0.04)), 0.5);
    sec.forEach(([sx, sy], j) => {
      const top = sy === 1;
      pos.push(sx * beam, top ? sheer : sheer - (1 - sy) * (sheer - (-depth)) , z);
      const c = top ? stripe : (j === 1 || j === 5) ? dark : wood; col.push(c.r, c.g, c.b);
    });
  }
  const S = sec.length;
  for (let i = 0; i < N; i++) for (let j = 0; j < S - 1; j++) { const a = i * S + j, b = (i + 1) * S + j; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  // a plank floor (bilge boards) across the inside of the hull, above the wave line, so the sea never shows inside the boat
  const F = 0.24, fp = [], fc = [], fi = [];
  const boardA = new THREE.Color(0x6e4522), boardB = new THREE.Color(0x7d5029);
  for (let i = 0; i <= N; i++) {
    let w = 0;                                                       // half-width of the hull at height F on this station
    for (let j = 3; j < S - 1; j++) {
      const ya = pos[(i * S + j) * 3 + 1], yb = pos[(i * S + j + 1) * 3 + 1], xa = pos[(i * S + j) * 3], xb = pos[(i * S + j + 1) * 3];
      if ((ya - F) * (yb - F) <= 0 && yb !== ya) { w = xa + (xb - xa) * (F - ya) / (yb - ya); break; }
    }
    const z = pos[(i * S) * 3 + 2];
    for (let k = 0; k <= 6; k++) { fp.push(-w + (2 * w * k) / 6, F, z); const c = k % 2 ? boardA : boardB; fc.push(c.r, c.g, c.b); }
  }
  for (let i = 0; i < N; i++) for (let k = 0; k < 6; k++) { const a = i * 7 + k, b = (i + 1) * 7 + k; fi.push(a, a + 1, b, b, a + 1, b + 1); }
  const floor = new THREE.BufferGeometry();
  floor.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); floor.setAttribute('color', new THREE.Float32BufferAttribute(fc, 3)); floor.setIndex(fi); floor.computeVertexNormals();
  return { hull: g, floor };
}
export function createBoats(scene, shore, count = 3, { pinned = [] } = {}) {   // pinned: shore angles (radians) that always get a boat
  const boats = [];
  const { hull: hullGeo, floor: floorGeo } = boatGeometry();
  const hullMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide });
  const plank = new THREE.MeshStandardMaterial({ color: 0x7a4e26, roughness: 0.8 });
  const floorMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  const metal = new THREE.MeshStandardMaterial({ color: 0x5a5f66, roughness: 0.4, metalness: 0.6 });
  const ribbonCols = [0xff4fa3, 0xffd23f, 0x3ad17a, 0xff5a3c, 0x7a5cff];
  // pick shore angles away from the jetty landing (three.js +z side) and away from each other
  const picks = [];
  const angGap = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  for (const a of pinned) { const s = shore.reduce((best, q) => (angGap(q.a, a) < angGap(best.a, a) ? q : best)); picks.push({ ...s, pinned: true }); }
  for (let tries = 0; picks.length < count && tries < 400; tries++) {
    const s = shore[Math.floor(Math.random() * shore.length)];
    const deg = THREE.MathUtils.radToDeg(s.a);
    if (deg > 55 && deg < 125) continue;                               // jetty side
    if (picks.some((p) => Math.abs(Math.atan2(Math.sin(p.a - s.a), Math.cos(p.a - s.a))) < 0.5)) continue;
    picks.push(s);
  }
  for (const s of picks) {
    const g = new THREE.Group();
    const hull = new THREE.Mesh(hullGeo, hullMat); hull.castShadow = true; hull.receiveShadow = true; g.add(hull);
    const floor = new THREE.Mesh(floorGeo, floorMat); floor.receiveShadow = true; g.add(floor);
    for (const z of [-2.2, -0.6, 1.0, 2.4]) { const p = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.06, 0.28), plank); p.position.set(0, 0.42, z); g.add(p); }
    // ribbons and a garland on the bow post
    const bowZ = 4.45, bowY = 1.75;
    for (let i = 0; i < 5; i++) {
      const r = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.75), new THREE.MeshStandardMaterial({ color: ribbonCols[i], side: THREE.DoubleSide, roughness: 0.6 }));
      r.position.set((i - 2) * 0.05, bowY - 0.42, bowZ - 0.05); r.rotation.set(0.15, i * 0.5, 0); g.add(r); r.userData.ribbon = i;
    }
    const garland = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.05, 6, 14), new THREE.MeshStandardMaterial({ color: 0xffe066, roughness: 0.7 }));
    garland.position.set(0, bowY - 0.12, bowZ - 0.02); garland.rotation.x = Math.PI / 2; g.add(garland);
    // long-tail engine at the stern
    const eng = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.4, 0.6), metal); eng.position.set(0, 0.95, -4.3); g.add(eng);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 3.6, 6), metal); pole.position.set(0, 0.55, -5.9); pole.rotation.x = Math.PI / 2 + 0.22; g.add(pole);
    const prop = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.04, 0.08), metal); prop.position.set(0, 0.15, -7.65); g.add(prop);
    // moored a few metres out, bow toward the beach, with a rope to a stake on the sand
    const r = s.r + 4.5, x = s.dx * r, z = s.dz * r;
    g.position.set(x, WATER_Y, z);
    g.rotation.y = Math.atan2(-s.dx, -s.dz) + THREE.MathUtils.degToRad(s.pinned ? 8 : THREE.MathUtils.randFloatSpread(40));
    scene.add(g);
    boats.push({ g, base: g.rotation.y, phase: Math.random() * 6, ribbons: g.children.filter((c) => c.userData.ribbon !== undefined) });
  }
  return boats;
}
export function updateBoats(boats, t) {
  for (const b of boats) {
    const { g } = b;
    g.position.y = WATER_Y - 0.08 + waveY(g.position.x, g.position.z, t) * 0.9;
    g.rotation.x = Math.sin(t * 0.9 + b.phase) * 0.025; g.rotation.z = Math.sin(t * 0.7 + b.phase * 2) * 0.04;
    g.rotation.y = b.base + Math.sin(t * 0.13 + b.phase) * 0.08;      // swings gently on its rope
    for (const r of b.ribbons) r.rotation.z = Math.sin(t * 3 + r.userData.ribbon) * 0.25;
  }
}

// ---------------------------------------------------------------- day / sunset / night / sunrise
const C = (h) => new THREE.Color(h);
const dirFrom = (elDeg, azDeg) => new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - elDeg), THREE.MathUtils.degToRad(azDeg));
export const PRESETS = {
  day: { sky: ['#a9dcff', '#8ccaf2', '#5ea8e6', '#2f72c9'], glow: 0.25, disc: 1, stars: 0, moon: 0, light: dirFrom(55, 200), lightCol: '#fff3e0', lightI: 1.6,
    hemi: ['#cfeeff', '#2a8f8a', 0.6], fog: '#bfe3f2', exposure: 0.75, sea: 1.0, lamp: 0.5, water: '#cfeaff', foam: 1 },
  sunset: { sky: ['#fa8c57', '#ed7890', '#735c9e', '#29336b'], glow: 0.45, disc: 1, stars: 0, moon: 0, light: dirFrom(3.5, 250), lightCol: '#ff9a4d', lightI: 1.9,
    hemi: ['#ff9e7a', '#2f335e', 0.48], fog: '#d9876a', exposure: 0.68, sea: 0.8, lamp: 1.4, water: '#ffd2b0', foam: 0.9 },
  night: { sky: ['#1c2547', '#151d3a', '#0f1630', '#060a18'], glow: 0, disc: 0, stars: 1, moon: 1, light: dirFrom(40, 130), lightCol: '#9fb6ff', lightI: 0.4,
    hemi: ['#3a4a7a', '#0a0f1f', 0.4], fog: '#141c36', exposure: 0.95, sea: 0.45, lamp: 2.3, water: '#9fb6ff', foam: 0.45 },
  sunrise: { sky: ['#ffb07e', '#f6a3b6', '#8fa4dc', '#4569b0'], glow: 0.4, disc: 1, stars: 0, moon: 0, light: dirFrom(4, 75), lightCol: '#ffc08a', lightI: 1.6,
    hemi: ['#ffd0b0', '#3a4f6b', 0.5], fog: '#f0b9a0', exposure: 0.72, sea: 0.85, lamp: 0.9, water: '#ffe4cf', foam: 0.9 },
};
export function createDayNight(o) {      // o: { sky, sun, hemi, scene, renderer, lamp, lampMats, seaMats, water, foam, TIME }
  const T = o.TIME;
  const seq = [['day', T.firstDay], ['sunset', T.sunset], ['night', T.night], ['sunrise', T.sunrise], ['day', T.day]];
  const seaBase = o.seaMats.map((m) => m.color.clone());
  let clock = 0;
  const cur = {};
  function segmentAt(t) {                 // -> [index into seq, time inside it]
    if (t < seq[0][1]) return [0, t];
    let r = (t - seq[0][1]) % (T.sunset + T.night + T.sunrise + T.day), i = 1;
    while (r >= seq[i][1]) { r -= seq[i][1]; i = i === 4 ? 1 : i + 1; }
    return [i, r];
  }
  const tmpC = new THREE.Color();
  function lerpPreset(a, b, k) {
    const c = (x, y) => tmpC.copy(C(x)).lerp(C(y), k).clone();
    return {
      sky: a.sky.map((h, i) => c(h, b.sky[i])), glow: THREE.MathUtils.lerp(a.glow, b.glow, k), disc: THREE.MathUtils.lerp(a.disc, b.disc, k),
      stars: THREE.MathUtils.lerp(a.stars, b.stars, k), moon: THREE.MathUtils.lerp(a.moon, b.moon, k),
      light: a.light.clone().lerp(b.light, k).normalize(), lightCol: c(a.lightCol, b.lightCol), lightI: THREE.MathUtils.lerp(a.lightI, b.lightI, k),
      hemi: [c(a.hemi[0], b.hemi[0]), c(a.hemi[1], b.hemi[1]), THREE.MathUtils.lerp(a.hemi[2], b.hemi[2], k)],
      fog: c(a.fog, b.fog), exposure: THREE.MathUtils.lerp(a.exposure, b.exposure, k), sea: THREE.MathUtils.lerp(a.sea, b.sea, k),
      lamp: THREE.MathUtils.lerp(a.lamp, b.lamp, k), water: c(a.water, b.water), foam: THREE.MathUtils.lerp(a.foam, b.foam, k),
    };
  }
  function apply(p, t) {
    const u = o.sky.u;
    u.cHorizon.value.copy(p.sky[0]); u.cPink.value.copy(p.sky[1]); u.cViolet.value.copy(p.sky[2]); u.cZenith.value.copy(p.sky[3]);
    u.glow.value = p.glow; u.sunDisc.value = p.disc; u.stars.value = p.stars; u.moon.value = p.moon; u.time.value = t;
    u.sunDir.value.copy(p.disc > 0.01 ? p.light : PRESETS.sunset.light); u.moonDir.value.copy(PRESETS.night.light);
    o.sun.color.copy(p.lightCol); o.sun.intensity = p.lightI; cur.lightDir = p.light;
    o.hemi.color.copy(p.hemi[0]); o.hemi.groundColor.copy(p.hemi[1]); o.hemi.intensity = p.hemi[2];
    o.scene.fog.color.copy(p.fog); o.renderer.toneMappingExposure = p.exposure;
    o.seaMats.forEach((m, i) => m.color.copy(seaBase[i]).multiplyScalar(p.sea));
    if (o.lamp) o.lamp.intensity = p.lamp;
    o.lampMats.forEach((m) => { m.emissiveIntensity = 2 + p.lamp * 3; });
    o.water.u.sunDir.value.copy(p.light); o.water.u.sunCol.value.copy(p.lightCol).multiplyScalar(Math.min(1.2, p.lightI)); o.water.u.tint.value.copy(p.water); o.water.u.bright.value = 0.55 + 0.45 * p.sea;
    o.foam.u.bright.value = p.foam;
  }
  function update(dt) {
    clock += dt;
    const [i, inSeg] = segmentAt(clock);
    const name = seq[i][0], prev = i === 0 ? 'day' : i === 1 ? 'day' : seq[i - 1][0];
    const blend = Math.min(T.blend, seq[i][1] / 2), k = i === 0 ? 1 : Math.min(1, inSeg / blend);
    const e = k * k * (3 - 2 * k);
    apply(lerpPreset(PRESETS[prev], PRESETS[name], e), clock);
    cur.name = e < 1 ? `${prev}→${name}` : name;
  }
  function skip() {                       // jump to the start of the next part of the day
    const [i, inSeg] = segmentAt(clock); clock += seq[i][1] - inSeg + 0.01;
  }
  return { update, skip, get name() { return cur.name; }, get lightDir() { return cur.lightDir; }, set clock(v) { clock = v; }, get clock() { return clock; } };
}
