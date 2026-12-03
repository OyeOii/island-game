// The round island start card: a little 3D scene in a circle - a cartoon coconut palm pops up, then the same cat as in the game
// (waving), then a crab that hops beside it.
import * as THREE from 'three';

function cartoonPalm() {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0xc28a50, roughness: 0.8 }), ringMat = new THREE.MeshStandardMaterial({ color: 0x8a5a30, roughness: 0.8 });
  // a curvy trunk built from chunky rings that lean a little more at each step
  const pts = []; for (let i = 0; i <= 9; i++) { const t = i / 9; pts.push(new THREE.Vector3(Math.sin(t * 1.7) * 0.5, t * 2.05, 0)); }
  const curve = new THREE.CatmullRomCurve3(pts);
  for (let i = 0; i < 9; i++) {
    const t = (i + 0.5) / 9, p = curve.getPoint(t), tan = curve.getTangent(t), r = 0.19 - t * 0.06;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.92, r * 1.08, 2.05 / 9 * 1.02, 14), i % 2 ? trunkMat : ringMat);
    seg.position.copy(p); seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan); seg.castShadow = true; g.add(seg);
  }
  const top = curve.getPoint(1);
  const crown = new THREE.Group(); crown.position.copy(top); g.add(crown);
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x27b34f, roughness: 0.55, side: THREE.DoubleSide });
  const leafDark = new THREE.MeshStandardMaterial({ color: 0x15913d, roughness: 0.55, side: THREE.DoubleSide });
  // fat cartoon fronds: a leaf outline, bent downward along its length
  const shape = new THREE.Shape(); shape.moveTo(0, 0); shape.bezierCurveTo(0.3, 0.3, 0.85, 0.28, 1.25, 0); shape.bezierCurveTo(0.85, -0.28, 0.3, -0.3, 0, 0);
  const leafGeo = new THREE.ShapeGeometry(shape, 14); leafGeo.rotateX(-Math.PI / 2);
  const lp = leafGeo.attributes.position;
  for (let i = 0; i < lp.count; i++) { const x = lp.getX(i); lp.setY(i, lp.getY(i) + 0.3 * x - 0.42 * x * x); }
  leafGeo.computeVertexNormals();
  const leaves = [];
  for (let i = 0; i < 7; i++) {
    const l = new THREE.Mesh(leafGeo, i % 2 ? leafDark : leafMat); l.rotation.y = (i / 7) * Math.PI * 2 + 0.2; l.castShadow = true;
    const holder = new THREE.Group(); holder.add(l); crown.add(holder); leaves.push(holder);
  }
  const nutMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.7 });
  [[0.12, -0.08, 0.05], [-0.06, -0.1, 0.12], [0.02, -0.1, -0.13]].forEach(([x, y, z]) => { const n = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 10), nutMat); n.position.set(x, y, z); crown.add(n); });
  g.userData.leaves = leaves;
  return g;
}

