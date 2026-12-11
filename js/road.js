// Сцена «дорога в горах»: слои гор с параллаксом, небо меняется от рассвета к дню, фура едет по дороге.
const VW = 1600, VH = 900, WORLD = 5200;
let TRUCK_X = 600; // пересчитывается под ширину экрана, чтобы фура всегда была видна
const NS = "http://www.w3.org/2000/svg";
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => { const A = hex(a), B = hex(b); return "rgb(" + A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(",") + ")"; };
// палитры: верх неба, середина, горизонт, 4 слоя гор, солнце
const PAL = {
  dawn: ["#0f1a3d", "#4a2e63", "#ff9a5c", "#7d6a93", "#554a75", "#2f2b4d", "#141327", "#ffcf8a"],
  snow: ["#46536c", "#8290a7", "#c7d0dc", "#9aa6b8", "#74829a", "#4c596f", "#242c3c", "#f4f6fa"],
  day:  ["#2d74d2", "#7cb2ec", "#d8ebff", "#8eafce", "#5e85a7", "#3a5e7c", "#1d3142", "#fff6dc"],
};
const palAt = (p) => {
  const [A, B, t] = p < 0.42 ? [PAL.dawn, PAL.snow, p / 0.42] : [PAL.snow, PAL.day, clamp((p - 0.42) / 0.48)];
  return A.map((c, i) => mix(c, B[i], t));
};

// детерминированный «шум» для хребтов
function ridgeFn(seed, f) {
  const ph = [seed * 1.7, seed * 3.1, seed * 5.3, seed * 7.9];
  return (x) => {
    const n = 0.5 + 0.5 * Math.sin(x * f + ph[0]) * Math.cos(x * f * 0.53 + ph[1]);
    const n2 = 0.5 + 0.5 * Math.sin(x * f * 2.3 + ph[2]);
    const n3 = 0.5 + 0.5 * Math.sin(x * f * 5.1 + ph[3]);
    return Math.pow(0.62 * n + 0.26 * n2 + 0.12 * n3, 1.5);
  };
}
const roadY = (x) => 806 + 12 * Math.sin(x * 0.0029) + 7 * Math.sin(x * 0.0071 + 1);

function ridgePath(fn, base, amp, step = 12) {
  let d = `M0 ${VH} L0 ${(base - amp * fn(0)).toFixed(1)}`;
  for (let x = step; x <= WORLD; x += step) d += ` L${x} ${(base - amp * fn(x)).toFixed(1)}`;
  return d + ` L${WORLD} ${VH} Z`;
}

const LAYERS = [
  { base: 590, amp: 330, speed: 0.12, seed: 1, f: 0.0042, snow: 0.62 },
  { base: 660, amp: 270, speed: 0.28, seed: 2, f: 0.0055, snow: 0.7 },
  { base: 740, amp: 170, speed: 0.55, seed: 3, f: 0.0075, snow: 0 },
];

const TRUCK = `
<g id="truck">
  <polygon id="beam" points="248,-38 560,-70 560,6 248,-22" fill="url(#beamGrad)"/>
  <rect x="-8" y="-104" width="186" height="80" rx="6" fill="#e9edf5"/>
  <rect x="-8" y="-104" width="186" height="10" rx="4" fill="#ffb547"/>
  <text x="85" y="-52" text-anchor="middle" font-family="Golos Text,system-ui,sans-serif" font-weight="700" font-size="30" fill="#0d1424" letter-spacing="2">ЖОЛ</text>
  <rect x="178" y="-34" width="14" height="10" fill="#2a3346"/>
  <path d="M188 -24 V-86 Q188 -92 194 -92 H226 Q236 -92 240 -82 L252 -52 Q254 -48 254 -42 V-24 Z" fill="#ffb547"/>
  <path d="M200 -84 H224 Q229 -84 231 -79 L240 -56 H200 Z" fill="#1b2538"/>
  <rect x="246" y="-40" width="8" height="6" rx="2" fill="#fff4cf"/>
  <rect x="-8" y="-26" width="262" height="6" fill="#1b2230"/>
  <g class="wheel" data-cx="22"><circle cx="22" cy="-14" r="15" fill="#0b0e16"/><circle cx="22" cy="-14" r="6" fill="#6c7487"/><rect x="20.5" y="-27" width="3" height="26" fill="#3a4152"/></g>
  <g class="wheel" data-cx="58"><circle cx="58" cy="-14" r="15" fill="#0b0e16"/><circle cx="58" cy="-14" r="6" fill="#6c7487"/><rect x="56.5" y="-27" width="3" height="26" fill="#3a4152"/></g>
  <g class="wheel" data-cx="222"><circle cx="222" cy="-14" r="15" fill="#0b0e16"/><circle cx="222" cy="-14" r="6" fill="#6c7487"/><rect x="220.5" y="-27" width="3" height="26" fill="#3a4152"/></g>
</g>`;

