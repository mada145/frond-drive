import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/* ------------------------------------------------------------------ params */
const q = new URLSearchParams(location.search);
const VIEW = q.get('view') || 'flight';
const FROZEN = q.get('freeze') === '1';
const START_DUSK = q.get('dusk') === '1';
const HUD = q.get('hud') !== '0';
const FIXED_U = q.get('u') ? parseFloat(q.get('u')) : null;

/* ------------------------------------------------------------------ i18n */
const LANG = (q.get('lang') || 'en').toLowerCase().startsWith('ar') ? 'ar' : 'en';
const AR = {
  loading: 'جارٍ بناء الجزيرة',
  kicker: 'تصوّر مستقل',
  title: 'فروند درايف',
  sub: 'بالم جبل علي · تجربة مبيعات من مستوى الشارع',
  badge: 'نموذج تصوري',
  note: 'ليست قائمة عقارية من نخيل',
  disc: 'نموذج تصوري مبني على معلومات منشورة. لا صلة له بشركة نخيل أو دبي القابضة، ولم تُستخدم أي صور أو تصاميم أو علامات تابعة لنخيل.',
  keys: '١ جوي · ٢ الشارع · ٣ القطعة · D نهار/غروب · W/S السرعة · اسحب للنظر',
  frond: 'فرع',
  plot: 'قطعة',
  yourPlot: 'قطعتك · فرع',
  illusBeach: 'قطعة توضيحية · مجموعة الشاطئ · ٥ غرف نوم · نحو ٧٬٥٠٠ قدم مربع',
  illusCoral: 'قطعة توضيحية · مجموعة المرجان · ٦ غرف نوم · نحو ١١٬٥٠٠ قدم مربع',
  docTitle: 'فروند درايف — تصوّر مستقل، بالم جبل علي'
};
const arNum = (v) => String(v).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]).replace(/,/g, '٬');
const AR_DIGITS = q.get('ardigits') !== '0';
const LBL = {
  label: (f, p) => LANG === 'ar' ? `${AR.frond} ${f} \u00b7 ${AR.plot} ${AR_DIGITS ? arNum(p) : p}` : `Frond ${f} \u00b7 Plot ${p}`,
  your: (f) => LANG === 'ar' ? `${AR.yourPlot} ${f}` : `Your plot \u00b7 Frond ${f}`,
  illus: (beach) => LANG === 'ar'
    ? (beach ? AR.illusCoral : AR.illusBeach)
    : `Illustrative plot \u00b7 ${beach ? 'Coral Collection \u00b7 6 bedrooms \u00b7 ~11,500 sq ft' : 'Beach Collection \u00b7 5 bedrooms \u00b7 ~7,500 sq ft'}`
};
function applyLang() {
  if (LANG !== 'ar') return;
  document.documentElement.lang = 'ar';
  document.documentElement.dir = 'rtl';
  document.title = AR.docTitle;
  const set = (sel, txt) => { const el = document.querySelector(sel); if (el && txt) el.textContent = txt; };
  set('#loading span', AR.loading);
  set('#brand .kicker', AR.kicker);
  set('#brand h1', AR.title);
  set('#brand .sub', AR.sub);
  set('#badge', AR.badge);
  set('#plot .pnote', AR.note);
  set('#foot .disc', AR.disc);
  const keys = document.querySelector('#foot .keys');
  if (keys) {
    keys.textContent = AR.keys + ' · ';
    const a = document.createElement('a');
    a.href = '?lang=en';
    a.textContent = 'English';
    keys.appendChild(a);
  }
}
applyLang();

if (!HUD) document.getElementById('hud').style.display = 'none';

/* -------------------------------------------------------------- renderer */
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.6, 30000);

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.5;

/* ---------------------------------------------------------------- palettes */
const PALETTES = {
  day: {
    top: 0x1f6ea6, bottom: 0xdcebf1, horizonCool: 0xd3e2ea, horizonWarm: 0xe9f1f2, sunColor: 0xfff2d6, glow: 0.6,
    sunPos: new THREE.Vector3(1500, 1250, 900), sunIntensity: 2.15,
    hemiSky: 0xb9d6e6, hemiGround: 0xd6c6a4, hemiIntensity: 0.68,
    waterDeep: 0x0c4356, waterShallow: 0x2b8a9a, fog: 0xd3e2e9, fogDensity: 0.00024,
    exposure: 1.02,
  },
  dusk: {
    top: 0x1a2946, bottom: 0xcf9f8c, horizonCool: 0x8b8fa8, horizonWarm: 0xf6b184, sunColor: 0xffc79a, glow: 1.0,
    sunPos: new THREE.Vector3(-1700, 210, 700), sunIntensity: 1.45,
    hemiSky: 0x7c95b6, hemiGround: 0xa98a6e, hemiIntensity: 0.38,
    waterDeep: 0x0f2138, waterShallow: 0x275a6e, fog: 0xc39a89, fogDensity: 0.00026,
    exposure: 0.95,
  },
};
let pal = PALETTES[START_DUSK ? 'dusk' : 'day'];
const C = (hex) => new THREE.Color(hex).convertSRGBToLinear();

