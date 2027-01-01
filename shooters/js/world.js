// Everything drawn in 3D: the held tagger, the robots, effects, and the practice court used when there is no camera.
import * as THREE from "three";
import { GLTFLoader } from "../vendor/loaders/GLTFLoader.js";
import { EYE } from "./solo.js";

const INK = 0x1d1b26, CHALK = 0xf3eddd, ORANGE = 0xff8a1f, STEEL = 0x565a68;
const V = THREE.Vector3;

function painted(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const glowTex = () => painted(128, 128, (g) => {
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.25, "rgba(255,255,255,.75)"); r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
});
const flashTex = () => painted(128, 128, (g) => {
  g.translate(64, 64);
  for (let i = 0; i < 7; i++) {
    g.rotate(Math.PI * 2 / 7);
    const l = i % 2 ? 62 : 44, r = g.createLinearGradient(0, 0, l, 0);
    r.addColorStop(0, "#fff"); r.addColorStop(0.5, "#ffd27a"); r.addColorStop(1, "rgba(255,120,20,0)");
    g.fillStyle = r; g.beginPath(); g.moveTo(0, -11); g.lineTo(l, 0); g.lineTo(0, 11); g.fill();
  }
});

// ---------- taggers: original low-poly designs, built in code ----------
const mats = {};
const mat = (c, rough = 0.55, metal = 0.1) => mats[c + "/" + rough] || (mats[c + "/" + rough] = new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal }));
/** Side profile [[z, y], ...] (barrel towards -z) given a width, with bevelled edges. */
function slab(points, width, color, x = 0, bevel = 0.004) {
  const s = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, steps: 1 });
  g.translate(0, 0, -(width - bevel * 2) / 2);
  g.rotateY(-Math.PI / 2);
  g.translate(x, 0, 0);
  return new THREE.Mesh(g, mat(color));
}
function tube(r, len, color, y, z, r2 = r, sides = 16) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, len, sides), mat(color, 0.4, 0.5));
  m.rotation.x = -Math.PI / 2;
  m.position.set(0, y, z);
  return m;
}
function box(w, h, d, color, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  m.position.set(x, y, z);
  return m;
}
const grip = (color, z = 0.02) => slab([[z - 0.02, 0], [z + 0.035, 0], [z + 0.062, -0.115], [z + 0.012, -0.12]], 0.034, color);
const vents = (n, z, y, x, color = INK) => Array.from({ length: n }, (_, i) => box(0.003, 0.012, 0.018, color, x, y, z - i * 0.03));

