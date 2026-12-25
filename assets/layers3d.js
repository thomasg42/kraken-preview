/* Kraken floor build: the five-step install, pictured by Google Gemini.
   Every picture in this section is a Gemini picture (the slab in three states, each coat,
   the flake chips, the tools and the garage); this script only cuts, places and moves them
   (Thomas, 2026-12-23: code never draws the pictures). Geometry and file names come from
   assets/layers3d-art.js, written by gemini/web_export.py in the project folder.
   With data-pin the section holds still while scrolling applies each layer the way the crew
   does it: grind the slab pass by pass, fill the cracks, roll the epoxy base lane by lane,
   broadcast the finish by the handful and scrape off the excess, roll the clear topcoat, then
   the layers settle into one finished floor. Each coat goes on resting on the layer below,
   then lifts to its own height, so the stack still reads as layers. The flake/quartz layer
   shows the finish picked in "Choose Your Finish". */
(function () {
  "use strict";

  var ART = window.KRAKEN_LAYER_ART || null;
  var FIN = window.KRAKEN_FINISHES || null;
  var Store = window.KrakenFinish || null;
  var DIR = "assets/img/layers3d/";

  var LAYERS = 5;          // grind, repair, base, broadcast, topcoat
  var SEGMENTS = 6;        // one per layer plus the final settle
  var ACTION = 0.7;        // share of each segment spent applying; the rest holds still
  var LEAD = 0.03;         // short hold on raw concrete before grinding starts
  var CAPTIONS = [
    ["Diamond Grinding", "Opens the concrete's pores for a permanent bond"],
    ["Crack & Spall Repair", "Every crack chased, filled and sealed"],
    ["Epoxy Base Coat", "Pigmented epoxy rolled on: the structural backbone"],
    ["", "Broadcast until the floor can't hold any more"],
    ["Polyaspartic Topcoat", "Crystal-clear, UV-stable, with a mirror shine"]
  ];
  // From this share of a layer's action it lifts off the layer below to its own height.
  var LIFT = [1, 1, 0.84, 0.92, 0.86];
  // Scroll each segment gets, relative to the others: the broadcast plays slowest, the repair fastest.
  var WEIGHT = [1, 0.8, 1, 1.5, 1, 1];
  var CUM = [0];
  WEIGHT.forEach(function (w, i) { CUM.push(CUM[i] + w); });
  var LAND_END = 0.66;     // broadcast: the last chip lands
  var SCRAPE = [0.68, 0.92]; // broadcast: the loose excess is pushed off, one stroke per lane
  var PUSH = 0.72;         // share of each scrape lane spent pushing; the rest pulls the scraper back
  var CHIP_DROP = 0.1;     // share of the scrape a pushed chip spends falling off the edge
  var FALL = 0.16;         // share of the broadcast one chip spends in the air
  var GRIND_LANES = 4, ROLL_LANES = 3, SCRAPE_LANES = 3;
  var EDGE = 0.07;         // grinder and rollers ride this far inside the slab's edges
  var TOOL_H = { grinder: 0.37, roller: 0.4, scraper: 0.46 };   // tool height, share of the frame height
  var LIFT_GAP = 0.095;    // height between lifted layers, share of the frame height

  var reduced = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  var DEFAULT = { sys: "flake", name: "Gravel", img: "assets/img/flake/gravel.webp" };

  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function smooth(t) { t = clamp(t); return t * t * (3 - 2 * t); }
  function easeOut(t) { t = clamp(t); return 1 - Math.pow(1 - t, 3); }
  function sstep(a, b, t) { return smooth((t - a) / (b - a)); }
  function el(tag, cls, parent) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (parent) parent.appendChild(e);
    return e;
  }
  function seeded(seed) {
    var s = seed;
    return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  }
  function absUrl(img) {
    if (Store && Store.url) return Store.url(img);
    try { return new URL(img, document.baseURI).href; } catch (e) { return img; }
  }
  function artUrl(file) {
    if (typeof window.KRAKEN_LAYER_URL === "function") return window.KRAKEN_LAYER_URL(file);
    try { return new URL(DIR + file, document.baseURI).href; } catch (e) { return DIR + file; }
  }
  function now() { return window.performance && window.performance.now ? window.performance.now() : Date.now(); }
  function context2d(cv) {
    try { return cv && cv.getContext ? cv.getContext("2d") : null; } catch (e) { return null; }
  }

  /* ---------- the floor's perspective ---------- */
  // Floor coordinates (s, t) run 0..1 over the slab's top face: (0,0) its left corner, (1,0) the
  // back, (1,1) the right, (0,1) the front. The tools' handles point up and right in the
  // pictures, so they travel along s, the left-to-back direction, and lanes step along t.
  function solveH(src, dst) {
    var A = [], b = [], i, r, c, k;
    for (i = 0; i < 4; i++) {
      var x = src[i][0], y = src[i][1], u = dst[i][0], v = dst[i][1];
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
    }
    for (c = 0; c < 8; c++) {
      var p = c;
      for (r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      var tmp = A[c]; A[c] = A[p]; A[p] = tmp; tmp = b[c]; b[c] = b[p]; b[p] = tmp;
      for (r = c + 1; r < 8; r++) {
        var f = A[r][c] / A[c][c];
        for (k = c; k < 8; k++) A[r][k] -= f * A[c][k];
        b[r] -= f * b[c];
      }
    }
    var h = [];
    for (r = 7; r >= 0; r--) {
      var s = b[r];
      for (k = r + 1; k < 8; k++) s -= A[r][k] * h[k];
      h[r] = s / A[r][r];
    }
    return h;
  }
  function proj(h, s, t) {
    var w = h[6] * s + h[7] * t + 1;
    return [(h[0] * s + h[1] * t + h[2]) / w, (h[3] * s + h[4] * t + h[5]) / w];
  }
  // How the floor stretches around (s, t): dx/ds, dy/ds, dx/dt, dy/dt in frame pixels per floor unit.
  function jac(h, s, t) {
    var e = 1e-3, p = proj(h, s, t), a = proj(h, s + e, t), b = proj(h, s, t + e);
    return [(a[0] - p[0]) / e, (a[1] - p[1]) / e, (b[0] - p[0]) / e, (b[1] - p[1]) / e];
  }

  // A serpentine of n lanes at progress q: lane k, share u travelled along it, floor point (s, t).
  // The last `turn` of each lane is the swing over into the next one.
  function laneState(q, n, turn) {
    q = clamp(q);
    var x = q * n, k = Math.min(n - 1, Math.floor(x)), f = x - k;
    var u = clamp(f / (1 - turn)), across = k < n - 1 ? sstep(1 - turn, 1, f) : 0;
    var rev = k % 2 === 1;
    return { k: k, u: u, s: rev ? 1 - u : u, t: (k + 0.5 + across) / n, rev: rev, done: q >= 1, q: q };
  }
  // Where a tool stands along its lane: never with half of it hanging over the slab's edge.
  function inset(s) { return EDGE + (1 - 2 * EDGE) * s; }
  // The floor already covered at that point, as [s0, t0, s1, t1] boxes (slightly past the edges).
  // The covered edge runs under the tool, so the strip outside its inset path fills in beneath it.
  function laneBoxes(L, n) {
    var e = 0.03;
    if (L.done) return [[-e, -e, 1 + e, 1 + e]];
    var out = [];
    if (L.k > 0) out.push([-e, -e, 1 + e, L.k / n]);
    var t0 = L.k === 0 ? -e : L.k / n, t1 = L.k === n - 1 ? 1 + e : (L.k + 1) / n;
    var s0 = L.rev ? inset(L.s) : -e, s1 = L.rev ? 1 + e : inset(L.s);
    if (L.u >= 1) { s0 = -e; s1 = 1 + e; }
    if (s1 > s0) out.push([s0, t0, s1, t1]);
    return out;
  }
  function toolAlpha(q) { return sstep(0, 0.04, q) * (1 - sstep(0.96, 1, q)); }

  /* ---------- pictures ---------- */
  var pics = {}, jsons = {};
  function pic(file, cb) {
    var c = pics[file];
    if (!c) {
      c = pics[file] = { img: new Image(), ok: false, wait: [] };
      c.img.decoding = "async";
      c.img.onload = function () {
        c.ok = true;
        var w = c.wait; c.wait = [];
        w.forEach(function (f) { f(); });
      };
      c.img.onerror = function () { c.bad = true; };
      c.img.src = artUrl(file + ".webp");
    }
    if (cb) { if (c.ok) cb(); else c.wait.push(cb); }
    return c;
  }
  function ready(file) { var c = pics[file]; return c && c.ok ? c.img : null; }
  function getJSON(file, cb) {
    if (jsons[file]) { cb(jsons[file]); return; }
    try {
      var x = new XMLHttpRequest();
      x.open("GET", artUrl(file + ".json"));
      x.onload = function () {
        if (x.status && x.status >= 400) return;
        try { jsons[file] = JSON.parse(x.responseText); cb(jsons[file]); } catch (e) { /* no chips, the sheet still shows */ }
      };
      x.send();
    } catch (e) { /* offline: the sheet still shows */ }
  }

  function build(wrap) {
    var steps = Array.prototype.slice.call(wrap.querySelectorAll(".step"));
    // Phones show only the current step, and hidden steps never advance a CSS counter,
    // so each step carries its own number.
    steps.forEach(function (st, i) { st.setAttribute("data-n", (i < 9 ? "0" : "") + (i + 1)); });
    var stage = wrap.querySelector(".l3d-stage");
    if (!steps.length || !stage) return;
    var sticky = wrap.querySelector(".l3d-sticky");
    var pinned = wrap.hasAttribute("data-pin") && !reduced && !!sticky;

    /* ---------- scene ---------- */
    stage.innerHTML = "";
    var studio = el("div", "l3d-studio", stage);
    var view = el("div", "l3d-view", studio);
    view.setAttribute("aria-hidden", "true");
    var cv = el("canvas", "l3d-canvas", view);
    var ctx = ART ? context2d(cv) : null;
    var off = ctx ? document.createElement("canvas") : null, octx = context2d(off);
    var msk = ctx ? document.createElement("canvas") : null, mctx = context2d(msk);
    if (!octx || !mctx) ctx = null;

    var meta = el("div", "l3d-meta", studio);
    var meter = el("div", "l3d-meter", meta);
    meter.setAttribute("aria-hidden", "true");
    for (var m = 0; m < LAYERS; m++) el("i", "", meter);
    var caption = el("p", "l3d-caption", meta);
    caption.setAttribute("aria-hidden", "true");
    var capTitle = el("strong", "", caption), capSub = el("span", "", caption);

    /* ---------- finish strip: the same 25 swatches as Choose Your Finish ---------- */
    var strip = null, near = !("IntersectionObserver" in window);
    if (FIN) {
      strip = { sys: null, tabs: {} };
      var box = el("div", "l3d-finish", meta);
      box.setAttribute("role", "group");
      box.setAttribute("aria-label", "Try a finish on this floor");
      var tabWrap = el("div", "l3d-finish-tabs", box);
      strip.row = el("div", "l3d-finish-row", box);
      ["flake", "quartz"].forEach(function (sys) {
        var b = el("button", "l3d-finish-tab", tabWrap);
        b.type = "button";
        b.textContent = FIN[sys].short || FIN[sys].label;
        b.dataset.sys = sys;
        b.setAttribute("aria-pressed", "false");
        b.addEventListener("click", function () {
          var first = FIN[sys].colors[0];
          choose({ sys: sys, name: first[0], img: first[1] });
        });
        strip.tabs[sys] = b;
      });
      strip.fill = function (sys) {
        strip.sys = sys;
        strip.row.innerHTML = "";
        Object.keys(strip.tabs).forEach(function (key) {
          strip.tabs[key].setAttribute("aria-pressed", String(key === sys));
        });
        FIN[sys].colors.forEach(function (col) {
          var b = el("button", "l3d-swatch", strip.row);
          b.type = "button";
          var bg = "url('" + absUrl(col[1]) + "')";
          if (near) b.style.backgroundImage = bg; else b.setAttribute("data-bg", bg);
          b.setAttribute("aria-label", col[0] + " " + FIN[sys].label);
          b.setAttribute("aria-pressed", "false");
          b.title = col[0];
          b.dataset.name = col[0];
          b.addEventListener("click", function () { choose({ sys: sys, name: col[0], img: col[1] }); });
        });
      };
    }

    /* ---------- geometry ---------- */
    var FW = ART ? ART.frame[0] : 2000, FH = ART ? ART.frame[1] : 1218;
    var Hm = ART ? solveH([[0, 0], [1, 0], [1, 1], [0, 1]], ART.top) : null;
    var D0 = 1;
    if (Hm) { var j0 = jac(Hm, 0.5, 0.5); D0 = Math.sqrt(Math.abs(j0[0] * j0[3] - j0[1] * j0[2])); }
    function depth(s, t) { var j = jac(Hm, s, t); return Math.sqrt(Math.abs(j[0] * j[3] - j[1] * j[2])) / D0; }
    var GAP = FH * LIFT_GAP;
    var P = ART ? ART.pieces : {}, TOOLS = ART ? ART.tools : {};
    var SEEDS = ART && ART.seeds && ART.seeds.length ? ART.seeds : [[0.5, 0.5]];

    /* ---------- layout ---------- */
    var W = 320, Hc = 260, dpr = 1, phone = null, stickyTop = 0, k = 0.1, ox = 0, oy = 0;
    function measure() {
      var w = view.clientWidth || 320, h = view.clientHeight || 260;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = Math.max(1, Math.round(w * dpr));
      Hc = Math.max(1, Math.round(h * dpr));
      if (ctx) {
        [cv, off, msk].forEach(function (c) {
          if (c.width !== W) c.width = W;
          if (c.height !== Hc) c.height = Hc;
        });
      }
      // phones and small windows take the 1100 px pieces, everything else the 2000 px ones
      if (phone === null) phone = W <= 1250;
      if (sticky) stickyTop = parseFloat(window.getComputedStyle(sticky).top) || 0;
    }
    // Fit the slab with room above it for the lifted layers and the tools' handles; as the
    // layers close up at the end the camera eases in on the finished floor.
    function camera(settle) {
      var room = FH * (0.36 * (1 - settle) + 0.07 * settle), worldH = FH + FH * 0.03 + room;
      k = Math.min(W / (FW * 1.05), Hc / worldH);
      ox = (W - FW * k) / 2;
      oy = (Hc - worldH * k) / 2 + room * k;
    }
    function X(x) { return ox + x * k; }
    function Y(y) { return oy + y * k; }
    function sfx(file) { return file + (phone ? "-m" : ""); }
    function img(file) { return file ? ready(sfx(file)) : null; }

    function drawFrame(im, z, alpha) {
      if (!im || alpha <= 0) return;
      ctx.globalAlpha = alpha >= 1 ? 1 : alpha;
      ctx.drawImage(im, X(0), Y(-z), FW * k, FH * k);
      ctx.globalAlpha = 1;
    }
    function floorPath(c, boxes, z) {
      c.beginPath();
      boxes.forEach(function (q) {
        var a = proj(Hm, q[0], q[1]), b = proj(Hm, q[2], q[1]), d = proj(Hm, q[2], q[3]), e = proj(Hm, q[0], q[3]);
        c.moveTo(X(a[0]), Y(a[1] - z));
        c.lineTo(X(b[0]), Y(b[1] - z));
        c.lineTo(X(d[0]), Y(d[1] - z));
        c.lineTo(X(e[0]), Y(e[1] - z));
        c.closePath();
      });
    }
    // A coat as far as the roller or grinder has gone: only the lanes covered so far show.
    function drawLanes(im, z, L, n, alpha) {
      if (!im) return;
      if (L.done) { drawFrame(im, z, alpha); return; }
      ctx.save();
      floorPath(ctx, laneBoxes(L, n), z);
      ctx.clip();
      drawFrame(im, z, alpha);
      ctx.restore();
    }
    // Soft round patches on the floor, in perspective: where filler or a handful has landed.
    function drawPatches(im, z, list) {
      if (!im) return;
      mctx.setTransform(1, 0, 0, 1, 0, 0);
      mctx.clearRect(0, 0, W, Hc);
      list.forEach(function (d) {
        if (d.r <= 0.002) return;
        var p = proj(Hm, d.s, d.t), j = jac(Hm, d.s, d.t);
        mctx.setTransform(j[0] * k, j[1] * k, j[2] * k, j[3] * k, X(p[0]), Y(p[1] - z));
        var g = mctx.createRadialGradient(0, 0, 0, 0, 0, d.r);
        g.addColorStop(0, "rgba(0,0,0,1)");
        g.addColorStop(0.68, "rgba(0,0,0,1)");
        g.addColorStop(1, "rgba(0,0,0,0)");
        mctx.fillStyle = g;
        mctx.beginPath();
        mctx.arc(0, 0, d.r, 0, Math.PI * 2);
        mctx.fill();
      });
      mctx.setTransform(1, 0, 0, 1, 0, 0);
      octx.setTransform(1, 0, 0, 1, 0, 0);
      octx.globalCompositeOperation = "source-over";
      octx.clearRect(0, 0, W, Hc);
      octx.drawImage(im, X(0), Y(-z), FW * k, FH * k);
      octx.globalCompositeOperation = "destination-in";
      octx.drawImage(msk, 0, 0);
      octx.globalCompositeOperation = "source-over";
      ctx.drawImage(off, 0, 0);
    }
    // A tool standing on the floor at (s, t), its contact point on the layer at height z.
    function drawTool(name, s, t, z, alpha) {
      var tool = TOOLS[name], im = tool ? ready(tool.file) : null;
      if (!im || alpha <= 0) return;
      var p = proj(Hm, s, t), sc = FH * TOOL_H[name] * depth(s, t) / tool.h;
      ctx.globalAlpha = alpha >= 1 ? 1 : alpha;
      ctx.drawImage(im, X(p[0] - tool.foot[0] * sc), Y(p[1] - z - tool.foot[1] * sc), tool.w * sc * k, tool.h * sc * k);
      ctx.globalAlpha = 1;
    }
    function drawBackdrop() {
      var im = img(P.backdrop);
      if (!im) return;
      var s = Math.max(W / im.naturalWidth, Hc / im.naturalHeight);
      var w = im.naturalWidth * s, h = im.naturalHeight * s;
      ctx.drawImage(im, (W - w) / 2, (Hc - h) * 0.4, w, h);
    }

    /* ---------- the broadcast: real chips cut from the finish picture ---------- */
    var finish = DEFAULT, finArt = null, chipSet = null;
    function prepChips(data) {
      var rnd = seeded(97), hands = [];
      [[0.16, 3], [0.39, 3], [0.62, 3], [0.85, 2]].forEach(function (row) {
        for (var c = 0; c < row[1]; c++) {
          hands.push({ s: clamp((c + 0.5) / row[1] + (rnd() - 0.5) * 0.12), t: clamp(row[0] + (rnd() - 0.5) * 0.08) });
        }
      });
      var span = LAND_END - 0.05 - FALL - 0.07;
      hands.forEach(function (h, i) { h.at = 0.02 + span * (i / (hands.length - 1)); });
      var list = data.chips.map(function (c) {
        var best = 0, bd = 9;
        hands.forEach(function (h, i) {
          var d = (h.s - c[6]) * (h.s - c[6]) + (h.t - c[7]) * (h.t - c[7]);
          if (d < bd) { bd = d; best = i; }
        });
        return {
          ax: c[0], ay: c[1], w: c[2], h: c[3], x: c[4], y: c[5], s: c[6], t: c[7],
          at: hands[best].at + rnd() * 0.07, spin: (rnd() - 0.5) * 7, drift: (rnd() - 0.5) * FW * 0.03,
          tum: 0.6 + rnd() * 1.2,
          // about half the chips land loose; the scraper rakes those off and presses the rest in
          lane: Math.min(SCRAPE_LANES - 1, Math.floor(c[7] * SCRAPE_LANES)),
          loose: rnd() < 0.5, off: 0.012 + rnd() * 0.04
        };
      });
      return { atlas: data.atlas, hands: hands, list: list };
    }
    // The scraper: one push stroke per lane, out to the near (front-left) edge, where the loose
    // chips it rakes up drop off; then it's pulled back for the next lane.
    function scrapeState(f) {
      var n = SCRAPE_LANES, q = clamp((f - SCRAPE[0]) / (SCRAPE[1] - SCRAPE[0]));
      var x = q * n, k2 = Math.min(n - 1, Math.floor(x)), g = x - k2;
      var u = clamp(g / PUSH), r = clamp((g - PUSH) / (1 - PUSH)), back = smooth(r);
      var last = k2 === n - 1, top = 1 - EDGE;
      return {
        q: q, k: k2, u: u,
        s: r > 0 ? top * back * (last ? 0.3 : 1) : top * (1 - u),
        t: (k2 + 0.5 + (last ? 0 : back)) / n,
        alpha: q >= 1 ? 0 : sstep(0, 0.04, q) * (last ? 1 - sstep(0, 0.8, r) : 1)
      };
    }
    // What the scraper has done to one chip: null while the blade hasn't reached it, GONE once it
    // is pressed into the finish or has dropped away, else where it has been pushed and how far it
    // has fallen off the edge.
    var GONE = { gone: true };
    function pushed(c, sc) {
      var n = SCRAPE_LANES, top = 1 - EDGE;
      if (sc.q <= 0 || c.lane > sc.k) return null;
      if (c.lane === sc.k && sc.u < 1 && top * (1 - sc.u) - c.off > c.s) return null;
      if (!c.loose || c.s > top - c.off) return GONE;   // pressed in, or behind where the stroke starts
      var over = (c.lane + (1 - c.off / top) * PUSH) / n;   // when it goes over the edge
      var mid = (c.lane + 0.5) / n;
      if (sc.q < over) {
        var s = top * (1 - sc.u) - c.off;
        return { s: s, t: c.t + (mid - c.t) * 0.35 * clamp((c.s - s) / 0.15), fall: 0 };
      }
      var fall = (sc.q - over) / CHIP_DROP;
      if (fall >= 1) return GONE;
      return { s: -0.01 - 0.03 * fall, t: c.t + (mid - c.t) * 0.35, fall: fall };
    }
    function drawChips(f, z) {
      var atlas = chipSet ? ready(chipSet.atlas) : null;
      if (!atlas) return;
      var fallH = FH * 0.42, sc = f > SCRAPE[0] ? scrapeState(f) : null;
      chipSet.list.forEach(function (c) {
        var p = clamp((f - c.at) / FALL);
        if (p <= 0) return;
        var cx = c.x + c.w / 2, cy = c.y + c.h / 2 - z, ang = 0, sy = 1, a = Math.min(1, p * 6);
        var m = sc ? pushed(c, sc) : null;
        if (m && m.gone) return;
        if (m) {
          // raked along the finish, then tipped over the edge and gone
          var at = proj(Hm, c.s, c.t), to = proj(Hm, m.s, m.t), d = m.fall;
          cx += to[0] - at[0];
          cy += to[1] - at[1] + fallH * 0.55 * d * d;
          ang = c.spin * 0.5 * d;
          sy = 1 + c.tum * d * Math.abs(Math.cos(c.spin * d));
          a = 1 - sstep(0.3, 0.95, d);
        } else if (!sc) {
          var up = 1 - p * p;  // height still to fall: slow at first, then fast
          ang = c.spin * up;
          sy = 1 + c.tum * up * Math.abs(Math.cos(c.spin * up * 1.7));
          cx += c.drift * up;
          cy -= fallH * up;
        }
        var co = Math.cos(ang), si = Math.sin(ang);
        ctx.globalAlpha = a;
        ctx.setTransform(k * co, k * si, -k * si * sy, k * co * sy, X(cx), Y(cy));
        ctx.drawImage(atlas, c.ax, c.ay, c.w, c.h, -c.w / 2, -c.h / 2, c.w, c.h);
      });
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
    }
    function broadcastPatches(f) {
      var hands = chipSet ? chipSet.hands : null, list = [];
      if (!hands) {  // quartz, or chips not loaded: the same handfuls without the chips in the air
        hands = [];
        var rnd = seeded(41);
        [[0.16, 3], [0.39, 3], [0.62, 3], [0.85, 2]].forEach(function (row, ri) {
          for (var c = 0; c < row[1]; c++) hands.push({ s: (c + 0.5) / row[1] + (rnd() - 0.5) * 0.12, t: row[0], at: 0.02 + ri * 0.15 + c * 0.04 });
        });
      }
      hands.forEach(function (h) {
        list.push({ s: h.s, t: h.t, r: 0.36 * easeOut((f - h.at - FALL * 0.55) / 0.24) });
      });
      return list;
    }

    /* ---------- steps ---------- */
    var map = steps.map(function (st, i) {
      return (st.getAttribute("data-layers") || String(i)).split(/\s+/).map(Number);
    });
    var owner = [];
    for (var li = 0; li < LAYERS; li++) {
      owner[li] = steps.length - 1;
      for (var s = 0; s < map.length; s++) if (map[s].indexOf(li) > -1) { owner[li] = s; break; }
    }

    var level = -1, lastSeg = -2;
    function finishTitle() {
      return FIN && FIN[finish.sys] ? FIN[finish.sys].layer : "Full Flake Broadcast";
    }
    function setCaption(seg) {
      if (seg >= LAYERS) {
        capTitle.textContent = "Finished Floor";
        capSub.textContent = finish.name + " " + (FIN && FIN[finish.sys] ? FIN[finish.sys].label : "");
      } else if (seg === 3) {
        capTitle.textContent = finishTitle() + " · " + finish.name;
        capSub.textContent = CAPTIONS[3][1];
      } else {
        capTitle.textContent = CAPTIONS[seg][0];
        capSub.textContent = CAPTIONS[seg][1];
      }
    }
    function setStep(seg) {
      var idx = owner[Math.min(seg, LAYERS - 1)];
      steps.forEach(function (st, i) {
        st.classList.toggle("is-active", i === idx);
        st.classList.toggle("is-done", i < idx || (seg >= LAYERS && i <= idx));
      });
      wrap.classList.toggle("is-complete", seg >= LAYERS);
    }

    /* ---------- one frame ---------- */
    function paint(t, settle) {
      var zBase = GAP * sstep(LIFT[2], 1, t[2]);
      var zFlake = zBase + 1 + (2 * GAP - zBase - 1) * sstep(LIFT[3], 1, t[3]);
      var zCoat = zFlake + 1 + (3 * GAP - zFlake - 1) * sstep(LIFT[4], 1, t[4]);
      zBase *= 1 - settle;
      zFlake = zFlake * (1 - settle) + 1 * settle;
      zCoat = zCoat * (1 - settle) + 2 * settle;
      camera(settle);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
      ctx.clearRect(0, 0, W, Hc);
      drawBackdrop();

      // 1. Grinding, pass by pass: the ground surface opens up behind the grinder.
      // 2. Crack repair: filler spreads out from the cracks until the whole slab is repaired.
      var g = t[0], gL = laneState(g, GRIND_LANES, 0.2);
      var bare = img(P.bare), ground = img(P.ground), rep = img(P.repaired);
      if (t[1] >= 1 && rep) {
        drawFrame(rep, 0, 1);
      } else {
        if (g < 1 || !ground) drawFrame(bare, 0, 1);
        if (g > 0 && ground) drawLanes(ground, 0, gL, GRIND_LANES, 1);
        if (t[1] > 0 && rep) {
          var rp = t[1], list = SEEDS.map(function (sd, i) {
            var at = 0.05 + 0.4 * (i / Math.max(1, SEEDS.length - 1));
            return { s: sd[0], t: sd[1], r: 0.62 * easeOut((rp - at) / 0.5) };
          });
          if (rp < 0.97) drawPatches(rep, 0, list);
          drawFrame(rep, 0, sstep(0.78, 0.97, rp));  // the last corners fill in, no pop
        }
      }

      // 3. Epoxy base, rolled lane by lane while it rests on the slab, then lifted to its height.
      var bq = t[2] / (LIFT[2] - 0.03), bL = laneState(bq, ROLL_LANES, 0.16);
      if (t[2] > 0) drawLanes(img(P.base), zBase, bL, ROLL_LANES, 1);

      // 4. Broadcast: handfuls of the chosen finish land on the wet base, then it's scraped.
      var f = t[3], sheet = finArt ? img(finArt.sheet) : null, top = finArt ? img(finArt.top) : null;
      if (f > 0 && sheet) {
        if (f < LAND_END + 0.02) drawPatches(sheet, zFlake, broadcastPatches(f));
        drawFrame(sheet, zFlake, sstep(LAND_END - 0.1, LAND_END + 0.02, f));  // full coverage, no pop
      }
      // the sealed finish takes over as the layers close up into one floor
      if (settle > 0 && top) drawFrame(top, zFlake, settle);
      if (f > 0 && f < SCRAPE[1]) drawChips(f, zFlake);

      // 5. Clear topcoat: rolled over the finish, then lifted so its gloss reads as its own layer.
      var cq = t[4] / (LIFT[4] - 0.03), cL = laneState(cq, ROLL_LANES, 0.16), gloss = img(P.gloss);
      if (t[4] > 0 && gloss && settle < 1) {
        ctx.globalCompositeOperation = "screen";
        drawLanes(gloss, zCoat, cL, ROLL_LANES, 1 - settle);
        ctx.globalCompositeOperation = "source-over";
      }

      // Tools on top, each standing on the layer it works.
      if (g > 0 && g < 1) drawTool("grinder", inset(gL.s), gL.t, 0, toolAlpha(g));
      if (t[2] > 0 && bq < 1) drawTool("roller", inset(bL.s), bL.t, 0, toolAlpha(bq));
      if (f > SCRAPE[0] && f < SCRAPE[1]) {
        var sc = scrapeState(f);
        drawTool("scraper", sc.s, sc.t, zFlake, sc.alpha);
      }
      if (t[4] > 0 && cq < 1) drawTool("roller", inset(cL.s), cL.t, zFlake, toolAlpha(cq));
    }

    function draw(lv, force) {
      if (!force && Math.abs(lv - level) < 0.0004) return;
      level = lv;
      var t = [], i;
      for (i = 0; i < LAYERS; i++) t[i] = clamp(lv - i);
      var settle = smooth(lv - LAYERS);
      if (ctx && Hm) paint(t, settle);

      // The layer being applied, or the one just finished during the hold that follows it.
      var seg = lv > LAYERS + 1e-6 ? LAYERS : Math.max(0, Math.ceil(lv - 1e-6) - 1);
      var active = seg >= LAYERS ? -1 : seg;
      for (i = 0; i < LAYERS; i++) meter.children[i].className = t[i] >= 0.98 ? "on" : i === active ? "now" : "";
      if (seg !== lastSeg) { lastSeg = seg; setCaption(seg); setStep(seg); }
    }
    function redraw() { if (level >= 0) draw(level, true); }

    /* ---------- pictures load once the section is close ---------- */
    function loadFinish() {
      chipSet = null;
      var m = /([^\/]+)\.\w+$/.exec(finish.img || "");
      var fa = ART && ART.finishes ? ART.finishes[finish.sys + "/" + (m ? m[1] : "")] || null : null;
      finArt = fa;
      if (!fa || !near || !ctx) return;
      pic(sfx(fa.sheet), redraw);
      pic(sfx(fa.top), redraw);
      if (fa.chips) {
        pic(fa.chips, redraw);
        getJSON(fa.chips, function (d) { if (finArt === fa) { chipSet = prepChips(d); redraw(); } });
      }
    }
    function loadAll() {
      if (!ctx) return;
      [P.backdrop, P.bare, P.ground, P.repaired, P.base, P.gloss].forEach(function (f) { pic(sfx(f), redraw); });
      Object.keys(TOOLS).forEach(function (n) { pic(TOOLS[n].file, redraw); });
      loadFinish();
    }
    function goNear() {
      if (strip) {
        Array.prototype.forEach.call(strip.row.querySelectorAll(".l3d-swatch[data-bg]"), function (b) {
          b.style.backgroundImage = b.getAttribute("data-bg");
          b.removeAttribute("data-bg");
        });
      }
      loadAll();
    }
    if (!near) {
      var sio = new IntersectionObserver(function (entries) {
        if (!entries.some(function (e) { return e.isIntersecting; })) return;
        near = true;
        sio.disconnect();
        goNear();
      }, { rootMargin: "1200px 0px" });
      sio.observe(wrap);
    }

    function apply(sel) {
      if (!sel || !sel.img) return;
      finish = sel;
      loadFinish();
      if (strip) {
        if (strip.sys !== sel.sys) strip.fill(sel.sys);
        Array.prototype.forEach.call(strip.row.children, function (b) {
          b.setAttribute("aria-pressed", String(b.dataset.name === sel.name));
        });
        // Keep the chosen swatch in view inside the row (a phone shows only four or five at once).
        var on = strip.row.querySelector('.l3d-swatch[aria-pressed="true"]');
        if (on) strip.row.scrollLeft = Math.max(0, on.offsetLeft - strip.row.offsetLeft - (strip.row.clientWidth - on.offsetWidth) / 2);
      }
      if (lastSeg >= 3) setCaption(lastSeg);
      redraw();
    }
    function choose(sel) {
      if (Store) Store.set(sel, "l3d"); else apply(sel);
    }
    document.addEventListener("kraken:finish", function (e) { apply(e.detail); });

    /* ---------- scroll ---------- */
    function levelFromScroll() {
      var r = wrap.getBoundingClientRect();
      var span = wrap.offsetHeight - sticky.offsetHeight;
      var p = span > 0 ? clamp((stickyTop - r.top) / span) : 0;
      var x = clamp((p - LEAD) / (1 - 2 * LEAD)) * CUM[SEGMENTS], seg = 0;
      while (seg < SEGMENTS - 1 && x >= CUM[seg + 1]) seg++;
      return Math.min(SEGMENTS, seg + clamp((x - CUM[seg]) / WEIGHT[seg] / ACTION));
    }
    // While the frame is held, phones move Inky's floating card out of the way (see layers3d.css).
    function holdState() {
      var r = wrap.getBoundingClientRect();
      var holding = r.top <= stickyTop + 2 && r.bottom >= stickyTop + sticky.offsetHeight - 2;
      document.documentElement.classList.toggle("l3d-holding", holding);
    }
    // The build glides to where the scroll says it should be, so a mouse wheel's jumps
    // still play as continuous motion.
    var target = 0, shown = -1, gliding = false, lastT = 0, ticking = false;
    function glide() {
      var t1 = now(), dt = Math.max(16, Math.min(64, t1 - lastT));
      lastT = t1;
      var next = shown < 0 ? target : shown + (target - shown) * (1 - Math.exp(-dt / 75));
      if (Math.abs(target - next) < 0.0015) next = target;
      shown = next;
      draw(next);
      if (next !== target) window.requestAnimationFrame(glide); else gliding = false;
    }
    function update() {
      ticking = false;
      if (!pinned) return;
      target = levelFromScroll();
      holdState();
      if (!gliding) { gliding = true; lastT = now() - 16; window.requestAnimationFrame(glide); }
    }

    steps.forEach(function (st, i) {
      st.addEventListener("click", function () {
        var tgt = Math.max.apply(null, map[i]) + 1;
        if (!pinned) { draw(tgt, true); return; }
        var r = wrap.getBoundingClientRect();
        var span = wrap.offsetHeight - sticky.offsetHeight;
        var x = CUM[tgt - 1] + (ACTION + 0.08) * WEIGHT[tgt - 1];
        var p = LEAD + (x / CUM[SEGMENTS]) * (1 - 2 * LEAD);
        window.scrollTo({ top: window.pageYOffset + r.top - stickyTop + p * span, behavior: "smooth" });
      });
    });

    measure();
    apply(Store ? Store.get() : DEFAULT);
    if (near) goNear();
    if (!pinned) {
      draw(LAYERS, true);            // every layer in place, still separated so each one reads
      wrap.classList.add("is-static");
      window.addEventListener("resize", function () { measure(); redraw(); });
      return;
    }
    wrap.classList.add("is-live");
    window.addEventListener("scroll", function () {
      if (!ticking) { ticking = true; window.requestAnimationFrame(update); }
    }, { passive: true });
    window.addEventListener("resize", function () {
      measure();
      target = shown = levelFromScroll();
      draw(shown, true);
      holdState();
    });
    target = shown = levelFromScroll();
    draw(shown, true);
    holdState();
  }

  Array.prototype.forEach.call(document.querySelectorAll("[data-layers3d]"), build);
})();