/* ------------------------------------------------------------------- sky */
const skyUniforms = {
  uTop: { value: C(pal.top) },
  uBottom: { value: C(pal.bottom) },
  uSun: { value: pal.sunPos.clone().normalize() },
  uSunColor: { value: C(pal.sunColor) },
  uGlow: { value: pal.glow },
  uHorizonCool: { value: C(pal.horizonCool) },
  uHorizonWarm: { value: C(pal.horizonWarm) },
};
const sky = new THREE.Mesh(
  new THREE.SphereGeometry(12000, 32, 20),
  new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main(){
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop; uniform vec3 uBottom; uniform vec3 uSun; uniform vec3 uSunColor; uniform float uGlow;
      uniform vec3 uHorizonCool; uniform vec3 uHorizonWarm;
      varying vec3 vDir;
      void main(){
        float t = pow(clamp(vDir.y, 0.0, 1.0), 0.55);
        vec3 az = normalize(vec3(vDir.x, 0.0, vDir.z));
        vec3 sunAz = normalize(vec3(uSun.x, 0.0, uSun.z));
        float side = dot(az, sunAz) * 0.5 + 0.5;
        vec3 horizon = mix(uHorizonCool, uHorizonWarm, pow(side, 2.2));
        vec3 col = mix(horizon, uTop, t);
        float hz = exp(-abs(vDir.y) * 7.0);
        col = mix(col, horizon * 1.03, hz * 0.55);
        col += uSunColor * pow(side, 14.0) * hz * 0.55 * uGlow;
        float d = max(dot(normalize(vDir), normalize(uSun)), 0.0);
        col += uSunColor * pow(d, 320.0) * 1.6;
        col += uSunColor * pow(d, 10.0) * 0.30 * uGlow;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
);
sky.frustumCulled = false;
scene.add(sky);

/* ----------------------------------------------------------------- lights */
const sun = new THREE.DirectionalLight(pal.sunColor, pal.sunIntensity);
sun.position.copy(pal.sunPos);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.radius = 4;
sun.shadow.camera.near = 200;
sun.shadow.camera.far = 6000;
const S = 1700;
sun.shadow.camera.left = -S; sun.shadow.camera.right = S;
sun.shadow.camera.top = S; sun.shadow.camera.bottom = -S;
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 2.0;
sun.target.position.set(0, 0, -700);
scene.add(sun, sun.target);

const hemi = new THREE.HemisphereLight(pal.hemiSky, pal.hemiGround, pal.hemiIntensity);
scene.add(hemi);

scene.fog = new THREE.FogExp2(pal.fog, pal.fogDensity);

/* ------------------------------------------------------------------ water */
const waterUniforms = {
  uTime: { value: 0 },
  uSunDir: { value: pal.sunPos.clone().normalize() },
  uDeep: { value: C(pal.waterDeep) },
  uShallow: { value: C(pal.waterShallow) },
  uSky: { value: C(pal.bottom) },
  uSunColor: { value: C(pal.sunColor) },
};
const water = new THREE.Mesh(
  new THREE.PlaneGeometry(26000, 26000, 1, 1),
  new THREE.ShaderMaterial({
    uniforms: waterUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main(){
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uSunDir, uDeep, uShallow, uSky, uSunColor;
      varying vec3 vWorld;
      float H(vec2 p){
        float h = 0.0;
        h += sin(dot(p, normalize(vec2(1.0, 0.35))) * 0.0055 + uTime * 0.55) * 0.40;
        h += sin(dot(p, normalize(vec2(-0.45, 1.0))) * 0.0105 + uTime * 0.85) * 0.20;
        h += sin(dot(p, normalize(vec2(0.75, -0.6))) * 0.0190 + uTime * 1.30) * 0.07;
        return h;
      }
      void main(){
        vec2 p = vWorld.xz;
        float far = exp(-length(cameraPosition.xz - p) * 0.0016);
        float e = 14.0;
        float h0 = H(p);
        float hx = H(p + vec2(e, 0.0)) - H(p - vec2(e, 0.0));
        float hz = H(p + vec2(0.0, e)) - H(p - vec2(0.0, e));
        vec3 n = normalize(vec3(-hx * 0.55 * far, 1.0, -hz * 0.55 * far));
        vec3 V = normalize(cameraPosition - vWorld);
        float fres = pow(1.0 - max(dot(n, V), 0.0), 3.0);
        vec3 base = mix(uDeep, uShallow, clamp(h0 * 0.5 + 0.5, 0.0, 1.0) * 0.65 + 0.16);
        vec3 col = mix(base, uSky, fres * 0.72);
        vec3 Hv = normalize(normalize(uSunDir) + V);
        float spec = pow(max(dot(n, Hv), 0.0), 240.0);
        col += uSunColor * spec * 1.9;
        float sparkle = pow(max(dot(n, Hv), 0.0), 900.0);
        col += uSunColor * sparkle * 2.5;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
);
water.rotation.x = -Math.PI / 2;
water.position.y = 0;
water.receiveShadow = false;
scene.add(water);
if (q.get('nowater') === '1') water.visible = false;

/* -------------------------------------------------------------- layout data */
const TRUNK_Z0 = 200, TRUNK_Z1 = -1180;
const trunkHalfWidth = (z) => THREE.MathUtils.lerp(104, 54, THREE.MathUtils.clamp((TRUNK_Z0 - z) / (TRUNK_Z0 - TRUNK_Z1), 0, 1));

const LAND_H = 6;

/* ------------------------------------------------------------- geometry utils */
function paint(geo, hex) {
  if (geo.index) geo = geo.toNonIndexed();
  const c = C(hex);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

/** polygon (plan coords, Vector2 x,z) from a centreline + widths, with a rounded tip */
function stripPolygon(pts, widths) {
  const left = [], right = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let dx = b.x - a.x, dz = b.y - a.y;
    const l = Math.hypot(dx, dz) || 1;
    dx /= l; dz /= l;
    const nx = -dz, nz = dx, w = widths[i] * 0.5;
    left.push(new THREE.Vector2(p.x + nx * w, p.y + nz * w));
    right.push(new THREE.Vector2(p.x - nx * w, p.y - nz * w));
  }
  const out = [...left];
  // rounded tip
  const last = pts[pts.length - 1], prev = pts[pts.length - 2];
  const ang = Math.atan2(last.y - prev.y, last.x - prev.x);
  const r = widths[widths.length - 1] * 0.5;
  for (let i = 1; i < 10; i++) {
    const a = ang + Math.PI / 2 - Math.PI * (i / 10);
    out.push(new THREE.Vector2(last.x + Math.cos(a) * r, last.y + Math.sin(a) * r));
  }
  out.push(...right.reverse());
  return out;
}

function underwaterShelf(poly, topY, bottomY) {
  // a shallow sloping shelf from the shoreline out and down, so the land never presents a hard
  // vertical cut face to a camera that is diving toward it
  const n = poly.length;
  let cx = 0, cz = 0;
  for (const p of poly) { cx += p.x; cz += p.y; }
  cx /= n; cz /= n;
  let rad = 0;
  for (const p of poly) rad += Math.hypot(p.x - cx, p.y - cz);
  rad /= n;
  const grow = 1 + 26 / Math.max(rad, 40);
  const pos = [];
  const tri = (a, b, c) => { pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); };
  for (let i = 0; i < n; i++) {
    const a = poly[i], b = poly[(i + 1) % n];
    const at = [a.x, topY, a.y], bt = [b.x, topY, b.y];
    const ao = [cx + (a.x - cx) * grow, bottomY, cz + (a.y - cz) * grow];
    const bo = [cx + (b.x - cx) * grow, bottomY, cz + (b.y - cz) * grow];
    tri(at, bt, bo); tri(at, bo, ao);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({
    color: q.get('shelf') ? parseInt(q.get('shelf'), 16) : 0xa89a7e, roughness: 1.0, metalness: 0.0, side: THREE.DoubleSide,
  }));
  mesh.receiveShadow = true;
  return mesh;
}

function landMesh(pts, widths, height, color, bevel = 3.2) {
  const poly = stripPolygon(pts, widths);
  const shape = new THREE.Shape(poly.map(p => new THREE.Vector2(p.x, -p.y)));
  const geo = new THREE.ExtrudeGeometry(shape, {
    // the extrusion plus its bevel must end exactly at `height`, so the island top sits where
    // the villas, palms and roads are placed instead of three metres above them
    depth: Math.max(0.6, height - bevel), bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 3,
  });
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.93, metalness: 0.0, envMapIntensity: 0.35 });
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true; m.receiveShadow = true;
  if (q.get('noshelf') !== '1') m.add(underwaterShelf(poly, height - 1.2, -26));
  return m;
}

function foamRing(pts, widths, extra) {
  const poly = stripPolygon(pts, widths.map(w => w + extra));
  const shape = new THREE.Shape(poly.map(p => new THREE.Vector2(p.x, -p.y)));
  const geo = new THREE.ShapeGeometry(shape, 3);
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    color: 0xe6f2f2, transparent: true, opacity: 0.11, depthWrite: false,
  }));
  m.position.y = 0.35;
  return m;
}

