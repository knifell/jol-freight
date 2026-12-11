import { createRoad } from "./road.js?v=2";
import { ROUTES, routeWindow } from "./routes.js?v=2";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

$("#routeList").innerHTML = ROUTES.map((r) => `<li>${r.name}<span>${r.km}</span></li>`).join("");
const routeItems = $$("#routeList li");

/* ---------- прогресс «липких» глав ---------- */
const stages = {
  globe: { el: $(".globe-stage"), p: 0, target: 0, top: 0, len: 1, visible: true },
  road: { el: $(".road-stage"), p: 0, target: 0, top: 0, len: 1, visible: false },
};
function layout() {
  for (const s of Object.values(stages)) { s.top = s.el.offsetTop; s.len = Math.max(1, s.el.offsetHeight - innerHeight); }
}
layout();
const vis = new IntersectionObserver((es) => {
  es.forEach((e) => { for (const s of Object.values(stages)) if (s.el === e.target) s.visible = e.isIntersecting; });
  wake();
});
Object.values(stages).forEach((s) => vis.observe(s.el));

/* ---------- глава 1: подписи ---------- */
const caps = $$(".cap"), rail = $("#railFill"), hint = $("#scrollHint");
let lastRail = -1, lastHint = -1;
function updateGlobeUI(p) {
  caps.forEach((c) => {
    const on = p >= +c.dataset.from && p < +c.dataset.to;
    if (c.classList.contains("is-on") !== on) { c.classList.toggle("is-on", on); c.inert = !on; }
  });
  routeItems.forEach((li, i) => li.classList.toggle("lit", p >= routeWindow(i)[1] - 0.02));
  const r = Math.round(p * 1000);
  if (r !== lastRail) { rail.style.height = r / 10 + "%"; lastRail = r; }
  const hv = p > 0.03 ? 0 : 1;
  if (hv !== lastHint) { hint.style.opacity = hv; lastHint = hv; }
}
caps.forEach((c) => (c.inert = !c.classList.contains("is-on")));

let globe = null;
const canvas = $("#globe"), loader = $("#loader");
import("./globe.js?v=2")
  .then((m) => m.createGlobe(canvas, $("#labels"), { reduce }))
  .then((g) => { globe = g; loader.classList.add("done"); wake(); })
  .catch(() => { loader.classList.add("done"); canvas.style.background = "radial-gradient(60% 60% at 70% 50%,#13254a,#05080f)"; });

/* ---------- глава 2: дорога ---------- */
const road = createRoad($("#scene"), { reduce });
const cards = $$(".card"), tripBar = $("#tripBar"), tripKm = $("#tripKm"), tripDot = $("#tripDot");
const roadTitle = $("#roadTitle");
const TITLES = [
  [0, "Ночь, перевал, снег&nbsp;—<br>вы всё знаете заранее."],
  [0.3, "Снег на перевале&nbsp;—<br>водитель уже предупреждён."],
  [0.7, "Алматы, 14:05&nbsp;—<br>груз на месте, как обещали."],
];
let titleIdx = 0;
const narrow = matchMedia("(max-width:1180px)");
function updateRoadUI(p) {
  let latest = -1;
  cards.forEach((c, i) => { if (p >= +c.dataset.at) latest = i; });
  cards.forEach((c, i) => c.classList.toggle("on", narrow.matches ? i === latest : i <= latest));
  const trip = clamp((p - 0.05) / 0.8);
  const km = Math.round(trip * 850);
  tripBar.style.width = (trip * 100).toFixed(1) + "%";
  tripKm.textContent = km;
  tripDot.style.left = (trip * 100).toFixed(1) + "%";
  let ti = 0; TITLES.forEach(([at], i) => { if (p >= at) ti = i; });
  if (ti !== titleIdx) {
    titleIdx = ti;
    roadTitle.classList.add("swap");
    setTimeout(() => { roadTitle.innerHTML = TITLES[ti][1]; roadTitle.classList.remove("swap"); }, reduce ? 0 : 220);
  }
}

