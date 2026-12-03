// Modern-tropical dressing for the octagon hall: soft pale-wood walls and floor, sheer white curtains tied back at every window,
// a big round brown rug in the middle, and on the front gable the game cat's face in the round emblem with a carved "OYEOII ISLAND" plank.
import * as THREE from 'three';
import { makeEngravedPlank } from './sign.js';

const C = new THREE.Vector2(0, 186);           // hall centre (x, z)
const FLOOR = 2.79, APOTHEM = 10.96, HALF_SIDE = 4.54;

const NOISE = /* glsl */`
float hwH(float n){ return fract(sin(n * 127.1) * 43758.5453); }
float hwN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  float a = hwH(i.x + i.y * 57.0), b = hwH(i.x + 1.0 + i.y * 57.0), c = hwH(i.x + (i.y + 1.0) * 57.0), d = hwH(i.x + 1.0 + (i.y + 1.0) * 57.0);
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }
`;
// quiet wood: wide boards, each a hair lighter or darker, a faint grain and very light seams - nothing busy
function softWood(base, { color, board, mode }) {
  const m = base.clone(); m.color = new THREE.Color(color); m.map = null; m.roughness = 0.75; m.emissive = new THREE.Color(0x2a1a0a);   // warm in the shade, not sea-green
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uC = { value: C };
    sh.vertexShader = 'varying vec3 vHW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vHW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'uniform vec2 uC; varying vec3 vHW;\n' + NOISE + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec2 q = vHW.xz - uC;
      ${mode === 'wall'
        ? 'float u = atan(q.y, q.x) * 11.0 / ' + board.toFixed(3) + '; float v = vHW.y * 1.3;'           // vertical boards round the walls
        : 'float u = vHW.z / ' + board.toFixed(3) + '; float v = vHW.x * 0.45;'}                          // floor boards run across the room
      float id = floor(u), f = fract(u);
      float seg = floor(v / 3.2 + hwH(id) * 3.0);
      float tone = 0.95 + 0.09 * hwH(id * 3.1 + seg * 7.7);
      float grain = hwN(vec2(f * 2.5 + id * 13.0, v * 2.2)) * 0.6 + hwN(vec2(f * 7.0, v * 6.0 + id)) * 0.4;
      float seam = smoothstep(0.0, 0.02, f) * (1.0 - smoothstep(0.98, 1.0, f));
      diffuseColor.rgb *= tone * mix(0.95, 1.04, grain) * mix(0.86, 1.0, seam);`);
  };
  m.customProgramCacheKey = () => 'hallwood-' + mode;
  return m;
}

// one tied-back sheer curtain: gathered at the top, pinched by a tie a little below half height, flaring out to the floor
function curtainGeometry(w, h, side) {
  const g = new THREE.PlaneGeometry(w, h, 24, 40); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / w + 0.5, y = p.getY(i) / h + 0.5;            // 0..1 across, 0 = floor .. 1 = rail
    const tie = 0.48, pinch = y > tie ? THREE.MathUtils.lerp(0.22, 1, Math.pow((y - tie) / (1 - tie), 1.6)) : THREE.MathUtils.lerp(0.22, 0.62, Math.pow((tie - y) / tie, 0.8));
    const xx = side * (0.5 - (1 - x) * pinch) * w;                       // drawn towards the window's edge
    const fold = Math.sin(x * Math.PI * 9) * 0.035 * (0.4 + pinch);
    p.setXYZ(i, xx, p.getY(i), fold + (y < tie ? (tie - y) * 0.12 : 0));
  }
  g.computeVertexNormals(); return g;
}

export function dressHall(root, scene, { renderer, catBuffer, parse, FONT }) {
  // ---- walls and floor
  const wall = root.getObjectByName('Octagon_Wall'), floor = root.getObjectByName('Octagon_Floor');
  if (wall) wall.material = softWood(wall.material, { color: 0xe6caa0, board: 0.24, mode: 'wall' });
  if (floor) floor.material = softWood(floor.material, { color: 0xd2a676, board: 0.2, mode: 'floor' });

  // ---- sheer curtains, tied back at both ends of every window side (not behind the bar)
  const sheer = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false });
  const tieMat = new THREE.MeshStandardMaterial({ color: 0xe9dcc4, roughness: 0.8 }), rodMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 0.5 });
  const H = 6.4 - FLOOR - 0.05, W = 1.05;
  for (let k = 0; k < 8; k++) {
    const th = k * Math.PI / 4;
    if (Math.abs(Math.sin(th) - 1) < 1e-3) continue;                     // +z side = the bar
    const n = new THREE.Vector2(-Math.cos(th), -Math.sin(th));          // into the room
    const g = new THREE.Group(); g.position.set(C.x + Math.cos(th) * (APOTHEM - 0.3), FLOOR, C.y + Math.sin(th) * (APOTHEM - 0.3));
    g.rotation.y = Math.atan2(n.x, n.y); scene.add(g);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, HALF_SIDE * 2 - 0.4, 8), rodMat); rod.rotation.z = Math.PI / 2; rod.position.set(0, H + 0.04, -0.05); g.add(rod);
    for (const s of [-1, 1]) {
      const c = new THREE.Mesh(curtainGeometry(W, H, s), sheer); c.position.set(s * (HALF_SIDE - 0.35 - W / 2), H / 2, 0); c.renderOrder = 2; g.add(c);
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.018, 8, 18), tieMat); tie.rotation.x = Math.PI / 2; tie.scale.set(1, 1, 1.6);
      tie.position.set(s * (HALF_SIDE - 0.35 - W * 0.13), H * 0.48, 0.02); g.add(tie);
    }
  }

  // ---- round rug under the centre plant, about as wide as the bar counter
  const rc = document.createElement('canvas'); rc.width = rc.height = 1024; const x = rc.getContext('2d');
  const grd = x.createRadialGradient(512, 512, 40, 512, 512, 512); grd.addColorStop(0, '#8a5d3b'); grd.addColorStop(1, '#6e4529');
  x.fillStyle = grd; x.beginPath(); x.arc(512, 512, 512, 0, Math.PI * 2); x.fill();
  for (let r = 470; r > 60; r -= 26) { x.strokeStyle = `rgba(${r % 52 ? '255,235,205' : '40,20,8'},${r > 440 ? 0.35 : 0.1})`; x.lineWidth = r > 440 ? 10 : 3; x.beginPath(); x.arc(512, 512, r, 0, Math.PI * 2); x.stroke(); }
  for (let i = 0; i < 6000; i++) { const a = Math.random() * 6.283, rr = Math.sqrt(Math.random()) * 505; x.fillStyle = `rgba(${Math.random() < 0.5 ? '255,240,220' : '30,15,5'},0.05)`; x.fillRect(512 + Math.cos(a) * rr, 512 + Math.sin(a) * rr, 3, 3); }
  const rt = new THREE.CanvasTexture(rc); rt.encoding = THREE.sRGBEncoding; rt.anisotropy = 8;
  const rug = new THREE.Mesh(new THREE.CylinderGeometry(3.15, 3.15, 0.018, 72), [new THREE.MeshStandardMaterial({ color: 0x5e3a22, roughness: 1 }), new THREE.MeshStandardMaterial({ map: rt, roughness: 1 }), new THREE.MeshStandardMaterial({ color: 0x5e3a22 })]);
  rug.position.set(C.x, FLOOR + 0.009, C.y); rug.receiveShadow = true; scene.add(rug);

  // ---- front gable: the game cat's face inside the round emblem, and a carved name plank under it
  const EMB = new THREE.Vector3(0, 7.9, 171.3), ER = 0.5;
  const back = new THREE.Mesh(new THREE.CircleGeometry(ER, 48), new THREE.MeshStandardMaterial({ color: 0xfff3dc, roughness: 0.6 }));
  back.position.copy(EMB); back.rotation.y = Math.PI; scene.add(back);
  const plank = makeEngravedPlank('OYEOII ISLAND', { W: 2.3, H: 0.36, seed: 77 });
  plank.position.set(0, 6.98, 171.2); plank.rotation.y = Math.PI; scene.add(plank);
  parse(catBuffer).then((c2) => {
    // a little portrait studio: the cat at rest, a soft key light, an orthographic camera on its face
    const studio = new THREE.Scene(), cat = c2.scene;
    studio.add(new THREE.HemisphereLight(0xffffff, 0xf0e0c8, 1.6)); const key = new THREE.DirectionalLight(0xfff4e0, 1.8); key.position.set(0.6, 1, 2); studio.add(key);
    studio.add(cat); cat.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
    const idle = c2.animations.find((a) => /idle/.test(a.name));
    if (idle) { const mx = new THREE.AnimationMixer(cat); let s0 = Infinity; for (const tr of idle.tracks) s0 = Math.min(s0, tr.times[0]); mx.clipAction(idle).play(); mx.setTime(Math.max(0, s0) + 0.01); }
    cat.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(cat), size = bb.getSize(new THREE.Vector3());
    const ctr = bb.getCenter(new THREE.Vector3()), headY = bb.max.y + size.y * 0.15, half = size.y * 0.37, far = Math.max(size.x, size.y, size.z) * 20;   // the posed cat stands taller than its rest-pose box: centre on the face
    const cam = new THREE.OrthographicCamera(-half, half, half, -half, far * 0.001, far);
    cam.position.set(ctr.x, headY, ctr.z + Math.max(size.x, size.y, size.z) * 4); cam.lookAt(ctr.x, headY, ctr.z);   // straight at the face (the cat faces +z)
    const target = new THREE.WebGLRenderTarget(512, 512); target.texture.encoding = THREE.sRGBEncoding;
    const prevClear = renderer.getClearColor(new THREE.Color()), prevAlpha = renderer.getClearAlpha();
    renderer.setRenderTarget(target); renderer.setClearColor(0xfff3dc, 1); renderer.clear(); renderer.render(studio, cam);
    renderer.setRenderTarget(null); renderer.setClearColor(prevClear, prevAlpha);
    window.__gableDebug = { size: size.toArray(), half, headY };
    const face = new THREE.Mesh(new THREE.CircleGeometry(ER * 0.96, 48), new THREE.MeshStandardMaterial({ map: target.texture, roughness: 0.6, emissive: 0xffffff, emissiveMap: target.texture, emissiveIntensity: 0.15 }));
    face.position.copy(EMB).add(new THREE.Vector3(0, 0, -0.005)); face.rotation.y = Math.PI; scene.add(face);
  }).catch((e) => console.warn('gable cat', e));
  return { rug, plank };
}