function flatRoad(pts, widths, color = 0x3b4148) {
  const poly = stripPolygon(pts, widths);
  const shape = new THREE.Shape(poly.map(p => new THREE.Vector2(p.x, -p.y)));
  const geo = new THREE.ShapeGeometry(shape, 3);
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.0, side: THREE.DoubleSide }));
  m.receiveShadow = true;
  return m;
}

/* ------------------------------------------------------------------- trunk */
const trunkPts = [];
for (let z = TRUNK_Z0; z >= TRUNK_Z1; z -= 40) trunkPts.push(new THREE.Vector2(0, z));
const trunkW = trunkPts.map(p => trunkHalfWidth(p.y) * 2);

const trunk = landMesh(trunkPts, trunkW, LAND_H, 0xcfb994);
scene.add(trunk);
scene.add(foamRing(trunkPts, trunkW, 90));

// trunk spine road, built as one quad per segment (a single polygon self-intersects on the trunk)
{
  const mat = new THREE.MeshStandardMaterial({ color: 0x3b4148, roughness: 0.85, metalness: 0.0, side: THREE.DoubleSide });
  for (let i = 0; i < trunkPts.length - 1; i++) {
    const a = trunkPts[i], b = trunkPts[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y) + 1.5;
    const g = new THREE.PlaneGeometry(19, len);
    g.rotateX(-Math.PI / 2);
    g.rotateY(Math.atan2(b.x - a.x, b.y - a.y));
    g.translate((a.x + b.x) / 2, 0, (a.y + b.y) / 2);
    const m = new THREE.Mesh(g, mat);
    m.position.y = LAND_H + 0.12;
    m.receiveShadow = true;
    scene.add(m);
  }
}


/* ------------------------------------------------------------------ fronds */
const FROND_NAMES = ['A', 'B', 'C', 'D', 'E', 'F'];
const FROND_NAMES_W = ['K', 'L', 'M', 'N', 'O', 'P'];
const BASE_Z = [-235, -385, -535, -685, -835, -985];
const fronds = [];
const dashXf = [];

for (const side of [1, -1]) {
  BASE_Z.forEach((bz, k) => {
    const hw = trunkHalfWidth(bz);
    const base = new THREE.Vector2(side * (hw - 24), bz);
    const len = 860 + 90 * Math.sin((Math.PI * (k + 0.6)) / 6);
    let phi = THREE.MathUtils.degToRad(25 - k * 1.6);
    const steps = 20;
    const pts = [base.clone()];
    let p = base.clone();
    for (let i = 1; i <= steps; i++) {
      phi += THREE.MathUtils.degToRad(0.34);
      p = p.clone().add(new THREE.Vector2(side * Math.cos(phi), -Math.sin(phi)).multiplyScalar(len / steps));
      pts.push(p);
    }
    const widths = pts.map((_, i) => THREE.MathUtils.lerp(126, 62, i / steps) + (i > 2 && i < 16 ? 5 : 0));
    const name = (side === 1 ? FROND_NAMES : FROND_NAMES_W)[k];
    const mesh = landMesh(pts, widths, LAND_H - 0.25, 0xcfb994);
    scene.add(mesh);
    scene.add(foamRing(pts, widths, 75));

    // spine road
    const roadPts = pts.slice(0, -1);
    const roadW = widths.slice(0, -1).map(() => 19);
    const road = flatRoad(roadPts, roadW);
    road.position.y = LAND_H - 0.25 + 0.06;
    scene.add(road);

    // centre-line dashes
    for (let i = 1; i < pts.length - 2; i++) {
      const a = pts[i], b = pts[i + 1];
      const yaw = Math.atan2(b.x - a.x, b.y - a.y);
      for (const f of [0.25, 0.65]) {
        dashXf.push({ x: a.x + (b.x - a.x) * f, z: a.y + (b.y - a.y) * f, yaw });
      }
    }

    fronds.push({ side, k, name, pts, widths, len });
  });
}

/* -------------------------------------------------------- crescent + islands */
{
  const cx = 0, cz = -450, R = 1330, thick = 86;
  const pts = [], widths = [];
  for (let i = 0; i <= 40; i++) {
    const a = Math.PI + (Math.PI * i) / 40;           // 180° → 360°
    pts.push(new THREE.Vector2(cx + Math.cos(a) * R, cz + Math.sin(a) * R));
    widths.push(thick);
  }
  const crescent = landMesh(pts, widths, LAND_H - 0.8, 0xd5c49f);
  scene.add(crescent);
  scene.add(foamRing(pts, widths, 60));

}

/* --------------------------------------------------------------- instancing */
const villaGeo = (() => {
  const parts = [];
  const walls = new THREE.BoxGeometry(17, 7, 15); walls.translate(0, 3.5, 0); parts.push(paint(walls, 0xf6efe2));
  const upper = new THREE.BoxGeometry(11, 4.2, 11); upper.translate(-1.4, 9.1, -0.6); parts.push(paint(upper, 0xece2d1));
  const glass = new THREE.BoxGeometry(17.5, 1.7, 15.5); glass.translate(0, 2.4, 0); parts.push(paint(glass, 0x4b7079));
  const canopy = new THREE.BoxGeometry(19.5, 0.45, 17.5); canopy.translate(0, 7.15, 0); parts.push(paint(canopy, 0xd8c9b1));
  // front facade: porch, door, upper window line
  const porch = new THREE.BoxGeometry(9.4, 0.4, 3.2); porch.translate(0, 4.9, 8.4); parts.push(paint(porch, 0xe4d8c4));
  [-4.3, 4.3].forEach((x) => {
    const col = new THREE.BoxGeometry(0.42, 4.9, 0.42); col.translate(x, 2.45, 9.6); parts.push(paint(col, 0xe9dfcc));
  });
  const door = new THREE.BoxGeometry(3.4, 4.4, 0.5); door.translate(1.9, 2.2, 7.45); parts.push(paint(door, 0x6d4b33));
  const doorFrame = new THREE.BoxGeometry(4.2, 5.0, 0.3); doorFrame.translate(1.9, 2.5, 7.3); parts.push(paint(doorFrame, 0xe9dfcc));
  [-3.4, 0.2, 3.8].forEach((x) => {
    const win = new THREE.BoxGeometry(2.4, 2.3, 0.4); win.translate(x, 9.2, 5.0); parts.push(paint(win, 0x466a74));
  });
  const step = new THREE.BoxGeometry(5.6, 0.35, 2.2); step.translate(1.9, 0.18, 8.6); parts.push(paint(step, 0xd9cdb6));
  // roof parapet around the main volume
  const par = (w, d, x, z) => { const p = new THREE.BoxGeometry(w, 0.95, d); p.translate(x, 7.62, z); parts.push(paint(p, 0xe6dcc9)); };
  par(17.6, 0.5, 0, 7.3); par(17.6, 0.5, 0, -7.3); par(0.5, 15.5, 8.55, 0); par(0.5, 15.5, -8.55, 0);
  // pergola beams over the porch
  for (let i = 0; i < 5; i++) {
    const b = new THREE.BoxGeometry(10.4, 0.22, 0.42); b.translate(0, 5.6, 6.9 + i * 0.92); parts.push(paint(b, 0xcbb99f));
  }
  // garden wall along the street edge
  const gw = new THREE.BoxGeometry(19, 1.15, 0.5); gw.translate(0, 0.58, 11.2); parts.push(paint(gw, 0xe8dcc6));
  // roof plant block
  const ac = new THREE.BoxGeometry(2.6, 1.5, 2.0); ac.translate(-4.2, 8.6, -3.0); parts.push(paint(ac, 0xd6cbb8));
  return mergeGeometries(parts, false);
})();