const GUNS = {
  assault() {
    return {
      body: [
        slab([[0.1, 0.005], [0.1, 0.06], [-0.13, 0.066], [-0.15, 0.05], [-0.15, 0.0], [0.04, -0.006]], 0.046, CHALK),
        slab([[-0.14, 0.008], [-0.14, 0.055], [-0.33, 0.048], [-0.345, 0.03], [-0.33, 0.012]], 0.04, INK),
        slab([[0.095, 0.01], [0.095, 0.05], [0.24, 0.056], [0.255, -0.045], [0.215, -0.045], [0.17, 0.008]], 0.034, ORANGE),
        box(0.05, 0.012, 0.13, ORANGE, 0, 0.022, -0.06),
        ...vents(5, -0.17, 0.032, 0.022, ORANGE), ...vents(5, -0.17, 0.032, -0.022, ORANGE),
        box(0.018, 0.012, 0.2, INK, 0, 0.074, -0.04), box(0.03, 0.036, 0.05, INK, 0, 0.096, 0.0), tube(0.012, 0.052, 0x9fd8ff, 0.098, 0.0),
        box(0.006, 0.026, 0.01, INK, 0, 0.066, -0.315), tube(0.009, 0.09, STEEL, 0.032, -0.38), tube(0.014, 0.04, INK, 0.032, -0.42), grip(INK, 0.035)
      ],
      slide: [box(0.012, 0.014, 0.05, STEEL, 0.028, 0.046, -0.02)],
      mag: [slab([[-0.085, 0.0], [-0.035, 0.0], [-0.05, -0.125], [-0.1, -0.115]], 0.028, ORANGE), box(0.032, 0.012, 0.06, INK, 0, -0.122, -0.076)],
      muzzle: [0, 0.032, -0.45]
    };
  },
  recon() {
    return {
      body: [
        slab([[0.11, 0.005], [0.11, 0.05], [-0.16, 0.05], [-0.18, 0.035], [-0.18, 0.0], [0.03, -0.006]], 0.042, 0x2f6b55),
        slab([[0.1, 0.01], [0.1, 0.045], [0.26, 0.05], [0.27, -0.05], [0.235, -0.052], [0.19, 0.0]], 0.032, 0x2f6b55), box(0.036, 0.012, 0.1, INK, 0, 0.06, 0.19),
        slab([[-0.17, 0.002], [-0.17, 0.04], [-0.36, 0.034], [-0.36, 0.008]], 0.034, INK),
        tube(0.0095, 0.34, STEEL, 0.03, -0.5), tube(0.017, 0.075, INK, 0.03, -0.69, 0.015, 8),
        tube(0.021, 0.17, INK, 0.098, -0.02), tube(0.03, 0.06, INK, 0.098, -0.12, 0.023), tube(0.027, 0.04, INK, 0.098, 0.075, 0.022),
        tube(0.026, 0.004, 0x8fd3ff, 0.098, -0.151), box(0.014, 0.03, 0.02, STEEL, 0, 0.066, -0.06), box(0.014, 0.03, 0.02, STEEL, 0, 0.066, 0.03),
        box(0.046, 0.01, 0.1, ORANGE, 0, 0.018, -0.08), box(0.02, 0.02, 0.02, STEEL, 0, 0.126, -0.02), grip(INK, 0.035)
      ],
      slide: [box(0.05, 0.012, 0.012, STEEL, 0.03, 0.04, 0.06), (() => { const b = new THREE.Mesh(new THREE.SphereGeometry(0.011, 12, 8), mat(ORANGE)); b.position.set(0.058, 0.034, 0.06); return b; })()],
      mag: [slab([[-0.09, 0], [-0.02, 0], [-0.025, -0.055], [-0.095, -0.05]], 0.028, INK)],
      muzzle: [0, 0.03, -0.74]
    };
  },
  medic() {
    return {
      body: [
        slab([[0.1, 0.0], [0.11, 0.055], [-0.19, 0.062], [-0.215, 0.035], [-0.2, 0.004]], 0.05, CHALK),
        slab([[0.1, 0.008], [0.105, 0.048], [0.2, 0.05], [0.205, -0.03], [0.18, -0.03], [0.16, 0.01]], 0.03, INK),
        box(0.052, 0.01, 0.036, 0x1e9e6a, 0, 0.032, -0.09), box(0.052, 0.036, 0.01, 0x1e9e6a, 0, 0.032, -0.09),
        slab([[-0.13, 0.0], [-0.17, 0.0], [-0.175, -0.07], [-0.14, -0.072]], 0.028, INK),
        tube(0.013, 0.08, INK, 0.034, -0.24), tube(0.019, 0.05, 0x1e9e6a, 0.034, -0.265, 0.016),
        box(0.016, 0.01, 0.16, INK, 0, 0.066, -0.06), box(0.026, 0.028, 0.035, INK, 0, 0.083, -0.03), tube(0.01, 0.037, 0x9fffc8, 0.085, -0.03), grip(INK, 0.03)
      ],
      slide: [box(0.012, 0.014, 0.04, STEEL, 0.029, 0.05, 0.02)],
      mag: [slab([[-0.045, 0], [-0.008, 0], [-0.004, -0.15], [-0.04, -0.15]], 0.026, 0x1e9e6a)],
      muzzle: [0, 0.034, -0.3]
    };
  },
  defender() {
    return {
      body: [
        slab([[0.1, -0.005], [0.1, 0.06], [-0.1, 0.072], [-0.2, 0.06], [-0.2, -0.008]], 0.062, 0x2b5fb8),
        slab([[0.09, 0.0], [0.095, 0.052], [0.21, 0.05], [0.22, -0.05], [0.185, -0.05], [0.15, 0.0]], 0.042, INK),
        slab([[-0.19, -0.016], [-0.19, 0.062], [-0.34, 0.054], [-0.36, 0.03], [-0.34, -0.01]], 0.056, INK),
        box(0.066, 0.014, 0.16, CHALK, 0, 0.04, -0.06), ...vents(4, -0.22, 0.03, 0.03, 0x7db4ff), ...vents(4, -0.22, 0.03, -0.03, 0x7db4ff),
        tube(0.022, 0.09, STEEL, 0.026, -0.38), tube(0.028, 0.03, INK, 0.026, -0.42, 0.028, 8),
        box(0.02, 0.014, 0.2, INK, 0, 0.078, -0.05), box(0.008, 0.024, 0.012, ORANGE, 0, 0.088, -0.15), box(0.024, 0.02, 0.014, ORANGE, 0, 0.088, 0.03), grip(INK, 0.03)
      ],
      slide: [box(0.014, 0.018, 0.05, STEEL, 0.036, 0.05, 0.0)],
      mag: [(() => { const d = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.05, 20), mat(INK)); d.rotation.z = Math.PI / 2; d.position.set(0, -0.05, -0.09); return d; })(),
        (() => { const d = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.056, 20), mat(0x7db4ff)); d.rotation.z = Math.PI / 2; d.position.set(0, -0.05, -0.09); return d; })()],
      muzzle: [0, 0.026, -0.45]
    };
  },
  pistol() {
    return {
      body: [
        slab([[0.055, -0.004], [0.055, 0.016], [-0.135, 0.016], [-0.135, 0.0], [-0.05, -0.01]], 0.03, INK),
        slab([[-0.01, -0.005], [0.045, -0.005], [0.068, -0.115], [0.016, -0.12]], 0.032, INK), box(0.034, 0.05, 0.02, ORANGE, 0, -0.055, 0.032),
        slab([[-0.05, -0.008], [-0.018, -0.006], [-0.018, -0.012], [-0.022, -0.036], [-0.05, -0.036], [-0.056, -0.03], [-0.05, -0.03], [-0.026, -0.03], [-0.024, -0.013], [-0.05, -0.014]], 0.01, STEEL, 0, 0.001)
      ],
      slide: [slab([[0.062, 0.018], [0.062, 0.05], [-0.14, 0.05], [-0.145, 0.018]], 0.032, CHALK), box(0.034, 0.008, 0.07, ORANGE, 0, 0.034, -0.1),
        ...vents(4, 0.05, 0.034, 0.0165).map((v) => { v.scale.z = 0.3; return v; }), box(0.005, 0.01, 0.006, INK, 0, 0.058, -0.13), box(0.02, 0.01, 0.008, INK, 0, 0.058, 0.05), tube(0.008, 0.02, INK, 0.034, -0.148)],
      mag: [slab([[0.0, -0.05], [0.04, -0.05], [0.062, -0.122], [0.02, -0.126]], 0.026, STEEL)],
      muzzle: [0, 0.034, -0.17]
    };
  }
};