/* ---------- цикл кадров: работает, только пока видна одна из глав ---------- */
let running = false;
function frame() {
  const y = scrollY;
  let busy = false;
  for (const s of Object.values(stages)) {
    s.target = clamp((y - s.top) / s.len);
    s.p += (s.target - s.p) * (reduce ? 1 : 0.11);
    if (Math.abs(s.target - s.p) < 0.0005) s.p = s.target;
  }
  const g = stages.globe, r = stages.road;
  if (g.visible) { updateGlobeUI(g.p); if (globe) globe.update(g.p); busy = true; }
  if (r.visible) { road.update(r.p); updateRoadUI(r.p); busy = true; }
  running = busy;
  if (busy) requestAnimationFrame(frame);
}
function wake() { if (!running) { running = true; requestAnimationFrame(frame); } }
addEventListener("resize", () => { layout(); globe && globe.resize(); wake(); });
addEventListener("load", layout);
wake();

// ?p=0.9 — открыть главу с глобусом сразу на нужном месте (для скриншотов)
const startP = parseFloat(new URLSearchParams(location.search).get("p"));
if (startP >= 0 && startP <= 1) { scrollTo(0, stages.globe.top + stages.globe.len * startP); stages.globe.p = startP; }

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
const weight = $("#weight"), priceEl = $("#price"), priceLive = $("#priceLive");
weight.addEventListener("input", () => { state.w = +weight.value; calc(); });
const fmt = (n) => n.toLocaleString("ru-RU").replace(/[  ,]/g, " ");
let shown = 0, liveTimer;
function calc() {
  const D = DEST[state.dest], T = TYPES[state.type];
  const price = Math.round(((9000 + D.km * (14 + state.w * 3.6)) * T.k) / 100) * 100;
  $("#weightOut").textContent = state.w;
  $("#days").textContent = D.d;
  clearTimeout(liveTimer); // диктору — только итог, без промежуточных чисел
  liveTimer = setTimeout(() => (priceLive.textContent = `Примерно ${fmt(price)} сом, в пути ${D.d}`), 500);
  const from = shown, t0 = performance.now();
  const tick = (t) => {
    const k = reduce ? 1 : clamp((t - t0) / 450);
    shown = Math.round(from + (price - from) * (1 - Math.pow(1 - k, 3)));
    priceEl.textContent = "≈ " + fmt(shown) + " сом";
    if (k < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
calc();

/* ---------- заявка (демо) ---------- */
const form = $("#orderForm"), msg = $("#orderMsg");
const F = { name: form.elements.namedItem("name"), phone: form.elements.namedItem("phone") };
const E = { name: $("#errName"), phone: $("#errPhone") };
form.addEventListener("input", (e) => {
  const key = e.target === F.name ? "name" : e.target === F.phone ? "phone" : null;
  if (key) { e.target.removeAttribute("aria-invalid"); E[key].textContent = ""; }
  msg.textContent = ""; msg.className = "form-msg";
});
form.addEventListener("submit", (e) => {
  e.preventDefault();
  const name = F.name.value.trim(), phone = F.phone.value.replace(/\D/g, "");
  const errs = { name: name ? "" : "Напишите, как к вам обращаться.", phone: phone.length >= 9 ? "" : "Проверьте номер телефона." };
  let first = null;
  for (const k of ["name", "phone"]) {
    E[k].textContent = errs[k];
    if (errs[k]) { F[k].setAttribute("aria-invalid", "true"); first = first || F[k]; } else F[k].removeAttribute("aria-invalid");
  }
  if (first) { first.focus(); return; }
  msg.className = "form-msg ok";
  msg.textContent = `Спасибо, ${name}! Это демо: на настоящем сайте заявка сразу ушла бы диспетчеру.`;
  form.reset();
});