const palmGeo = (() => {
  const parts = [];
  const trunkG = new THREE.CylinderGeometry(0.5, 0.95, 10.5, 7); trunkG.translate(0, 5.25, 0); parts.push(paint(trunkG, 0x8b6b48));
  const collar = new THREE.CylinderGeometry(0.78, 0.58, 0.9, 8); collar.translate(0, 10.3, 0); parts.push(paint(collar, 0x6f5537));
  for (let i = 0; i < 13; i++) {
    const len = 7.2 + ((i * 37) % 5) * 0.55;
    const leaf = new THREE.ConeGeometry(1.7 + ((i * 13) % 3) * 0.25, len, 4);
    leaf.translate(0, len / 2, 0);
    leaf.rotateZ(-Math.PI / 2 + 0.30 + ((i * 29) % 7) * 0.055);
    leaf.rotateY((Math.PI * 2 * i) / 13 + ((i * 17) % 5) * 0.07);
    leaf.translate(0, 10.6, 0);
    parts.push(paint(leaf, i % 3 === 0 ? 0x2a6132 : (i % 3 === 1 ? 0x35743f : 0x3d7f47)));
  }
  for (let i = 0; i < 5; i++) {
    const leaf = new THREE.ConeGeometry(1.5, 6.2, 4);
    leaf.translate(0, 3.1, 0);
    leaf.rotateZ(-Math.PI / 2 + 0.85);
    leaf.rotateY((Math.PI * 2 * i) / 5 + 0.4);
    leaf.translate(0, 10.2, 0);
    parts.push(paint(leaf, 0x2d6535));
  }
  return mergeGeometries(parts, false);
})();

const treeGeo = (() => {
  const parts = [];
  const t = new THREE.CylinderGeometry(0.3, 0.4, 2.6, 5); t.translate(0, 1.3, 0); parts.push(paint(t, 0x7d6242));
  const c = new THREE.IcosahedronGeometry(2.1, 0); c.scale(1, 1.1, 1); c.translate(0, 4.1, 0); parts.push(paint(c, 0x5b8a4e));
  return mergeGeometries(parts, false);
})();

const villaMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.02, envMapIntensity: 0.5 });
const palmMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.0, envMapIntensity: 0.35 });
const treeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.0, envMapIntensity: 0.3 });

const villaXf = [];   // {pos, yaw, frond, plot}
const palmXf = [];
const treeXf = [];
const poolXf = [];
const lawnXf = [];

fronds.forEach((f) => {
  const curve = new THREE.CatmullRomCurve3(f.pts.map(p => new THREE.Vector3(p.x, 0, p.y)));
  const n = 13;
  const rows = [
    { off: 0.245, beach: false },
    { off: 0.415, beach: true },
  ];
  for (const sideSign of [1, -1]) {
    rows.forEach((row) => {
      for (let i = 0; i < n; i++) {
        const u = 0.10 + (0.80 * i) / (n - 1);
        const p = curve.getPointAt(u);
        const t = curve.getTangentAt(u);
        const nx = -t.z, nz = t.x;
        const w = THREE.MathUtils.lerp(126, 62, u);
        const off = w * row.off * sideSign;
        const px = p.x + nx * off, pz = p.z + nz * off;
        const toRoad = new THREE.Vector3(-nx * sideSign, 0, -nz * sideSign);
        const yaw = Math.atan2(toRoad.x, toRoad.z);
        villaXf.push({ x: px, z: pz, yaw, off: Math.abs(off), frond: f.name, plot: `${f.name}-${100 + i * 2 + (sideSign > 0 ? 0 : 1)}`, beach: row.beach });
        poolXf.push({ x: px + Math.sin(yaw) * 12.5, z: pz + Math.cos(yaw) * 12.5, yaw });
        lawnXf.push({ x: px, z: pz, yaw, s: 1.55 });
      }
    });
  }
  // palms: beach line + road edge, trees: inner verge
  for (let i = 0; i < 34; i++) {
    const u = 0.05 + (0.92 * i) / 33;
    const p = curve.getPointAt(u);
    const t = curve.getTangentAt(u);
    const nx = -t.z, nz = t.x;
    const w = THREE.MathUtils.lerp(126, 62, u);
    for (const s of [1, -1]) {
      if (i % 2 === 0) palmXf.push({ x: p.x + nx * w * 0.195 * s, z: p.z + nz * w * 0.195 * s, r: Math.random() * 6.28, sc: 0.85 + Math.random() * 0.4 });
      treeXf.push({ x: p.x + nx * w * 0.34 * s, z: p.z + nz * w * 0.34 * s, r: Math.random() * 6.28, sc: 0.75 + Math.random() * 0.3 });
    }
  }
});

// keep trees and palms out of the villa footprints
{
  const clear = (list, r) => list.filter((p) => !villaXf.some((v) => (p.x - v.x) ** 2 + (p.z - v.z) ** 2 < r * r));
  const keepP = clear(palmXf, 12.5);
  palmXf.length = 0; palmXf.push(...keepP);
  const keepT = clear(treeXf, 10);
  treeXf.length = 0; treeXf.push(...keepT);
}