function makeGun(kind) {
  const d = GUNS[kind](), root = new THREE.Group(), slide = new THREE.Group(), mag = new THREE.Group();
  root.add(...d.body, slide, mag);
  slide.add(...d.slide);
  mag.add(...d.mag);
  return { root, slide, mag, muzzle: new V(...d.muzzle) };
}

// ---------- the world ----------
export class World {
  constructor(canvas) {
    this.r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
    this.r.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
    this.r.autoClear = false;
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(50, 1, 0.05, 120);
    this.hand = new THREE.Scene();
    this.handCam = new THREE.PerspectiveCamera(42, 1, 0.01, 5);
    for (const s of [this.scene, this.hand]) {
      s.add(new THREE.HemisphereLight(0xffffff, 0x8c8577, 2.2));
      const sun = new THREE.DirectionalLight(0xfff3dd, 2.4);
      sun.position.set(-3, 6, 4);
      s.add(sun);
    }
    this.glow = glowTex();
    this.flashMap = flashTex();
    this.guns = {};
    this.models = {};
    this.shown = new Map(); // enemy or orb id -> visual
    this.confetti = [];
    this.recoil = 0; this.slideBack = 0; this.flash = 0; this.reload = 0; this.drop = 1;
    this.calm = false;
    this.zoom = 1;
    this.muzzleFlash = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.flashMap, blending: THREE.AdditiveBlending, depthTest: false, transparent: true }));
    this.hand.add(this.muzzleFlash);
    const n = 260;
    this.bits = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.07, 0.045), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), n);
    this.bits.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.bits.frustumCulled = false;
    this.bits.count = 0;
    this.scene.add(this.bits);
    this.tracers = [];
    this.arena = this.court();
    this.arena.visible = false;
    this.scene.add(this.arena);
    this.size();
  }
  async load() {
    const l = new GLTFLoader();
    const fix = (g, height) => {
      const o = g.scene;
      o.traverse((m) => { if (m.isMesh) { m.material.metalness = 0; m.material.roughness = 0.75; if (m.material.transparent) m.material.alphaTest = 0.02; } });
      const b = new THREE.Box3().setFromObject(o), c = b.getCenter(new V()), s = height / (b.max.y - b.min.y);
      const w = new THREE.Group();
      o.position.sub(c);
      w.add(o);
      w.scale.setScalar(s);
      return w;
    };
    const [robot, drone] = await Promise.all(["robot", "drone"].map((n) => l.loadAsync(`models/${n}.glb`)));
    this.models.robot = fix(robot, 1.7);
    this.models.drone = fix(drone, 0.62);
    this.sync([], 0); // anything shown so far was drawn without its model
  }
  size() {
    const c = this.r.domElement, w = c.clientWidth || innerWidth, h = c.clientHeight || innerHeight;
    if (this.w === w && this.h === h) return;
    this.w = w; this.h = h;
    this.r.setSize(w, h, false);
    this.fov();
    this.handCam.aspect = w / h;
    this.handCam.updateProjectionMatrix();
  }
  // Phone cameras see about 62 degrees along the long side; matching that keeps the robots the right size.
  fov() {
    const a = this.w / this.h, t = Math.tan(31 * Math.PI / 180) / this.zoom;
    this.cam.aspect = a;
    this.cam.fov = 2 * Math.atan(a > 1 ? t / a : t) * 180 / Math.PI;
    this.cam.updateProjectionMatrix();
  }
  setZoom(z) { this.zoom = z; this.fov(); }
  aim() { return new V(0, 0, -1).applyQuaternion(this.cam.quaternion).toArray(); }

  court() {
    const g = new THREE.Group();
    const floor = painted(1024, 1024, (c, w) => {
      c.fillStyle = "#1f6f54"; c.fillRect(0, 0, w, w);
      for (let i = 0; i < 9000; i++) { c.fillStyle = `rgba(${i % 2 ? "255,255,255" : "0,0,0"},.035)`; c.fillRect(Math.random() * w, Math.random() * w, 3, 3); }
      c.fillStyle = "#2a8163"; c.fillRect(150, 90, 724, 844);
      c.strokeStyle = "#f3eddd"; c.lineWidth = 8;
      c.strokeRect(150, 90, 724, 844);
      c.beginPath(); c.moveTo(150, 512); c.lineTo(874, 512); c.stroke();
      c.beginPath(); c.arc(512, 512, 105, 0, 7); c.stroke();
      c.beginPath(); c.arc(512, 90, 190, 0, Math.PI); c.stroke();
      c.beginPath(); c.arc(512, 934, 190, Math.PI, 0); c.stroke();
      c.fillStyle = "#f3eddd"; c.beginPath(); c.arc(512, 512, 10, 0, 7); c.fill();
    });
    floor.anisotropy = 8;
    const f = new THREE.Mesh(new THREE.PlaneGeometry(42, 42), new THREE.MeshStandardMaterial({ map: floor, roughness: 0.95 }));
    f.rotation.x = -Math.PI / 2;
    f.position.y = -EYE;
    const out = new THREE.Mesh(new THREE.CircleGeometry(110, 48), new THREE.MeshStandardMaterial({ color: 0x8f9a72, roughness: 1 }));
    out.rotation.x = -Math.PI / 2;
    out.position.set(1.7, -EYE - 0.06, 2.3); // off-centre: a vertex exactly under the camera breaks clipping on some GPUs
    const sky = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), new THREE.MeshBasicMaterial({ side: THREE.BackSide, depthWrite: false, map: painted(16, 256, (c) => {
      const r = c.createLinearGradient(0, 0, 0, 256);
      r.addColorStop(0, "#4f8fb8"); r.addColorStop(0.36, "#a9cfdc"); r.addColorStop(0.5, "#f5e6c8"); r.addColorStop(1, "#f5e6c8");
      c.fillStyle = r; c.fillRect(0, 0, 16, 256);
    }) }));
    g.add(sky, out, f);
    const colors = [0xf3eddd, 0xff8a1f, 0xf3eddd, 0x1d1b26];
    const boards = new THREE.InstancedMesh(new THREE.BoxGeometry(3.3, 0.95, 0.12), new THREE.MeshStandardMaterial({ roughness: 0.8 }), 48);
    const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.09, 4, 0.09), mat(STEEL), 48);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new V(0, 1, 0), one = new V(1, 1, 1);
    for (let i = 0; i < 48; i++) {
      const side = Math.floor(i / 12), k = (i % 12 - 5.5) * 3.5, a = side * Math.PI / 2, p = new V(k, -EYE + 0.5, -21).applyAxisAngle(up, a);
      q.setFromAxisAngle(up, a);
      boards.setMatrixAt(i, m.compose(p, q, one));
      boards.setColorAt(i, new THREE.Color(colors[i % 4]));
      posts.setMatrixAt(i, m.compose(new V(k + 1.75, -EYE + 2, -21.2).applyAxisAngle(up, a), q, one));
    }
    g.add(boards, posts);
    const mesh = painted(64, 64, (c) => { c.strokeStyle = "rgba(40,45,55,.5)"; c.lineWidth = 3; c.beginPath(); c.moveTo(0, 0); c.lineTo(64, 64); c.moveTo(64, 0); c.lineTo(0, 64); c.stroke(); });
    mesh.wrapS = mesh.wrapT = THREE.RepeatWrapping;
    mesh.repeat.set(90, 9);
    for (let i = 0; i < 4; i++) {
      const net = new THREE.Mesh(new THREE.PlaneGeometry(42.4, 4), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: mesh }));
      net.position.set(0, -EYE + 2, -21.2).applyAxisAngle(up, i * Math.PI / 2);
      net.rotation.y = i * Math.PI / 2;
      g.add(net);
    }
    const leaf = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2.6, 1), new THREE.MeshStandardMaterial({ color: 0x3f7f4f, flatShading: true, roughness: 1 }), 44);
    for (let i = 0; i < 44; i++) {
      const a = i / 44 * Math.PI * 2, d = 31 + (i * 37 % 11), s = 0.8 + (i * 53 % 10) / 12;
      leaf.setMatrixAt(i, m.compose(new V(Math.sin(a) * d, -EYE + 2.6 * s, Math.cos(a) * d), q.setFromAxisAngle(up, i), new V(s, s * 1.25, s)));
      leaf.setColorAt(i, new THREE.Color().setHSL(0.36 - (i % 5) * 0.02, 0.35, 0.72 + (i % 3) * 0.1));
    }
    g.add(leaf);
    for (const [x, z] of [[-22, -22], [22, -22], [-22, 22], [22, 22]]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 11, 10), mat(STEEL));
      pole.position.set(x, -EYE + 5.5, z);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1, 0.3), mat(CHALK));
      lamp.position.set(x, -EYE + 11, z);
      lamp.lookAt(0, -EYE, 0);
      g.add(pole, lamp);
    }
    return g;
  }

  hold(kind) {
    if (this.kind === kind) return;
    if (this.gun) this.gun.root.removeFromParent();
    this.kind = kind;
    this.gun = kind ? this.guns[kind] || (this.guns[kind] = makeGun(kind)) : null;
    if (this.gun) this.hand.add(this.gun.root);
    this.drop = 1;
  }
  fire(hitPoint) {
    this.recoil = Math.min(1.6, this.recoil + (this.kind === "recon" ? 1.5 : 0.7));
    this.slideBack = 1;
    this.flash = 0.055;
    this.muzzleFlash.material.rotation = Math.random() * 6;
    if (!this.gun || this.zoom > 1) return;
    const from = this.gun.muzzle.clone().applyMatrix4(this.gun.root.matrixWorld).multiplyScalar(1.6).applyQuaternion(this.cam.quaternion);
    const to = hitPoint ? new V(...hitPoint) : new V(0, 0, -25).applyQuaternion(this.cam.quaternion);
    const line = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1, 5, 1, true), new THREE.MeshBasicMaterial({ color: 0xffc27a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
    line.position.copy(from).lerp(to, 0.5);
    line.scale.y = from.distanceTo(to);
    line.quaternion.setFromUnitVectors(new V(0, 1, 0), to.clone().sub(from).normalize());
    this.scene.add(line);
    this.tracers.push({ line, life: 0.06 });
  }
  /** Paper confetti instead of anything gory. */
  burst(pos, n = 26, palette = [0xff8a1f, 0xf3eddd, 0x2b5fb8, 0x1e9e6a]) {
    for (let i = 0; i < (this.calm ? n / 3 : n); i++) {
      if (this.confetti.length >= 260) this.confetti.shift();
      this.confetti.push({ p: new V(...pos), v: new V((Math.random() - 0.5) * 4, Math.random() * 3.4, (Math.random() - 0.5) * 4), a: Math.random() * 6, life: 1.1 + Math.random() * 0.6, c: palette[i % palette.length] });
    }
  }
  spark(pos) { this.burst(pos, 5, [0xffd27a, 0xffffff]); }

  visual(e) {
    const g = new THREE.Group(), v = { g, mats: [] };
    const sprite = (color, scale, map = this.glow) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      s.scale.setScalar(scale);
      return s;
    };
    if (e.dmg != null && !e.kind) {
      g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.11, 1), new THREE.MeshBasicMaterial({ color: 0xfff0c8 })), sprite(0xff5a1f, 0.85));
    } else if (e.kind === "crate") {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.45, 0.45), mat(CHALK));
      v.spin = b;
      b.add(box(0.57, 0.1, 0.47, 0x1e9e6a, 0, 0, 0), box(0.1, 0.47, 0.47, 0x1e9e6a, 0, 0, 0));
      const halo = sprite(0x67ffb0, 1.3);
      halo.material.opacity = 0.35;
      g.add(b, halo);
    } else {
      const fly = e.kind === "scout" || e.kind === "drone", src = this.models[fly ? "drone" : "robot"];
      if (src) {
        const m = src.clone(true), tint = { scout: 0xffb066, heavy: 0xff7a66 }[e.kind];
        m.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); if (tint) o.material.color.multiply(new THREE.Color(tint)); v.mats.push(o.material); } });
        const s = { scout: 0.62, heavy: 1.65 }[e.kind] || 1;
        m.scale.multiplyScalar(s);
        v.model = m;
        g.add(m);
      }
      v.charge = sprite(0xff4a1a, 0.01);
      v.charge.position.set(0, fly ? -0.05 : 0.2, 0.55);
      g.add(v.charge);
      if (!fly) {
        const sh = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), new THREE.MeshBasicMaterial({ map: this.glow, color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false }));
        sh.rotation.x = -Math.PI / 2;
        sh.scale.setScalar(e.kind === "heavy" ? 1.6 : 1);
        v.shadow = sh;
        g.add(sh);
      }
      const bar = new THREE.Group();
      const plane = (w, h, c, z) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: c })); p.position.z = z; return p; };
      v.fill = plane(0.7, 0.06, ORANGE, 0.01);
      bar.add(plane(0.76, 0.11, INK, 0), v.fill);
      bar.position.y = { scout: 0.38, drone: 0.55, robot: 1.1, heavy: 1.7 }[e.kind];
      bar.visible = false;
      v.bar = bar;
      v.full = e.hp;
      g.add(bar);
    }
    this.scene.add(g);
    return v;
  }
  sync(list, dt) {
    const keep = new Set();
    for (const e of list) {
      keep.add(e.id);
      let v = this.shown.get(e.id);
      if (!v) this.shown.set(e.id, v = this.visual(e));
      const born = e.born == null ? 1 : Math.min(1, e.born / 0.45);
      v.g.position.set(...e.pos);
      v.g.scale.setScalar(0.2 + 0.8 * (1 - (1 - born) ** 3));
      v.g.rotation.y = Math.atan2(-e.pos[0], -e.pos[2]);
      if (v.spin) v.spin.rotation.y += dt * 1.6;
      if (v.model) {
        const walk = Math.sin((e.t || 0) * 5);
        if (v.shadow) { v.model.rotation.z = e.charge ? 0 : walk * 0.09; v.model.position.y = Math.abs(walk) * 0.05; v.shadow.position.y = -EYE - e.pos[1] + 0.02; }
        else { v.model.rotation.z = Math.sin((e.t || 0) * 1.3) * 0.16; v.model.rotation.y += dt * (e.charge ? 9 : 1.2); }
        const hot = e.flash > 0 ? 0.9 : 0;
        for (const m of v.mats) m.emissive.setRGB(hot, hot * 0.9, hot * 0.8);
        v.bar.visible = e.hp < v.full;
        v.fill.scale.x = Math.max(0.001, e.hp / v.full);
        v.fill.position.x = -0.35 * (1 - e.hp / v.full);
        v.charge.scale.setScalar(e.charge ? 0.5 + 0.9 * (1 - Math.min(1, e.charge / 1.6)) + (this.calm ? 0 : Math.random() * 0.15) : 0.001);
      }
    }
    for (const [id, v] of this.shown) if (!keep.has(id)) {
      v.g.removeFromParent();
      v.g.traverse((o) => { if (o.isSprite || v.mats.includes(o.material)) o.material.dispose(); });
      this.shown.delete(id);
    }
  }

  render(dt, list, aimState = {}) {
    this.size();
    this.sync(list, dt);
    const m = new THREE.Matrix4(), e = new THREE.Euler(), q = new THREE.Quaternion(), one = new V(1, 1, 1), col = new THREE.Color();
    this.confetti = this.confetti.filter((c) => (c.life -= dt) > 0);
    this.confetti.forEach((c, i) => {
      c.v.y -= 6 * dt; c.v.multiplyScalar(1 - 1.4 * dt); c.p.addScaledVector(c.v, dt); c.a += dt * 9;
      if (c.p.y < -EYE + 0.02) { c.p.y = -EYE + 0.02; c.v.set(0, 0, 0); }
      this.bits.setMatrixAt(i, m.compose(c.p, q.setFromEuler(e.set(c.a, c.a * 0.7, 0)), one));
      this.bits.setColorAt(i, col.set(c.c));
    });
    this.bits.count = this.confetti.length;
    this.bits.instanceMatrix.needsUpdate = true;
    if (this.bits.instanceColor) this.bits.instanceColor.needsUpdate = true;
    this.tracers = this.tracers.filter((t) => {
      if ((t.life -= dt) > 0) return true;
      t.line.removeFromParent(); t.line.geometry.dispose(); t.line.material.dispose();
      return false;
    });
    this.r.clear();
    this.r.render(this.scene, this.cam);
    this.recoil = Math.max(0, this.recoil - dt * 7);
    this.slideBack = Math.max(0, this.slideBack - dt * 9);
    this.flash -= dt;
    this.drop = Math.max(0, this.drop - dt * 5);
    this.muzzleFlash.visible = false;
    if (!this.gun || this.zoom > 1 || aimState.hide) return;
    const tall = this.h > this.w, g = this.gun, r = aimState.reload || 0; // reload: 0 = no, otherwise progress 0..1
    const dip = r ? Math.sin(Math.min(1, r * 1.15) * Math.PI) : 0, bob = Math.sin(performance.now() / 650) * 0.0025;
    g.root.position.set(tall ? 0.085 : 0.18, (tall ? -0.21 : -0.16) + bob - this.drop * 0.22 - dip * 0.05, (tall ? -0.62 : -0.56) + this.recoil * 0.028);
    g.root.rotation.set(0.05 + this.recoil * 0.055 + dip * 0.35, (tall ? 0.1 : 0.13) + dip * 0.25, dip * 0.45);
    if (aimState.left) { g.root.position.x *= -1; g.root.rotation.y *= -1; g.root.rotation.z *= -1; }
    g.slide.position.z = this.slideBack * 0.035 + (r > 0.8 && r < 0.92 ? 0.035 : 0);
    const out = r ? (r < 0.25 ? r / 0.25 : r < 0.5 ? 1 : r < 0.72 ? 1 - (r - 0.5) / 0.22 : 0) : 0;
    g.mag.position.y = -out * 0.3;
    g.mag.visible = !(r > 0.25 && r < 0.5);
    if (this.flash > 0) {
      g.root.updateMatrixWorld();
      this.muzzleFlash.position.copy(g.muzzle).applyMatrix4(g.root.matrixWorld);
      this.muzzleFlash.scale.setScalar(this.calm ? 0.06 : 0.17);
      this.muzzleFlash.material.opacity = this.calm ? 0.5 : 1;
      this.muzzleFlash.visible = true;
    }
    this.r.clearDepth();
    this.r.render(this.hand, this.handCam);
  }
  clear() { this.sync([], 0); this.confetti = []; }
}

