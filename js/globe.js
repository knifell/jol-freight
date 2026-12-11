// 3D-глобус: ночная Земля, приближение к Центральной Азии и маршруты фур из Оша.
import * as THREE from "three";
import { HOME, ROUTES, routeWindow } from "./routes.js?v=2";

const D2R = Math.PI / 180;
const ll = (lat, lon, r = 1) => {
  const phi = (90 - lat) * D2R, th = (lon + 180) * D2R;
  return new THREE.Vector3(-r * Math.sin(phi) * Math.cos(th), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(th));
};
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;

// ключевые кадры камеры: [доля, широта, долгота, расстояние]
const KEYS = [
  [0.0, 16, null, 3.7],
  [0.42, 40.6, 73.2, 1.72],
  [0.52, 41.5, 70, 1.95],
  [0.8, 46, 58, 2.75],
  [1.0, 43.5, 69, 2.35],
];

const EARTH_VS = `
varying vec2 vUv; varying vec3 vN; varying vec3 vW;
void main(){ vUv=uv; vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
const EARTH_FS = `
uniform sampler2D dayMap; uniform sampler2D nightMap; uniform sampler2D specMap; uniform vec3 sunDir; uniform float fade;
varying vec2 vUv; varying vec3 vN; varying vec3 vW;
void main(){
  vec3 n=normalize(vN); float d=dot(n,sunDir);
  float dayMix=smoothstep(-0.12,0.3,d);
  vec3 day=texture2D(dayMap,vUv).rgb; day=pow(day,vec3(1.15))*(0.18+1.05*max(d,0.));
  vec3 lights=texture2D(nightMap,vUv).rgb;
  vec3 night=lights*vec3(1.,.74,.42)*2.1 + texture2D(dayMap,vUv).rgb*vec3(.05,.07,.12);
  vec3 col=mix(night,day*.95,dayMix);
  vec3 v=normalize(cameraPosition-vW);
  float spec=texture2D(specMap,vUv).r*pow(max(dot(reflect(-sunDir,n),v),0.),60.)*.28*dayMix;
  col+=vec3(1.,.86,.6)*spec;
  float rim=pow(1.-max(dot(n,v),0.),3.);
  col+=vec3(.25,.5,1.)*rim*.55;
  gl_FragColor=vec4(col*fade,1.);
}`;
const ATM_VS = `varying vec3 vN; void main(){ vN=normalize(normalMatrix*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
const ATM_FS = `uniform float fade; varying vec3 vN; void main(){ float i=pow(.68-dot(vN,vec3(0,0,1.)),3.2); gl_FragColor=vec4(.32,.6,1.,1.)*i*fade; }`;

export async function createGlobe(canvas, labelsEl, { reduce = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setClearColor(0x05080f, 1);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 200);

  const loader = new THREE.TextureLoader();
  const load = (u) => new Promise((res, rej) => loader.load(u, res, undefined, rej));
  const [day, night, spec] = await Promise.all([
    load("assets/earth_atmos_2048.jpg"), load("assets/earth_lights_2048.png"), load("assets/earth_specular_2048.jpg"),
  ]);
  day.colorSpace = THREE.SRGBColorSpace;
  [day, night, spec].forEach((t) => (t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())));

  const fade = { value: reduce ? 1 : 0 };
  const sunDir = ll(18, 150).normalize();
  scene.add(new THREE.Mesh(
    new THREE.SphereGeometry(1, 128, 128),
    new THREE.ShaderMaterial({ uniforms: { dayMap: { value: day }, nightMap: { value: night }, specMap: { value: spec }, sunDir: { value: sunDir }, fade }, vertexShader: EARTH_VS, fragmentShader: EARTH_FS })
  ));
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(1.07, 64, 64),
    new THREE.ShaderMaterial({ uniforms: { fade }, vertexShader: ATM_VS, fragmentShader: ATM_FS, side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })));

  // звёзды
  const sp = new Float32Array(2400 * 3);
  for (let i = 0; i < 2400; i++) {
    const v = new THREE.Vector3().randomDirection().multiplyScalar(60 + Math.random() * 30);
    sp.set([v.x, v.y, v.z], i * 3);
  }
  const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(sp, 3));
  const starMat = new THREE.PointsMaterial({ color: 0x9fb2d6, size: 1.3, sizeAttenuation: false, transparent: true, opacity: 0 });
  scene.add(new THREE.Points(sg, starMat));

  // Ош: точка и пульсирующее кольцо
  const amber = new THREE.Color(0xffb547);
  const homePos = ll(HOME.lat, HOME.lon, 1.002);
  const homeDot = new THREE.Mesh(new THREE.SphereGeometry(0.009, 16, 16), new THREE.MeshBasicMaterial({ color: amber }));
  homeDot.position.copy(homePos); scene.add(homeDot);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.012, 0.016, 48), new THREE.MeshBasicMaterial({ color: amber, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
  ring.position.copy(homePos); ring.lookAt(homePos.clone().multiplyScalar(2)); scene.add(ring);

  // маршруты: дуги большого круга, приподнятые над Землёй
  const arcs = ROUTES.map((r) => {
    const a = homePos.clone().normalize(), b = ll(r.lat, r.lon).normalize();
    const ang = a.angleTo(b), pts = [];
    const q = new THREE.Quaternion().setFromUnitVectors(a, b);
    for (let i = 0; i <= 64; i++) {
      const t = i / 64;
      const v = a.clone().applyQuaternion(new THREE.Quaternion().slerp(q, t));
      pts.push(v.multiplyScalar(1.003 + Math.sin(Math.PI * t) * (0.02 + ang * 0.22)));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = new THREE.TubeGeometry(curve, 160, 0.0032, 6, false);
    geo.setDrawRange(0, 0);
    scene.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: amber, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })));
    const end = new THREE.Mesh(new THREE.SphereGeometry(0.0065, 12, 12), new THREE.MeshBasicMaterial({ color: 0xffe2b0, transparent: true, opacity: 0 }));
    end.position.copy(ll(r.lat, r.lon, 1.002)); scene.add(end);
    const pulse = new THREE.Mesh(new THREE.SphereGeometry(0.008, 12, 12), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending }));
    scene.add(pulse);
    return { r, curve, geo, total: geo.index.count, end, pulse, endPos: end.position.clone() };
  });

  // подписи городов (HTML)
  const labels = [];
  const mkLabel = (text, pos, off, home) => {
    const el = document.createElement("span"); el.className = "lbl" + (home ? " home" : ""); el.textContent = text;
    labelsEl.appendChild(el);
    const L = { el, pos, off, w: 0, h: 0, x: 0, y: 0, show: false, on: false };
    labels.push(L); return L;
  };
  const homeLbl = mkLabel(HOME.name, homePos, [0, 26], true);
  arcs.forEach((a) => (a.lbl = mkLabel(a.r.name, a.endPos, a.r.off)));

  let w = 0, h = 0, mobile = false;
  function resize() {
    w = canvas.clientWidth; h = canvas.clientHeight; mobile = w < 720;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.6 : 1.75));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // текст слева (на телефоне — снизу), поэтому Землю сдвигаем вправо (вверх)
    if (mobile) camera.setViewOffset(w, h, 0, h * 0.17, w, h); else camera.setViewOffset(w, h, -w * 0.24, 0, w, h);
    camera.updateProjectionMatrix();
    labels.forEach((L) => { L.w = L.el.offsetWidth; L.h = L.el.offsetHeight; }); // размеры читаем только здесь
  }
  resize();

  let idleLon = 150, last = performance.now(), born = performance.now();
  const tmp = new THREE.Vector3(), toCam = new THREE.Vector3(), nrm = new THREE.Vector3();

  function project(L) {
    tmp.copy(L.pos).project(camera);
    toCam.copy(camera.position).sub(L.pos);
    const front = toCam.dot(nrm.copy(L.pos).normalize()) > 0 && tmp.z < 1;
    const k = mobile ? 0.75 : 1;
    L.x = (tmp.x * 0.5 + 0.5) * w + L.off[0] * k;
    L.y = (-tmp.y * 0.5 + 0.5) * h + L.off[1] * k;
    L.on = L.show && front;
  }
  // раздвигаем пересекающиеся подписи по вертикали
  function declutter() {
    const vis = labels.filter((L) => L.on).sort((a, b) => a.y - b.y);
    for (let pass = 0; pass < 3; pass++)
      for (let i = 0; i < vis.length; i++)
        for (let j = i + 1; j < vis.length; j++) {
          const A = vis[i], B = vis[j];
          const ox = (A.w + B.w) / 2 + 4 - Math.abs(A.x - B.x), oy = (A.h + B.h) / 2 + 3 - Math.abs(A.y - B.y);
          if (ox > 0 && oy > 0) { const s = oy / 2; if (A.y <= B.y) { A.y -= s; B.y += s; } else { A.y += s; B.y -= s; } }
        }
  }
  function draw(L) {
    const half = L.w / 2 + 6;
    const x = clamp(L.x, half, w - half);
    L.el.style.transform = `translate(${x.toFixed(1)}px,${L.y.toFixed(1)}px) translate(-50%,-50%)`;
    if (L.el.classList.contains("on") !== L.on) L.el.classList.toggle("on", L.on);
  }

  function update(p) {
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!reduce) {
      fade.value = smooth(clamp((now - born) / 1400));
      if (p < 0.02) idleLon -= dt * 4; // медленное вращение, пока не начали листать
    }
    starMat.opacity = 0.75 * fade.value;

    let k = 0; while (k < KEYS.length - 2 && p > KEYS[k + 1][0]) k++;
    const A = KEYS[k], B = KEYS[k + 1];
    const t = smooth(clamp((p - A[0]) / (B[0] - A[0])));
    let lon = lerp(A[2] ?? idleLon, B[2], t), lat = lerp(A[1], B[1], t), dist = lerp(A[3], B[3], t);
    if (camera.aspect < 1) { // узкий экран: отдаляем и чуть смещаем к западу, чтобы влезли Москва и Стамбул
      const wide = smooth(clamp((p - 0.5) / 0.3));
      dist *= 1 + (1 - camera.aspect) * (0.75 + 0.35 * wide);
      lon -= 7 * wide;
    }
    camera.position.copy(ll(lat, lon, dist));
    camera.lookAt(0, 0, 0);

    const s = reduce ? 0 : ((now / 1000) % 1.6) / 1.6;
    ring.scale.setScalar(1 + s * 2.2);
    ring.material.opacity = (reduce ? 0.6 : 1 - s) * clamp((p - 0.15) * 6);

    arcs.forEach((a, i) => {
      const [from, to] = routeWindow(i);
      const rev = clamp((p - from) / (to - from));
      a.geo.setDrawRange(0, Math.floor((a.total * rev) / 6) * 6);
      a.end.material.opacity = rev >= 1 ? 1 : 0;
      if (rev >= 1 && !reduce) {
        const u = ((now / 1000) * 0.35 + i * 0.17) % 1;
        a.pulse.position.copy(a.curve.getPointAt(u));
        a.pulse.material.opacity = Math.sin(Math.PI * u) * 0.95;
      } else a.pulse.material.opacity = 0;
      a.lbl.show = rev >= 0.98;
    });
    homeLbl.show = p > 0.2;
    labels.forEach(project);
    declutter();
    labels.forEach(draw);
    renderer.render(scene, camera);
  }

  return { update, resize };
}