function instanced(geo, mat, list, y, { shadow = true } = {}) {
  const mesh = new THREE.InstancedMesh(geo, mat, list.length);
  const m = new THREE.Matrix4();
  const qt = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const s = new THREE.Vector3();
  list.forEach((it, i) => {
    v.set(it.x, y, it.z);
    qt.setFromAxisAngle(new THREE.Vector3(0, 1, 0), it.yaw || it.r || 0);
    const sc = it.sc || it.s || 1;
    s.set(sc, sc, sc);
    m.compose(v, qt, s);
    mesh.setMatrixAt(i, m);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  return mesh;
}

scene.add(instanced(villaGeo, villaMat, villaXf, LAND_H - 0.25));

// road centre-line dashes
{
  const dg = new THREE.BoxGeometry(0.5, 0.08, 5.5);
  const dm = new THREE.MeshStandardMaterial({ color: 0xe8e2d2, roughness: 0.8 });
  scene.add(instanced(dg, dm, dashXf, LAND_H - 0.25 + 0.09, { shadow: false }));
}
scene.add(instanced(palmGeo, palmMat, palmXf, LAND_H - 0.25));
scene.add(instanced(treeGeo, treeMat, treeXf, LAND_H - 0.25));

// pools
{
  const poolGeo = new THREE.PlaneGeometry(9, 4.6);
  poolGeo.rotateX(-Math.PI / 2);
  const poolMat = new THREE.MeshStandardMaterial({ color: 0x59c3d0, roughness: 0.12, metalness: 0.25, envMapIntensity: 1.2 });
  scene.add(instanced(poolGeo, poolMat, poolXf, LAND_H - 0.19, { shadow: false }));
}
// lawns
{
  const lawnGeo = new THREE.PlaneGeometry(30, 26);
  lawnGeo.rotateX(-Math.PI / 2);
  const lawnMat = new THREE.MeshStandardMaterial({ color: 0x6d8a55, roughness: 0.95 });
  scene.add(instanced(lawnGeo, lawnMat, lawnXf, LAND_H - 0.245, { shadow: false }));
}

/* --------------------------------------------------------------- landmarks */
const landmarks = new THREE.Group();
scene.add(landmarks);

function mosque() {
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xf7f1e4, roughness: 0.55, metalness: 0.05, envMapIntensity: 0.6 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xc8a15e, roughness: 0.35, metalness: 0.85, envMapIntensity: 1.1 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x6d95a0, roughness: 0.4, metalness: 0.25, envMapIntensity: 0.8 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(62, 14, 44), white); base.position.y = 7; g.add(base);
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(15, 15, 6, 24), white); drum.position.y = 17; g.add(drum);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(15.5, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), gold); dome.position.y = 20; g.add(dome);
  const portal = new THREE.Mesh(new THREE.BoxGeometry(16, 20, 4), white); portal.position.set(0, 10, 23); g.add(portal);
  const glassBand = new THREE.Mesh(new THREE.BoxGeometry(56, 5, 44.4), glass); glassBand.position.y = 6; g.add(glassBand);
  [-1, 1].forEach((s) => {
    const min = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.2, 34, 12), white); min.position.set(s * 27, 17, -14); g.add(min);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(3.0, 7, 12), gold); cap.position.set(s * 27, 37.5, -14); g.add(cap);
  });
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}
{
  const m = mosque();
  m.position.set(112, LAND_H, -470);
  m.rotation.y = -0.25;
  landmarks.add(m);
}

function retail() {
  const g = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({ color: 0xd9cbb4, roughness: 0.78 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x8d8272, roughness: 0.92 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x4c6f7a, roughness: 0.45, metalness: 0.2, envMapIntensity: 0.6 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(118, 12, 56), stone); body.position.y = 6; g.add(body);
  const band = new THREE.Mesh(new THREE.BoxGeometry(118.4, 6.4, 56.4), glass); band.position.y = 4.6; g.add(band);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(126, 1.1, 62), roofMat); roof.position.y = 12.3; g.add(roof);
  const par = (w, d, x, z) => { const p = new THREE.Mesh(new THREE.BoxGeometry(w, 2.0, d), stone); p.position.set(x, 13.4, z); g.add(p); };
  par(126, 1.2, 0, 30.4); par(126, 1.2, 0, -30.4); par(1.2, 62, 61.4, 0); par(1.2, 62, -61.4, 0);
  const skylight = new THREE.Mesh(new THREE.BoxGeometry(78, 0.6, 14), glass); skylight.position.set(0, 12.95, 6); g.add(skylight);
  for (let i = 0; i < 5; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(9 + (i % 2) * 5, 2.6, 7), roofMat);
    b.position.set(-38 + i * 19, 14.1, i % 2 ? 9 : -12);
    g.add(b);
  }
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}
{
  const r = retail();
  r.position.set(-120, LAND_H, -260);
  r.rotation.y = 0.12;
  landmarks.add(r);
}

function hotel(w, h, d) {
  const g = new THREE.Group();
  const shell = new THREE.MeshStandardMaterial({ color: 0xeae0cf, roughness: 0.6 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x6d95a0, roughness: 0.4, metalness: 0.25, envMapIntensity: 0.8 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), shell); body.position.y = h / 2; g.add(body);
  const gband = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, h * 0.82, d + 0.6), glass); gband.position.y = h / 2; g.add(gband);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}
[205, 238, 300, 332].forEach((deg, i) => {
  const a = THREE.MathUtils.degToRad(deg);
  const x = Math.cos(a) * 1330, z = -450 + Math.sin(a) * 1330;
  const b = hotel(52 + i * 4, 58 + (i % 2) * 22, 26);
  b.position.set(x, LAND_H - 0.8, z);
  b.rotation.y = Math.atan2(-x, -z - 450);
  landmarks.add(b);
});

/* ------------------------------------------------------------------ labels */
function makeLabel(text, sub, worldW = 190) {
  const cv = document.createElement('canvas');
  cv.width = 640; cv.height = 160;
  const g = cv.getContext('2d');
  g.fillStyle = 'rgba(8,18,23,0.66)';
  const r = 12;
  g.beginPath();
  g.moveTo(r, 0); g.lineTo(640 - r, 0); g.quadraticCurveTo(640, 0, 640, r);
  g.lineTo(640, 160 - r); g.quadraticCurveTo(640, 160, 640 - r, 160);
  g.lineTo(r, 160); g.quadraticCurveTo(0, 160, 0, 160 - r);
  g.lineTo(0, r); g.quadraticCurveTo(0, 0, r, 0); g.fill();
  g.fillStyle = '#f6f1e7';
  g.font = '600 40px Helvetica, Arial, sans-serif';
  g.fillText(text, 30, 66);
  g.fillStyle = 'rgba(246,241,231,0.62)';
  g.font = '400 27px Helvetica, Arial, sans-serif';
  g.fillText(sub, 30, 112);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(worldW, worldW * 0.25, 1);
  return sp;
}
const labelSprites = [];
{
  const l1 = makeLabel('Friday Mosque', 'planned · SOM · 1,000 worshippers', 470);
  l1.position.set(112, LAND_H + 78, -470); scene.add(l1); labelSprites.push(l1);
  const l2 = makeLabel('Frond C', 'Beach & Coral Collections', 400);
  l2.position.set(700, 80, -640); scene.add(l2); labelSprites.push(l2);
  const l3 = makeLabel('Retail centre', 'planned · 9,000 sqm', 400);
  l3.position.set(-330, LAND_H + 46, -230); scene.add(l3); labelSprites.push(l3);
}

