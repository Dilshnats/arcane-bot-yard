"use strict";
/* Arcane Bot Yard: draws window.YARD from data/yard.js, which the yard's exporter writes. Practice money only.
   The page reads nothing but this site's own files: version.json (checked every minute) and data/yard.js; the practice
   game (play.js, its own section) also reads data/practice.js. */

const ORDER = ["abraham", "isaac", "jacob", "david", "noah", "levi", "joseph"];
const OPEN = 570, CLOSE = 960;                 // 9:30 AM and 4:00 PM New York time, in minutes after midnight
const APP = (document.querySelector('meta[name="app-version"]') || {}).content || "";
const S = { v: "", day: null, follow: true, geo: null, ro: null, raf: 0, widths: "", tt: 0, allOpen: false, vbot: null, dbot: null, animDay: false };

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const Y = () => window.YARD;
const days = () => Y().days;
const botById = id => Y().bots.find(b => b.id === id);
const smooth = () => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");
const store = {
  get(k) { try { return sessionStorage.getItem(k); } catch (_) { return null; } },
  set(k, v) { try { sessionStorage.setItem(k, v); } catch (_) { /* private window: fine */ } },
};

/* ---------------------------------------------------------------- numbers and times */
function money(v, o) {
  o = o || {};
  if (v == null || !isFinite(v)) return "—";
  const d = o.cents === false ? 0 : 2, f = Math.pow(10, d), r = Math.round(v * f) / f;
  const a = Math.abs(r).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  if (r < 0) return "−$" + a;
  return (o.sign !== false && r > 0 ? "+" : "") + "$" + a;
}
const tone = v => (v == null || !isFinite(v) ? "none" : v >= 0.005 ? "up" : v <= -0.005 ? "down" : "flat");
const fix2 = v => (v == null || !isFinite(v) ? "—" : Number(v).toFixed(2));
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
/* New York minutes -> the owner's Arizona clock (az = minutes to add, -120 in winter, -180 in summer). */
function clock(et, az) {
  const t = Math.round(et + (az || 0)), h = Math.floor(t / 60), m = ((t % 60) + 60) % 60;
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}
function hourLabel(et, az, short) {
  const h = Math.floor(Math.round(et + az) / 60);
  return `${h % 12 || 12}${short ? (h >= 12 ? "p" : "a") : h >= 12 ? " PM" : " AM"}`;
}
const shortClock = (et, az) => clock(et, az).replace(":00", "");
function weekKey(ds) {
  const t = Date.parse(ds + "T00:00:00Z"), dow = new Date(t).getUTCDay();
  return new Date(t - (dow - 1) * 864e5).toISOString().slice(0, 10);
}
const shortDate = ds => new Date(ds + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
function niceStep(span, n) {
  const raw = span / n, p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p;
  return (f < 1.5 ? 1 : f < 3 ? 2 : f < 3.5 ? 2.5 : f < 7.5 ? 5 : 10) * p;
}

/* ---------------------------------------------------------------- the robots */
const DELAY = { abraham: 0, isaac: -0.6, jacob: -1.2, david: -1.8, noah: -2.4, levi: -3.0, joseph: -3.6 };
const COAT = ["var(--coral)", "var(--butter)", "var(--mint)", "var(--blue)", "var(--lilac)"];   // Joseph's colors
const LN = 'stroke="var(--line)" stroke-linejoin="round" stroke-linecap="round"';
const GL = 'stroke="var(--glow)" stroke-linecap="round" stroke-linejoin="round" fill="none"';

function face(m) {
  const eyes = (r, cy) => `<g class="eyes"><circle cx="39" cy="${cy}" r="${r}" fill="var(--glow)"/><circle cx="61" cy="${cy}" r="${r}" fill="var(--glow)"/></g>`;
  switch (m) {
    case "happy": return `<path d="M34 44q5-7 10 0M56 44q5-7 10 0" ${GL} stroke-width="3.2"/><path d="M42 49q8 6.5 16 0" ${GL} stroke-width="3"/>`;
    case "sad": return `<path d="M33.5 36.5l8 2.6M66.5 36.5l-8 2.6" ${GL} stroke-width="2.4"/>${eyes(3.5, 43.5)}<path d="M42 53.5q8-6 16 0" ${GL} stroke-width="3"/>`;
    case "sleepy": return `<path d="M34 43q5 3.5 10 0M56 43q5 3.5 10 0" ${GL} stroke-width="3"/><path d="M47 51.5h6" ${GL} stroke-width="2.6"/>`;
    case "off": return `<path d="M35 38l7 7M42 38l-7 7M58 38l7 7M65 38l-7 7" stroke="#71819C" stroke-width="2.6" stroke-linecap="round"/>`;
    case "meh": return `<path d="M34 42.5h9.5M56.5 42.5h9.5" ${GL} stroke-width="3.2"/><path d="M43 52l14-1.8" ${GL} stroke-width="2.6"/>`;
    case "hold": return `${eyes(4.2, 42)}<path d="M44 51.5h12" ${GL} stroke-width="2.8"/>`;
    case "wait": return `<g class="look"><circle cx="39" cy="42" r="4" fill="var(--glow)"/><circle cx="61" cy="42" r="4" fill="var(--glow)"/></g><circle cx="50" cy="51.5" r="2.6" ${GL} stroke-width="2.2"/>`;
    default: return `${eyes(4.2, 42)}<path d="M45 49.5q5 3.6 10 0" ${GL} stroke-width="2.8"/>`;
  }
}

/* One cartoon robot in the bot's own color. Each has a look: Abraham a bow tie, Isaac two antennas, Jacob headphones,
   David a cap, Noah a sailor hat, Levi a coin on his antenna, Joseph a hat and a coat of many colors. Moods: happy,
   sad, sleepy, off, meh (skipped), hold (holding a trade), wait (watching), idle. */
function robot(b, mood, o) {
  o = o || {};
  const id = b.id, c = b.color, head = !!o.head, em = String(b.emblem || "");
  const p = [];
  if (!head) {
    p.push(`<rect x="31" y="100" width="14" height="9" rx="4" fill="var(--metal)" ${LN} stroke-width="2.3"/><rect x="55" y="100" width="14" height="9" rx="4" fill="var(--metal)" ${LN} stroke-width="2.3"/>`);
    p.push(`<path d="M25 81q-9 3-11 12" fill="none" ${LN} stroke-width="3.2"/><circle cx="13.5" cy="94" r="4.3" fill="${c}" ${LN} stroke-width="2.3"/>`);
    p.push(mood === "happy"
      ? `<g class="wave"><path d="M75 81q9-2 11-13" fill="none" ${LN} stroke-width="3.2"/><circle cx="86.5" cy="66" r="4.3" fill="${c}" ${LN} stroke-width="2.3"/></g>`
      : `<path d="M75 81q9 3 11 12" fill="none" ${LN} stroke-width="3.2"/><circle cx="86.5" cy="94" r="4.3" fill="${c}" ${LN} stroke-width="2.3"/>`);
    p.push(`<rect x="24" y="73" width="52" height="29" rx="12" fill="${c}" ${LN} stroke-width="3"/>`);
    if (id === "joseph") {                             // stripes, shorter at the round ends
      p.push([27.5, 33, 38.5, 56.5, 62, 67.5].map((x, i) => `<path d="M${x + 2.5} ${i % 5 ? 76 : 80}v${i % 5 ? 23 : 15}" stroke="${COAT[[0, 1, 2, 3, 4, 0][i]]}" stroke-width="5.5"/>`).join(""));
    }
    p.push(`<circle cx="50" cy="87.5" r="9.5" fill="var(--paper)" ${LN} stroke-width="2.3"/><text class="em" x="50" y="88.2" text-anchor="middle" dominant-baseline="central" font-size="${em.length > 1 ? 8.5 : 11}">${esc(em)}</text>`);
    p.push(`<rect x="43" y="65" width="14" height="10" rx="2" fill="var(--metal)" ${LN} stroke-width="2.4"/>`);
  }
  if (id === "isaac") {
    p.push(`<path d="M40 23 34 11M60 23l6-12" fill="none" ${LN} stroke-width="3"/><circle class="bulb" cx="33.5" cy="8.5" r="5" fill="${c}" ${LN} stroke-width="2.4"/><circle class="bulb" cx="66.5" cy="8.5" r="5" fill="${c}" ${LN} stroke-width="2.4" style="animation-delay:-1.2s"/>`);
  } else if (id !== "noah" && id !== "david" && id !== "joseph") {
    const coin = id === "levi";
    p.push(`<path d="M50 23V13" ${LN} stroke-width="3"/><circle class="bulb" cx="50" cy="8.5" r="${coin ? 6.5 : 5.5}" fill="${coin ? "var(--butter)" : c}" ${LN} stroke-width="2.4"/>` +
      (coin ? `<circle cx="50" cy="8.5" r="3" fill="none" stroke="var(--line)" stroke-width="1.5" opacity=".6"/>` : ""));
  }
  if (id === "jacob") {
    p.push(`<path d="M14 42C14 7 86 7 86 42" fill="none" ${LN} stroke-width="4.5"/><rect x="6" y="32" width="13" height="24" rx="6" fill="var(--screen)" ${LN} stroke-width="2.4"/><rect x="81" y="32" width="13" height="24" rx="6" fill="var(--screen)" ${LN} stroke-width="2.4"/>`);
  } else {
    p.push(`<rect x="9" y="36" width="10" height="17" rx="4" fill="${c}" ${LN} stroke-width="2.4"/><rect x="81" y="36" width="10" height="17" rx="4" fill="${c}" ${LN} stroke-width="2.4"/>`);
  }
  p.push(`<rect x="17" y="22" width="66" height="46" rx="${id === "isaac" ? 21 : 15}" fill="${c}" ${LN} stroke-width="3"/>`);
  p.push(`<rect x="26" y="29" width="48" height="29" rx="10" fill="var(--screen)" ${LN} stroke-width="2.4"/>`);
  p.push(face(mood));
  if (mood === "happy" || mood === "idle") {
    p.push(`<ellipse cx="22.5" cy="61.5" rx="3.6" ry="2.3" fill="var(--cheek)" opacity=".8"/><ellipse cx="77.5" cy="61.5" rx="3.6" ry="2.3" fill="var(--cheek)" opacity=".8"/>`);
  }
  if (id === "david") {
    p.push(`<path d="M19 30C19 11 81 11 81 30z" fill="var(--blue)" ${LN} stroke-width="2.6"/><path d="M58 30h33q3 0 .5 5H58z" fill="var(--blue)" ${LN} stroke-width="2.4"/><circle cx="50" cy="14" r="2.8" fill="var(--butter)" ${LN} stroke-width="1.8"/>`);
  }
  if (id === "noah") {
    p.push(`<path d="M32 23q0-13 18-13t18 13z" fill="#FFFFFF" ${LN} stroke-width="2.6"/><rect x="27" y="19.5" width="46" height="8" rx="4" fill="#FFFFFF" ${LN} stroke-width="2.6"/><path d="M31 23.5h38" stroke="var(--blue)" stroke-width="3" stroke-linecap="round"/>`);
  }
  if (id === "joseph") {
    p.push(`<path d="M22 25C22 3 78 3 78 25z" fill="${COAT[0]}" ${LN} stroke-width="2.6"/>` +
      [[28, 8.6], [34, 12.2], [40, 15.8]].map(([x, y], i) => `<path d="M${x} 25C${x} ${y} ${100 - x} ${y} ${100 - x} 25z" fill="${COAT[i + 1]}"/>`).join("") +
      `<rect x="17.5" y="21" width="65" height="8" rx="4" fill="${COAT[4]}" ${LN} stroke-width="2.6"/><circle class="bulb" cx="50" cy="5.5" r="4.6" fill="${COAT[1]}" ${LN} stroke-width="2.2"/>`);
  }
  if (!head && id === "abraham") {
    p.push(`<path d="M50 70.5 39 65v11zM50 70.5 61 65v11z" fill="var(--coral)" ${LN} stroke-width="2"/><circle cx="50" cy="70.5" r="3" fill="var(--coral)" ${LN} stroke-width="2"/>`);
  }
  if (mood === "sleepy") p.push(`<g class="zz"><text x="84" y="18" font-size="13">z</text><text x="92" y="7" font-size="10">z</text></g>`);
  return `<svg class="bot m-${mood}${head ? " head" : ""}" viewBox="${head ? "3 -3 94 74" : "0 -3 100 115"}" style="--dl:${DELAY[id] || 0}s" aria-hidden="true" focusable="false"><g class="bob">${p.join("")}</g></svg>`;
}

const SAFE = `<svg viewBox="0 0 84 80" aria-hidden="true" focusable="false">
<g class="coin"><circle cx="70" cy="13" r="9" fill="var(--butter)" stroke="var(--line)" stroke-width="2.5"/><text x="70" y="13.6" text-anchor="middle" dominant-baseline="central" font-size="11" font-weight="700" fill="var(--on-accent)" font-family="Fredoka, sans-serif">$</text></g>
<rect x="6" y="14" width="56" height="52" rx="11" fill="var(--blue)" stroke="var(--line)" stroke-width="3"/>
<rect x="13" y="21" width="42" height="38" rx="7" fill="var(--paper)" stroke="var(--line)" stroke-width="2.5"/>
<g class="dial"><circle cx="33" cy="40" r="10.5" fill="var(--butter)" stroke="var(--line)" stroke-width="2.5"/><path d="M33 30.5v5M33 44.5v5M23.5 40h5M37.5 40h5" stroke="var(--line)" stroke-width="2.4" stroke-linecap="round"/><circle cx="33" cy="40" r="2.6" fill="var(--line)"/></g>
<rect x="48.5" y="32" width="4" height="16" rx="2" fill="var(--line)"/>
<rect x="12" y="66" width="11" height="7" rx="3" fill="var(--line)"/><rect x="45" y="66" width="11" height="7" rx="3" fill="var(--line)"/>
<g class="coin" style="animation-delay:-1.7s"><circle cx="75" cy="38" r="6.5" fill="var(--butter)" stroke="var(--line)" stroke-width="2.2"/></g>
</svg>`;
const CHEV_L = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M15 4.5 7.5 12l7.5 7.5" fill="none" stroke="var(--line)" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const CHEV_R = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9 4.5l7.5 7.5L9 19.5" fill="none" stroke="var(--line)" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

/* ---------------------------------------------------------------- a bot's day */
const KIND_IC = { holding: "📌", buying: "⏳", selling: "⏳", sold: "✅", stopped: "⏸", skipped: "💸", done: "💤",
  offline: "📴", not_started: "⏰", waiting: "👀" };
const chartOf = d => (d && d.chart && d.chart.c && d.chart.c.length ? d.chart : null);
const lastMinute = d => { const ch = chartOf(d); return ch ? ch.c[ch.c.length - 1][0] + 5 : CLOSE; };
const tradesOf = (d, id) => { const ch = chartOf(d); return ch ? (ch.trades || []).filter(t => t.b === id) : []; };
/* The QQQ a bot owns all day (Joseph), beside his trades: his day is the two added together. */
const ownOf = (d, id) => { const ch = chartOf(d); return (ch && ch.own && ch.own[id]) || null; };

function livePay(d, id) {
  let v = null, open = false;
  for (const t of tradesOf(d, id)) {
    if (t.pnl != null) v = (v || 0) + t.pnl;
    else if (t.open != null) { v = (v || 0) + t.open; open = true; }
  }
  const o = ownOf(d, id);
  if (o) { v = (v || 0) + (o.pnl != null ? o.pnl : o.open || 0); open = open || o.pnl == null; }
  return { v, open };
}
const payOf = (d, id) => (d.live ? livePay(d, id) : { v: d.v[id], open: false });
function dayTotal(d) {
  if (!d.live) return { v: d.t, open: false };
  let v = null, open = false;
  for (const b of Y().bots) {
    const p = livePay(d, b.id);
    if (p.v != null) { v = (v || 0) + p.v; open = open || p.open; }
  }
  return { v, open };
}
function dayMood(b, d) {
  if (!d) return "idle";
  if (d.live) {
    const n = b.now || {};
    switch (n.kind) {
      case "holding": case "selling": case "buying": return (n.open || 0) > 0 ? "happy" : "hold";
      case "sold": { const v = livePay(d, b.id).v; return v == null ? "idle" : tone(v) === "up" ? "happy" : tone(v) === "down" ? "sad" : "idle"; }
      case "stopped": case "offline": return "off";
      case "skipped": return "meh";
      case "done": case "not_started": return "sleepy";
      default: return "wait";
    }
  }
  const k = d.k[b.id], v = d.v[b.id];
  if (k === "trade") return tone(v) === "up" ? "happy" : tone(v) === "down" ? "sad" : "idle";
  return { sleep: "sleepy", pricey: "meh", skip: "meh", off: "off", none: "off", wait: "wait" }[k] || "idle";
}
function laneNote(d, b) {
  if (d.live) {
    const n = b.now || {};
    if (n.kind === "skipped") return /money/i.test(n.title || "") ? "💸 low cash" : "💸 too pricey";
    return ({ stopped: "⏸ stopped", offline: "📴 not running", done: "💤 no trade", not_started: "⏰ starts soon",
      sold: "✅ sold", holding: "📌 holding", buying: "⏳ buying", selling: "⏳ selling" })[n.kind] || "👀 watching";
  }
  const k = d.k[b.id], n = d.n[b.id] || "";
  if (k === "trade") return (/^just held/.test(n) ? "📈 " : "🎟️ ") + n;
  if (k === "pricey") return "💸 " + (n || "too pricey");
  if (k === "skip") return "⏭️ " + (n || "skipped");
  return ({ sleep: "💤 no signal", off: "⏸ stopped", wait: "⏳ settling" })[k] || "—";
}
function pairsFor(d, id) {
  const ch = chartOf(d);
  if (!ch) return [];
  const ms = (ch.marks || []).filter(m => m.b === id && !m.own).sort((a, b) => a.m - b.m), out = [];
  if (ms.length && ms[0].t != null) {                  // Joseph's marks say which trade they start or end
    for (const m of ms) {
      const p = out[m.t] || (out[m.t] = { a: OPEN, b: d.live ? null : CLOSE });
      if (m.e) p.b = m.m; else p.a = m.m;
    }
    return out;
  }
  let a = null;
  for (const m of ms) {
    if (m.k === "buy") { if (a != null) out.push({ a, b: m.m }); a = m.m; }
    else if (m.k === "sell") { out.push({ a: a != null ? a : OPEN, b: m.m }); a = null; }
  }
  if (a != null) out.push({ a, b: d.live ? null : CLOSE });
  return out;
}

/* ---------------------------------------------------------------- page */
function renderAll() {
  const y = Y();
  if (!y || !y.days || !y.days.length) { $("#vault").innerHTML = `<div class="loading">📭 no numbers yet</div>`; return; }
  const all = days(), newest = all[all.length - 1].d;
  if (!S.day || S.follow || !all.some(d => d.d === S.day)) { S.day = newest; S.follow = true; }
  const ad = $("#alldays");
  if (ad) S.allOpen = ad.open;
  $("#updated").innerHTML = `${y.live ? `<span class="pill"><span class="dot"></span>live</span>` : ""}<span>🕒 ${esc(y.asof)}</span>`;
  $("#foot-asof").textContent = "🕒 " + y.asof;
  renderVault();
  renderDaysShell();
  renderBots();
  renderLab();
  renderDay();
  drawVault();
  watchSize();
}

function renderVault() {
  const y = Y(), all = days(), last = all[all.length - 1];
  if (S.vbot && !botById(S.vbot)) S.vbot = null;
  const lo = Math.min(0, ...y.bots.map(b => b.total)), hi = Math.max(0, ...y.bots.map(b => b.total)), span = (hi - lo) || 1;
  const zero = (-lo / span) * 100;
  const rows = y.bots.map((b, i) => {
    const left = ((Math.min(0, b.total) - lo) / span) * 100, w = (Math.abs(b.total) / span) * 100;
    return `<button type="button" class="who-row" data-b="${esc(b.id)}" aria-pressed="${S.vbot === b.id}" style="--c:${b.color}" title="${esc(b.name)}'s days on the chart">
      <span class="who-av">${robot(b, dayMood(b, last), { head: true })}</span>
      <span class="who-main"><span class="who-name">${esc(b.name)}</span><span class="who-sub" title="put in ${esc(money(b.in, { sign: false }))}, taken out ${esc(money(b.out, { sign: false }))}">▲ ${money(b.in, { sign: false })} · ▼ ${money(b.out, { sign: false })} · ${plural(b.trades, "trade")} · ${b.wins} won</span></span>
      <span class="who-bar" aria-hidden="true"><i style="left:${left.toFixed(2)}%;width:${w.toFixed(2)}%;--c:${b.color};--o:${b.total < 0 ? "right" : "left"};animation-delay:${i * 70}ms"></i><s style="left:${zero.toFixed(2)}%"></s></span>
      <b class="who-total ${tone(b.total)}">${money(b.total)}</b></button>`;
  }).join("");
  $("#vault").innerHTML = `
  <div class="hero">
    <div class="sign sticker rise">
      <div class="bunting" aria-hidden="true">${"<i></i>".repeat(18)}</div>
      <h1 class="logo">Arcane<br>Bot Yard</h1>
      <div class="crew" role="group" aria-label="Pick a bot for the vault chart">${y.bots.map(b => `<button type="button" class="crew-bot" data-b="${esc(b.id)}" aria-pressed="${S.vbot === b.id}" style="--c:${b.color}" title="${esc(b.name)}'s days on the chart">${robot(b, dayMood(b, last))}<span class="crew-name">${esc(b.name)}</span></button>`).join("")}</div>
      <div class="tags"><span class="chip">🧪 practice money</span><span class="chip">📅 since ${esc(y.since)}</span><span class="chip">🤖 ${y.bots.length} bots</span></div>
    </div>
    <div class="vault sticker rise" style="--i:1">
      <div class="vault-top" id="vtop">${vaultTopHTML()}</div>
      <div class="vchart" id="vchart"></div>
    </div>
  </div>
  <div class="who sticker rise" style="--i:2" role="group" aria-label="Pick a bot to see only its days on the vault chart">${rows}${y.left ? `<div class="who-left">👋 ${esc(y.left.name)} left ${esc(y.left.day)} · his ${money(y.left.usd)} is out of the vault</div>` : ""}</div>`;
  $("#vault").onclick = e => {
    const r = e.target.closest("button.who-row, button.crew-bot, button.vall");
    if (r) pickBot(r.classList.contains("vall") ? null : r.dataset.b);
  };
}

/* The top of the vault card: the whole vault, or the picked bot's own total. */
function vaultTopHTML() {
  const y = Y(), all = days(), last = all[all.length - 1];
  const fin = all.filter(d => !d.live && d.t != null), through = fin.length ? fin[fin.length - 1].label : "";
  const b = S.vbot ? botById(S.vbot) : null;
  if (!b) {
    return `<span class="safe">${SAFE}</span>
      <div class="vault-num"><b class="${tone(y.vault) === "down" ? "down" : ""}">${money(y.vault, { sign: false })}</b><span>🏦 in the vault · after ${esc(through)} <span class="chip vhint">👆 tap a bot</span></span></div>`;
  }
  return `<span class="safe">${robot(b, dayMood(b, last))}</span>
      <div class="vault-num"><b class="${tone(b.total) === "down" ? "down" : ""}">${money(b.total)}</b><span>🤖 ${esc(b.name)} · after ${esc(through)} <button type="button" class="chip vall">🏦 All bots</button></span></div>`;
}

/* Show one bot's days on the vault chart; null (or the picked bot again) goes back to the whole vault. */
function pickBot(id) {
  const was = S.vbot, fromAll = !!(document.activeElement && document.activeElement.closest && document.activeElement.closest(".vall"));
  S.vbot = id && id !== S.vbot && botById(id) ? id : null;
  store.set("aby-vbot", S.vbot || "");
  $$(".who-row, .crew-bot").forEach(r => r.setAttribute("aria-pressed", String(r.dataset.b === S.vbot)));
  const top = $("#vtop");
  if (top) top.innerHTML = vaultTopHTML();
  drawVault(true);
  if (fromAll && was) {                                  // the All button just went away: keep the keyboard on that bot's row
    const row = $$(".who-row").find(r => r.dataset.b === was);
    if (row) row.focus({ preventScroll: true });
  }
  const card = $(".vault"), bar = $(".topbar");          // keep the number and the chart in sight
  if (card) {
    const r = card.getBoundingClientRect(), under = bar ? bar.getBoundingClientRect().bottom : 0;
    if (r.top < under || r.bottom > innerHeight) card.scrollIntoView({ behavior: smooth(), block: "nearest" });
  }
}

/* The vault after each day: a line through the running total, one dot per day (green: the bots made money that day).
   With a bot picked (S.vbot) it is that bot alone: its own running total, a green or red dot on each day it traded and
   a small grey dot on days it sat out. */
function drawVault(anim) {
  const host = $("#vchart");
  if (!host) return;
  const fin = days().filter(d => !d.live && d.t != null);
  if (!fin.length) { host.innerHTML = ""; return; }
  const b = S.vbot ? botById(S.vbot) : null;
  const W = Math.max(240, Math.round(host.clientWidth || 400)), H = 158, L = 10, R = 12, T = 14, B = 26;
  let run = 0;
  const pts = fin.map(d => {
    const v = b ? d.v[b.id] : d.t, traded = !b || d.k[b.id] === "trade";
    return { d, v, traded, run: (run += v || 0) };
  });
  const lo = Math.min(0, ...pts.map(p => p.run)), hi = Math.max(0, ...pts.map(p => p.run));
  const X = i => L + (pts.length === 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (pts.length - 1));
  const V = v => T + ((hi - v) / ((hi - lo) || 1)) * (H - T - B);
  const xy = pts.map((p, i) => `${X(i).toFixed(1)},${V(p.run).toFixed(1)}`);
  const said = b ? `${b.name} after each day` : "The vault after each day";
  const o = [`<svg${anim ? ' class="swap"' : ""} width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(said)}, from ${esc(fin[0].label)} to ${esc(fin[fin.length - 1].label)}: ${esc(money(run, { sign: !!b }))}">`];
  o.push(`<line class="ch-grid" x1="${L}" x2="${W - R}" y1="${V(0).toFixed(1)}" y2="${V(0).toFixed(1)}" stroke-dasharray="4 4"/>`);
  o.push(`<path d="M${X(0).toFixed(1)},${V(0).toFixed(1)}L${xy.join("L")}L${X(pts.length - 1).toFixed(1)},${V(0).toFixed(1)}Z" fill="${b ? b.color : "var(--blue-2)"}" opacity="${b ? ".34" : ".42"}"/>`);
  if (b) {                                             // the bot's own color, outlined like its robot
    o.push(`<polyline points="${xy.join(" ")}" fill="none" stroke="var(--line)" stroke-width="6.5" stroke-linejoin="round" stroke-linecap="round"/>`);
    o.push(`<polyline points="${xy.join(" ")}" fill="none" stroke="${b.color}" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>`);
  } else {
    o.push(`<polyline points="${xy.join(" ")}" fill="none" stroke="var(--blue-ink)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`);
  }
  let wk = "";
  pts.forEach((p, i) => {
    const k = weekKey(p.d.d);
    if (k !== wk) {
      wk = k;
      o.push(`<text class="ch-lbl" x="${X(i).toFixed(1)}" y="${H - 6}" text-anchor="${i === 0 ? "start" : "middle"}">${esc(shortDate(p.d.d))}</text>`);
    }
  });
  const R0 = p => (p.traded ? 5.5 : 3.8);
  pts.forEach((p, i) => {
    const t = p.traded ? tone(p.v) : "none", f = t === "up" ? "var(--mint)" : t === "down" ? "var(--coral)" : "var(--grey)";
    o.push(`<circle class="vdot" data-i="${i}" cx="${X(i).toFixed(1)}" cy="${V(p.run).toFixed(1)}" r="${R0(p)}" fill="${f}" stroke="var(--line)" stroke-width="2"/>`);
  });
  o.push("</svg>");
  host.innerHTML = o.join("") + `<div class="tip" hidden></div>`;
  const tip = host.querySelector(".tip"), dots = $$(".vdot", host);
  const nearest = e => {
    const px = e.clientX - host.getBoundingClientRect().left;
    let bi = 0, bd = Infinity;
    pts.forEach((p, i) => { const dd = Math.abs(X(i) - px); if (dd < bd) { bd = dd; bi = i; } });
    return bi;
  };
  const tipHTML = p => {
    if (!b) return `<b>${esc(p.d.label)}</b><br><span class="${tone(p.v)}">${money(p.v)}</span> that day<br>🏦 ${money(p.run, { sign: false })}`;
    const note = p.d.k[b.id] === "none" ? "📴 not running" : laneNote(p.d, b);
    return `<b>${esc(p.d.label)}</b><br>` +
      (p.traded ? `<span class="${tone(p.v)}">${money(p.v)}</span> that day<br><span class="t">${esc(note)}</span>` : `<span class="t">${esc(note)}</span>`) +
      `<br>${esc(b.name)} <span class="${tone(p.run)}">${money(p.run)}</span>`;
  };
  host.onpointermove = e => {
    const i = nearest(e), p = pts[i];
    dots.forEach(c => c.setAttribute("r", +c.dataset.i === i ? "8" : String(R0(pts[+c.dataset.i]))));
    tip.innerHTML = tipHTML(p);
    tip.hidden = false;
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    let left = X(i) + 14;
    if (left + tw > W) left = X(i) - tw - 14;
    tip.style.left = Math.max(0, left) + "px";
    tip.style.top = Math.max(0, Math.min(H - th, V(p.run) - th / 2)) + "px";
  };
  host.onpointerleave = () => { tip.hidden = true; dots.forEach(c => c.setAttribute("r", String(R0(pts[+c.dataset.i])))); };
  host.onclick = e => { selectDay(pts[nearest(e)].d.d); $("#days").scrollIntoView({ behavior: smooth(), block: "start" }); };
}

/* ---------------------------------------------------------------- days */
/* The day buttons: green or red by all bots' result that day, or by the picked bot's (grey when it sat out). */
function stripHTML() {
  const all = days(), have = new Map(all.map(d => [d.d, d])), last = all[all.length - 1].d;
  const weeks = Array.from(new Set(all.map(d => weekKey(d.d))));
  const b = S.dbot ? botById(S.dbot) : null;
  return weeks.map(w => {
    const t0 = Date.parse(w + "T00:00:00Z");
    const cells = [0, 1, 2, 3, 4].map(i => {
      const ds = new Date(t0 + i * 864e5).toISOString().slice(0, 10), d = have.get(ds), wd = "MTWTF"[i], dn = +ds.slice(8);
      if (!d) return `<span class="dd gap" title="${ds > last ? "coming up" : "market closed"}" aria-hidden="true"><span class="dw">${wd}</span><span class="dn">${dn}</span></span>`;
      const t = b ? payOf(d, b.id) : dayTotal(d), traded = !b || d.live || d.k[b.id] === "trade";
      const cls = d.live ? "live" : traded ? tone(t.v) : "none";
      const said = (d.live ? "live now" : traded ? money(t.v) : laneNote(d, b)) + (b ? ` · ${b.name}` : "");
      return `<button type="button" class="dd ${cls}" data-d="${d.d}" aria-pressed="false" aria-label="${esc(d.label)}: ${esc(said)}" title="${esc(d.label)} · ${esc(said)}"><span class="dw">${wd}</span><span class="dn">${dn}</span><span class="dt"></span></button>`;
    }).join("");
    return `<div class="week"><span class="week-lbl">${esc(shortDate(w))}</span><div class="week-days">${cells}</div></div>`;
  }).join("");
}

function renderDaysShell() {
  $("#days").innerHTML = `<div class="sec-head"><span class="sec-icon" aria-hidden="true">📅</span><h2 id="h-days">Every day</h2><span class="chip">since ${esc(Y().since)}</span></div>
  <div class="strip" id="strip">${stripHTML()}</div>
  <div class="board sticker" id="board">
    <div class="board-top">
      <button type="button" class="arrow" id="prev" aria-label="Day before">${CHEV_L}</button>
      <div class="day-title" id="day-title" aria-live="polite"></div>
      <button type="button" class="arrow" id="next" aria-label="Next day">${CHEV_R}</button>
    </div>
    <div class="chart-box" id="chart-box"></div>
    <div class="lanes" id="lanes"></div>
    <div class="key" id="key"></div>
    <div class="xhair" id="xhair" hidden></div>
    <div class="tip" id="tip" hidden></div>
  </div>
  <details class="alldays sticker" id="alldays"${S.allOpen ? " open" : ""}><summary>📋 All days</summary><div class="tablebox" id="alltable">${allTableHTML()}</div></details>`;
  $("#prev").onclick = () => step(-1);
  $("#next").onclick = () => step(1);
  $("#strip").onclick = e => { const b = e.target.closest("button.dd"); if (b) selectDay(b.dataset.d); };
  $("#alltable").onclick = e => {
    const tr = e.target.closest("tr[data-d]");
    if (tr) { selectDay(tr.dataset.d); $("#board").scrollIntoView({ behavior: smooth(), block: "start" }); }
  };
  $("#lanes").onclick = e => { const l = e.target.closest("button.lane"); if (l) pickDayBot(l.dataset.b); };
  $("#day-title").onclick = e => { if (e.target.closest(".dall")) pickDayBot(null); };
  setupBoardHover();
}

/* Show one bot's trades on the day chart and its results on the day buttons; null (or the picked bot again) goes back
   to all bots. */
function pickDayBot(id) {
  const was = S.dbot, a = document.activeElement, fromAll = !!(a && a.closest && a.closest(".dall"));
  S.dbot = id && id !== S.dbot && botById(id) ? id : null;
  store.set("aby-dbot", S.dbot || "");
  $("#strip").innerHTML = stripHTML();
  S.animDay = true;
  renderDay(fromAll && was ? was : null);
  const board = $("#board"), cb = $("#chart-box"), bar = $(".topbar");    // keep the title and the chart in sight
  if (board && cb) {
    const r = cb.getBoundingClientRect(), under = bar ? bar.getBoundingClientRect().bottom : 0;
    if (r.top < under || r.bottom > innerHeight) board.scrollIntoView({ behavior: smooth(), block: "start" });
  }
}

function selectDay(ds) {
  const all = days();
  if (!all.some(d => d.d === ds)) return;
  S.day = ds;
  S.follow = ds === all[all.length - 1].d;
  store.set("aby-day", ds);
  renderDay();
}
function step(n) {
  const all = days(), i = all.findIndex(d => d.d === S.day), j = i + n;
  if (i >= 0 && j >= 0 && j < all.length) selectDay(all[j].d);
}

function renderDay(focusB) {
  const all = days(), d = all.find(x => x.d === S.day) || all[all.length - 1], i = all.indexOf(d);
  const ae = document.activeElement, fl = ae && ae.closest ? ae.closest("#lanes .lane") : null;
  const keep = focusB || (fl ? fl.dataset.b : null);   // the lanes are redrawn below: keep the keyboard on the same bot
  if (S.dbot && !botById(S.dbot)) S.dbot = null;
  const b = S.dbot ? botById(S.dbot) : null;
  let total, sub;
  if (b && !d.live && d.k[b.id] !== "trade") {
    const v = d.v[b.id];
    total = `<span class="dt-total ${v == null ? "none" : "flat"}">${v == null ? "—" : "$0"}</span>`;
    sub = `${esc(b.name)} · ${esc(d.k[b.id] === "none" ? "📴 not running" : laneNote(d, b))}`;
  } else {
    const t = b ? payOf(d, b.id) : dayTotal(d);
    total = `<span class="dt-total ${tone(t.v)}">${t.v == null ? (d.live ? (b ? "no trade yet" : "no trades yet") : "—") : money(t.v)}</span>`;
    sub = b ? esc(b.name) + (d.live ? " so far" : "") : d.live ? "all bots so far" : "all bots";
  }
  const ctl = b ? `<button type="button" class="chip vall dall">🤖 All bots</button>` : `<span class="chip vhint">👆 tap a bot</span>`;
  $("#day-title").innerHTML = `<span class="dt-day">${esc(d.label)}</span><span class="dt-row">${d.live ? `<span class="pill"><span class="dot"></span>${Y().live ? "live" : "today"}</span>` : ""}${total}<span class="dt-sub">${sub}</span>${ctl}</span>`;
  $("#prev").disabled = i <= 0;
  $("#next").disabled = i >= all.length - 1;
  $$("#strip .dd[data-d]").forEach(x => x.setAttribute("aria-pressed", String(x.dataset.d === d.d)));
  $$("#alltable tbody tr").forEach(tr => tr.classList.toggle("on", tr.dataset.d === d.d));
  drawChart(d);
  $("#lanes").innerHTML = lanesHTML(d);
  $("#lanes").classList.toggle("picking", !!b);
  if (keep) {
    const n = $$("#lanes .lane").find(x => x.dataset.b === keep);
    if (n) n.focus({ preventScroll: true });
  }
  const y = Y();
  $("#key").innerHTML = `<span><i class="k-buy"></i>buy</span><span><i class="k-sell"></i>sell</span><span><i class="k-hold"></i>holding</span>` +
    `<span><i class="k-range"></i>morning range</span><span><i class="k-look"></i>bots look ${esc(shortClock(y.first_check, d.az))}–${esc(shortClock(y.last_check, d.az))}</span>` +
    `<span><i class="k-exit"></i>sell by ${esc(clock(y.time_exit, d.az))}</span>` +
    y.bots.filter(x => ownOf(d, x.id)).map(x => `<span><i class="k-own" style="--c:${x.color}"></i>${esc(x.name)} owns QQQ</span><span><i class="k-out" style="--c:${x.color}"></i>steps out</span>`).join("") +
    `<span>🕒 Arizona time</span>`;
  $("#tip").hidden = true;
  $("#xhair").hidden = true;
}

function geom() {
  const W = Math.max(280, Math.round($("#chart-box").clientWidth || 600)), narrow = W < 560;
  const gl = narrow ? 42 : 126, gr = narrow ? 74 : 106;
  return { W, gl, gr, pw: W - gl - gr, H: narrow ? 236 : 284, narrow };
}

/* QQQ in 5-minute candles, the morning range, and every buy (filled dot) and sell (ring) with the bot's letter.
   Dots that would sit on top of each other move down (buys) or up (sells) a row. With a bot picked (S.dbot), only its
   buys and sells, and its time in each trade shaded in its color. */
function drawChart(d) {
  const box = $("#chart-box"), g = geom(), ch = chartOf(d), y = Y(), pick = S.dbot ? botById(S.dbot) : null;
  $("#board").style.setProperty("--gl", g.gl + "px");
  $("#board").style.setProperty("--gr", g.gr + "px");
  if (!ch) { box.innerHTML = `<div class="nochart">📭 no chart for this day</div>`; S.geo = null; return; }
  const C = ch.c, az = d.az || 0;
  const X = m => g.gl + ((m - OPEN) / (CLOSE - OPEN)) * g.pw;
  const R = g.narrow ? 6.5 : 8, rowH = 2 * R + 3, axisH = 22, lookH = 12;
  const idx = new Map(C.map((c, i) => [c[0], i]));
  const candleOf = m => {
    const k = OPEN + Math.floor((m - OPEN) / 5) * 5;
    if (idx.has(k)) return idx.get(k);
    let bi = 0, bd = Infinity;
    C.forEach((c, i) => { const dd = Math.abs(c[0] - k); if (dd < bd) { bd = dd; bi = i; } });
    return bi;
  };
  const groups = new Map(), marks = (ch.marks || []).filter(mk => !pick || mk.b === pick.id);
  for (const mk of marks) {
    const i = candleOf(mk.m), kind = mk.k === "sell" ? "sell" : "buy", key = kind + i;
    if (!groups.has(key)) groups.set(key, { kind, i, bots: [] });
    groups.get(key).bots.push(mk);
  }
  const G = Array.from(groups.values()), rows = { buy: 0, sell: 0 }, maxRows = g.narrow ? 2 : 3;
  for (const kind of ["buy", "sell"]) {
    const ends = [];
    G.filter(q => q.kind === kind).sort((a, b) => a.i - b.i).forEach(q => {
      q.bots.sort((a, b) => ORDER.indexOf(a.b) - ORDER.indexOf(b.b) || a.m - b.m);
      q.cx = X(C[q.i][0] + 2.5);
      q.w = q.bots.length * (2 * R + 2) - 2;
      const left = q.cx - q.w / 2;
      let r = 0;
      while (r < ends.length && ends[r] + 3 > left) r++;
      if (r >= maxRows) {                              // a busy day: overlap in the emptiest row, keep the candles roomy
        r = 0;
        for (let k = 1; k < maxRows; k++) if (ends[k] < ends[r]) r = k;
      }
      ends[r] = left + q.w;
      q.row = r;
      rows[kind] = Math.max(rows[kind], r + 1);
    });
  }
  let lo = Infinity, hi = -Infinity;
  for (const c of C) { lo = Math.min(lo, c[3]); hi = Math.max(hi, c[2]); }
  if (ch.orh != null) hi = Math.max(hi, ch.orh);
  if (ch.orl != null) lo = Math.min(lo, ch.orl);
  const span = hi - lo || 1;
  const top = 10 + rows.sell * rowH, bottom = g.H - axisH - lookH - 8 - rows.buy * rowH;
  const yS = p => top + ((hi - p) / span) * (bottom - top);
  const buys = marks.filter(m => m.k !== "sell").length, sells = marks.length - buys;
  const anim = S.animDay;
  S.animDay = false;
  const o = [`<svg${anim ? ' class="swap"' : ""} width="${g.W}" height="${g.H}" viewBox="0 0 ${g.W} ${g.H}" role="img" aria-label="QQQ on ${esc(d.label)}, with ${buys} buy${buys === 1 ? "" : "s"} and ${sells} sell${sells === 1 ? "" : "s"} by ${pick ? esc(pick.name) : "the bots"}">`];
  const stepP = niceStep(span, g.narrow ? 3 : 4);
  const dec = Math.abs(stepP - Math.round(stepP)) < 1e-9 ? 0 : Math.abs(stepP * 10 - Math.round(stepP * 10)) < 1e-9 ? 1 : 2;
  for (let p = Math.ceil(lo / stepP) * stepP; p <= hi + 1e-9; p += stepP) {
    const yy = yS(p).toFixed(1);
    o.push(`<line class="ch-grid" x1="${g.gl}" x2="${g.gl + g.pw}" y1="${yy}" y2="${yy}"/><text class="ch-lbl" x="${g.gl + g.pw + 8}" y="${yy}" dominant-baseline="middle">$${p.toFixed(dec)}</text>`);
  }
  if (ch.orh != null && ch.orl != null) {
    const y1 = yS(ch.orh), y2 = yS(ch.orl), h = Math.max(1, y2 - y1).toFixed(1);
    o.push(`<rect class="ch-form" x="${X(OPEN).toFixed(1)}" y="${y1.toFixed(1)}" width="${(X(585) - X(OPEN)).toFixed(1)}" height="${h}"/>`);
    o.push(`<rect class="ch-band" x="${X(585).toFixed(1)}" y="${y1.toFixed(1)}" width="${(X(CLOSE) - X(585)).toFixed(1)}" height="${h}"/>`);
    for (const yy of [y1, y2]) o.push(`<line class="ch-bandline" x1="${X(OPEN).toFixed(1)}" x2="${X(CLOSE).toFixed(1)}" y1="${yy.toFixed(1)}" y2="${yy.toFixed(1)}"/>`);
  }
  if (pick) {                                          // the picked bot's time in each trade
    const end = lastMinute(d);
    for (const p of pairsFor(d, pick.id)) {
      const x1 = X(Math.max(p.a, OPEN)), x2 = X(Math.min(p.b == null ? end : p.b, CLOSE));
      o.push(`<rect class="ch-hold" x="${x1.toFixed(1)}" y="${(top - 4).toFixed(1)}" width="${Math.max(2, x2 - x1).toFixed(1)}" height="${(bottom - top + 8).toFixed(1)}" rx="6" fill="${pick.color}"/>`);
    }
  }
  const fc = y.first_check || 600, lc = y.last_check || 840, te = y.time_exit || 945;
  o.push(`<rect class="ch-look" x="${X(fc).toFixed(1)}" y="${g.H - axisH - lookH + 2}" width="${(X(lc) - X(fc)).toFixed(1)}" height="7" rx="3.5"/>`);
  o.push(`<line class="ch-exit" x1="${X(te).toFixed(1)}" x2="${X(te).toFixed(1)}" y1="4" y2="${g.H - axisH - 2}"/>`);
  const bw = Math.max(2, Math.min(9, (g.pw / 78) * 0.64));
  for (const c of C) {
    const cx = X(c[0] + 2.5).toFixed(1), yo = yS(c[1]), yc = yS(c[4]);
    o.push(`<line class="ch-wick" x1="${cx}" x2="${cx}" y1="${yS(c[2]).toFixed(1)}" y2="${yS(c[3]).toFixed(1)}"/>`);
    o.push(`<rect class="${c[4] >= c[1] ? "ch-up" : "ch-dn"}" x="${(+cx - bw / 2).toFixed(1)}" y="${Math.min(yo, yc).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1.2, Math.abs(yc - yo)).toFixed(1)}" rx="1"/>`);
  }
  if (d.live) {
    const c = C[C.length - 1];
    o.push(`<circle class="ch-now" cx="${X(c[0] + 5).toFixed(1)}" cy="${yS(c[4]).toFixed(1)}" r="5"/>`);
  }
  const placed = { buy: [], sell: [] };
  for (const q of G.sort((a, b) => a.i - b.i)) {
    const c = C[q.i], sell = q.kind === "sell", dir = sell ? -1 : 1, edge = sell ? yS(c[2]) : yS(c[3]);
    let cy = edge + dir * (6 + R + q.row * rowH);
    const hit = y => placed[q.kind].some(p => Math.abs(p.cx - q.cx) < (p.w + q.w) / 2 + 1 && Math.abs(p.cy - y) < 2 * R + 1);
    for (let y = cy; hit(y); cy = y) {                 // the next candle's dots can still be in the way: step clear of them
      y += dir * 3;
      if (sell ? y < R + 2 : y > g.H - axisH - lookH - R) break;
    }
    q.cy = cy;
    placed[q.kind].push(q);
    o.push(`<line class="ch-stem" x1="${q.cx.toFixed(1)}" x2="${q.cx.toFixed(1)}" y1="${edge.toFixed(1)}" y2="${(sell ? cy + R : cy - R).toFixed(1)}"/>`);
    q.bots.forEach((mk, j) => {
      const b = botById(mk.b) || { color: "var(--grey)", emblem: "?" }, x = (q.cx - q.w / 2 + R + j * (2 * R + 2)).toFixed(1), em = String(b.emblem || "");
      const fs = (em.length > 1 ? R * 0.95 : R * 1.3).toFixed(1);
      o.push(sell
        ? `<circle class="pin-o" cx="${x}" cy="${cy.toFixed(1)}" r="${R}"/><circle cx="${x}" cy="${cy.toFixed(1)}" r="${(R - (em.length > 1 ? 1.7 : 2.4)).toFixed(1)}" fill="none" stroke="${b.color}" stroke-width="${em.length > 1 ? 1.8 : 3}"/>`
        : `<circle class="pin" cx="${x}" cy="${cy.toFixed(1)}" r="${R}" fill="${b.color}"/>`);
      o.push(`<text class="pin-t${sell ? " s" : ""}" x="${x}" y="${(cy + 0.5).toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-size="${fs}">${esc(em)}</text>`);
    });
  }
  const hours = [];
  for (let h = Math.ceil((OPEN + az) / 60); h * 60 <= CLOSE + az; h++) hours.push(h * 60 - az);
  hours.forEach((m, i) => {
    if (g.narrow && i % 2) return;
    o.push(`<text class="ch-lbl" x="${X(m).toFixed(1)}" y="${g.H - 4}" text-anchor="middle">${hourLabel(m, az, g.narrow)}</text>`);
  });
  const chg = ((C[C.length - 1][4] - C[0][1]) / C[0][1]) * 100;
  if (!g.narrow) {
    o.push(`<text class="ch-qqq" x="10" y="24">QQQ</text><text class="ch-chg ${tone(chg)}" x="10" y="43">${chg >= 0 ? "+" : "−"}${Math.abs(chg).toFixed(2)}%</text>`);
  } else {
    o.push(`<text class="ch-lbl" x="4" y="14">QQQ</text>`);
  }
  o.push("</svg>");
  const noTimes = pick && !d.live && d.k[pick.id] === "trade" && !marks.length && !ownOf(d, pick.id);   // traded, no times kept
  box.innerHTML = o.join("") + (noTimes ? `<div class="ch-note">🕒 no trade times saved</div>` : "");
  S.geo = { g, C, X, az, d, G };
}

function lanesHTML(d) {
  const end = lastMinute(d);
  const pct = m => ((Math.min(Math.max(m, OPEN), CLOSE) - OPEN) / (CLOSE - OPEN)) * 100;
  return Y().bots.map(b => {
    const pr = pairsFor(d, b.id), k = d.live ? ((b.now || {}).kind || "") : d.k[b.id] || "";
    const cls = d.live ? (k === "stopped" || k === "offline" ? "off" : "") : k;
    const own = ownOf(d, b.id), ts = tradesOf(d, b.id);
    const bars = (own ? `<span class="bar own" style="left:0;width:${pct(own.end).toFixed(2)}%;--c:${b.color}" data-b="${b.id}" data-i="own"></span>` : "") + pr.map((p, i) => {
      const a = pct(p.a), z = pct(p.b == null ? (own ? own.end : end) : p.b), away = (ts[i] || {}).sh === "down";
      return `<span class="bar${p.b == null ? " open" : ""}${away ? " away" : ""}" style="left:${a.toFixed(2)}%;width:${Math.max(z - a, 0.8).toFixed(2)}%;--c:${b.color}" data-b="${b.id}" data-i="${i}"></span>`;
    }).join("");
    const pay = payOf(d, b.id);
    let payHTML;
    if (pay.v == null) payHTML = d.live   // owner 12-15: a dash read as "not telling me": say $0 until a bot trades
      ? `<b class="pay flat">$0<small>${(b.now || {}).kind === "done" ? "no trade" : "no trade yet"}</small></b>`
      : `<b class="pay none">—</b>`;
    else if (!d.live && k !== "trade" && Math.abs(pay.v) < 0.005) payHTML = `<b class="pay flat">$0</b>`;
    else payHTML = `<b class="pay ${tone(pay.v)}">${money(pay.v)}${pay.open ? "<small>open</small>" : ""}</b>`;
    return `<button type="button" class="lane ${esc(cls)}" data-b="${esc(b.id)}" aria-pressed="${S.dbot === b.id}" style="--c:${b.color}" aria-label="${esc(b.name)}: ${esc(pay.v == null ? laneNote(d, b) : money(pay.v))}">` +
      `<span class="lane-who"><span class="lane-av">${robot(b, dayMood(b, d), { head: true })}<span class="lane-em" aria-hidden="true">${esc(b.emblem)}</span></span><span class="lane-name">${esc(b.name)}</span></span>` +
      `<span class="track">${bars || `<span class="note">${esc(laneNote(d, b))}</span>`}</span>${payHTML}</button>`;
  }).join("");
}

/* A trade in dollars (owner 12-03: the tips said who bought and sold, not how much). An option contract is 100
   shares, so 1 put at $10.20 cost $1,020. Joseph trades plain shares: he buys extra and sells it again, or ("down")
   sells shares he owns and buys them back. The fee is what is left between the two amounts and the result. */
const usd = v => money(v, { sign: false, cents: Math.abs(v - Math.round(v)) < 0.005 ? false : undefined });
function deal(t) {
  if (!t || !t.n || t.in == null) return null;
  const w = t.what || "", kind = /\bput\b/i.test(w) ? "put" : /\bcall\b/i.test(w) ? "call" : "contract";
  const per = t.sh ? 1 : 100, away = t.sh === "down", first = t.n * t.in * per, last = t.out != null ? t.n * t.out * per : null;
  const fee = last != null && t.pnl != null ? Math.round(((away ? first - last : last - first) - t.pnl) * 100) / 100 : 0;
  return { count: t.sh ? fix2(t.n) + " shares" : plural(t.n, kind), first, last, fee: fee >= 0.01 ? fee : 0, away,
    did: away ? ["sold", "bought back"] : ["bought", "sold"] };
}
const feeNote = x => (x && x.fee ? ` <span class="t">after ${money(x.fee, { sign: false })} fee</span>` : "");
/* The trade a buy or sell dot belongs to (the same order as pairsFor and the lane bars). */
function tradeOf(d, mk) {
  if (mk.own) return null;
  if (mk.t != null) return tradesOf(d, mk.b)[mk.t] || null;
  const i = pairsFor(d, mk.b).findIndex(p => (mk.k === "sell" ? p.b : p.a) === mk.m);
  return i < 0 ? null : tradesOf(d, mk.b)[i] || null;
}
function candleTip(G, i) {
  const c = G.C[i];
  let h = `<b>${clock(c[0], G.az)}</b><br>QQQ $${fix2(c[4])}`;
  for (const q of G.G.filter(x => x.i === i)) {
    const sell = q.kind === "sell";
    for (const mk of q.bots) {
      const b = botById(mk.b);
      if (!b) continue;
      const t = tradeOf(G.d, mk), x = deal(t), own = mk.own ? ownOf(G.d, mk.b) : null, end = mk.e != null ? !!mk.e : sell;
      h += `<div>${sell ? "▼" : "▲"} <span class="c" style="background:${b.color}"></span>${esc(b.name)} ${x ? x.did[+end] : sell ? "sold" : "bought"}`;
      if (own) h += ` ${fix2(own.n)} shares for ${usd(own.n * own.in)} to keep`;
      else if (x && !end) h += ` ${esc(x.count)} for ${usd(x.first)}`;
      else if (x && x.last != null) {
        h += ` ${esc(x.count)} for ${usd(x.last)}`;
        if (t.pnl != null) h += `<div class="r"><b class="${tone(t.pnl)}">${money(t.pnl)}</b>${feeNote(x)}</div>`;
      }
      h += "</div>";
    }
  }
  return h;
}
function barTip(d, id, i) {
  const b = botById(id), own = i === "own" ? ownOf(d, id) : null;
  let h = `<span class="c" style="background:${b.color}"></span><b>${esc(b.name)}</b>`;
  if (own) {
    const v = own.pnl != null ? own.pnl : own.open;
    return h + `<br>owns ${fix2(own.n)} shares of QQQ<br>$${fix2(own.in)} → $${fix2(own.out)}<br><b class="${tone(v)}">${money(v)}</b>${own.pnl == null ? " so far" : ""}`;
  }
  const p = pairsFor(d, id)[i], t = tradesOf(d, id)[i], x = deal(t);
  if (t && t.what) h += `<br>${esc(t.what)}`;
  if (x) {
    const v = t.pnl != null ? t.pnl : t.open;
    h += `<br>${x.away ? "▼" : "▲"} ${p ? clock(p.a, d.az) + " · " : ""}${x.did[0]} ${esc(x.count)} for ${usd(x.first)}`;
    if (x.last != null) h += `<br>${x.away ? "▲" : "▼"} ${p && p.b != null ? clock(p.b, d.az) + " · " : ""}${x.did[1]} for ${usd(x.last)}`;
    else h += x.away ? `<br>📌 still out` : `<br>📌 holding`;
    if (v != null) h += `<br><b class="${tone(v)}">${money(v)}</b>${t.pnl == null ? " so far" : feeNote(x)}`;
    return h;
  }
  if (t) {
    const v = t.pnl != null ? t.pnl : t.open;
    if (v != null) h += `<br><b class="${tone(v)}">${money(v)}</b>${t.pnl == null ? " so far" : ""}`;
  }
  if (p) h += `<br><span class="t">${clock(p.a, d.az)} → ${p.b == null ? "now" : clock(p.b, d.az)}</span>`;
  return h;
}

/* A dashed line follows the pointer down through the chart and the bots' lanes; the tip says the time, QQQ's price
   and who bought or sold then (or, over a bar, that trade). */
function setupBoardHover() {
  const board = $("#board"), tip = $("#tip"), xh = $("#xhair");
  const hide = () => { tip.hidden = true; xh.hidden = true; };
  board.onpointerleave = hide;
  board.onpointermove = e => {
    const G = S.geo;
    if (!G) return hide();
    const br = board.getBoundingClientRect(), cr = $("#chart-box").getBoundingClientRect(), lr = $("#lanes").getBoundingClientRect();
    const px = e.clientX - cr.left;
    if (e.clientY < cr.top || e.clientY > lr.bottom || px < G.g.gl - 2 || px > G.g.gl + G.g.pw + 2) return hide();
    const bar = e.target.closest ? e.target.closest(".bar") : null;
    let html, xl;
    if (bar) {
      html = barTip(G.d, bar.dataset.b, bar.dataset.i === "own" ? "own" : +bar.dataset.i);
      xl = px;
    } else {
      const m = OPEN + ((px - G.g.gl) / G.g.pw) * (CLOSE - OPEN);
      if (m > G.C[G.C.length - 1][0] + 8 || m < G.C[0][0] - 3) return hide();
      let bi = 0, bd = Infinity;
      G.C.forEach((c, i) => { const dd = Math.abs(c[0] + 2.5 - m); if (dd < bd) { bd = dd; bi = i; } });
      html = candleTip(G, bi);
      xl = G.X(G.C[bi][0] + 2.5);
    }
    xh.hidden = false;
    xh.style.left = (cr.left - br.left + xl - 1).toFixed(1) + "px";
    xh.style.top = (cr.top - br.top).toFixed(1) + "px";
    xh.style.height = (lr.bottom - cr.top).toFixed(1) + "px";
    tip.innerHTML = html;
    tip.hidden = false;
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    let left = e.clientX - br.left + 16;
    if (left + tw > br.width - 6) left = e.clientX - br.left - tw - 16;
    let topp = e.clientY - br.top + 16;
    if (topp + th > br.height - 6) topp = e.clientY - br.top - th - 16;
    tip.style.left = Math.max(6, left) + "px";
    tip.style.top = Math.max(6, topp) + "px";
  };
}

function allTableHTML() {
  const y = Y(), bs = y.bots;
  const cell = (d, b) => {
    if (d.live) { const p = livePay(d, b.id); return p.v == null ? `<td class="ic">·</td>` : `<td class="${tone(p.v)}"><i>${money(p.v)}</i></td>`; }
    const k = d.k[b.id], v = d.v[b.id];
    if (k === "trade") return `<td class="${tone(v)}">${money(v)}</td>`;
    return `<td class="ic" title="${esc(laneNote(d, b))}">${({ sleep: "💤", pricey: "💸", skip: "⏭️", off: "⏸", wait: "⏳" })[k] || "—"}</td>`;
  };
  const head = `<tr><th scope="col">Day</th>${bs.map(b => `<th scope="col" title="${esc(b.name)}"><span class="th-av">${robot(b, "idle", { head: true })}</span><span class="sr">${esc(b.name)}</span></th>`).join("")}<th scope="col">All</th></tr>`;
  const body = days().slice().reverse().map(d => {
    const t = dayTotal(d);
    return `<tr data-d="${d.d}"><th scope="row">${esc(d.label)}${d.live ? " · live" : ""}</th>${bs.map(b => cell(d, b)).join("")}<td class="${tone(t.v)}">${t.v == null ? "—" : d.live ? `<i>${money(t.v)}</i>` : money(t.v)}</td></tr>`;
  }).join("");
  const foot = `<tr><th scope="row">Vault</th>${bs.map(b => `<td class="${tone(b.total)}">${money(b.total)}</td>`).join("")}<td class="${tone(y.vault)}">${money(y.vault)}</td></tr>`;
  return `<table class="alltab"><thead>${head}</thead><tbody>${body}</tbody><tfoot>${foot}</tfoot></table>`;
}

/* ---------------------------------------------------------------- bots and lab */
function renderBots() {
  const y = Y(), all = days(), last = all[all.length - 1];
  const cards = y.bots.map((b, i) => {
    const n = b.now;
    let today;
    if (last.live) {
      today = n ? `<span class="chip now">${KIND_IC[n.kind] || "👀"} ${esc(n.title)}${n.open != null ? ` · <b class="${tone(n.open)}">${money(n.open)}</b>` : ""}</span>` : "";
    } else {
      const p = payOf(last, b.id), k = last.k[b.id];
      today = `<span class="chip now">📅 ${esc(last.label)} · ${k === "trade" && p.v != null ? `<b class="${tone(p.v)}">${money(p.v)}</b>` : esc(laneNote(last, b))}</span>`;
    }
    const acct = b.account ? `<span class="chip">🏦 ${money(b.account, { sign: false, cents: false })} → <b>${money(b.balance, { sign: false })}</b></span>` : "";
    const whole = v => money(v, { sign: false, cents: false });
    const bt = !b.bt ? "" : b.bt.end                     // Joseph: an account that grew, beside the same money in QQQ alone
      ? `<span class="chip" title="backtest ${esc(b.bt.years)}, gains left in · worst drop ${esc(b.bt.drop)}% · just holding QQQ: ${esc(whole(b.bt.qqq))}">🧪 backtest ${whole(b.bt.start)} → <b>${whole(b.bt.end)}</b></span>`
      : `<span class="chip" title="backtest Jan 2024 – Oct 2026 · worst drop ${esc(money(b.bt.drop, { cents: false }))} · ${esc(b.bt.won)}% won">🧪 backtest <b>${money(b.bt.usd, { cents: false })}</b></span>`;
    const just = b.just != null ? `<span class="chip" title="the same $10,000 in QQQ, no trades">🆚 only QQQ would be <b>${money(b.just)}</b></span>` : "";
    const rep = b.replayed ? `<span class="chip" title="worked out afterwards from real prices">⏪ replayed until ${esc(b.replayed)}</span>` : "";
    return `<article class="bcard sticker pop rise" id="bot-${b.id}" style="--i:${i};--c:${b.color}">
      <div class="bcard-bot">${robot(b, dayMood(b, last))}</div>
      <h3>${esc(b.name)}</h3><span class="role">${esc(b.role)}</span>
      <div class="bnum"><b class="${tone(b.total)}">${money(b.total)}</b><span>since ${esc(y.since)}</span></div>
      <div class="bchips"><span class="chip">🎟️ ${plural(b.trades, "trade")} · ${b.wins} won</span>${acct}${just}${bt}${rep}${today}</div>
    </article>`;
  }).join("");
  $("#bots").innerHTML = `<div class="sec-head"><span class="sec-icon" aria-hidden="true">🤖</span><h2 id="h-bots">The bots</h2></div><div class="bot-grid">${cards}</div>`;
}

function renderLab() {
  const y = Y(), bt = y.abraham_bt || {}, ab = botById("abraham") || { id: "abraham", color: "#8fa3ff", emblem: "A" };
  const card = (t, i) => {
    const ok = /became/i.test(t.note || "");
    return `<div class="test sticker pop${ok ? " won" : ""}" style="--i:${i}"><span class="t-ic" aria-hidden="true">${esc(t.i)}</span><span class="t-name">${esc(t.name)}</span>` +
      `<b class="${tone(t.usd)}">${money(t.usd, { cents: false })}</b>${t.note ? `<span class="t-note">${esc(t.note)}</span>` : ""}` +
      `<span class="stamp ${ok ? "ok" : "no"}" title="${ok ? "passed" : "failed its checks"}">${ok ? "✓" : "✗"}</span></div>`;
  };
  const vsA = (y.tests || []).filter(t => t.vs === "abraham"), own = (y.tests || []).filter(t => t.vs !== "abraham");
  $("#lab").innerHTML = `<div class="sec-head"><span class="sec-icon" aria-hidden="true">🧪</span><h2 id="h-lab">Lab tests</h2><span class="chip">backtests · not real money</span></div>
  <div class="lab">
    <div class="bt sticker">
      <span class="bt-bot">${robot(ab, "happy")}</span>
      <div class="bt-main"><span class="bt-lbl">Abraham's backtest</span><b class="${tone(bt.usd)}">${money(bt.usd, { cents: false })}</b>
        <div class="bchips"><span class="chip">🎟️ ${esc(bt.trades)} trades</span><span class="chip">✅ ${esc(bt.won)}% won</span><span class="chip">📉 worst drop ${money(bt.worst_drop, { cents: false })}</span><span class="chip">🗓️ ${esc(bt.from)} – ${esc(bt.to)}</span></div></div>
    </div>
    <h3 class="sub">Changes to Abraham <small>vs his backtest</small></h3>
    <div class="tests">${vsA.map(card).join("")}</div>
    <h3 class="sub">Other bot ideas <small>their own totals</small></h3>
    <div class="tests">${own.map(card).join("")}</div>
  </div>`;
}

/* ---------------------------------------------------------------- frame */
function gearPath(teeth, rO, rI, rH) {
  const n = teeth * 4;
  let d = "";
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2, r = i % 4 === 1 || i % 4 === 2 ? rO : rI;
    d += (i ? "L" : "M") + (12 + r * Math.cos(a)).toFixed(2) + " " + (12 + r * Math.sin(a)).toFixed(2);
  }
  return d + `Z M${12 + rH} 12a${rH} ${rH} 0 1 0 ${-2 * rH} 0a${rH} ${rH} 0 1 0 ${2 * rH} 0Z`;
}
function deco() {
  const P = {
    gear: gearPath(8, 11, 8.2, 3.2),
    nut: "M12 2.5l8.2 4.75v9.5L12 21.5l-8.2-4.75v-9.5zM15.5 12a3.5 3.5 0 1 0-7 0 3.5 3.5 0 1 0 7 0z",
    star: "M12 2.8l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.6l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z",
    cloud: "M7 18a5 5 0 0 1 .6-10 6.5 6.5 0 0 1 12.3 1.8A4.2 4.2 0 0 1 19.5 18z",
    spark: "M12 2.5c.9 4.6 2.9 6.6 7.5 7.5-4.6.9-6.6 2.9-7.5 7.5-.9-4.6-2.9-6.6-7.5-7.5 4.6-.9 6.6-2.9 7.5-7.5z",
  };
  const L = [
    ["gear", 58, "26s", "top:13%;left:2.5%"], ["star", 36, "9s", "top:9%;right:5%"], ["cloud", 92, "11s", "top:32%;right:2%"],
    ["spark", 28, "6s", "top:46%;left:2%"], ["nut", 30, "8s", "top:63%;right:4%"], ["cloud", 112, "13s", "top:76%;left:1%"],
    ["gear", 40, "20s", "top:87%;right:11%"], ["star", 24, "7.5s", "top:24%;left:46%"], ["spark", 22, "5.5s", "top:57%;left:49%"],
  ];
  $("#deco").innerHTML = L.map(([k, s, dur, pos], i) =>
    `<svg class="d-${k}" style="--s:${s}px;--d:${dur};--r0:${i % 2 ? -10 : 0}deg;--r1:${i % 2 ? 8 : 30}deg;${pos}" viewBox="0 0 24 24"><path fill-rule="evenodd" d="${P[k]}"/></svg>`).join("");
}
function toast(t) {
  const el = $("#toast");
  el.textContent = t;
  el.classList.add("show");
  clearTimeout(S.tt);
  S.tt = setTimeout(() => el.classList.remove("show"), 2600);
}
function watchSize() {
  if (S.ro) S.ro.disconnect();
  if (!("ResizeObserver" in window)) return;
  S.ro = new ResizeObserver(() => {
    cancelAnimationFrame(S.raf);
    S.raf = requestAnimationFrame(() => {
      const w = [$("#chart-box"), $("#vchart")].map(el => (el ? Math.round(el.clientWidth) : 0)).join(",");
      if (w === S.widths) return;
      S.widths = w;
      const all = days(), d = all.find(x => x.d === S.day) || all[all.length - 1];
      drawChart(d);
      drawVault();
    });
  });
  [$("#board"), $("#vchart")].forEach(el => el && S.ro.observe(el));
}
function watchNav() {
  if (!("IntersectionObserver" in window)) return;
  const links = $$(".nav a");
  const io = new IntersectionObserver(es => {
    es.forEach(e => { if (e.isIntersecting) links.forEach(a => a.classList.toggle("on", a.dataset.s === e.target.id)); });
  }, { rootMargin: "-40% 0px -55% 0px" });
  ["vault", "play", "days", "bots", "lab"].forEach(id => { const el = document.getElementById(id); if (el) io.observe(el); });
}