// The start card is a round patch of sand (plain HTML). Two see-through canvases sandwich it: the one behind holds the palm (it grows
// up from behind the card and pokes out past the top-left edge) and whoever is walking round the back; the one in front holds whoever
// is walking round the front. The cat and a crab stroll round the foot of the island, always upright, never across the words.
export function createIntroScene(backCanvas, frontCanvas, card, { catScene, catClips, crabMesh }) {
  const mk = (c) => { const r = new THREE.WebGLRenderer({ canvas: c, alpha: true, antialias: true }); r.outputEncoding = THREE.sRGBEncoding; r.toneMapping = THREE.ACESFilmicToneMapping; return r; };
  const back = mk(backCanvas), front = mk(frontCanvas);
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -3000, 3000); camera.position.z = 1500;   // 1 unit = 1 CSS pixel
  scene.add(new THREE.HemisphereLight(0xf2f9ff, 0xe8c78a, 0.95));
  const sun = new THREE.DirectionalLight(0xfff1d6, 1.6); sun.position.set(-0.35, 0.7, 1); scene.add(sun);

  const palm = cartoonPalm(); scene.add(palm);
  const cat = new THREE.Group(); cat.add(catScene); scene.add(cat);
  const box = new THREE.Box3().setFromObject(catScene), ch = box.max.y - box.min.y || 1;
  catScene.position.y = -box.min.y; catScene.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
  const { g: crab, legs } = crabMesh(); scene.add(crab);

  const mixer = new THREE.AnimationMixer(catScene);
  for (const clip of catClips) {                                            // clips keep their Blender timeline offset: start them at 0
    let s0 = Infinity; for (const tr of clip.tracks) s0 = Math.min(s0, tr.times[0]);
    if (s0 > 0 && isFinite(s0)) for (const tr of clip.tracks) for (let i = 0; i < tr.times.length; i++) tr.times[i] -= s0;
    clip.resetDuration();
  }
  const walk = catClips.find((c) => c.name === 'walk') || catClips[0];
  if (walk) mixer.clipAction(walk).play();

  let W = 1, H = 1, cx = 0, cy = 0, R = 100;
  const measure = () => {
    W = innerWidth; H = innerHeight;
    for (const r of [back, front]) { r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.setSize(W, H, false); }
    Object.assign(camera, { left: -W / 2, right: W / 2, top: H / 2, bottom: -H / 2 }); camera.updateProjectionMatrix();
    place0();
  };
  // the card's real size and place (offset* ignore its pop-in scale animation, so the path never shrinks into it)
  const place0 = () => { R = card.offsetWidth / 2; cx = card.offsetLeft + R - W / 2; cy = H / 2 - (card.offsetTop + R); };
  measure(); addEventListener('resize', measure);

  const qYaw = new THREE.Quaternion(), qTilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.32), Y = new THREE.Vector3(0, 1, 0);
  // a walker on the ellipse round the island's foot at angle a: depth > 0 is in front of the card, < 0 behind it
  const place = (obj, a, yaw, size) => {
    const depth = Math.sin(a), k = 1 + 0.1 * depth;
    obj.position.set(cx + Math.cos(a) * R * 0.86, cy - R * 0.95 - depth * R * 0.22, depth * 500);   // passes just under the card's edge at the front
    qYaw.setFromAxisAngle(Y, yaw); obj.quaternion.copy(qTilt).multiply(qYaw);   // seen a little from above
    obj.userData.depth = depth; return size * k;
  };
  const spring = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.cos(t * 9) * Math.exp(-t * 6));
  let raf = 0; const t0 = performance.now(); let last = t0;
  const loop = (now) => {
    raf = requestAnimationFrame(loop); place0();
    const t = (now - t0) / 1000, dt = Math.min(0.05, (now - last) / 1000); last = now;
    const u = R / 220;
    // palm: grows up from behind the card's top-left and pokes out past its edge, then keeps wiggling
    const grow = Math.max(0.0001, spring((t - 0.1) / 1.0));
    palm.position.set(cx - R * 0.5, cy + R * 0.42, -400);
    palm.scale.setScalar(grow * R * 0.42);
    palm.rotation.set(0, -0.6, 0.55 + Math.sin(t * 2.1) * 0.07 + Math.sin(t * 5.3) * 0.02);
    palm.userData.leaves.forEach((l, i) => { l.rotation.z = Math.sin(t * 3 + i) * 0.14; l.rotation.x = Math.sin(t * 2.4 + i * 1.7) * 0.07; });
    // the cat walks round the foot of the island (anticlockwise seen from above), the crab scuttles sideways a little behind it
    const a = 0.4 + (t - 0.6) * 0.28, ca = a - 0.5;
    const catS = place(cat, a, Math.atan2(-Math.sin(a), Math.cos(a) + 1.1), 62 * u) * Math.max(0.0001, spring((t - 0.6) / 0.9));
    catScene.scale.setScalar(catS / ch);
    const crabS = place(crab, ca, Math.atan2(Math.cos(ca), Math.sin(ca) + 0.8), 44 * u) * Math.max(0.0001, spring((t - 1.0) / 0.9));
    crab.scale.setScalar(crabS); crab.position.y += Math.abs(Math.sin(t * 7)) * 3 * u;
    for (const L of legs) L.pivot.rotation.x = Math.sin(t * 18 + L.i * 2.1 + (L.side > 0 ? Math.PI : 0)) * 0.45;
    mixer.update(dt * 1.05);
    // draw the back layer (palm + anyone behind the card), then the front layer
    palm.visible = true; cat.visible = cat.userData.depth < 0; crab.visible = crab.userData.depth < 0; back.render(scene, camera);
    palm.visible = false; cat.visible = !cat.visible; crab.visible = !crab.visible; front.render(scene, camera);
  };
  raf = requestAnimationFrame(loop);
  return { cat, crab, get R() { return R; }, stop() { cancelAnimationFrame(raf); removeEventListener('resize', measure); for (const r of [back, front]) { r.dispose(); r.forceContextLoss(); } } };
}