/* -------------------------------------------------------------- drive path */
const driveFrond = fronds.find(f => f.name === 'C');
const driveCurve = (() => {
  const pts = [
    new THREE.Vector3(0, 7.6, 250),
    new THREE.Vector3(0, 7.6, 60),
    new THREE.Vector3(0, 7.6, -260),
    new THREE.Vector3(0, 7.6, -520),
  ];
  const c = new THREE.CatmullRomCurve3(driveFrond.pts.map(p => new THREE.Vector3(p.x, 7.6, p.y)));
  for (let i = 2; i < 20; i++) pts.push(c.getPointAt(i / 20).clone().add(new THREE.Vector3(0, 0, 0)));
  return new THREE.CatmullRomCurve3(pts);
})();

/* -------------------------------------------------------------- flight path */
const frondLine = (() => {
  const P = driveFrond.pts;
  const cum = [0];
  for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].y - P[i - 1].y));
  const total = cum[cum.length - 1];
  const at = (s) => {
    s = Math.max(0, Math.min(total, s));
    let i = 1; while (i < cum.length - 1 && cum[i] < s) i++;
    const t = (s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
    return { x: P[i - 1].x + (P[i].x - P[i - 1].x) * t, z: P[i - 1].y + (P[i].y - P[i - 1].y) * t };
  };
  const nearest = (x, z) => {
    let bs = 0, bd = 1e9;
    for (let s = 0; s <= total; s += 3) { const q = at(s); const dd = (q.x - x) ** 2 + (q.z - z) ** 2; if (dd < bd) { bd = dd; bs = s; } }
    return bs;
  };
  return { at, nearest, total };
})();

function buildFlight(villaSel) {
  // pick a plot near the frond base, where the spine road runs past the front doors
  let v = villaSel || villaXf.find(x => x.plot === 'C-112') || villaXf[10];
  if (!villaSel) {
    let best = null, bestS = 1e9;
    for (const c of villaXf) {
      if (c.frond !== 'C') continue;
      const sc = frondLine.nearest(c.x, c.z);
      if (sc < 450 || sc > 500) continue;
      if (sc < bestS) { bestS = sc; best = c; }
    }
    if (best) v = best;
  }
  const dx = Math.sin(v.yaw), dz = Math.cos(v.yaw);      // from the villa toward the road
  const sx = dz, sz = -dx;                                // along the street
  const off = v.off || 20;
  const door = new THREE.Vector3(v.x + dx * 2.0, LAND_H + 6.2, v.z + dz * 2.0);
  // descend along the same curve the street camera drives, which is where the asphalt is
  let uV = 0.7, bd = 1e9;
  for (let i = 0; i <= 800; i++) {
    const u = i / 800, q = driveCurve.getPointAt(u);
    const dd = (q.x - v.x) ** 2 + (q.z - v.z) ** 2;
    if (dd < bd) { bd = dd; uV = u; }
  }
  const CL = driveCurve.getLength();
  const back = (dist, y) => { const q = driveCurve.getPointAt(Math.max(0, uV - dist / CL)); return new THREE.Vector3(q.x, y, q.z); };
  const sV = uV * CL;
  // final camera: on the asphalt, stepped toward the villa, looking back at the door
  const finalCam = new THREE.Vector3(
    v.x + dx * (off + 4) + sx * 20,
    LAND_H + 2.2,
    v.z + dz * (off + 4) + sz * 20
  );
  // what the camera looks at while it is still out over the water
  const islandAim = new THREE.Vector3(0, LAND_H + 25, -900);
  const pOpen = new THREE.Vector3(320, 1090, 1600);   // the establishing beat
  const pOpen2 = new THREE.Vector3(288, 1080, 1462);  // end of the four-second hold
  const pJoin = new THREE.Vector3(-70, 330, -60);     // where the original return-home flight resumes
  const path = new THREE.CatmullRomCurve3([
    pOpen,
    pOpen2,
    new THREE.Vector3(190, 850, 1180),
    new THREE.Vector3(55, 520, 690),
    new THREE.Vector3(-25, 395, 230),
    pJoin,
    new THREE.Vector3(-200, 300, -430),
    back(420, 150),
    back(280, 62),
    back(170, 27),
    back(80, LAND_H + 6.5),
    back(20, LAND_H + 2.0),
    finalCam,
  ], false, 'catmullrom', 0.2);
  const nearestU = (pt) => {
    let bu = 0, bd = 1e9;
    for (let i = 0; i <= 2000; i++) {
      const u = i / 2000, q2 = path.getPointAt(u);
      const d = (q2.x - pt.x) ** 2 + (q2.y - pt.y) ** 2 + (q2.z - pt.z) ** 2;
      if (d < bd) { bd = d; bu = u; }
    }
    return bu;
  };
  const uBeat = nearestU(pOpen2), uJoin = nearestU(pJoin);
  return { path, door, islandAim, uBeat, uJoin, villa: v, sV, dbg: () => {
    const L2 = path.getLength();
    const cu = [0.85, 0.9, 0.93, 0.96, 1].map(u => { const pt = path.getPointAt(u); return u + ':(' + pt.x.toFixed(0) + ',' + pt.y.toFixed(0) + ',' + pt.z.toFixed(0) + ')'; }).join(' ');
    const roads = [];
    scene.traverse(o => {
      if (o.isMesh && o.material && o.material.color && o.material.color.getHex() === 0x3b4148) {
        o.geometry.computeBoundingBox();
        const bb = o.geometry.boundingBox;
        roads.push('[' + bb.min.x.toFixed(0) + '..' + bb.max.x.toFixed(0) + ' x ' + bb.min.z.toFixed(0) + '..' + bb.max.z.toFixed(0) + ' y' + o.position.y.toFixed(2) + ']');
      }
    });
    const occ = [];
    const seen = new Set();
    scene.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh) return;
      o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
      if (bb.max.y > 6.2 && bb.min.x < 400 && bb.max.x > 250 && bb.min.z < -600 && bb.max.z > -700) {
        const key = o.material.color ? o.material.color.getHexString() : 'x';
        if (!seen.has(key)) { seen.add(key); occ.push(key + '@y' + bb.max.y.toFixed(1) + '/x' + bb.min.x.toFixed(0) + '..' + bb.max.x.toFixed(0)); }
      }
    });
    return 'OCC=' + occ.join(' ') + ' ROADS=' + roads.length + ' ' + roads.slice(0, 4).join(' ') + ' | V(' + v.x.toFixed(0) + ',' + v.z.toFixed(0) + ') sV=' + sV.toFixed(0);
  } };
}
const PLOT_Q = q.get('plot');
let flight = buildFlight(PLOT_Q ? villaXf.find(x => x.plot === PLOT_Q) : null);

