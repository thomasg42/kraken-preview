/* Kraken finish catalog: the 25 real swatches shown in "Choose Your Finish".
   One source for the color picker and both 3D floor builds, so a finish picked
   anywhere shows up everywhere (saved in this browser only). */
window.KRAKEN_FINISHES = {
  flake: {
    label: "Decorative Flake",
    short: "Flake",
    layer: "Full Flake Broadcast",
    desc: "Multi-colored polymer chips broadcast into a pigmented epoxy base and sealed under clear polyaspartic. The most popular system for garages, patios, basements, and commercial floors.",
    img: true,
    colors: [
      ["Gravel", "assets/img/flake/gravel.webp"],
      ["Denim", "assets/img/flake/denim.webp"],
      ["Saddle Tan", "assets/img/flake/saddle-tan.webp"],
      ["Domino", "assets/img/flake/domino.webp"],
      ["Wombat", "assets/img/flake/wombat.webp"],
      ["Nightfall", "assets/img/flake/nightfall.webp"],
      ["Tidal Wave", "assets/img/flake/tidal-wave.webp"],
      ["Creekbed", "assets/img/flake/creekbed.webp"],
      ["Cabin Fever", "assets/img/flake/cabin-fever.webp"],
      ["Desert", "assets/img/flake/desert.webp"],
      ["Basalt", "assets/img/flake/basalt.webp"],
      ["Garnet Stone", "assets/img/flake/garnet-stone.webp"],
      ["Obsidian", "assets/img/flake/obsidian.webp"],
      ["Pumice", "assets/img/flake/pumice.webp"],
      ["Schist", "assets/img/flake/schist.webp"]
    ]
  },
  quartz: {
    label: "Decorative Quartz",
    short: "Quartz",
    layer: "Quartz Broadcast",
    desc: "Colored quartz granules deliver a refined, uniform texture with superior slip resistance — ideal for pool decks, patios, showers, and commercial wet areas.",
    img: true,
    colors: [
      ["Desert Sand", "assets/img/quartz/desert-sand.webp"],
      ["Poise", "assets/img/quartz/poise.webp"],
      ["Caramel", "assets/img/quartz/caramel.webp"],
      ["Slate", "assets/img/quartz/slate.webp"],
      ["Coffee", "assets/img/quartz/coffee.webp"],
      ["Sandalwood", "assets/img/quartz/sandalwood.webp"],
      ["Sage Brush", "assets/img/quartz/sage-brush.webp"],
      ["Light Blue", "assets/img/quartz/light-blue.webp"],
      ["Blue Granite", "assets/img/quartz/blue-granite.webp"],
      ["Black Granite", "assets/img/quartz/black-granite.webp"]
    ]
  }
};

(function () {
  "use strict";
  var KEY = "krakenFinish";
  var F = window.KRAKEN_FINISHES;

  function find(sys, name) {
    if (!F[sys]) return null;
    for (var i = 0; i < F[sys].colors.length; i++) {
      if (F[sys].colors[i][0] === name) return { sys: sys, name: name, img: F[sys].colors[i][1] };
    }
    return null;
  }

  window.KrakenFinish = {
    find: find,
    /* The visitor's last pick in this browser, or Gravel flake. Only names from the catalog are trusted. */
    get: function () {
      try {
        var v = JSON.parse(window.localStorage.getItem(KEY) || "null");
        var hit = v && find(v.sys, v.name);
        if (hit) return hit;
      } catch (e) { /* private mode or blocked storage: fall through */ }
      return find("flake", "Gravel");
    },
    set: function (sel, source) {
      var hit = sel && find(sel.sys, sel.name);
      if (!hit) return;
      try { window.localStorage.setItem(KEY, JSON.stringify({ sys: hit.sys, name: hit.name })); } catch (e) { /* ignore */ }
      var ev;
      try {
        ev = new CustomEvent("kraken:finish", { detail: { sys: hit.sys, name: hit.name, img: hit.img, source: source || "" } });
      } catch (e) {
        ev = document.createEvent("CustomEvent");
        ev.initCustomEvent("kraken:finish", false, false, { sys: hit.sys, name: hit.name, img: hit.img, source: source || "" });
      }
      document.dispatchEvent(ev);
    },
    /* Absolute URL, so CSS variables resolve the same in every stylesheet. */
    url: function (img) {
      try { return new URL(img, document.baseURI).href; } catch (e) { return img; }
    }
  };
})();