// ---------- looking around ----------
export class Look {
  constructor(cam) {
    this.cam = cam;
    this.yaw = 0; this.pitch = 0;
    this.gyro = false;
    this.heading = null; // compass bearing of the view in degrees, when the phone has one
    this.allow = true;
    const q0 = new THREE.Quaternion(), flat = new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2), eu = new THREE.Euler(), z = new V(0, 0, 1), f = new V(), D = Math.PI / 180;
    const pose = (e, q) => {
      const turn = ((screen.orientation && screen.orientation.angle) || window.orientation || 0) * D;
      return q.setFromEuler(eu.set(e.beta * D, e.alpha * D, -e.gamma * D, "YXZ")).multiply(flat).multiply(q0.setFromAxisAngle(z, -turn));
    };
    const tmp = new THREE.Quaternion();
    window.addEventListener("deviceorientation", (e) => {
      if (e.alpha == null || e.beta == null) return;
      this.gyro = true;
      if (this.allow) pose(e, cam.quaternion);
      if (e.webkitCompassHeading != null) this.heading = (e.webkitCompassHeading + (screen.orientation ? screen.orientation.angle : 0)) % 360;
    });
    window.addEventListener("deviceorientationabsolute", (e) => {
      if (e.alpha == null) return;
      f.set(0, 0, -1).applyQuaternion(pose(e, tmp));
      this.heading = (Math.atan2(f.x, -f.z) / D + 360) % 360;
    });
  }
  /** iPhones only answer this inside a tap. */
  static async permit() {
    for (const E of [window.DeviceOrientationEvent, window.DeviceMotionEvent]) {
      if (E && E.requestPermission) try { await E.requestPermission(); } catch (e) { /* drag still works */ }
    }
  }
  drag(dx, dy, perPixel) {
    this.yaw -= dx * perPixel;
    this.pitch = Math.max(-1.3, Math.min(1.3, this.pitch - dy * perPixel));
    this.apply();
  }
  apply() { this.cam.quaternion.setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, "YXZ")); }
  viewYaw() { const f = new V(0, 0, -1).applyQuaternion(this.cam.quaternion); return Math.atan2(-f.x, -f.z); }
}