/* --------------------------------------------------------------- interaction */
let mode = ['flight', 'aerial', 'street', 'plot'].includes(VIEW) ? VIEW : 'flight';
let flightU = 0;
let flightT = 0;
let lastRoll = 0;
const CUT30 = q.get('cut') === '30';
const DUR_LONG = 55, DUR_SHORT = 30;
// 4s establishing beat, then the dive and the return-home run, easing into the arrival
const BEAT = 4, DIVE_END = 8.5;
const warp30 = (t) => {
  const uA = flight.uBeat, uJ = flight.uJoin;
  if (t <= BEAT) return uA * (t / BEAT);                      // four-second establishing beat
  if (t <= DIVE_END) {                                        // dive onto the trunk road
    const s = (t - BEAT) / (DIVE_END - BEAT);
    return uA + (uJ - uA) * Math.pow(s, 1.25);
  }
  const s = Math.min(1, (t - DIVE_END) / (DUR_SHORT - DIVE_END));   // the return-home run, easing into the arrival
  return Math.min(1, uJ + (1 - uJ) * (1 - Math.pow(1 - s, 1.5)));
};
let cardPersonal = false;
const FROM_U = q.get('from') ? parseFloat(q.get('from')) : null;
const FROM_T = (q.get('t') !== null && q.get('t') !== '') ? parseFloat(q.get('t')) : null;
if (FROM_T !== null) { flightT = FROM_T / DUR_SHORT; flightU = warp30(FROM_T); }
if (FROM_U !== null) flightU = FROM_U;

function revealCard(personal) {
  const el = document.getElementById('plot');
  if (!el) return;
  el.style.opacity = '0';
  el.style.transform = 'translateY(6px)';
  requestAnimationFrame(() => {
    el.style.opacity = '1';
    el.style.transform = 'translateY(0)';
    if (personal) el.classList.add('personal');
  });
}
let driveU = 0.62;
let speedMul = 1;
let yawOffset = 0, pitchOffset = q.get('pitch') ? parseFloat(q.get('pitch')) : 0;
let dragging = false, lastX = 0, lastY = 0;
let orbitAngle = 0;

const plotEl = document.querySelector('#plot .ptitle');
const plotMeta = document.querySelector('#plot .pmeta');
let heroLabel = LBL.label(flight.villa.frond, flight.villa.plot.split('-')[1]);
let heroMeta = LBL.illus(flight.villa.beach);
function refreshHero() {
  heroLabel = LBL.label(flight.villa.frond, flight.villa.plot.split('-')[1]);
  heroMeta = LBL.illus(flight.villa.beach);
}
function heroCard() {
  if (!plotEl) return;
  plotEl.textContent = heroLabel;
  plotMeta.textContent = heroMeta;
}
heroCard();

/* -------------------------------------------------------------- plot picker */
const pickRow = document.querySelector('#pick .pk-row');
const pickLabelEl = document.querySelector('#pick .pk-label');
if (LANG === 'ar' && pickLabelEl) pickLabelEl.textContent = 'اختر قطعة';
const PICK_PLOTS = (() => {
  const cs = villaXf.filter(v => v.frond === 'C')
    .sort((a, b) => parseInt(a.plot.split('-')[1], 10) - parseInt(b.plot.split('-')[1], 10));
  const out = [];
  const cur = cs.find(v => v.plot === flight.villa.plot);
  if (cur) out.push(cur);
  const step = Math.max(1, Math.round(cs.length / 8));
  for (let i = 0; i < cs.length && out.length < 8; i += step) {
    if (!out.some(o => o.plot === cs[i].plot)) out.push(cs[i]);
  }
  return out;
})();
function markPick() {
  if (!pickRow) return;
  for (const b of pickRow.children) b.classList.toggle('on', b.dataset.plot === flight.villa.plot);
}
function selectPlot(v) {
  if (!v) return;
  flight = buildFlight(v);
  flightU = 0; flightT = 0; cardPersonal = false;
  mode = 'flight';
  refreshHero(); heroCard(); markPick();
  const card = document.getElementById('plot');
  if (card) card.classList.remove('personal');
}
if (pickRow) {
  for (const v of PICK_PLOTS) {
    const num = v.plot.split('-')[1];
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.plot = v.plot;
    b.textContent = LANG === 'ar'
      ? `${AR.plot} ${AR_DIGITS ? arNum(num) : num}`
      : `Plot ${num}`;
    b.addEventListener('click', () => selectPlot(v));
    pickRow.appendChild(b);
  }
  markPick();
}

addEventListener('keydown', (e) => {
  if (e.key === '1') mode = 'aerial';
  if (e.key === '4') mode = 'flight';
  if (e.key === '2') mode = 'street';
  if (e.key === '3') mode = 'plot';
  if (e.key.toLowerCase() === 'd') setPalette(pal === PALETTES.day ? 'dusk' : 'day');
  if (e.key.toLowerCase() === 'w') speedMul = Math.min(3.5, speedMul + 0.4);
  if (e.key.toLowerCase() === 's') speedMul = Math.max(0.15, speedMul - 0.4);
});
renderer.domElement.addEventListener('pointerdown', (e) => { dragging = true; lastX = e.clientX; lastY = e.clientY; });
addEventListener('pointerup', () => { dragging = false; });
addEventListener('pointermove', (e) => {
  if (!dragging) return;
  yawOffset -= (e.clientX - lastX) * 0.0035;
  pitchOffset = THREE.MathUtils.clamp(pitchOffset - (e.clientY - lastY) * 0.0025, -0.35, 0.45);
  lastX = e.clientX; lastY = e.clientY;
});

function setPalette(name) {
  pal = PALETTES[name];
  skyUniforms.uTop.value = C(pal.top);
  skyUniforms.uBottom.value = C(pal.bottom);
  skyUniforms.uSun.value.copy(pal.sunPos).normalize();
  skyUniforms.uSunColor.value = C(pal.sunColor);
  skyUniforms.uGlow.value = pal.glow;
  skyUniforms.uHorizonCool.value = C(pal.horizonCool);
  skyUniforms.uHorizonWarm.value = C(pal.horizonWarm);
  waterUniforms.uDeep.value = C(pal.waterDeep);
  waterUniforms.uShallow.value = C(pal.waterShallow);
  waterUniforms.uSky.value = C(pal.bottom);
  waterUniforms.uSunDir.value.copy(pal.sunPos).normalize();
  waterUniforms.uSunColor.value = C(pal.sunColor);
  sun.position.copy(pal.sunPos);
  sun.color = C(pal.sunColor);
  sun.intensity = pal.sunIntensity;
  hemi.color = C(pal.hemiSky);
  hemi.groundColor = C(pal.hemiGround);
  hemi.intensity = pal.hemiIntensity;
  scene.fog.color = C(pal.fog);
  scene.fog.density = pal.fogDensity;
  renderer.toneMappingExposure = pal.exposure;
}
if (START_DUSK) setPalette('dusk');
if (q.get('dbg')) document.title = flight.dbg();

/* -------------------------------------------------------------- camera work */
const tmpTarget = new THREE.Vector3();

