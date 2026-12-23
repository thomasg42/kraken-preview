(function () {
  "use strict";
  var LAYERS = [
    ["l3d-concrete", "Ground Concrete", "Diamond-ground slab, pores opened for the bond"],
    ["l3d-repair", "Crack & Spall Repair", "Every crack chased, filled and sealed"],
    ["l3d-base", "Epoxy Base Coat", "Pigmented epoxy, the structural backbone"],
    ["l3d-flake", "Full Flake Broadcast", "Broadcast until the floor can't take more"],
    ["l3d-top", "Polyaspartic Topcoat", "Crystal-clear, UV-stable, mirror shine"]
  ];
  var GAP = 30, DROP = 260;
  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function ease(t) { return 1 - Math.pow(1 - t, 3); }

  Array.prototype.forEach.call(document.querySelectorAll("[data-layers3d]"), function (wrap) {
    var steps = Array.prototype.slice.call(wrap.querySelectorAll(".step"));
    var stage = wrap.querySelector(".l3d-stage");
    if (!steps.length || !stage) return;
    var pinned = wrap.hasAttribute("data-pin") && !reduced;

    stage.innerHTML = '<div class="l3d-view" aria-hidden="true"><div class="l3d-scene"></div></div>' +
      '<div class="l3d-meter" aria-hidden="true"></div><p class="l3d-caption" aria-live="polite"></p>';
    var scene = stage.querySelector(".l3d-scene");
    var meter = stage.querySelector(".l3d-meter");
    var caption = stage.querySelector(".l3d-caption");
    var slabs = LAYERS.map(function (l, i) {
      var s = document.createElement("div");
      s.className = "l3d-slab " + l[0];
      scene.appendChild(s);
      meter.appendChild(document.createElement("i"));
      return s;
    });
    var bars = meter.querySelectorAll("i");
    var map = steps.map(function (st, i) {
      return (st.getAttribute("data-layers") || String(i)).split(/\s+/).map(Number);
    });
    // Which step owns each layer.
    var owner = LAYERS.map(function (_, li) {
      for (var s = 0; s < map.length; s++) if (map[s].indexOf(li) > -1) return s;
      return 0;
    });
    var lastStep = -1, lastTop = -1;

    // level: 0..LAYERS.length, fractional = the layer currently dropping in.
    function render(level) {
      var top = Math.min(LAYERS.length - 1, Math.max(0, Math.ceil(level) - 1));
      slabs.forEach(function (s, i) {
        var t = ease(clamp(level - i));
        s.style.setProperty("--z", (i * GAP + (1 - t) * DROP) + "px");
        s.style.setProperty("--o", t.toFixed(3));
        s.classList.toggle("is-active", i === top && t > 0.02);
        bars[i].classList.toggle("on", t > 0.5);
      });
      var p = level / LAYERS.length;
      scene.style.setProperty("--rz", (-44 + p * 14) + "deg");
      scene.style.setProperty("--rx", (60 - p * 6) + "deg");
      var st = owner[top];
      if (st !== lastStep) {
        lastStep = st;
        steps.forEach(function (el, i) { el.classList.toggle("is-active", i === st); });
      }
      if (top !== lastTop) {
        lastTop = top;
        caption.innerHTML = "<strong>" + LAYERS[top][1] + "</strong><span>" + LAYERS[top][2] + "</span>";
      }
    }

    var ticking = false;
    function update() {
      ticking = false;
      if (pinned) {
        var r = wrap.getBoundingClientRect();
        var span = r.height - window.innerHeight;
        var p = span > 0 ? clamp(-r.top / span) : 1;
        // Short hold at start and end; each layer gets an equal slice with a pause.
        var q = clamp((p - 0.04) / 0.88) * LAYERS.length;
        var whole = Math.floor(q), frac = q - whole;
        var level = whole + clamp(frac / 0.6); // drop in 60% of the slice, hold 40%
        render(Math.min(LAYERS.length, level));
        wrap.classList.toggle("is-done-scrub", p > 0.95);
      } else {
        var target = window.innerHeight * 0.5, best = 0, bestD = Infinity;
        steps.forEach(function (el, i) {
          var b = el.getBoundingClientRect();
          var d = Math.abs(b.top + b.height / 2 - target);
          if (d < bestD) { bestD = d; best = i; }
        });
        render(Math.max.apply(null, map[best]) + 1);
      }
    }

    steps.forEach(function (el, i) {
      el.addEventListener("click", function () {
        var level = Math.max.apply(null, map[i]) + 1;
        if (pinned) {
          // Scroll to the point where this step's last layer has landed.
          var r = wrap.getBoundingClientRect();
          var span = r.height - window.innerHeight;
          var p = 0.04 + ((level - 1 + 0.8) / LAYERS.length) * 0.88;
          window.scrollTo({ top: window.scrollY + r.top + span * p, behavior: "smooth" });
        } else {
          render(level);
        }
      });
    });

    if (reduced) { render(LAYERS.length); return; }
    window.addEventListener("scroll", function () {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    }, { passive: true });
    window.addEventListener("resize", update);
    wrap.classList.add("is-live");
    update();
  });
})();