export function createRoad(host, { reduce = false } = {}) {
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${VW} ${VH}`);
  svg.setAttribute("preserveAspectRatio", "xMidYMax slice");
  let html = `
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop id="s0" offset="0"/><stop id="s1" offset=".55"/><stop id="s2" offset="1"/>
    </linearGradient>
    <radialGradient id="sunGlow"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
    <linearGradient id="beamGrad" x1="0" x2="1"><stop offset="0" stop-color="#fff2c4" stop-opacity=".55"/><stop offset="1" stop-color="#fff2c4" stop-opacity="0"/></linearGradient>`;
  LAYERS.forEach((L, i) => { if (L.snow) html += `<clipPath id="clip${i}"><path d="${ridgePath(ridgeFn(L.seed, L.f), L.base, L.amp)}"/></clipPath>`; });
  html += `</defs>
  <rect width="${VW}" height="${VH}" fill="url(#sky)"/>
  <g id="sun"><circle r="160" fill="url(#sunGlow)" opacity=".5"/><circle id="sunCore" r="46"/></g>`;
  LAYERS.forEach((L, i) => {
    const fn = ridgeFn(L.seed, L.f);
    html += `<g class="layer" data-speed="${L.speed}"><path class="ridge" d="${ridgePath(fn, L.base, L.amp)}"/>`;
    if (L.snow) html += `<rect clip-path="url(#clip${i})" x="0" y="0" width="${WORLD}" height="${(L.base - L.amp * L.snow).toFixed(0)}" fill="#f4f7fb" opacity=".85"/>`;
    html += `</g>`;
  });
  // ближний слой: земля, дорога, столбики
  let ground = `M0 ${VH}`, road = "";
  for (let x = 0; x <= WORLD; x += 10) { ground += ` L${x} ${(roadY(x) - 8).toFixed(1)}`; road += `${x ? " L" : "M"}${x} ${roadY(x).toFixed(1)}`; }
  ground += ` L${WORLD} ${VH} Z`;
  let posts = "";
  for (let x = 120; x < WORLD; x += 260) { const y = roadY(x) - 14; posts += `<rect x="${x}" y="${(y - 34).toFixed(1)}" width="5" height="36" fill="#d8dde6"/><rect x="${x}" y="${(y - 34).toFixed(1)}" width="5" height="8" fill="#ff6b4a"/>`; }
  html += `<g class="layer" data-speed="1" id="near"><path class="ridge" d="${ground}"/>
    <path d="${road}" fill="none" stroke="#0c0f19" stroke-width="40" stroke-linecap="round"/>
    <path d="${road}" fill="none" stroke="#ffcf6a" stroke-width="3" stroke-dasharray="30 34" opacity=".8"/>${posts}</g>
  ${TRUCK}
  <g id="snow"></g>`;
  svg.innerHTML = html;
  host.appendChild(svg);

  const layers = [...svg.querySelectorAll(".layer")], ridges = [...svg.querySelectorAll(".ridge")];
  const stops = ["s0", "s1", "s2"].map((id) => svg.getElementById(id));
  const sun = svg.getElementById("sun"), sunCore = svg.getElementById("sunCore");
  const truck = svg.getElementById("truck"), beam = svg.getElementById("beam");
  const wheels = [...svg.querySelectorAll(".wheel")];
  const snowG = svg.getElementById("snow");
  const flakes = Array.from({ length: 110 }, () => {
    const c = document.createElementNS(NS, "circle");
    c.setAttribute("r", (1.2 + Math.random() * 2.6).toFixed(1)); c.setAttribute("fill", "#fff");
    snowG.appendChild(c);
    return { c, x: Math.random() * VW, y: Math.random() * VH, v: 40 + Math.random() * 70, drift: Math.random() * 6.28 };
  });

  function fit() {
    const cw = host.clientWidth || 1, ch = host.clientHeight || 1;
    const scale = Math.max(cw / VW, ch / VH), shown = cw / scale, left = (VW - shown) / 2;
    TRUCK_X = Math.round(left + shown * (shown < 760 ? 0.1 : 0.2));
  }
  fit();
  addEventListener("resize", fit);

  let last = performance.now(), lastP = -1;
  addEventListener("resize", () => (lastP = -1));
  function update(p) {
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
    const snowAmt = reduce ? 0 : clamp(1 - Math.abs(p - 0.42) / 0.17);
    if (snowAmt > 0) animateSnow(now, dt);
    if (Math.abs(p - lastP) < 0.0002) return; // кадр не изменился — не перерисовываем сцену
    lastP = p;
    snowG.style.opacity = snowAmt.toFixed(2);
    const pal = palAt(p);
    stops.forEach((s, i) => s.setAttribute("stop-color", pal[i]));
    ridges.forEach((r, i) => r.setAttribute("fill", pal[3 + i]));
    sunCore.setAttribute("fill", pal[7]);
    const sunUp = clamp(p / 0.9);
    sun.setAttribute("transform", `translate(${1120 - sunUp * 300} ${640 - sunUp * 450})`);
    sun.style.opacity = (1 - 0.8 * Math.max(0, 1 - Math.abs(p - 0.42) / 0.16)).toFixed(2);

    const travel = p * (WORLD - VW);
    layers.forEach((g) => g.setAttribute("transform", `translate(${(-travel * +g.dataset.speed).toFixed(1)} 0)`));

    const wx = TRUCK_X + travel, y = roadY(wx);
    const slope = (roadY(wx + 120) - roadY(wx)) / 120;
    truck.setAttribute("transform", `translate(${TRUCK_X} ${(y - 12).toFixed(1)}) rotate(${(Math.atan(slope) * 57.3).toFixed(2)})`);
    const ang = (travel / (2 * Math.PI * 15)) * 360;
    wheels.forEach((w) => w.setAttribute("transform", `rotate(${ang.toFixed(1)} ${w.dataset.cx} -14)`));
    beam.style.opacity = clamp(1 - p / 0.3).toFixed(2);
  }
  function animateSnow(now, dt) {
    flakes.forEach((f) => {
      f.y += f.v * dt; f.x += Math.sin(now / 900 + f.drift) * 12 * dt - 30 * dt;
      if (f.y > VH) { f.y = -6; f.x = Math.random() * VW; }
      if (f.x < 0) f.x += VW;
      f.c.setAttribute("cx", f.x.toFixed(1)); f.c.setAttribute("cy", f.y.toFixed(1));
    });
  }
  return { update };
}
