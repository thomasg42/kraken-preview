/* Kraken 3D floor build: a real-texture exploded view of the coating system.
   With data-pin the section holds still while scrolling applies each layer the way
   the crew does it: grind the slab pass by pass, fill the cracks, roll the epoxy base
   lane by lane, broadcast the finish by the handful and scrape off the excess, roll the
   topcoat, then the layers settle into one finished floor. Each coat goes on resting on
   the layer below, then lifts to its own height, so the stack still reads as layers.
   The flake/quartz layer shows the finish picked in "Choose Your Finish": the chips take
   that photo's own colors, tumble as they fall and stay where they land. */
(function () {
  "use strict";

  var LAYERS = 5;          // concrete, repair, base, broadcast, topcoat
  var SEGMENTS = 6;        // one per layer plus the final settle
  var ACTION = 0.7;        // share of each segment spent applying; the rest holds still
  var LEAD = 0.03;         // short hold on raw concrete before grinding starts
  var NAMES = ["concrete", "repair", "base", "flake", "coat"];
  var CAPTIONS = [
    ["Diamond Grinding", "Opens the concrete's pores for a permanent bond"],
    ["Crack & Spall Repair", "Every crack chased, filled and sealed"],
    ["Epoxy Base Coat", "Pigmented epoxy rolled on: the structural backbone"],
    ["", "Broadcast until the floor can't hold any more"],
    ["Polyaspartic Topcoat", "Crystal-clear, UV-stable, with a mirror shine"]
  ];
  var FALLBACK_COLORS = [[43, 43, 43], [217, 214, 207], [143, 138, 131], [90, 86, 81], [241, 238, 232]];
  // From this share of a layer's action it lifts off the layer below to its own height.
  var LIFT = [1, 0.8, 0.86, 0.9, 0.86];
  var LAND_END = 0.78;     // broadcast: the last chip lands
  var SCRAPE = [0.8, 0.9]; // broadcast: the excess is scraped off, back to front
  var GRIND_RUN = 0.88, GRIND_TURN = 0.25, GRIND_LANES = 4;
  var ROLL_LANES = 3;

  var reduced = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  var FIN = window.KRAKEN_FINISHES || null;
  var Store = window.KrakenFinish || null;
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
  function norm3(x, y, z) { var l = Math.sqrt(x * x + y * y + z * z) || 1; return [x / l, y / l, z / l]; }
  function now() { return window.performance && window.performance.now ? window.performance.now() : Date.now(); }
  function context2d(cv) {
    try { return cv.getContext ? cv.getContext("2d") : null; } catch (e) { return null; }
  }
  function pct(v) { return (v * 100).toFixed(2) + "%"; }
  // First index whose value is greater than x (values ascending).
  function upper(arr, x) {
    var lo = 0, hi = arr.length;
    while (lo < hi) { var mid = (lo + hi) >> 1; if (arr[mid] <= x) lo = mid + 1; else hi = mid; }
    return lo;
  }

  // Studio light comes from the back-left; the camera looks in from the front-left.
  var LIGHT = norm3(-0.55, -0.55, 0.63);
  var HALF = (function () { var v = norm3(-0.6, 0.6, 0.53); return norm3(LIGHT[0] + v[0], LIGHT[1] + v[1], LIGHT[2] + v[2]); })();
  var FLAT = 0.42 + 0.58 * LIGHT[2];

  /* ---------- the finish's real chip colors (k-means over the swatch photo) ---------- */
  var paletteCache = {};
  function fallbackPalette() {
    return FALLBACK_COLORS.map(function (c) { return { rgb: c, w: 1 / FALLBACK_COLORS.length }; });
  }
  function lum(c) { return c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; }
  // How big the flakes are in the photo, as a share of its width: the distance at which a
  // pixel's color stops matching its neighbor's (correlation falls to one half).
  function flakeSize(md, N) {
    var NN = N * N, dev = new Float32Array(NN * 3), m = [0, 0, 0], v0 = 0, i, c;
    for (i = 0; i < NN; i++) for (c = 0; c < 3; c++) m[c] += md[i * 4 + c] / NN;
    for (i = 0; i < NN; i++) for (c = 0; c < 3; c++) { dev[i * 3 + c] = md[i * 4 + c] - m[c]; v0 += dev[i * 3 + c] * dev[i * 3 + c]; }
    v0 /= NN;
    if (!(v0 > 1)) return 0;
    var prev = 1;
    for (var lag = 1; lag < 40; lag++) {
      var sx = 0, sy = 0, x, y, a, b;
      for (y = 0; y < N; y++) for (x = 0; x + lag < N; x++) {
        a = (y * N + x) * 3; b = a + lag * 3;
        sx += dev[a] * dev[b] + dev[a + 1] * dev[b + 1] + dev[a + 2] * dev[b + 2];
      }
      for (y = 0; y + lag < N; y++) for (x = 0; x < N; x++) {
        a = (y * N + x) * 3; b = a + lag * N * 3;
        sy += dev[a] * dev[b] + dev[a + 1] * dev[b + 1] + dev[a + 2] * dev[b + 2];
      }
      var cc = (sx + sy) / (2 * N * (N - lag)) / v0;
      if (cc < 0.5) return (lag - 1 + (prev - 0.5) / (prev - cc)) / N;
      prev = cc;
    }
    return 40 / N;
  }
  function kmeans(img) {
    var w = Math.min(img.naturalWidth || img.width || 0, 420), h = Math.min(img.naturalHeight || img.height || 0, 420);
    if (!w || !h) return null;
    var cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    var cx = context2d(cv);
    if (!cx) return null;
    cx.drawImage(img, 0, 0, w, h);
    var d = cx.getImageData(0, 0, w, h).data, r = seeded(5), pts = [], i, k;
    for (i = 0; i < 2600; i++) {
      var p = Math.floor(r() * w * h) * 4;
      pts.push([d[p], d[p + 1], d[p + 2]]);
    }
    pts.sort(function (a, b) { return lum(a) - lum(b); });
    var K = 6, cs = [], counts = [];
    for (k = 0; k < K; k++) cs.push(pts[Math.floor(((k + 0.5) / K) * pts.length)].slice());
    for (var it = 0; it < 9; it++) {
      var sum = [];
      for (k = 0; k < K; k++) sum.push([0, 0, 0, 0]);
      for (i = 0; i < pts.length; i++) {
        var best = 0, bd = 1e12;
        for (k = 0; k < K; k++) {
          var dr = pts[i][0] - cs[k][0], dg = pts[i][1] - cs[k][1], db = pts[i][2] - cs[k][2];
          var dd = dr * dr + dg * dg + db * db;
          if (dd < bd) { bd = dd; best = k; }
        }
        var s = sum[best];
        s[0] += pts[i][0]; s[1] += pts[i][1]; s[2] += pts[i][2]; s[3]++;
      }
      for (k = 0; k < K; k++) {
        counts[k] = sum[k][3];
        if (sum[k][3]) cs[k] = [sum[k][0] / sum[k][3], sum[k][1] / sum[k][3], sum[k][2] / sum[k][3]];
      }
    }
    var out = [], total = 0;
    for (k = 0; k < K; k++) {
      if (counts[k] / pts.length < 0.03) continue;
      out.push({ rgb: cs[k].map(Math.round), w: counts[k] });
      total += counts[k];
    }
    out.forEach(function (c) { c.w /= total; });
    if (!out.length) return null;
    // Where each color sits in the photo, so the chips land in the pattern the photo shows
    // and the scraped floor turns into that photo without a visible change.
    try {
      var N = 96, mc = document.createElement("canvas"), mx;
      mc.width = mc.height = N;
      mx = context2d(mc);
      if (mx) {
        var nw = img.naturalWidth || img.width, nh = img.naturalHeight || img.height, side = Math.min(nw, nh);
        mx.imageSmoothingQuality = "high";
        mx.drawImage(img, (nw - side) / 2, (nh - side) / 2, side, side, 0, 0, N, N);
        var md = mx.getImageData(0, 0, N, N).data, map = new Uint8Array(N * N);
        for (i = 0; i < N * N; i++) {
          var near = 0, nd = 1e12;
          for (k = 0; k < out.length; k++) {
            var e0 = md[i * 4] - out[k].rgb[0], e1 = md[i * 4 + 1] - out[k].rgb[1], e2 = md[i * 4 + 2] - out[k].rgb[2];
            var ee = e0 * e0 + e1 * e1 + e2 * e2;
            if (ee < nd) { nd = ee; near = k; }
          }
          map[i] = near;
        }
        out.grid = map;
        out.gridN = N;
        out.flakeSize = flakeSize(md, N);
      }
    } catch (e) { /* palette alone is enough */ }
    return out;
  }
  function loadPalette(src, cb) {
    if (paletteCache[src]) { cb(paletteCache[src]); return; }
    var img = new Image();
    img.onload = function () {
      var pal = null;
      try { pal = kmeans(img); } catch (e) { pal = null; }
      paletteCache[src] = pal || fallbackPalette();
      cb(paletteCache[src]);
    };
    img.onerror = function () { cb(fallbackPalette()); };
    img.src = src;
  }

  /* ---------- chip shapes: irregular, angular vinyl flakes ---------- */
  var SHAPES = (function () {
    var r = seeded(97), out = [];
    for (var s = 0; s < 32; s++) {
      var k = 5 + Math.floor(r() * 3), ex = 0.72 + r() * 0.56, a0 = r() * 6.283, pts = [];
      for (var j = 0; j < k; j++) {
        var a = a0 + ((j + (r() - 0.5) * 0.7) / k) * 6.283, rad = 0.55 + r() * 0.45;
        pts.push(Math.cos(a) * rad * ex, Math.sin(a) * rad / ex);
      }
      out.push(pts);
    }
    return out;
  })();

  /* ---------- where every chip lands, when, and how it falls ----------
     Handfuls are thrown up and rain down across the floor in rows. Landing spots come
     from a jittered grid, so the floor fills evenly; each joins the nearest handful. */
  var fieldCache = {};
  function makeField(sys, small, scale) {
    var quartz = sys === "quartz";
    scale = quartz ? 1 : scale || 1;
    var key = sys + (small ? ":s" : ":l") + ":" + scale;
    if (fieldCache[key]) return fieldCache[key];
    var n = quartz ? (small ? 3000 : 5200) : Math.max(120, Math.round((small ? 1700 : 2600) / (scale * scale)));
    var r = seeded(quartz ? 29 : 13), W = 9, waves = [], w, i;
    for (w = 0; w < W; w++) {
      var row = Math.floor(w / 3), col = w % 3;
      if (row % 2) col = 2 - col;
      waves.push({ u: (col + 0.5) / 3 + (r() - 0.5) * 0.12, v: (row + 0.5) / 3 + (r() - 0.5) * 0.12, t: 0.04 + (w / (W - 1)) * 0.6, a: r() * 6.283 });
    }
    var g = Math.ceil(Math.sqrt(n)), cells = [];
    for (i = 0; i < g * g; i++) cells.push(i);
    for (i = cells.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1)), tmp = cells[i];
      cells[i] = cells[j]; cells[j] = tmp;
    }
    var chips = [], dmax = 0;
    for (i = 0; i < n; i++) {
      var u = ((cells[i] % g) + r()) / g, v = (Math.floor(cells[i] / g) + r()) / g, best = 0, bd = 1e9;
      for (w = 0; w < W; w++) {
        var du0 = u - waves[w].u, dv0 = v - waves[w].v, dd = Math.sqrt(du0 * du0 + dv0 * dv0) + r() * 0.22;
        if (dd < bd) { bd = dd; best = w; }
      }
      var wv = waves[best], dist = Math.sqrt((u - wv.u) * (u - wv.u) + (v - wv.v) * (v - wv.v));
      var ang = wv.a + (r() - 0.5) * 1.3, mag = (quartz ? 0.03 : 0.06) + r() * (quartz ? 0.06 : 0.13);
      var c = {
        u: u, v: v,
        tl: Math.max(0.02, Math.min(LAND_END, wv.t + dist * 0.12 + (r() - 0.5) * 0.09)),
        D: quartz ? 0.05 + r() * 0.035 : 0.085 + r() * 0.08,
        h0: 0.85 + r() * 0.75,
        du: Math.cos(ang) * mag, dv: Math.sin(ang) * mag, sdx: -Math.sin(ang), sdy: Math.cos(ang),
        sx: (r() < 0.5 ? -1 : 1) * (2 + r() * 8), sy: (r() < 0.5 ? -1 : 1) * (2 + r() * 8), sz: (r() - 0.5) * 7,
        amp: (0.004 + r() * 0.014) * Math.sqrt(scale), fq: 1 + r() * 2.2, ph: r() * 6.283,
        rot: r() * 6.283,
        rad: quartz ? 0.0028 + r() * 0.0028 : (0.0095 + Math.pow(r(), 1.6) * 0.0125) * scale,
        shape: Math.floor(r() * SHAPES.length),
        cw: r(), lv: Math.floor(r() * 3), k: 0
      };
      c.cs = Math.cos(c.rot); c.sn = Math.sin(c.rot);
      if (c.D > dmax) dmax = c.D;
      chips.push(c);
    }
    chips.sort(function (a, b) { return a.tl - b.tl; });
    var f = { quartz: quartz, scale: scale, chips: chips, tls: chips.map(function (c) { return c.tl; }), dmax: dmax, css: [], rgb: [] };
    fieldCache[key] = f;
    return f;
  }
  // Give every chip one of the finish's colors, in the proportions the photo shows.
  function paintField(f, pal) {
    var cum = [], acc = 0, LV = [0.93, 1, 1.07];
    pal.forEach(function (p) { acc += p.w; cum.push(acc); });
    f.css = []; f.rgb = [];
    pal.forEach(function (p) {
      LV.forEach(function (m) {
        var c = [Math.min(255, Math.round(p.rgb[0] * m)), Math.min(255, Math.round(p.rgb[1] * m)), Math.min(255, Math.round(p.rgb[2] * m))];
        f.rgb.push(c);
        f.css.push("rgb(" + c[0] + "," + c[1] + "," + c[2] + ")");
      });
    });
    f.chips.forEach(function (c) {
      var k = 0;
      if (pal.grid) {
        var N = pal.gridN;
        k = pal.grid[Math.min(N - 1, Math.floor(c.v * N)) * N + Math.min(N - 1, Math.floor(c.u * N))];
      } else {
        while (k < cum.length - 1 && c.cw * acc > cum[k]) k++;
      }
      c.k = k * 3 + c.lv;
    });
    f.pal = pal;
  }
  function addChip(ctx, c, S, ox, oy, quartz) {
    var x0 = c.u * S + ox, y0 = c.v * S + oy, R = c.rad * S;
    if (quartz) { ctx.rect(x0 - R, y0 - R * 0.8, 2 * R, 1.6 * R); return; }
    var sh = SHAPES[c.shape], cs = c.cs, sn = c.sn;
    ctx.moveTo(x0 + (sh[0] * cs - sh[1] * sn) * R, y0 + (sh[0] * sn + sh[1] * cs) * R);
    for (var j = 2; j < sh.length; j += 2) ctx.lineTo(x0 + (sh[j] * cs - sh[j + 1] * sn) * R, y0 + (sh[j] * sn + sh[j + 1] * cs) * R);
    ctx.closePath();
  }

  /* ---------- the 3D math the browser uses for this scene, to draw chips in the air ---------- */
  function projector(size, vw, vh, A, B, SC, zs) {
    var a = (A * Math.PI) / 180, b = (B * Math.PI) / 180;
    var ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
    var half = size / 2, ox = (vw - size) / 2, oy = (vh - size) / 2, ty = 0.09 * size;
    var d = 1300, pox = vw * 0.5, poy = vh * 0.12;
    return function (x, y, z, out) {
      var px = (x - half) * SC, py = (y - half) * SC, pz = z + zs;
      var x1 = px * cb - py * sb, y1 = px * sb + py * cb;
      var y2 = y1 * ca - pz * sa, z2 = y1 * sa + pz * ca;
      var X = x1 + half + ox, Y = y2 + ty + half + oy, k = d / (d - z2);
      out[0] = pox + (X - pox) * k;
      out[1] = poy + (Y - poy) * k;
      out[2] = z2;
      out[3] = k;
    };
  }

  /* ---------- where the grinder and rollers are ---------- */
  function grindPos(g) {
    var total = GRIND_LANES * GRIND_RUN + (GRIND_LANES - 1) * GRIND_TURN, s = clamp(g) * total;
    for (var k = 0; k < GRIND_LANES; k++) {
      if (s <= GRIND_RUN || k === GRIND_LANES - 1) {
        var q = Math.min(1, s / GRIND_RUN);
        return { k: k, x: k % 2 ? 0.94 - q * 0.88 : 0.06 + q * 0.88, y: (k + 0.5) / GRIND_LANES, turning: false };
      }
      s -= GRIND_RUN;
      if (s <= GRIND_TURN) return { k: k, x: k % 2 ? 0.06 : 0.94, y: (k + 0.5 + s / GRIND_TURN) / GRIND_LANES, turning: true };
      s -= GRIND_TURN;
    }
    return { k: GRIND_LANES - 1, x: 0.06, y: 1, turning: false };
  }
  // The ground surface: finished passes plus the current pass up to the grinder head,
  // whose round footprint hides the straight leading edge.
  function grindClip(gp, g) {
    if (g <= 0.002) return "polygon(0% 0%, 0% 0%, 0% 0%)";
    var Y0 = pct(gp.k / GRIND_LANES), Y1 = pct((gp.k + 1) / GRIND_LANES), X = pct(gp.x);
    if (gp.turning) return "polygon(0% 0%, 100% 0%, 100% " + Y1 + ", 0% " + Y1 + ")";
    if (gp.k % 2 === 0) return "polygon(0% 0%, 100% 0%, 100% " + Y0 + ", " + X + " " + Y0 + ", " + X + " " + Y1 + ", 0% " + Y1 + ")";
    return "polygon(0% 0%, 100% 0%, 100% " + Y1 + ", " + X + " " + Y1 + ", " + X + " " + Y0 + ", 0% " + Y0 + ")";
  }
  function lanePos(t, end) {
    var s = clamp(t / end) * ROLL_LANES, k = Math.min(ROLL_LANES - 1, Math.floor(s)), q = t >= end ? 1 : s - k;
    var rev = k % 2 === 1;
    return { k: k, q: q, y: rev ? 1.04 - q * 1.08 : -0.04 + q * 1.08, rev: rev, done: t >= end };
  }
  // The rolled area: finished lanes plus the current lane up to the roller.
  function laneClip(L) {
    var X0 = pct(L.k / ROLL_LANES), X1 = pct((L.k + 1) / ROLL_LANES), Y = pct(clamp(L.y));
    if (!L.rev) return "polygon(0% 0%, " + X1 + " 0%, " + X1 + " " + Y + ", " + X0 + " " + Y + ", " + X0 + " 100%, 0% 100%)";
    return "polygon(0% 0%, " + X0 + " 0%, " + X0 + " " + Y + ", " + X1 + " " + Y + ", " + X1 + " 100%, 0% 100%)";
  }
  // Repair: filler is worked in along the cracks of the repair photo, spreading from each one.
  var SEEDS = [[12, 15, 0], [48, 12, 0.05], [84, 24, 0.1], [30, 50, 0.14], [58, 58, 0.2], [42, 88, 0.26], [80, 80, 0.3]];
  var MASK = (function () {
    var s = document.createElement("div").style;
    return "maskImage" in s ? "maskImage" : "webkitMaskImage" in s ? "webkitMaskImage" : null;
  })();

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
    var scene = el("div", "l3d-scene", view);
    el("div", "l3d-shadow", scene);
    var slabs = NAMES.map(function (n) {
      var s = el("div", "l3d-slab l3d-" + n, scene);
      return { el: s, top: el("div", "l3d-top", s), front: el("div", "l3d-front", s), left: el("div", "l3d-left", s) };
    });
    var clean = el("div", "l3d-clean", slabs[0].top);     // ground surface the grinder reveals
    var dust = el("div", "l3d-dust", slabs[0].top);
    var grinder = el("div", "l3d-grinder", slabs[0].top);
    var wets = [];
    wets[2] = el("div", "l3d-wet", slabs[2].top);
    wets[4] = el("div", "l3d-wet", slabs[4].top);
    var photo = el("div", "l3d-photo", slabs[3].top);     // the finish photo: the floor once scraped
    el("div", "l3d-shine", slabs[4].top);
    var roller = el("div", "l3d-roller", scene);
    el("i", "l3d-arm", roller);
    var scraper = el("div", "l3d-scraper", scene);
    el("i", "l3d-arm", scraper);

    // Chips that have landed are painted into the broadcast layer; chips in the air are
    // drawn over the scene with the same perspective the browser uses.
    var chipsCv = el("canvas", "l3d-chips", slabs[3].top), fctx = pinned ? context2d(chipsCv) : null;
    var air = fctx ? el("canvas", "l3d-air", view) : null, actx = air ? context2d(air) : null;
    if (!fctx || !actx) { if (chipsCv.parentNode) chipsCv.parentNode.removeChild(chipsCv); fctx = null; actx = null; }
    var small = (window.innerWidth || 1024) < 700;
    var fld = null, floorDrawn = 0, floorDirty = true, airDrawn = false, pal = fallbackPalette(), palSrc = "";

    var meta = el("div", "l3d-meta", studio);
    var meter = el("div", "l3d-meter", meta);
    meter.setAttribute("aria-hidden", "true");
    for (var m = 0; m < LAYERS; m++) el("i", "", meter);
    var caption = el("p", "l3d-caption", meta);
    caption.setAttribute("aria-hidden", "true");
    var capTitle = el("strong", "", caption), capSub = el("span", "", caption);

    /* ---------- finish strip: the same 25 swatches as Choose Your Finish ---------- */
    var strip = null;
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
      // Swatch photos load once the section is close, not with the rest of the page.
      var near = !("IntersectionObserver" in window);
      if (!near) {
        var sio = new IntersectionObserver(function (entries) {
          if (!entries.some(function (e) { return e.isIntersecting; })) return;
          near = true;
          sio.disconnect();
          Array.prototype.forEach.call(strip.row.querySelectorAll(".l3d-swatch[data-bg]"), function (b) {
            b.style.backgroundImage = b.getAttribute("data-bg");
            b.removeAttribute("data-bg");
          });
        }, { rootMargin: "800px 0px" });
        sio.observe(wrap);
      }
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

    /* ---------- layout ---------- */
    var size = 300, G = 32, H = 170, coatT = 4, stickyTop = 0, vw = 320, vh = 260, dpr = 1;
    function measure() {
      vw = view.clientWidth || 320;
      vh = view.clientHeight || 260;
      size = Math.max(110, Math.min(vw * 0.6, vh * 0.7));
      G = size * 0.11;
      H = size * 0.62;
      coatT = Math.max(3, size * 0.014);
      scene.style.width = scene.style.height = size.toFixed(1) + "px";
      scene.style.setProperty("--slab-t", (size * 0.085).toFixed(1) + "px");
      scene.style.setProperty("--coat-t", coatT.toFixed(1) + "px");
      scene.style.setProperty("--size", size.toFixed(1) + "px");
      if (sticky) stickyTop = parseFloat(window.getComputedStyle(sticky).top) || 0;
      if (fctx) {
        dpr = Math.min(2, window.devicePixelRatio || 1);
        var S = Math.min(900, Math.round(size * dpr));
        if (chipsCv.width !== S) { chipsCv.width = chipsCv.height = S; floorDirty = true; }
        air.width = Math.round(vw * dpr);
        air.height = Math.round(vh * dpr);
        airDrawn = true;
      }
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

    var finish = DEFAULT, level = -1, lastSeg = -2, shineOn = false;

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

    // A rolled coat: lane by lane, with a wet sheen trailing the roller. Its edges show once it lifts.
    function roll(i, tt) {
      var sl = slabs[i], end = LIFT[i] - 0.04, L = lanePos(tt, end), w = wets[i];
      sl.el.style.visibility = tt > 0 ? "visible" : "hidden";
      sl.top.style.clipPath = L.done ? "none" : laneClip(L);
      var faces = sstep(LIFT[i], LIFT[i] + 0.07, tt).toFixed(3);
      sl.front.style.opacity = faces;
      sl.left.style.opacity = faces;
      w.style.left = pct(L.k / ROLL_LANES);
      w.style.top = pct(L.rev ? L.y : L.y - 0.42);
      w.classList.toggle("is-rev", L.rev);
      w.style.opacity = (L.done ? 1 - sstep(end, end + 0.06, tt) : sstep(0, 0.08, L.q) * (1 - 0.5 * sstep(0.88, 1, L.q))).toFixed(3);
      return L;
    }

    /* ---------- the broadcast ---------- */
    // Chips cut to the flake size the finish photo shows (Gravel's fine chips are the 1x design);
    // the photo measure understates big flakes, hence the power.
    function chipScale() {
      if (finish.sys === "quartz" || !pal || !pal.flakeSize) return 1;
      var s = Math.pow(pal.flakeSize / 0.0122, 1.3);
      return Math.round(Math.max(0.8, Math.min(6, s)) * 4) / 4;
    }
    function useField() {
      var f = makeField(finish.sys === "quartz" ? "quartz" : "flake", small, chipScale());
      if (f !== fld || f.pal !== pal) {
        if (f.pal !== pal) paintField(f, pal);
        fld = f;
        floorDirty = true;
        chipsCv.setAttribute("data-chip-scale", String(f.scale));
      }
      return fld;
    }
    function drawFloor(count) {
      var S = chipsCv.width;
      if (floorDirty || count < floorDrawn) { fctx.clearRect(0, 0, S, S); floorDrawn = 0; floorDirty = false; chipsCv.setAttribute("data-landed", "0"); }
      if (count <= floorDrawn) return;
      var chips = fld.chips, q = fld.quartz;
      for (var a = floorDrawn; a < count; a += 240) {
        var b = Math.min(count, a + 240), i, groups = {}, k;
        // Each chip sits on the wet coat and throws a hairline shadow away from the light.
        fctx.fillStyle = "rgba(0,0,0,0.3)";
        fctx.beginPath();
        for (i = a; i < b; i++) addChip(fctx, chips[i], S, S * 0.0016, S * 0.0022, q);
        fctx.fill();
        // Loose chips sit proud of the coat until they're scraped: their light-side edges catch the light.
        if (!q) {
          fctx.fillStyle = "rgba(255,255,255,0.2)";
          fctx.beginPath();
          for (i = a; i < b; i++) addChip(fctx, chips[i], S, -S * 0.0011, -S * 0.0011, q);
          fctx.fill();
        }
        for (i = a; i < b; i++) (groups[chips[i].k] || (groups[chips[i].k] = [])).push(chips[i]);
        for (k in groups) {
          fctx.fillStyle = fld.css[k];
          fctx.beginPath();
          for (i = 0; i < groups[k].length; i++) addChip(fctx, groups[k][i], S, 0, 0, q);
          fctx.fill();
        }
      }
      floorDrawn = count;
      chipsCv.setAttribute("data-landed", String(count));
    }
    function clearAir() {
      if (!airDrawn) return;
      actx.setTransform(1, 0, 0, 1, 0, 0);
      actx.clearRect(0, 0, air.width, air.height);
      airDrawn = false;
    }
    // Chips in the air: they rain down by the handful, tumbling, flashing as they turn
    // through the light, with a shadow that sharpens as they near the floor.
    function drawAir(f, P) {
      clearAir();
      if (!(f > 0 && f < LAND_END + 0.0001)) return;
      var chips = fld.chips, i0 = upper(fld.tls, f), i1 = upper(fld.tls, f + fld.dmax);
      var list = [], pt = [0, 0, 0, 0], quartz = fld.quartz, i, j;
      for (i = i0; i < i1; i++) {
        var c = chips[i], start = c.tl - c.D;
        if (f <= start) continue;
        var tau = (f - start) / c.D, fall = 1 - tau;
        var h = c.h0 * H * Math.pow(fall, 1.12);
        var sway = Math.sin(c.ph + tau * c.fq * 6.283) * c.amp * Math.pow(fall, 0.6);
        var u = c.u + c.du * fall * fall + sway * c.sdx, v = c.v + c.dv * fall * fall + sway * c.sdy;
        var rgb = fld.rgb[c.k], near = 1 - Math.min(1, h / (0.5 * H));
        // Match the studio light on the floor as the chip comes down to it.
        var gs = (u + v) / 2, wmix = gs < 0.45 ? 0.16 * (1 - gs / 0.45) * near : 0, bmix = gs >= 0.45 ? 0.24 * ((gs - 0.45) / 0.55) * near : 0;
        var item = { c: c, h: h, u: u, v: v, wmix: wmix, bmix: bmix, rgb: rgb };
        if (quartz) {
          P(u * size, v * size, h, pt);
          item.x = pt[0]; item.y = pt[1]; item.z = pt[2];
          item.s = Math.max(0.9, 2 * c.rad * size * pt[3]);
          item.b = 1 + 0.6 * Math.pow(Math.max(0, Math.sin(c.ph + tau * c.fq * 24)), 10);
          item.spec = 0;
        } else {
          var fl = Math.pow(fall, 1.4), rx = c.sx * fl, ry = c.sy * fl, rz = c.rot + c.sz * fall;
          var cxr = Math.cos(rx), sxr = Math.sin(rx), cyr = Math.cos(ry), syr = Math.sin(ry), czr = Math.cos(rz), szr = Math.sin(rz);
          var R = c.rad * size, sh = SHAPES[c.shape], poly = [], depth = 0, minY = 1e9;
          for (j = 0; j < sh.length; j += 2) {
            var px = sh[j] * R, py = sh[j + 1] * R;
            var x1 = px * czr - py * szr, y1 = px * szr + py * czr;
            var y2 = y1 * cxr, z2 = y1 * sxr;
            var x3 = x1 * cyr + z2 * syr, z3 = -x1 * syr + z2 * cyr;
            P(u * size + x3, v * size + y2, h + z3, pt);
            poly.push(pt[0], pt[1]);
            depth += pt[2];
            if (pt[1] < minY) minY = pt[1];
          }
          var nx = cxr * syr, ny = -sxr, nz = cxr * cyr;
          item.poly = poly;
          item.z = depth / (sh.length / 2);
          item.y = minY;
          item.b = (0.42 + 0.58 * Math.abs(nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2])) / FLAT;
          item.spec = Math.pow(Math.abs(nx * HALF[0] + ny * HALF[1] + nz * HALF[2]), 28) * 0.85;
        }
        list.push(item);
      }
      if (!list.length) return;
      airDrawn = true;
      actx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // Shadows first: under shop lights a chip only shows a shadow in its last moment before it
      // lands, soft and just beside it, and only on the floor itself.
      var buckets = [[], [], [], []];
      for (i = 0; i < list.length; i++) {
        var it = list[i], k = 1 - Math.min(1, it.h / (0.4 * H)), a = 0.13 * k * k;
        if (a < 0.02) continue;
        buckets[Math.min(3, Math.floor(a / 0.033))].push(it);
      }
      if (buckets[0].length || buckets[1].length || buckets[2].length || buckets[3].length) {
        actx.save();
        actx.beginPath();
        P(0, 0, 0, pt); actx.moveTo(pt[0], pt[1]);
        P(size, 0, 0, pt); actx.lineTo(pt[0], pt[1]);
        P(size, size, 0, pt); actx.lineTo(pt[0], pt[1]);
        P(0, size, 0, pt); actx.lineTo(pt[0], pt[1]);
        actx.closePath();
        actx.clip();
        for (var bk = 0; bk < 4; bk++) {
          if (!buckets[bk].length) continue;
          actx.fillStyle = "rgba(0,0,0," + (0.025 + bk * 0.033).toFixed(3) + ")";
          actx.beginPath();
          for (i = 0; i < buckets[bk].length; i++) {
            var sb = buckets[bk][i], hh = sb.h;
            P(sb.u * size + hh * 0.22, sb.v * size + hh * 0.22, 0, pt);
            var rr = Math.max(0.8, sb.c.rad * size * pt[3] * (quartz ? 1 : 1.05) * (1 + (hh / H) * 0.8));
            actx.moveTo(pt[0] + rr, pt[1]);
            if (actx.ellipse) actx.ellipse(pt[0], pt[1], rr, rr * 0.55, 0, 0, 6.2832);
            else actx.arc(pt[0], pt[1], rr, 0, 6.2832);
          }
          actx.fill();
        }
        actx.restore();
      }
      list.sort(function (p, q) { return p.z - q.z; });
      for (i = 0; i < list.length; i++) {
        var o = list[i], alpha = clamp(o.y / 26);
        if (alpha <= 0.01) continue;
        // Turned toward the light it brightens, edge-on it darkens, at the right angle it glints;
        // near the floor it picks up the same studio gradient the floor has.
        var lit = [], ch;
        for (ch = 0; ch < 3; ch++) {
          var cc = Math.min(255, o.rgb[ch] * o.b);
          cc += (255 - cc) * o.spec;
          cc += (255 - cc) * o.wmix;
          lit.push(Math.round(cc * (1 - o.bmix)));
        }
        actx.fillStyle = "rgba(" + lit[0] + "," + lit[1] + "," + lit[2] + "," + alpha.toFixed(2) + ")";
        if (quartz) { actx.fillRect(o.x - o.s / 2, o.y - o.s / 2, o.s, o.s * 0.85); continue; }
        var pp = o.poly;
        actx.beginPath();
        actx.moveTo(pp[0], pp[1]);
        for (j = 2; j < pp.length; j += 2) actx.lineTo(pp[j], pp[j + 1]);
        actx.closePath();
        actx.fill();
      }
    }
    function broadcast(f, zf, A, B, SC) {
      var sl = slabs[3];
      sl.el.style.visibility = f > 0 ? "visible" : "hidden";
      var faceO = sstep(LIFT[3], LIFT[3] + 0.07, f).toFixed(3);
      sl.front.style.opacity = faceO;
      sl.left.style.opacity = faceO;
      if (!fctx) { photo.style.opacity = sstep(0.3, 0.95, f).toFixed(3); return; }
      var F = useField();
      photo.style.opacity = (F.quartz ? sstep(0.3, 0.78, f) : sstep(0.5, 0.8, f)).toFixed(3);
      drawFloor(f > 0 ? upper(F.tls, f) : 0);
      var sq = clamp((f - SCRAPE[0]) / (SCRAPE[1] - SCRAPE[0])), sy = -0.04 + sq * 1.08;
      chipsCv.style.visibility = f < SCRAPE[1] ? "visible" : "hidden";
      chipsCv.style.clipPath = sq > 0 ? "inset(" + pct(clamp(sy)) + " 0 0 0)" : "none";
      if (sq > 0 && sq < 1) {
        scraper.style.opacity = "1";
        scraper.style.top = pct(sy);
        scraper.style.transform = "translate(-50%, -50%) translateZ(" + (zf + coatT + 2).toFixed(1) + "px)";
      } else {
        scraper.style.opacity = "0";
      }
      if (f > 0 && f < LAND_END + 0.0001) drawAir(f, projector(size, vw, vh, A, B, SC, zf));
      else clearAir();
    }

    function draw(lv, force) {
      if (!force && Math.abs(lv - level) < 0.0004) return;
      level = lv;
      var t = [], i;
      for (i = 0; i < LAYERS; i++) t[i] = clamp(lv - i);
      var settle = smooth(lv - LAYERS);

      // Each coat rests on the layer below while it goes on, then lifts to its own height;
      // at the end the layers close up into one floor.
      var settled = [0, 0.5, 0.5 + coatT, 0.5 + 2 * coatT, 0.5 + 3 * coatT], zb = [0], z = [];
      for (i = 1; i < LAYERS; i++) {
        var rest = zb[i - 1] + 1;           // wet coat on the surface; it shows its edges once it lifts
        zb[i] = rest + (i * G - rest) * sstep(LIFT[i], 1, t[i]);
      }
      for (i = 0; i < LAYERS; i++) {
        z[i] = zb[i] * (1 - settle) + settled[i] * settle;
        slabs[i].el.style.transform = "translateZ(" + z[i].toFixed(2) + "px)";
      }

      // 1. Grinding: pass by pass; the clean surface opens up behind the head.
      var g = t[0], gp = grindPos(g), grinding = g > 0.002 && g < 0.998;
      clean.style.clipPath = g >= 1 ? "none" : grindClip(gp, g);
      grinder.style.opacity = grinding ? "1" : "0";
      grinder.style.left = dust.style.left = pct(gp.x);
      grinder.style.top = dust.style.top = pct(gp.y);
      dust.style.opacity = grinding ? "0.9" : "0";

      // 2. Crack repair: filler spreads from the cracks, then the repaired surface lifts off.
      var rp = t[1];
      slabs[1].el.style.visibility = rp > 0 ? "visible" : "hidden";
      if (MASK) {
        var fill = clamp(rp / 0.74), layers = [];
        if (fill < 1) {
          for (var sd = 0; sd < SEEDS.length; sd++) {
            var rad = easeOut((fill - SEEDS[sd][2]) / 0.62) * size * 0.95;
            if (rad > 0.5) layers.push("radial-gradient(circle " + rad.toFixed(1) + "px at " + SEEDS[sd][0] + "% " + SEEDS[sd][1] + "%, #000 62%, transparent)");
          }
          slabs[1].top.style[MASK] = layers.length ? layers.join(", ") : "linear-gradient(transparent, transparent)";
        } else {
          slabs[1].top.style[MASK] = "none";
        }
        slabs[1].el.style.opacity = "1";
      } else {
        slabs[1].el.style.opacity = easeOut(rp / 0.74).toFixed(3);
      }

      // 3. Epoxy base and 5. polyaspartic topcoat, rolled lane by lane.
      var lanes = [];
      lanes[2] = roll(2, t[2]);
      lanes[4] = roll(4, t[4]);
      var on = t[4] >= 1;
      if (on !== shineOn) { shineOn = on; slabs[4].top.classList.toggle("is-shine", on); }
      var rl = t[2] > 0 && !lanes[2].done ? 2 : t[4] > 0 && !lanes[4].done ? 4 : -1;
      if (rl < 0) {
        roller.style.opacity = "0";
      } else {
        var L = lanes[rl], lx = L.k + 0.5, over = 0.04 / 1.08, ro = 1;
        // Off the edge at the end of a lane it swings over into the next one instead of jumping,
        // and it eases onto the floor at the first lane and off it after the last.
        if (L.k < ROLL_LANES - 1 && L.q > 1 - over) lx += 0.5 * (L.q - (1 - over)) / over;
        if (L.k > 0 && L.q < over) lx -= 0.5 * (1 - L.q / over);
        if (L.k === 0) ro = sstep(0, over, L.q);
        if (L.k === ROLL_LANES - 1) ro = 1 - sstep(1 - over, 1, L.q);
        roller.style.opacity = ro >= 1 ? "1" : ro.toFixed(3);
        roller.style.left = pct(lx / ROLL_LANES);
        roller.style.top = pct(L.y);
        roller.style.transform = "translate(-50%, -50%) translateZ(" + (z[rl] + coatT + 4).toFixed(1) + "px)";
        roller.style.backgroundPosition = "0 0, 0 " + (L.y * size * 1.2).toFixed(1) + "px, 0 0";
        roller.classList.toggle("is-clear", rl === 4);
        roller.classList.toggle("is-rev", L.rev);
      }

      // The layer being applied, or the one just finished during the hold that follows it.
      var seg = lv > LAYERS + 1e-6 ? LAYERS : Math.max(0, Math.ceil(lv - 1e-6) - 1);
      var active = seg >= LAYERS ? -1 : seg;
      for (i = 0; i < LAYERS; i++) {
        slabs[i].el.classList.toggle("is-active", i === active && (t[i] > 0 || i === 0));
        meter.children[i].className = t[i] >= 0.98 ? "on" : i === active ? "now" : "";
      }

      var p = clamp(lv / SEGMENTS), A = +(60 - p * 8).toFixed(2), B = +(-44 + p * 14).toFixed(2), SC = +(1 + settle * 0.07).toFixed(3);
      scene.style.transform = "translateY(9%) rotateX(" + A + "deg) rotateZ(" + B + "deg) scale(" + SC + ")";

      // 4. Broadcast: handfuls rain onto the wet base until it can't hold any more, then the excess is scraped off.
      broadcast(t[3], z[3], A, B, SC);

      if (seg !== lastSeg) { lastSeg = seg; setCaption(seg); setStep(seg); }
    }

    function apply(sel) {
      if (!sel || !sel.img) return;
      finish = sel;
      scene.style.setProperty("--finish-img", "url('" + absUrl(sel.img) + "')");
      if (fctx) {
        var src = absUrl(sel.img);
        palSrc = src;
        loadPalette(src, function (p) {
          if (palSrc !== src) return;
          pal = p;
          if (level >= 0) draw(level, true);
        });
      }
      if (strip) {
        if (strip.sys !== sel.sys) strip.fill(sel.sys);
        Array.prototype.forEach.call(strip.row.children, function (b) {
          b.setAttribute("aria-pressed", String(b.dataset.name === sel.name));
        });
      }
      if (lastSeg >= 3) setCaption(lastSeg);
      if (level >= 0) draw(level, true);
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
      var q = clamp((p - LEAD) / (1 - 2 * LEAD)) * SEGMENTS;
      var seg = Math.min(SEGMENTS - 1, Math.floor(q));
      return Math.min(SEGMENTS, seg + clamp((q - seg) / ACTION));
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
        var q = tgt - 1 + ACTION + 0.08;
        var p = LEAD + (q / SEGMENTS) * (1 - 2 * LEAD);
        window.scrollTo({ top: window.pageYOffset + r.top - stickyTop + p * span, behavior: "smooth" });
      });
    });

    measure();
    apply(Store ? Store.get() : DEFAULT);
    if (!pinned) {
      draw(LAYERS, true);            // every layer in place, still separated so each one reads
      wrap.classList.add("is-static");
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
