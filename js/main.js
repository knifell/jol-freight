import { createRoad } from "./road.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

// те же маршруты, что на глобусе (дублируем, чтобы подписи работали, даже если 3D не загрузится)
const ROUTES = [
  ["Бишкек", "610 км"], ["Ташкент", "380 км"], ["Алматы", "850 км"],
  ["Урумчи", "1 250 км"], ["Москва", "4 300 км"], ["Стамбул", "4 900 км"],
];
const routeWindow = (i) => [0.52 + i * 0.04, 0.52 + i * 0.04 + 0.12];

$("#routeList").innerHTML = ROUTES.map(([n, km]) => `<li>${n}<span>${km}</span></li>`).join("");
const routeItems = $$("#routeList li");

/* ---------- прогресс «липких» глав ---------- */
const stages = {
  globe: { el: $(".globe-stage"), p: 0, target: 0, visible: true },
  road: { el: $(".road-stage"), p: 0, target: 0, visible: false },
};
function measure() {
  const y = scrollY, vh = innerHeight;
  for (const s of Object.values(stages)) {
    const top = s.el.offsetTop, len = s.el.offsetHeight - vh;
    s.target = clamp((y - top) / len);
    s.visible = y + vh > top && y < top + s.el.offsetHeight;
  }
}

/* ---------- глава 1: подписи ---------- */
const caps = $$(".cap"), rail = $("#railFill"), hint = $("#scrollHint");
function updateGlobeUI(p) {
  caps.forEach((c) => c.classList.toggle("is-on", p >= +c.dataset.from && p < +c.dataset.to));
  routeItems.forEach((li, i) => li.classList.toggle("lit", p >= routeWindow(i)[1] - 0.02));
  rail.style.height = (p * 100).toFixed(1) + "%";
  hint.style.opacity = p > 0.03 ? 0 : 1;
}

let globe = null;
const canvas = $("#globe");
import("./globe.js")
  .then((m) => m.createGlobe(canvas, $("#labels")))
  .then((g) => { globe = g; })
  .catch(() => { canvas.style.background = "radial-gradient(60% 60% at 70% 50%,#13254a,#05080f)"; });

/* ---------- глава 2: дорога ---------- */
const road = createRoad($("#scene"));
const cards = $$(".card"), tripBar = $("#tripBar"), tripKm = $("#tripKm");
const narrow = matchMedia("(max-width:860px)");
function updateRoadUI(p) {
  let latest = -1;
  cards.forEach((c, i) => { if (p >= +c.dataset.at) latest = i; });
  cards.forEach((c, i) => c.classList.toggle("on", narrow.matches ? i === latest : i <= latest));
  const km = Math.round(clamp((p - 0.05) / 0.8) * 850);
  tripBar.style.width = (km / 8.5).toFixed(1) + "%";
  tripKm.textContent = km;
}

/* ---------- цикл кадров ---------- */
function frame() {
  measure();
  for (const s of Object.values(stages)) {
    const k = reduce ? 1 : 0.11;
    s.p += (s.target - s.p) * k;
    if (Math.abs(s.target - s.p) < 0.0005) s.p = s.target;
  }
  const g = stages.globe, r = stages.road;
  if (g.visible) { updateGlobeUI(g.p); globe && globe.update(g.p); }
  if (r.visible) { road.update(r.p); updateRoadUI(r.p); }
  requestAnimationFrame(frame);
}
addEventListener("resize", () => globe && globe.resize());
requestAnimationFrame(frame);

/* ---------- счётчики ---------- */
const io = new IntersectionObserver((es) => es.forEach((e) => {
  if (!e.isIntersecting) return;
  io.unobserve(e.target);
  const el = e.target, to = +el.dataset.count, suf = el.dataset.suffix || "", t0 = performance.now();
  const tick = (t) => {
    const k = reduce ? 1 : clamp((t - t0) / 1400);
    el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))) + suf;
    if (k < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}), { threshold: 0.6 });
$$("[data-count]").forEach((el) => io.observe(el));

/* ---------- калькулятор (цены условные) ---------- */
const DEST = [
  { n: "Бишкек", km: 610, d: "1 день" }, { n: "Ташкент", km: 380, d: "1 день" },
  { n: "Алматы", km: 850, d: "1–2 дня" }, { n: "Урумчи", km: 1250, d: "3 дня" },
  { n: "Москва", km: 4300, d: "6–7 дней" }, { n: "Стамбул", km: 4900, d: "8–9 дней" },
];
const TYPES = [{ n: "Обычный", k: 1 }, { n: "Хрупкий", k: 1.25 }, { n: "Рефрижератор", k: 1.4 }, { n: "Негабарит", k: 1.6 }];
const state = { dest: 2, type: 0, w: 5 };
function chips(host, list, key) {
  host.innerHTML = list.map((x, i) => `<button type="button" class="chip" aria-pressed="${i === state[key]}" data-i="${i}">${x.n}</button>`).join("");
  host.addEventListener("click", (e) => {
    const b = e.target.closest(".chip"); if (!b) return;
    state[key] = +b.dataset.i;
    $$(".chip", host).forEach((c) => c.setAttribute("aria-pressed", c === b));
    calc();
  });
}
chips($("#destChips"), DEST, "dest");
chips($("#typeChips"), TYPES, "type");
const weight = $("#weight");
weight.addEventListener("input", () => { state.w = +weight.value; calc(); });
const fmt = (n) => n.toLocaleString("ru-RU").replace(/,/g, " ");
let shown = 0;
function calc() {
  const D = DEST[state.dest], T = TYPES[state.type];
  const price = Math.round(((9000 + D.km * (14 + state.w * 3.6)) * T.k) / 100) * 100;
  $("#weightOut").textContent = state.w;
  $("#days").textContent = D.d;
  const from = shown, t0 = performance.now();
  const tick = (t) => {
    const k = reduce ? 1 : clamp((t - t0) / 450);
    shown = Math.round(from + (price - from) * (1 - Math.pow(1 - k, 3)));
    $("#price").textContent = "≈ " + fmt(shown) + " сом";
    if (k < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
calc();

/* ---------- заявка (демо) ---------- */
const form = $("#orderForm"), msg = $("#orderMsg");
form.addEventListener("input", (e) => { e.target.removeAttribute("aria-invalid"); msg.textContent = ""; msg.className = "form-msg"; });
form.addEventListener("submit", (e) => {
  e.preventDefault();
  const name = form.name.value.trim(), phone = form.phone.value.replace(/\D/g, "");
  let bad = null;
  if (phone.length < 9) bad = form.phone;
  if (!name) bad = form.name;
  if (bad) {
    bad.setAttribute("aria-invalid", "true"); bad.focus();
    msg.className = "form-msg err";
    msg.textContent = bad === form.name ? "Напишите, как к вам обращаться." : "Проверьте номер телефона.";
    return;
  }
  msg.className = "form-msg ok";
  msg.textContent = `Спасибо, ${name}! Это демо: на настоящем сайте заявка сразу ушла бы диспетчеру.`;
  form.reset();
});
