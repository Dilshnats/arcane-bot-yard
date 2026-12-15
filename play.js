/* Arcane Bot Yard: the practice game (owner 2026-12-15: "just add the game somewhere on the arcane bot yard web browser,
   not just this claude version"). Practice money only.
   A real past day from data/yard.js with its date hidden: QQQ's 5-minute candles come in one at a time. Up buys Levi's
   call, Down buys his put ($1,000 a trade, at most 10 contracts, the first strike in the money, the next day's expiry),
   Sell sells it, and whatever is still held sells itself at 1:45 PM Arizona time, like Levi. Option prices come from the
   Black-Scholes formula with that day's volatility (data/practice.js: one number a day, fitted to the real prices, which
   it matches within about 3%), plus 3 cents each way and $0.05 a contract each side. Alpaca's own option prices stay
   off this public site. At the end: the date, and every bot's real result that day. */
(() => {
  "use strict";
  const OPEN = 570, CLOSE = 960, LAST = 940, EXIT = 945, BUDGET = 1000, MAXN = 10, HALF = 0.03, FEE = 0.05;
  const YEAR = 390 * 252, KEY = "aby-play-v1", SPEEDS = [1, 2, 4], STEP_MS = 1500;
  const ORDER = ["abraham", "isaac", "jacob", "david", "noah", "levi", "joseph"];
  const $ = id => document.getElementById(id);
  const E = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const r2 = v => Math.round(v * 100) / 100;
  let G = null, speed = 1, wait = 0;

  /* ------------------------------------------------------------ words and numbers */
  function usd(v, o) {
    o = o || {};
    if (v == null || !isFinite(v)) return "—";
    const d = o.cents ? 2 : 0, f = Math.pow(10, d), r = Math.round(v * f) / f;
    const a = Math.abs(r).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
    return r < 0 ? "−$" + a : (o.sign && r > 0 ? "+" : "") + "$" + a;
  }
  const tone = v => (v == null || !isFinite(v) ? "fl" : v >= 0.5 ? "up" : v <= -0.5 ? "dn" : "fl");
  function clock(et, az) {
    const t = Math.round(et + az), h = Math.floor(t / 60), m = t % 60;
    return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
  }
  const hour = (et, az) => { const h = Math.floor((et + az) / 60); return `${h % 12 || 12}${h >= 12 ? "p" : "a"}`; };
  function niceStep(span, n) {
    const raw = span / n, p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p;
    return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * p;
  }

  /* ------------------------------------------------------------ the record (this browser only) */
  const rec = {
    get() {
      try { const r = JSON.parse(localStorage.getItem(KEY) || "null"); if (r && r.days) return r; } catch (_) { /* fine */ }
      return { v: 1, days: {} };
    },
    put(r) { try { localStorage.setItem(KEY, JSON.stringify(r)); } catch (_) { /* private window: the game still works */ } },
  };

  /* ------------------------------------------------------------ option prices: Black-Scholes, no interest */
  function erf(x) {
    const s = x < 0 ? -1 : 1, a = Math.abs(x), t = 1 / (1 + 0.3275911 * a);
    return s * (1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a));
  }
  const ncdf = x => 0.5 * (1 + erf(x / Math.SQRT2));
  function bs(S, K, T, v, side) {
    if (T <= 0 || v <= 0) return Math.max(0, side > 0 ? S - K : K - S);
    const sd = v * Math.sqrt(T), d1 = (Math.log(S / K) + sd * sd / 2) / sd, d2 = d1 - sd;
    return side > 0 ? S * ncdf(d1) - K * ncdf(d2) : K * ncdf(-d2) - S * ncdf(-d1);
  }
  /* Levi's strike: the nearest $1 to QQQ - $0.50 (calls) or + $0.50 (puts); a tie goes deeper in the money. */
  function strike(S, side) {
    const t = side > 0 ? S - 0.5 : S + 0.5, lo = Math.floor(t + 1e-9), up = lo + 1, dl = t - lo, du = up - t;
    if (Math.abs(dl - du) < 1e-6) return side > 0 ? lo : up;
    return dl < du ? lo : up;
  }
  const fair = (side, K, S, t) => r2(bs(S, K, (CLOSE - t + G.ov + 390) / YEAR, G.iv, side));
  const buyAt = (side, K, S, t) => r2(fair(side, K, S, t) + HALF);
  const sellAt = (side, K, S, t) => r2(Math.max(0.01, fair(side, K, S, t) - HALF));
  const gain = (a, b, n) => (b - a) * 100 * n - 2 * FEE * n;

  /* ------------------------------------------------------------ days */
  function playable() {
    const Y = window.YARD, P = window.PRACTICE_IV || {}, iv = P.iv || {}, ks = Object.keys(iv).sort(), last = ks[ks.length - 1] || "";
    if (!Y || !Y.days) return [];
    return Y.days.filter(d => {
      const c = d.chart && d.chart.c;
      if (d.live || !c || !c.length || !d.v) return false;
      if (!c.some(x => x[0] === LAST)) return false;                      // a full day (half days close at 1 PM New York)
      if (!Object.keys(d.v).some(k => d.v[k] != null)) return false;      // the bots' results are in
      return !(d.d <= last && !(d.d in iv));                              // a day the volatility file left out on purpose
    });
  }
  function now() { const c = G.C[G.i - 1]; return { t: c[0] + 5, S: c[4] }; }

  /* ------------------------------------------------------------ the section */
  const CSS = `
#play .pg{padding:18px;display:flex;flex-direction:column;gap:14px}
.pg-top{display:flex;align-items:center;gap:12px 16px;flex-wrap:wrap}
.pg-go{font-family:var(--font-display);font-weight:700;font-size:21px;padding:12px 24px;border-radius:999px;border:3px solid var(--line);background:var(--butter);color:var(--on-accent);box-shadow:var(--shadow);cursor:pointer;transition:transform .25s var(--spring),box-shadow .2s}
.pg-go:hover{transform:translate(-1px,-3px) rotate(-1.5deg);box-shadow:var(--shadow-lg)}
.pg-go:active{transform:translate(2px,2px);box-shadow:1px 1px 0 var(--line)}
.pg-chips{display:flex;gap:8px;flex-wrap:wrap}
.pg-bar{display:flex;align-items:baseline;gap:6px 18px;flex-wrap:wrap;font-family:var(--font-display);font-weight:600;font-size:17px}
.pg-bar .big{font-size:24px}
.pg-bar .day{margin-left:auto}
.pg-chart{width:100%;min-width:0}
.pg-chart svg{display:block;width:100%;height:auto}
.pg-future{fill:var(--grey-soft);opacity:.45}
.pg-after{opacity:.35}
.pg-ext{font-size:13px}
.pg-tri{stroke:var(--line);stroke-width:1.6}
.pg-ring{fill:var(--paper);stroke:var(--line);stroke-width:2}
.pg-link{stroke-width:2;stroke-dasharray:5 4;fill:none}
.pg-link.up{stroke:var(--up)}.pg-link.dn{stroke:var(--down)}.pg-link.fl{stroke:var(--ink-soft)}
.pg-hold{stroke-width:2;stroke-dasharray:6 5}
.pg-pos{min-height:40px;display:flex;align-items:center;gap:8px 14px;flex-wrap:wrap;font-weight:800;font-size:16px}
.pg-pos .big{font-family:var(--font-display);font-weight:700;font-size:26px}
.pg-btns{display:flex;gap:10px;flex-wrap:wrap}
.pg-b{font-family:var(--font-display);font-weight:700;font-size:19px;min-height:54px;padding:8px 18px;border-radius:16px;border:3px solid var(--line);box-shadow:3px 3px 0 var(--line);cursor:pointer;color:var(--on-accent);flex:1 1 110px;transition:transform .2s var(--spring),box-shadow .2s}
.pg-b.up{background:var(--mint)}.pg-b.dn{background:var(--coral)}.pg-b.sell{background:var(--blue)}
.pg-b.sm{flex:0 0 auto;min-width:62px;background:var(--paper);color:var(--ink)}
.pg-b:hover:not(:disabled){transform:translateY(-2px)}
.pg-b:active:not(:disabled){transform:translate(2px,2px);box-shadow:1px 1px 0 var(--line)}
.pg-b:disabled{background:var(--grey-soft);color:var(--ink-soft);opacity:.55;box-shadow:none;cursor:default}
.pg-end{display:flex;flex-direction:column;gap:14px;padding-top:14px;border-top:3px dashed var(--grid)}
.pg-head{display:flex;align-items:center;gap:10px 16px;flex-wrap:wrap;font-family:var(--font-display);font-weight:700;font-size:22px}
.pg-head .big{font-size:30px}
.pg-rank{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:10px}
.pg-r{display:flex;flex-direction:column;align-items:center;gap:2px;padding:8px 6px 10px;border:2.5px solid var(--line);border-radius:16px;background:var(--paper-2);text-align:center}
.pg-r.me{background:var(--butter-soft);box-shadow:3px 3px 0 var(--line)}
.pg-r .bot{width:58px}
.pg-r .av{width:58px;height:45px;display:grid;place-items:center;font-size:30px}
.pg-r .pl{font-weight:800;font-size:12px;color:var(--ink-soft)}
.pg-r .n{font-weight:800;font-size:14px}
.pg-r .v{font-family:var(--font-display);font-weight:700;font-size:18px}
.pg-r .t{font-size:12px;font-weight:700;color:var(--ink-soft)}
#play .up{color:var(--up)}#play .dn{color:var(--down)}#play .fl{color:var(--ink-soft)}
@media (max-width:560px){.pg-b{font-size:17px;flex-basis:96px}.pg-bar{font-size:15px}.pg-bar .big{font-size:20px}}`;

  function shell() {
    const sec = $("play");
    if (!sec) return false;
    const st = document.createElement("style");
    st.textContent = CSS;
    document.head.appendChild(st);
    sec.innerHTML = `<div class="sec-head"><span class="sec-icon" aria-hidden="true">🎮</span><h2 id="h-play">Play vs the bots</h2><span class="chip">real days · dates hidden</span></div>
<div class="pg sticker">
  <div class="pg-top"><button type="button" class="pg-go" id="pg-go">▶ Play a day</button><div class="pg-chips" id="pg-rec"></div></div>
  <div id="pg-board" hidden>
    <div class="pg-bar"><span>🕒 <b class="big" id="pg-clock"></b></span><span>QQQ <b class="big" id="pg-px"></b> <span id="pg-chg"></span></span><span class="day" id="pg-day"></span></div>
    <div class="pg-chart" id="pg-chart"></div>
    <div class="pg-pos" id="pg-pos" aria-live="polite"></div>
    <div class="pg-btns">
      <button type="button" class="pg-b up" id="pg-up" aria-label="Up: buy a call">▲ Up</button>
      <button type="button" class="pg-b dn" id="pg-dn" aria-label="Down: buy a put">▼ Down</button>
      <button type="button" class="pg-b sell" id="pg-sell">💵 Sell</button>
      <button type="button" class="pg-b sm" id="pg-speed" aria-label="Speed">1×</button>
      <button type="button" class="pg-b sm" id="pg-pause" aria-label="Pause">⏸</button>
    </div>
  </div>
  <div class="pg-end" id="pg-end" hidden></div>
</div>`;
    $("pg-go").onclick = start;
    $("pg-up").onclick = () => buy(1);
    $("pg-dn").onclick = () => buy(-1);
    $("pg-sell").onclick = () => sell(false);
    $("pg-speed").onclick = () => {
      speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
      $("pg-speed").textContent = speed + "×";
      if (G && !G.done && !G.paused) run();
    };
    $("pg-pause").onclick = () => {
      if (!G || G.done) return;
      G.paused = !G.paused;
      $("pg-pause").textContent = G.paused ? "▶" : "⏸";
      $("pg-pause").setAttribute("aria-label", G.paused ? "Go on" : "Pause");
      if (G.paused) clearTimeout(G.timer); else run();
    };
    let raf = 0;
    window.addEventListener("resize", () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { if (G) chart(); }); });
    showRec();
    return true;
  }

  /* The top line: how it works before the first game, then the score over every day played. */
  function showRec() {
    const box = $("pg-rec");
    if (!box) return;
    const Y = window.YARD, r = rec.get(), ds = Y && Y.days ? Y.days.filter(d => d.d in r.days && d.v) : [];
    if (!ds.length) {
      box.innerHTML = `<span class="chip">▲ Up = call</span><span class="chip">▼ Down = put</span><span class="chip">💵 $1,000 a trade</span><span class="chip">⏰ sells by 1:45 PM</span>`;
      return;
    }
    const me = ds.reduce((s, d) => s + r.days[d.d], 0), bots = ORDER.map(id => ds.reduce((s, d) => s + (d.v[id] || 0), 0));
    const place = 1 + bots.filter(v => v > me + 0.004).length;
    box.innerHTML = `<span class="chip">🎮 ${ds.length} day${ds.length === 1 ? "" : "s"}</span><span class="chip">You <b class="${tone(me)}">${usd(me, { sign: true })}</b></span><span class="chip">🏆 #${place} of ${ORDER.length + 1}</span>`;
  }

  /* ------------------------------------------------------------ playing */
  function start() {
    if (!window.YARD) {                              // the numbers are still loading: try again shortly
      $("pg-go").textContent = "🤖 loading…";
      clearTimeout(wait);
      wait = setTimeout(start, 400);
      return;
    }
    const all = playable();
    if (!all.length) { $("pg-go").textContent = "📭 no days yet"; return; }
    const r = rec.get(), fresh = all.filter(d => !(d.d in r.days));
    let pool = fresh.length ? fresh : all;
    if (G && pool.length > 1) pool = pool.filter(d => d.d !== G.day.d);
    const day = pool[Math.floor(Math.random() * pool.length)], P = window.PRACTICE_IV || {};
    if (G) clearTimeout(G.timer);
    const C = day.chart.c.filter(c => c[0] < CLOSE);
    G = {
      day, C, end: C.findIndex(c => c[0] === LAST) + 1, i: 1, pos: null, trades: [], real: 0, done: false, paused: false,
      timer: 0, az: day.az || 0, iv: (P.iv && P.iv[day.d]) || P.def || 0.25, ov: P.ov == null ? 300 : P.ov, replay: day.d in r.days,
    };
    $("pg-go").textContent = "↻ New day";
    $("pg-board").hidden = false;
    $("pg-end").hidden = true;
    $("pg-pause").textContent = "⏸";
    draw();
    run();
  }
  function run() {
    clearTimeout(G.timer);
    if (!G.done && !G.paused) G.timer = setTimeout(tick, STEP_MS / speed);
  }
  function tick() {
    if (!G || G.done) return;
    G.i++;
    if (G.i >= G.end) { finish(); return; }
    draw();
    run();
  }
  function buy(side) {
    if (!G || G.done || G.pos) return;
    const { t, S } = now();
    if (t > LAST) return;
    const K = strike(S, side), px = buyAt(side, K, S, t), n = Math.min(MAXN, Math.floor(BUDGET / (px * 100 + FEE)));
    if (n < 1) return;
    G.pos = { side, K, n, px, t, S, i: G.i - 1 };
    draw();
  }
  function sell(auto) {
    if (!G || !G.pos || (G.done && !auto)) return;
    const p = G.pos, { t, S } = now(), out = sellAt(p.side, p.K, S, t), pnl = gain(p.px, out, p.n);
    G.trades.push({ side: p.side, K: p.K, n: p.n, px: p.px, t: p.t, S: p.S, i: p.i, out, tb: t, Sb: S, j: G.i - 1, pnl, auto: !!auto });
    G.real += pnl;
    G.pos = null;
    if (!auto) draw();
  }
  function finish() {
    G.done = true;
    clearTimeout(G.timer);
    if (G.pos) sell(true);
    if (!G.replay) {
      const r = rec.get();
      r.days[G.day.d] = r2(G.real);
      rec.put(r);
    }
    draw();
    showEnd();
    showRec();
  }

  /* ------------------------------------------------------------ drawing */
  function openPnl() {
    if (!G.pos) return 0;
    const { t, S } = now(), p = G.pos;
    return gain(p.px, sellAt(p.side, p.K, S, t), p.n);
  }
  function draw() {
    const { t, S } = now(), first = G.C[0][1], chg = (S / first - 1) * 100, open = openPnl(), day = G.real + open;
    $("pg-clock").textContent = clock(Math.min(t, EXIT), G.az);
    $("pg-px").textContent = "$" + S.toFixed(2);
    $("pg-chg").innerHTML = `<span class="${chg >= 0.005 ? "up" : chg <= -0.005 ? "dn" : "fl"}">${chg >= 0 ? "+" : "−"}${Math.abs(chg).toFixed(2)}%</span>`;
    $("pg-day").innerHTML = `Day <b class="big ${tone(day)}">${usd(day, { sign: true })}</b>`;
    const pos = $("pg-pos");
    if (G.pos) {
      const p = G.pos, val = sellAt(p.side, p.K, S, t);
      pos.innerHTML = `<span class="${p.side > 0 ? "up" : "dn"}">${p.side > 0 ? "▲ Up" : "▼ Down"}</span><span>${p.n} × $${p.px.toFixed(2)} → $${val.toFixed(2)}</span><b class="big ${tone(open)}">${usd(open, { sign: true })}</b>`;
    } else if (G.done) {
      pos.innerHTML = `<span>🏁 ${G.trades.length} trade${G.trades.length === 1 ? "" : "s"}</span>`;
    } else if (t > LAST) {
      pos.innerHTML = `<span>⏰ closing time</span>`;
    } else {
      pos.innerHTML = `<span class="fl">💤 no trade · ▲ or ▼ to buy</span>`;
    }
    const can = !G.done && !G.pos && t <= LAST;
    $("pg-up").disabled = !can;
    $("pg-dn").disabled = !can;
    $("pg-sell").disabled = G.done || !G.pos;
    $("pg-pause").disabled = G.done;
    chart();
  }
  function chart() {
    const box = $("pg-chart"), W = Math.max(300, Math.round(box.clientWidth || 640)), narrow = W < 560;
    const H = narrow ? 250 : 300, gl = 6, gr = narrow ? 56 : 68, top = 16, bot = H - 26, pw = W - gl - gr;
    const shown = G.C.slice(0, G.i), rest = G.done ? G.C.slice(G.i) : [];
    const X = m => gl + ((m - OPEN) / (CLOSE - OPEN)) * pw;
    let lo = Infinity, hi = -Infinity;
    for (const c of shown.concat(rest)) { lo = Math.min(lo, c[3]); hi = Math.max(hi, c[2]); }
    if (hi - lo < 1) { const m = (hi + lo) / 2; lo = m - 0.5; hi = m + 0.5; }
    const pad = (hi - lo) * 0.08;
    lo -= pad; hi += pad;
    const Yp = p => top + ((hi - p) / (hi - lo)) * (bot - top);
    const o = [`<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="QQQ so far, in 5-minute candles">`];
    const st = niceStep(hi - lo, narrow ? 3 : 4), dec = st >= 1 ? 0 : st >= 0.1 ? 1 : 2;
    for (let p = Math.ceil(lo / st) * st; p <= hi + 1e-9; p += st) {
      const y = Yp(p).toFixed(1);
      o.push(`<line class="ch-grid" x1="${gl}" x2="${gl + pw}" y1="${y}" y2="${y}"/><text class="ch-lbl" x="${gl + pw + 8}" y="${y}" dominant-baseline="middle">$${p.toFixed(dec)}</text>`);
    }
    const last = shown[shown.length - 1], tNow = last[0] + 5;
    if (!G.done) o.push(`<rect class="pg-future" x="${X(tNow).toFixed(1)}" y="${top - 8}" width="${(X(CLOSE) - X(tNow)).toFixed(1)}" height="${bot - top + 16}" rx="8"/>`);
    for (let m = 600; m < CLOSE; m += 60) o.push(`<text class="ch-lbl" x="${X(m).toFixed(1)}" y="${H - 7}" text-anchor="middle">${hour(m, G.az)}</text>`);
    o.push(`<line class="ch-exit" x1="${X(EXIT).toFixed(1)}" x2="${X(EXIT).toFixed(1)}" y1="${top - 10}" y2="${bot + 4}"/><text class="pg-ext" x="${X(EXIT).toFixed(1)}" y="${top - 3}" text-anchor="middle">⏰</text>`);
    const bw = Math.max(2, Math.min(9, (pw / 78) * 0.64));
    const candle = (c, after) => {
      const cx = X(c[0] + 2.5), yo = Yp(c[1]), yc = Yp(c[4]), g = after ? ' class="pg-after"' : "";
      o.push(`<g${g}><line class="ch-wick" x1="${cx.toFixed(1)}" x2="${cx.toFixed(1)}" y1="${Yp(c[2]).toFixed(1)}" y2="${Yp(c[3]).toFixed(1)}"/>` +
        `<rect class="${c[4] >= c[1] ? "ch-up" : "ch-dn"}" x="${(cx - bw / 2).toFixed(1)}" y="${Math.min(yo, yc).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1.2, Math.abs(yc - yo)).toFixed(1)}" rx="1"/></g>`);
    };
    shown.forEach(c => candle(c, false));
    rest.forEach(c => candle(c, true));
    const tri = (x, y, side) => {
      const s = narrow ? 7 : 8, d = side > 0 ? `M${x} ${y - s}l${s} ${s * 1.6}h${-2 * s}z` : `M${x} ${y + s}l${s} ${-s * 1.6}h${-2 * s}z`;
      return `<path class="pg-tri" d="${d}" fill="${side > 0 ? "var(--mint)" : "var(--coral)"}"/>`;
    };
    const cxOf = i => X(G.C[i][0] + 2.5);
    for (const tr of G.trades) {
      const x1 = cxOf(tr.i), y1 = Yp(tr.S), x2 = cxOf(tr.j), y2 = Yp(tr.Sb);
      o.push(`<path class="pg-link ${tone(tr.pnl)}" d="M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}"/>`);
      o.push(tri(x1, y1 + (tr.side > 0 ? 12 : -12), tr.side));
      o.push(`<circle class="pg-ring" cx="${x2.toFixed(1)}" cy="${y2.toFixed(1)}" r="5.5"/>`);
    }
    if (G.pos) {
      const p = G.pos, x1 = cxOf(p.i), y = Yp(p.S);
      o.push(`<line class="pg-hold" x1="${x1.toFixed(1)}" x2="${X(tNow).toFixed(1)}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${p.side > 0 ? "var(--up)" : "var(--down)"}"/>`);
      o.push(tri(x1, y + (p.side > 0 ? 12 : -12), p.side));
    }
    if (!G.done) o.push(`<circle class="ch-now" cx="${X(tNow).toFixed(1)}" cy="${Yp(last[4]).toFixed(1)}" r="5"/>`);
    o.push("</svg>");
    box.innerHTML = o.join("");
  }

  /* The end: the date, your day, and every bot's real day, best first. */
  function showEnd() {
    const d = G.day, Y = window.YARD, bots = (Y && Y.bots) || [];
    const rows = [{ me: true, v: G.real }].concat(ORDER.map(id => bots.find(b => b.id === id)).filter(b => b && d.v[b.id] != null)
      .map(b => ({ b, v: d.v[b.id], note: d.n && d.n[b.id] })));
    rows.sort((a, b) => b.v - a.v || (a.me ? -1 : b.me ? 1 : 0));
    const place = rows.findIndex(x => x.me) + 1;
    const draw = (b, v) => {
      const mood = v > 0.004 ? "happy" : v < -0.004 ? "sad" : "sleepy";
      return typeof window.robot === "function" ? window.robot(b, mood, { head: true }) : `<span class="av" style="color:${E(b.color)}">●</span>`;
    };
    const tiles = rows.map((x, k) => x.me
      ? `<div class="pg-r me"><span class="pl">#${k + 1}</span><span class="av" aria-hidden="true">🎮</span><span class="n">You</span><b class="v ${tone(x.v)}">${usd(x.v, { sign: true })}</b><span class="t">${G.trades.length} trade${G.trades.length === 1 ? "" : "s"}</span></div>`
      : `<div class="pg-r"><span class="pl">#${k + 1}</span>${draw(x.b, x.v)}<span class="n">${E(x.b.name)}</span><b class="v ${tone(x.v)}">${usd(x.v, { sign: true })}</b><span class="t">${E(x.note || "")}</span></div>`).join("");
    const end = $("pg-end");
    end.innerHTML = `<div class="pg-head"><span>📅 ${E(d.label)}</span><span>You <b class="big ${tone(G.real)}">${usd(G.real, { sign: true })}</b></span><span class="chip">🏆 #${place} of ${rows.length}</span>${G.replay ? `<span class="chip">↻ played before · not scored</span>` : ""}</div>
<div class="pg-rank">${tiles}</div>
<div><button type="button" class="pg-go" id="pg-next">▶ Next day</button></div>`;
    end.hidden = false;
    $("pg-next").onclick = () => { start(); $("pg-board").scrollIntoView({ block: "nearest", behavior: "smooth" }); };
  }

  /* ------------------------------------------------------------ start */
  if (!shell()) return;
  let tries = 0;
  const ready = setInterval(() => {                 // the bots' numbers load after this script: update the score line then
    tries++;
    if (window.YARD || tries > 150) {
      clearInterval(ready);
      showRec();
      if (window.YARD && /^#play$/.test(location.hash)) setTimeout(() => { const s = $("play"); if (s) s.scrollIntoView(); }, 250);
    }
  }, 400);
})();