function updateCamera(dt) {
  for (const l of labelSprites) l.visible = mode === 'aerial';
  if (mode === 'flight') {
    if (!FROZEN && FIXED_U === null && FROM_T === null) {
      if (CUT30) {
        flightT = Math.min(1, flightT + dt / DUR_SHORT);
        flightU = warp30(flightT * DUR_SHORT);
      } else {
        const slow = flightU > 0.86 ? 1 - 0.78 * Math.min(1, (flightU - 0.86) / 0.14) : 1;
        flightU = Math.min(1, flightU + dt * 0.019 * slow);
      }
    }
    const u = FIXED_U !== null ? FIXED_U : (FROZEN ? 0 : flightU);
    camera.position.copy(flight.path.getPointAt(u));
    const ahead = flight.path.getPointAt(Math.min(1, u + 0.05));
    // uL: progress inside the original return-home flight, 0 at the join
    const inFlight = u >= flight.uJoin;
    const uL = inFlight ? (u - flight.uJoin) / (1 - flight.uJoin) : 0;
    const k = THREE.MathUtils.smoothstep(uL, 0.709, 1.0);
    // hold the island in frame through the opening and the crossing
    const w = inFlight ? 1 - THREE.MathUtils.smoothstep(uL, 0.20, 0.418) : 1;
    // sweep the crossing aim sideways, so the island slides across the frame instead of sitting still
    const islandAim = flight.islandAim.clone().setX(flight.islandAim.x - 170 * (inFlight ? THREE.MathUtils.smoothstep(uL, -0.55, 0.20) : 0));
    const aim = ahead.clone().lerp(islandAim, w).lerp(flight.door, k);
    aim.y += (1 - k) * 2.0;
    camera.lookAt(aim);
    // lean into the turn, the way a flying camera does; the path curves through the crossing
    const t1 = flight.path.getTangentAt(Math.max(0, u - 0.010));
    const t2 = flight.path.getTangentAt(Math.min(1, u + 0.010));
    let dyaw = Math.atan2(t2.x, t2.z) - Math.atan2(t1.x, t1.z);
    if (dyaw > Math.PI) dyaw -= 2 * Math.PI;
    if (dyaw < -Math.PI) dyaw += 2 * Math.PI;
    const rollGate = (inFlight ? THREE.MathUtils.smoothstep(uL, 0.0, 0.06) : 0) * (1 - THREE.MathUtils.smoothstep(uL, 0.49, 0.745));
    const roll = THREE.MathUtils.clamp(dyaw * 6.0, -0.11, 0.11) * rollGate;
    lastRoll = roll;
    camera.rotateZ(roll);
    camera.rotateY(yawOffset);
    camera.rotateX(pitchOffset);
    if (inFlight && uL > 0.709 && plotEl) {
      if (!cardPersonal) { cardPersonal = true; revealCard(true); }
      plotEl.textContent = LBL.your(flight.villa.frond);
      plotMeta.textContent = heroMeta;
    } else {
      heroCard();
    }
  } else if (mode === 'aerial') {
    if (!FROZEN) orbitAngle += dt * 0.045;
    const a = orbitAngle + (FROZEN ? 0.22 : 0);
    const R = 2450, H = 1620;
    camera.position.set(Math.sin(a) * R, H, -720 + Math.cos(a) * R);
    camera.lookAt(0, 0, -760);
    heroCard();
  } else if (mode === 'street') {
    if (!FROZEN) driveU = Math.min(0.995, driveU + dt * 0.0135 * speedMul);
    const u = FIXED_U !== null ? FIXED_U : (FROZEN ? 0.62 : driveU);
    const p = driveCurve.getPointAt(u);
    camera.position.set(p.x, p.y + 0.3, p.z);
    const ahead = driveCurve.getPointAt(Math.min(1, u + 0.012));
    tmpTarget.copy(ahead).setY(ahead.y + 1.4);
    camera.lookAt(tmpTarget);
    camera.rotateY(yawOffset);
    camera.rotateX(pitchOffset);
    heroCard();
  } else {
    const v = flight.villa;
    const t = FROZEN ? 0 : performance.now() * 0.00012;
    const dx = Math.sin(v.yaw), dz = Math.cos(v.yaw);
    const d = (v.off || 20) + 6;
    const sx = dz, sz = -dx;
    camera.position.set(v.x + dx * d + sx * 30, LAND_H + 12, v.z + dz * d + sz * 30);
    camera.lookAt(v.x - dx * 4, LAND_H + 3.5, v.z - dz * 4);
    heroCard();
  }
}

function updatePlotCard(p) {
  let best = null, bestD = 1e9;
  for (const v of villaXf) {
    const d = (v.x - p.x) ** 2 + (v.z - p.z) ** 2;
    if (d < bestD) { bestD = d; best = v; }
  }
  if (best && plotEl && bestD < 140 * 140) {
    plotEl.textContent = LBL.label(best.frond, best.plot.split('-')[1]);
    plotMeta.textContent = LBL.illus(best.beach);
  }
}

/* -------------------------------------------------------------------- loop */
const clock = new THREE.Clock();
let firstFrame = true;
function animate() {
  const dt = Math.min(clock.getDelta(), 0.05);
  waterUniforms.uTime.value += dt;
  updateCamera(dt);
  renderer.render(scene, camera);
  if (firstFrame) {
    firstFrame = false;
    document.getElementById('loading').classList.add('gone');
    window.__ready = true;
  }
  requestAnimationFrame(animate);
}

function fitFov() {
  const a = window.innerWidth / window.innerHeight;
  camera.fov = a < 1 ? 58 : 42;
  camera.aspect = a;
  camera.updateProjectionMatrix();
}
fitFov();

addEventListener('resize', () => {
  fitFov();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

/* --------------------------------------------------------------- framing metric */
if (q.get('metric')) {
  const probe = [new THREE.Vector3(0, 2, -450), flight.door.clone(), new THREE.Vector3(0, 2, -1400)];
  const rows = [];
  const out = {};
  for (let t = 7; t <= 14.001; t += 0.5) {
    flightT = Math.min(1, t / DUR_SHORT);
    updateCamera(0);
    camera.updateMatrixWorld(true);
    const pts = probe.map(v => {
      const c = v.clone().project(camera);
      return [Math.round((c.x * 0.5 + 0.5) * 1400), Math.round((-c.y * 0.5 + 0.5) * 788)];
    });
    rows.push({ t: +t.toFixed(1), u: +flightU.toFixed(3), y: Math.round(camera.position.y),
      pos: [Math.round(camera.position.x), Math.round(camera.position.z)],
      p: pts, d: Math.round(camera.position.distanceTo(flight.door)), r: +(lastRoll * 57.3).toFixed(2) });
  }
  document.title = 'METRIC' + JSON.stringify({ uBeat: +flight.uBeat.toFixed(3), uJoin: +flight.uJoin.toFixed(3), rows });
}


animate();