/* ---------------------------------------------------------------- data + updates */
async function getVersion() {
  try {
    const r = await fetch("version.json?t=" + Date.now(), { cache: "no-store" });
    if (!r.ok) return null;
    const j = await r.json();
    return j && typeof j === "object" ? j : null;
  } catch (_) { return null; }
}
function loadData(v) {
  return new Promise((ok, bad) => {
    const s = document.createElement("script");
    s.src = "data/yard.js" + (v ? "?v=" + encodeURIComponent(v) : "");
    s.onload = () => { s.remove(); ok(); };
    s.onerror = () => { s.remove(); bad(new Error("data")); };
    document.head.appendChild(s);
  });
}
async function check() {
  if (document.visibilityState !== "visible") return;
  const ver = await getVersion();
  if (!ver) return;
  if (ver.app && APP && String(ver.app) !== APP && store.get("aby-reload") !== String(ver.app)) {
    store.set("aby-reload", String(ver.app));          // once per page version, so a stale cache can't loop
    location.reload();
    return;
  }
  if (!ver.v || ver.v === S.v) return;
  try { await loadData(ver.v); } catch (_) { return; }
  S.v = ver.v;
  renderAll();
  toast("🤖 new numbers");
}
async function boot() {
  deco();
  $("#brand-mark").innerHTML = robot({ id: "brand", color: "var(--blue)", emblem: "" }, "happy", { head: true });
  const ver = await getVersion();
  try { await loadData(ver && ver.v); } catch (_) { $("#vault").innerHTML = `<div class="loading">📭 no numbers yet</div>`; return; }
  S.v = (ver && ver.v) || (Y() && Y().v) || "";
  const saved = store.get("aby-day"), all = (Y() && Y().days) || [];
  if (saved && all.some(d => d.d === saved)) { S.day = saved; S.follow = saved === all[all.length - 1].d; }
  const vb = store.get("aby-vbot"), db = store.get("aby-dbot"), ids = ((Y() && Y().bots) || []).map(b => b.id);
  if (vb && ids.includes(vb)) S.vbot = vb;
  if (db && ids.includes(db)) S.dbot = db;
  renderAll();
  watchNav();
  document.addEventListener("keydown", e => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !Y()) return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || (t.closest && t.closest(".tablebox")))) return;
    if (e.key === "ArrowLeft") { step(-1); e.preventDefault(); }
    else if (e.key === "ArrowRight") { step(1); e.preventDefault(); }
  });
  setInterval(check, 60000);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") check(); });
}
boot();
