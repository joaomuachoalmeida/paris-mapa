{
const CATS = {
  comida:["🥐","Comida","#ffd9a0"], monumento:["🗼","Monumentos","#c9d8ff"], museu:["🎨","Museus","#f3c6dd"],
  vista:["📷","Vistas","#bfe8f2"], passeio:["🚶","Passeios","#cdeac0"], loja:["🛍️","Lojas","#e3d0f7"],
  natal:["🎄","Natal","#ffc4bd"], emily:["❤️","Emily in Paris","#ffb3cd"],
  hotel:["🏨","Hotel","#ffe066"]
};
const $ = id => document.getElementById(id);
const store = {
  get(k, d){ try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } },
  set(k, v){ try { localStorage.setItem(k, JSON.stringify(v)) } catch {} }
};
const seen = new Set(store.get("paris-seen", []));
const fixed = new Set(store.get("paris-fixos", []));
let filter = "todos", query = "", open = null, me = null, watching = null, follow = false, moving = false;

const plain = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const attr = s => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
function dist(a, b){
  const r = Math.PI / 180, x = Math.sin((b.la - a.la) * r / 2), y = Math.sin((b.lo - a.lo) * r / 2);
  return 12742000 * Math.asin(Math.sqrt(x * x + Math.cos(a.la * r) * Math.cos(b.la * r) * y * y));
}
const fmt = d => d < 1000 ? Math.round(d / 10) * 10 + " m" : (d / 1000).toFixed(1).replace(".", ",") + " km";
const parisDay = () => new Date(new Date().toLocaleString("en-US", {timeZone:"Europe/Paris"})).getDay();
const inParis = () => me && dist(me, {la:48.8566, lo:2.3522}) < 40000;

// ---------- Mapa ----------
let map = null, meMark = null, meRing = null;
const marks = [];
if (window.L) {
  map = L.map("map", {zoomControl:false}).setView([48.8625, 2.335], 13);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom:19, crossOrigin:true, attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  }).addTo(map);
  PLACES.forEach((p, i) => {
    marks[i] = L.marker([p.la, p.lo], {title:p.n, icon:L.divIcon({
      className:"pinbox", html:`<div class="pin${p.off ? " off" : ""}">${CATS[p.c][0]}</div>`, iconSize:[32, 32]})}).on("click", () => select(i, true));
  });
  const zoomed = () => $("map").classList.toggle("far", map.getZoom() < 14);
  map.on("zoomend", zoomed); zoomed();
  map.on("dragstart", () => follow = false);
  map.on("moveend", () => { if (!inParis() && !moving) render() });
}
function paintPin(i){
  const e = marks[i]?.getElement()?.firstChild; if (!e) return;
  e.style.setProperty("--c", CATS[PLACES[i].c][2]);
  e.classList.toggle("sel", open === i); e.classList.toggle("seen", seen.has(PLACES[i].n));
  const f = fixed.has(PLACES[i].n); e.classList.toggle("fix", f); marks[i].setZIndexOffset(f ? 1000 : 0);
}

