/* Kraken 3D refresh: small site-wide behaviors.
   1. Phones: the bottom Call / Text / Free Quote bar steps aside while a form field is focused.
   2. Cards that settle flat as they scroll in (service-area map).
   3. Desktop mouse: service cards and finish tiles lean toward the pointer.
   4. Sample tiles show the visitor's chosen finish (see finishes.js): the Gemini finished slab
      when that finish has its pictures (assets/layers3d-art.js), otherwise the real swatch.
   6. Phones: Inky waits as a small "Ask Inky" button above the bar. */
(function () {
  "use strict";
  function mq(q) { return !!(window.matchMedia && window.matchMedia(q).matches); }
  var reduced = mq("(prefers-reduced-motion: reduce)");
  var finePointer = mq("(hover: hover) and (pointer: fine)");
  var coarse = mq("(pointer: coarse)");
  var FIELD = "input, textarea, select";

  if (coarse) {
    document.addEventListener("focusin", function (e) {
      if (e.target && e.target.matches && e.target.matches(FIELD)) document.body.classList.add("kb-open");
    });
    document.addEventListener("focusout", function () {
      window.setTimeout(function () {
        var a = document.activeElement;
        if (!(a && a.matches && a.matches(FIELD))) document.body.classList.remove("kb-open");
      }, 80);
    });
  }

  var settle = document.querySelectorAll(".k3d-area");
  if (!reduced && "IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add("in-view"); io.unobserve(e.target); }
      });
    }, { threshold: 0.3 });
    Array.prototype.forEach.call(settle, function (n) { io.observe(n); });
  } else {
    Array.prototype.forEach.call(settle, function (n) { n.classList.add("in-view"); });
  }

  if (finePointer && !reduced) {
    Array.prototype.forEach.call(document.querySelectorAll(".page-services .service-card"), function (card) {
      card.addEventListener("pointermove", function (e) {
        var r = card.getBoundingClientRect();
        var x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        card.classList.add("is-tilting");
        card.style.setProperty("--rx", (-y * 6).toFixed(2) + "deg");
        card.style.setProperty("--ry", (x * 8).toFixed(2) + "deg");
        card.style.setProperty("--ty", "-4px");
      });
      card.addEventListener("pointerleave", function () {
        card.classList.remove("is-tilting");
        card.style.removeProperty("--rx");
        card.style.removeProperty("--ry");
        card.style.removeProperty("--ty");
      });
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-k3d-tilt]"), function (zone) {
      var tile = zone.querySelector(".k3d-tile");
      if (!tile) return;
      zone.addEventListener("pointermove", function (e) {
        var r = zone.getBoundingClientRect();
        var x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        tile.style.setProperty("--trx", (56 - y * 14).toFixed(1) + "deg");
        tile.style.setProperty("--trz", (-36 + x * 22).toFixed(1) + "deg");
      });
      zone.addEventListener("pointerleave", function () {
        tile.style.removeProperty("--trx");
        tile.style.removeProperty("--trz");
      });
    });
  }

  var Store = window.KrakenFinish;
  // The sealed-coat picture for a finish, pinned to the same frame as the slab picture.
  function slabCoat(sel) {
    var art = window.KRAKEN_LAYER_ART, m = /([^\/]+)\.\w+$/.exec(sel.img || "");
    var fa = art && art.finishes ? art.finishes[sel.sys + "/" + (m ? m[1] : "")] : null;
    if (!fa) return null;
    var file = fa.top + "-m.webp";
    return typeof window.KRAKEN_LAYER_URL === "function" ? window.KRAKEN_LAYER_URL(file) : "assets/img/layers3d/" + file;
  }
  function paint(sel) {
    if (!sel || !sel.img) return;
    var url = "url('" + (Store && Store.url ? Store.url(sel.img) : sel.img) + "')";
    var coat = slabCoat(sel);
    Array.prototype.forEach.call(document.querySelectorAll(".k3d-tile[data-finish-follow]"), function (t) {
      var top = t.querySelector(".k3d-tile-top");
      if (top) top.style.backgroundImage = url;
      var fin = t.querySelector(".k3d-tile-finish");
      if (fin && coat && fin.getAttribute("src") !== coat) fin.setAttribute("src", coat);
      t.classList.toggle("has-slab", !!(fin && coat));
    });
  }
  if (Store) {
    paint(Store.get());
    document.addEventListener("kraken:finish", function (e) { paint(e.detail); });
  }

  /* 5. Start loading the other finish family's swatches as soon as the pointer or a finger
        reaches its tab, so the squares are already filled when the click lands. */
  var FIN = window.KRAKEN_FINISHES, warmed = {};
  function warm(sys) {
    if (!FIN || !FIN[sys] || warmed[sys]) return;
    warmed[sys] = true;
    FIN[sys].colors.forEach(function (c) {
      var im = new Image();
      im.src = Store && Store.url ? Store.url(c[1]) : c[1];
    });
  }
  ["pointerenter", "focusin", "touchstart"].forEach(function (type) {
    document.addEventListener(type, function (e) {
      var t = e.target && e.target.closest ? e.target.closest(".picker-tab[data-tab], .l3d-finish-tab[data-sys]") : null;
      if (t) warm(t.getAttribute("data-tab") || t.getAttribute("data-sys"));
    }, { capture: true, passive: true });
  });

  /* 6. Phones: Inky's card covered the hero's quote and call buttons on small phones, so it waits as
        a small "Ask Inky" button above the bar. Tapping it brings back Inky's own card. A card
        opened but not used folds back after a scroll; once someone uses it, it stays. */
  var inky = document.querySelector("elevenlabs-convai");
  if (inky && window.matchMedia && document.body) {
    var root = document.documentElement, phoneMq = window.matchMedia("(max-width: 860px), (orientation: landscape) and (max-height: 500px)");
    var engaged = false, openY = 0;
    var pill = document.createElement("button");
    pill.type = "button";
    pill.className = "inky-pill";
    pill.setAttribute("aria-label", "Ask Inky, the Kraken voice assistant");
    pill.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2z"/></svg><span>Ask Inky</span>';
    document.body.appendChild(pill);
    var fold = function () { root.classList.toggle("inky-mini", phoneMq.matches && !engaged); };
    fold();
    if (phoneMq.addEventListener) phoneMq.addEventListener("change", fold); else if (phoneMq.addListener) phoneMq.addListener(fold);
    pill.addEventListener("click", function () {
      openY = window.pageYOffset;
      root.classList.remove("inky-mini");
    });
    inky.addEventListener("pointerdown", function () { engaged = true; root.classList.remove("inky-mini"); });
    window.addEventListener("scroll", function () {
      if (engaged || !phoneMq.matches || root.classList.contains("inky-mini")) return;
      if (Math.abs(window.pageYOffset - openY) > 240) fold();
    }, { passive: true });
  }
})();
