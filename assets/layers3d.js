/* Kraken 3D floor build: a real-texture exploded view of the coating system.
   With data-pin the section holds still while scrolling applies each layer the way
   the crew does it: grind the slab, fill the cracks, roll the epoxy base, broadcast
   the finish, roll the topcoat, then the layers settle into one finished floor.
   The flake/quartz layer shows the finish picked in "Choose Your Finish". */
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
  var FALLBACK_COLORS = ["#2b2b2b", "#d9d6cf", "#8f8a83", "#5a5651", "#f1eee8"];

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

  /* Chip colors come from the real swatch photo, so the falling flakes match the finish. */
  var colorCache = {};
  function sampleColors(src, cb) {
    if (colorCache[src]) { cb(colorCache[src]); return; }
    var img = new Image();
    img.onload = function () {
      try {
        var n = 96, cv = document.createElement("canvas");
        cv.width = cv.height = n;
        var cx = cv.getContext("2d");
        cx.drawImage(img, 0, 0, n, n);
        var d = cx.getImageData(0, 0, n, n).data, out = [], r = seeded(11);
        for (var i = 0; i < 32; i++) {
          var p = Math.floor(r() * n * n) * 4;
          out.push("rgb(" + d[p] + "," + d[p + 1] + "," + d[p + 2] + ")");
        }
        colorCache[src] = out;
        cb(out);
      } catch (e) { cb(FALLBACK_COLORS); }
    };
    img.onerror = function () { cb(FALLBACK_COLORS); };
    img.src = src;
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
    var scene = el("div", "l3d-scene", view);
    el("div", "l3d-shadow", scene);
    var slabs = NAMES.map(function (n) {
      var s = el("div", "l3d-slab l3d-" + n, scene);
      return { el: s, top: el("div", "l3d-top", s), front: el("div", "l3d-front", s), left: el("div", "l3d-left", s) };
    });
    var clean = el("div", "l3d-clean", slabs[0].top);     // ground surface the grinder reveals
    var grinder = el("div", "l3d-grinder", slabs[0].top);
    el("div", "l3d-shine", slabs[4].top);
    var roller = el("div", "l3d-roller", scene);
    var chips = [];
    var rnd = seeded(7), chipCount = window.innerWidth < 700 ? 44 : 76;
    for (var k = 0; k < chipCount; k++) {
      var c = el("i", "l3d-chip", slabs[3].el);
      var o = { el: c, d: rnd() * 0.55, rot: Math.round(rnd() * 180), s: 0.7 + rnd() * 0.9 };
      c.style.left = (3 + rnd() * 92).toFixed(2) + "%";
      c.style.top = (3 + rnd() * 92).toFixed(2) + "%";
      chips.push(o);
    }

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
    var size = 300, G = 32, H = 170, coatT = 4, stickyTop = 0;
    function measure() {
      var vw = view.clientWidth || 320, vh = view.clientHeight || 260;
      size = Math.max(110, Math.min(vw * 0.6, vh * 0.7));
      G = size * 0.11;
      H = size * 0.62;
      coatT = Math.max(3, size * 0.014);
      scene.style.width = scene.style.height = size.toFixed(1) + "px";
      scene.style.setProperty("--slab-t", (size * 0.085).toFixed(1) + "px");
      scene.style.setProperty("--coat-t", coatT.toFixed(1) + "px");
      if (sticky) stickyTop = parseFloat(window.getComputedStyle(sticky).top) || 0;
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

    function wipe(sl, t) {
      sl.el.style.visibility = t > 0 ? "visible" : "hidden";
      sl.top.style.clipPath = t >= 1 ? "none" : "inset(0 " + ((1 - t) * 100).toFixed(2) + "% 0 0)";
      sl.front.style.transform = "rotateX(90deg) scaleX(" + t.toFixed(4) + ")";
    }

    function draw(lv, force) {
      if (!force && Math.abs(lv - level) < 0.0004) return;
      level = lv;
      var t = [], i;
      for (i = 0; i < LAYERS; i++) t[i] = clamp(lv - i);
      var settle = smooth(lv - LAYERS);

      // Exploded while building; the layers close up into one floor at the end.
      var settled = [0, 0.5, 0.5 + coatT, 0.5 + 2 * coatT, 0.5 + 3 * coatT];
      var z = [];
      for (i = 0; i < LAYERS; i++) z[i] = i * G * (1 - settle) + settled[i] * settle;
      z[1] += (1 - easeOut(t[1])) * G * 1.6;   // the repaired surface drops into place
      for (i = 0; i < LAYERS; i++) slabs[i].el.style.transform = "translateZ(" + z[i].toFixed(2) + "px)";

      // 1. Grinding: the raw slab turns clean behind the grinder head.
      var g = t[0];
      clean.style.clipPath = g >= 1 ? "none" : "inset(0 " + ((1 - g) * 100).toFixed(2) + "% 0 0)";
      grinder.style.opacity = g > 0.002 && g < 0.998 ? "1" : "0";
      grinder.style.left = (g * 100).toFixed(2) + "%";
      grinder.style.top = (50 + 30 * Math.sin(g * Math.PI * 7)).toFixed(2) + "%";

      // 2. Crack repair.
      slabs[1].el.style.opacity = easeOut(t[1]).toFixed(3);
      slabs[1].el.style.visibility = t[1] > 0 ? "visible" : "hidden";

      // 3. Epoxy base, rolled on.
      wipe(slabs[2], t[2]);

      // 4. Broadcast: chips rain onto the wet base until it is covered.
      var f = t[3];
      slabs[3].el.style.visibility = f > 0 ? "visible" : "hidden";
      slabs[3].top.style.opacity = sstep(0.3, 0.95, f).toFixed(3);
      var faceO = sstep(0.6, 1, f).toFixed(3);
      slabs[3].front.style.opacity = faceO;
      slabs[3].left.style.opacity = faceO;
      var gone = 1 - sstep(0.86, 1, f);
      for (i = 0; i < chips.length; i++) {
        var ch = chips[i], cp = clamp((f - ch.d) / 0.3);
        if (cp <= 0 || gone <= 0) { ch.el.style.opacity = "0"; continue; }
        var h = H * (1 - cp * cp);
        ch.el.style.opacity = gone.toFixed(3);
        ch.el.style.transform = "translateZ(" + (h + 1).toFixed(1) + "px) rotateZ(" + ch.rot + "deg) scale(" + ch.s.toFixed(2) + ")";
      }

      // 5. Polyaspartic topcoat, rolled on, then a light sweep across the gloss.
      wipe(slabs[4], t[4]);
      var on = t[4] >= 1;
      if (on !== shineOn) { shineOn = on; slabs[4].top.classList.toggle("is-shine", on); }

      var rl = t[2] > 0 && t[2] < 1 ? 2 : t[4] > 0 && t[4] < 1 ? 4 : -1;
      if (rl < 0) {
        roller.style.opacity = "0";
      } else {
        roller.style.opacity = "1";
        roller.style.left = (t[rl] * 100).toFixed(2) + "%";
        roller.style.transform = "translateX(-50%) translateZ(" + (z[rl] + coatT + 5).toFixed(1) + "px)";
        roller.classList.toggle("is-clear", rl === 4);
      }

      // The layer being applied, or the one just finished during the hold that follows it.
      var seg = lv > LAYERS + 1e-6 ? LAYERS : Math.max(0, Math.ceil(lv - 1e-6) - 1);
      var active = seg >= LAYERS ? -1 : seg;
      for (i = 0; i < LAYERS; i++) {
        slabs[i].el.classList.toggle("is-active", i === active && (t[i] > 0 || i === 0));
        meter.children[i].className = t[i] >= 0.98 ? "on" : i === active ? "now" : "";
      }

      var p = clamp(lv / SEGMENTS);
      scene.style.transform = "translateY(9%) rotateX(" + (60 - p * 8).toFixed(2) + "deg) rotateZ(" +
        (-44 + p * 14).toFixed(2) + "deg) scale(" + (1 + settle * 0.07).toFixed(3) + ")";

      if (seg !== lastSeg) { lastSeg = seg; setCaption(seg); setStep(seg); }
    }

    function apply(sel) {
      if (!sel || !sel.img) return;
      finish = sel;
      scene.style.setProperty("--finish-img", "url('" + absUrl(sel.img) + "')");
      sampleColors(absUrl(sel.img), function (cols) {
        for (var i = 0; i < chips.length; i++) chips[i].el.style.backgroundColor = cols[i % cols.length];
      });
      if (strip) {
        if (strip.sys !== sel.sys) strip.fill(sel.sys);
        Array.prototype.forEach.call(strip.row.children, function (b) {
          b.setAttribute("aria-pressed", String(b.dataset.name === sel.name));
        });
      }
      if (lastSeg >= 3) setCaption(lastSeg);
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
    var ticking = false;
    function update() {
      ticking = false;
      if (pinned) { draw(levelFromScroll()); holdState(); }
    }

    steps.forEach(function (st, i) {
      st.addEventListener("click", function () {
        var target = Math.max.apply(null, map[i]) + 1;
        if (!pinned) { draw(target, true); return; }
        var r = wrap.getBoundingClientRect();
        var span = wrap.offsetHeight - sticky.offsetHeight;
        var q = target - 1 + ACTION + 0.08;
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
    window.addEventListener("resize", function () { measure(); draw(levelFromScroll(), true); holdState(); });
    draw(levelFromScroll(), true);
    holdState();
  }

  Array.prototype.forEach.call(document.querySelectorAll("[data-layers3d]"), build);
})();