// ---------- Lista ----------
function origin(){
  if (inParis()) return me;
  const c = map ? map.getCenter() : {lat:48.8566, lng:2.3522};
  return {la:c.lat, lo:c.lng};
}
const key = i => PLACES[i].n;
function match(p, i){
  if (query && !plain(p.n + " " + p.d + " " + (p.a || "")).includes(plain(query))) return false;
  if (filter === "todos") return true;
  if (filter === "fixos") return fixed.has(key(i));
  if (filter === "minha") return !!p.m;
  if (filter === "porver") return !seen.has(key(i)) && !p.off && p.c !== "hotel";
  return p.c === filter;
}
function render(){
  const o = origin(), day = parisDay();
  const hits = PLACES.map((p, i) => ({p, i, d:dist(o, p)})).filter(x => match(x.p, x.i)).sort((a, b) => fixed.has(key(b.i)) - fixed.has(key(a.i)) || (a.p.off || 0) - (b.p.off || 0) || a.d - b.d);
  $("count").textContent = (hits.length === 1 ? "1 sítio" : hits.length + " sítios") + (inParis() ? ", do mais perto para o mais longe" : ", a contar do centro do mapa");
  $("list").innerHTML = hits.map(({p, i, d}) => {
    const shut = p.x?.includes(day), isOpen = open === i, s = seen.has(key(i)), f = fixed.has(key(i));
    const q = encodeURIComponent(p.n.replace(/ \(.*/, "") + ", " + (p.a ? p.a + ", " : "") + "Paris");
    const sub = p.off ? '<small class="closed">Não está em Paris agora</small>'
      : shut ? '<small class="closed">Fecha hoje</small>' : "<small>" + CATS[p.c][1] + (p.m ? " · da tua lista" : "") + "</small>";
    return `<li class="${s ? "done" : ""}${f ? " fixed" : ""}" id="p${i}"><button type="button" class="row" data-i="${i}" aria-expanded="${isOpen}">
      <span class="ic" style="--c:${CATS[p.c][2]}" aria-hidden="true">${CATS[p.c][0]}</span><span><b>${f ? "📌 " : ""}${attr(p.n)}</b>${sub}</span><span class="dist">${fmt(d)}</span></button>
      ${isOpen ? `<div class="more"><p>${attr(p.d)}</p>${p.a ? `<p>${attr(p.a)}</p>` : ""}${p.h ? `<p>Horário habitual: ${attr(p.h)}</p>` : ""}${p.w ? `<p class="warn">${attr(p.w)}</p>` : ""}
      <div class="acts"><a class="go" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${p.la},${p.lo}">Levar-me lá</a>
      <a class="go alt" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${q}">Ver no Google</a>
      <button type="button" class="alt" data-fix="${i}">${f ? "Desafixar" : "📌 Afixar"}</button>
      <button type="button" class="alt" data-seen="${i}">${s ? "Desmarcar" : "Já visitei"}</button></div></div>` : ""}</li>`;
  }).join("") || (filter === "fixos" && !query ? '<li class="empty">Ainda não afixaste nada. Abre um sítio e toca em “📌 Afixar”.</li>' : "");
  if (map) {
    const show = new Set(hits.map(h => h.i));
    marks.forEach((m, i) => { show.has(i) || fixed.has(key(i)) ? m.addTo(map) : m.remove(); paintPin(i); });
  }
}
function reveal(i){
  const li = $("p" + i);
  if (li) $("panel").scrollTop += li.getBoundingClientRect().top - $("tools").getBoundingClientRect().bottom;
}
function select(i, fromMap){
  if (fromMap) {
    // Com a lista em baixo, sobe-a primeiro e só depois centra o mapa
    if (main.classList.contains("low")) return slide(false, () => select(i, true));
    // Um afixado aparece no mapa mesmo fora do filtro: mostra-o também na lista
    if (!match(PLACES[i], i)) { query = $("q").value = ""; setFilter("todos"); }
  }
  open = open === i && !fromMap ? null : i;
  if (open !== null && map) { follow = false; map.setView([PLACES[i].la, PLACES[i].lo], Math.max(map.getZoom(), 15), {animate:false}); }
  render();
  if (fromMap) reveal(i);
}
$("list").addEventListener("click", e => {
  const s = e.target.closest("[data-seen]"), r = e.target.closest("[data-i]"), f = e.target.closest("[data-fix]");
  if (s) { const k = key(+s.dataset.seen); seen.has(k) ? seen.delete(k) : seen.add(k); store.set("paris-seen", [...seen]); render(); }
  else if (f) { const i = +f.dataset.fix, k = key(i); fixed.has(k) ? fixed.delete(k) : fixed.add(k); store.set("paris-fixos", [...fixed]); render(); reveal(i); }
  else if (r) select(+r.dataset.i, false);
});
const chips = [["todos","Todos"],["fixos","📌 Afixados"],["minha","⭐ A minha lista"],["porver","Por visitar"], ...Object.entries(CATS).map(([k, v]) => [k, v[0] + " " + v[1]])];
$("chips").innerHTML = chips.map(([k, t]) => `<button type="button" data-f="${k}" aria-pressed="${k === filter}">${t}</button>`).join("");
function setFilter(f){
  filter = f;
  for (const c of $("chips").children) c.setAttribute("aria-pressed", c.dataset.f === f);
}
$("chips").addEventListener("click", e => {
  const b = e.target.closest("[data-f]"); if (!b) return;
  setFilter(b.dataset.f); open = null;
  render(); $("panel").scrollTop = 0;
});
$("q").addEventListener("input", e => { query = e.target.value.trim(); open = null; render(); });

// ---------- Baixar a lista ----------
const main = $("panel").parentNode, box = $("mapbox"), grip = document.createElement("button");
grip.id = "grip"; grip.type = "button"; grip.setAttribute("aria-controls", "panel");
main.insertBefore(grip, $("panel"));
function setLow(low){
  main.classList.toggle("low", low);
  grip.textContent = low ? "Mostrar lista" : "Baixar lista";
  grip.setAttribute("aria-expanded", !low);
  store.set("paris-low", low);
}
const openH = () => main.clientHeight * .44, lowH = () => main.clientHeight - grip.offsetHeight;
const setH = h => box.style.flex = "0 0 " + h + "px";
let settle = null, after = null;
// Enquanto desliza, o mapa fica já com a altura toda por baixo: assim não é redesenhado a cada passo
function begin(){
  const h = box.offsetHeight;
  clearTimeout(settle); settle = null;
  moving = true;
  main.style.setProperty("--full", main.clientHeight + "px");
  main.classList.add("moving"); main.classList.remove("glide");
  setH(h);
  if (map) map.invalidateSize({pan:false});
  return h;
}
function finish(){
  settle = null;
  main.classList.remove("moving", "glide"); box.style.flex = "";
  if (map) map.invalidateSize({pan:false});
  moving = false; render();
  const f = after; after = null; if (f) f();
}
function slide(low, then){
  begin(); after = then || null;
  setLow(low);
  box.offsetHeight; // fixa a posição de partida antes de animar
  main.classList.add("glide");
  setH(low ? lowH() : openH());
  settle = setTimeout(finish, matchMedia("(prefers-reduced-motion:reduce)").matches ? 0 : 320);
}
// Dá para tocar ou para arrastar; um gesto rápido decide pela direção, um lento pela posição
let drag = null, dragged = false;
grip.addEventListener("pointerdown", e => {
  if (drag || e.button) return;
  dragged = false; after = null;
  drag = {y:e.clientY, h:null, last:e.clientY, t:e.timeStamp, v:0};
  if (settle) { drag.h = begin(); dragged = true; } // apanha a barra a meio da animação
  grip.setPointerCapture(e.pointerId);
});
grip.addEventListener("pointermove", e => {
  if (!drag) return;
  if (drag.h === null) { if (Math.abs(e.clientY - drag.y) < 6) return; drag.y = drag.last = e.clientY; drag.h = begin(); dragged = true; }
  const dt = e.timeStamp - drag.t;
  if (dt > 0) { drag.v = .6 * (e.clientY - drag.last) / dt + .4 * drag.v; drag.last = e.clientY; drag.t = e.timeStamp; }
  const h = drag.h + e.clientY - drag.y, top = openH();
  setH(Math.min(lowH(), h < top ? top - (top - h) * .2 : h));
});
function drop(e){
  if (!drag) return;
  const d = drag; drag = null;
  if (d.h === null) return;
  const v = e.timeStamp - d.t > 80 ? 0 : d.v;
  slide(Math.abs(v) > .35 ? v > 0 : box.offsetHeight > (openH() + lowH()) / 2);
  setTimeout(() => dragged = false, 50);
}
grip.addEventListener("pointerup", drop);
grip.addEventListener("pointercancel", drop);
grip.addEventListener("click", () => { if (!dragged) slide(!main.classList.contains("low")); });
setLow(store.get("paris-low", false));
if (map) map.invalidateSize({animate:false});

// ---------- GPS ----------
const say = t => $("status").textContent = t;
function onPos(pos){
  const first = !me;
  me = {la:pos.coords.latitude, lo:pos.coords.longitude};
  store.set("paris-gps", true);
  const acc = pos.coords.accuracy;
  if (map) {
    const ll = [me.la, me.lo];
    if (!meMark) {
      meRing = L.circle(ll, {radius:acc, color:"#1677ff", weight:1, fillOpacity:.1, interactive:false}).addTo(map);
      meMark = L.marker(ll, {icon:L.divIcon({className:"me", iconSize:[20, 20]}), zIndexOffset:2000, interactive:false}).addTo(map);
    }
    meMark.setLatLng(ll); meRing.setLatLng(ll).setRadius(acc);
    if (inParis() && follow) map.setView(ll, Math.max(map.getZoom(), 15), {animate:false});
  }
  say(inParis() ? `Localização ligada, precisão de ${Math.round(acc)} m` : "Ainda não estás em Paris. A lista segue o centro do mapa.");
  // Só reordena quando te mexes a sério, para a lista não saltar debaixo do dedo
  if (first || !render.at || dist(render.at, me) > 25) { render.at = me; render(); }
}
function onErr(e){
  if (e.code === 1) { stop(); store.set("paris-gps", false); say("Localização bloqueada. Autoriza em Definições > Privacidade e segurança > Serviços de localização > Safari."); }
  else say(me ? "Sinal de GPS fraco. A mostrar a última posição." : "Ainda sem sinal de GPS. Tenta ao ar livre.");
}
function stop(){ if (watching !== null) navigator.geolocation.clearWatch(watching); watching = null; }
function start(){
  if (!navigator.geolocation) return say("Este browser não dá a localização.");
  stop(); if (!me) say("À procura da tua localização…");
  watching = navigator.geolocation.watchPosition(onPos, onErr, {enableHighAccuracy:true, maximumAge:5000, timeout:20000});
}
$("locate").addEventListener("click", () => {
  follow = true; start();
  if (inParis() && map) map.setView([me.la, me.lo], Math.max(map.getZoom(), 15), {animate:false});
});
// O iOS pára o GPS em segundo plano: volta a ligar quando a página reaparece
document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); else if (store.get("paris-gps", false)) start(); });

say("Toca em “Onde estou” para ver o que tens perto.");
render();
if (store.get("paris-gps", false)) { follow = true; start(); }
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
}
