(function () {
  "use strict";
  var LAYERS = [
    ["l3d-concrete", "Ground Concrete", "Diamond-ground slab, pores open"],
    ["l3d-repair", "Crack & Spall Repair", "Every crack chased and filled"],
    ["l3d-base", "Epoxy Base Coat", "The structural backbone"],
    ["l3d-flake", "Full Flake Broadcast", "Broadcast to rejection"],
    ["l3d-top", "Polyaspartic Topcoat", "UV-stable, mirror shine"]
  ];

  Array.prototype.forEach.call(document.querySelectorAll("[data-layers3d]"), function (wrap) {
    var steps = Array.prototype.slice.call(wrap.querySelectorAll(".step"));
    var stage = wrap.querySelector(".l3d-stage");
    if (!steps.length || !stage) return;

    stage.innerHTML = '<div class="l3d-view" aria-hidden="true"><div class="l3d-scene"></div></div>' +
      '<div class="l3d-meter" aria-hidden="true"></div><p class="l3d-caption" aria-live="polite"></p>';
    var scene = stage.querySelector(".l3d-scene");
    var meter = stage.querySelector(".l3d-meter");
    var caption = stage.querySelector(".l3d-caption");
    var slabs = LAYERS.map(function (l, i) {
      var s = document.createElement("div");
      s.className = "l3d-slab " + l[0];
      s.style.setProperty("--i", i);
      scene.appendChild(s);
      meter.appendChild(document.createElement("i"));
      return s;
    });
    var bars = meter.querySelectorAll("i");
    // Each step lists the layer indexes it lays down, e.g. data-layers="2 3".
    var map = steps.map(function (st, i) {
      return (st.getAttribute("data-layers") || String(i)).split(/\s+/).map(Number);
    });
    var current = -1;

    function show(idx) {
      if (idx === current) return;
      current = idx;
      var top = Math.max.apply(null, map[idx]);
      slabs.forEach(function (s, i) {
        s.classList.toggle("is-pending", i > top);
        s.classList.toggle("is-active", map[idx].indexOf(i) > -1);
        s.classList.toggle("is-done", i < top && map[idx].indexOf(i) < 0);
        bars[i].classList.toggle("on", i <= top);
      });
      steps.forEach(function (st, i) { st.classList.toggle("is-active", i === idx); });
      var l = LAYERS[top];
      caption.innerHTML = "<strong>" + l[1] + "</strong><span>" + l[2] + "</span>";
    }

    steps.forEach(function (st, i) {
      st.addEventListener("click", function () { show(i); });
    });

    var ticking = false;
    function onScroll() {
      ticking = false;
      var target = window.innerHeight * (window.innerWidth <= 860 ? 0.7 : 0.5);
      var best = 0, bestD = Infinity;
      steps.forEach(function (st, i) {
        var r = st.getBoundingClientRect();
        var d = Math.abs(r.top + r.height / 2 - target);
        if (d < bestD) { bestD = d; best = i; }
      });
      show(best);
    }
    window.addEventListener("scroll", function () {
      if (!ticking) { ticking = true; requestAnimationFrame(onScroll); }
    }, { passive: true });
    window.addEventListener("resize", onScroll);
    wrap.classList.add("is-live");
    onScroll();
  });
})();
