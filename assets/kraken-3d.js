/* Kraken 3D refresh: small site-wide behaviors.
   1. Phones: the bottom Call / Text / Free Quote bar steps aside while a form field is focused.
   2. Cards that settle flat as they scroll in (service-area map).
   3. Desktop mouse: service cards and finish tiles lean toward the pointer.
   4. Sample tiles show the visitor's chosen finish (see finishes.js): the Gemini finished slab
      when that finish has its pictures (assets/layers3d-art.js), otherwise the real swatch. */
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
})();
