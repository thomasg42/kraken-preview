(function () {
  "use strict";

  var root = document.getElementById("materials-picker");
  var fallback = document.getElementById("materials-fallback");
  if (!root || !fallback) return;

  var groups = Array.prototype.map.call(fallback.querySelectorAll(".materials__group"), function (group) {
    var heading = group.querySelector("h3");
    var items = Array.prototype.map.call(group.querySelectorAll("li[data-name]"), function (item) {
      return {
        name: item.dataset.name,
        system: item.dataset.system,
        image: item.dataset.image || "",
        color: item.dataset.color || ""
      };
    });
    return { label: heading.firstChild.textContent.trim(), items: items };
  });
  if (!groups.length || groups.some(function (group) { return !group.items.length; })) return;

  var tablist = document.createElement("div");
  tablist.className = "materials__tabs";
  tablist.setAttribute("role", "tablist");
  tablist.setAttribute("aria-label", "Material systems");
  var layout = document.createElement("div");
  layout.className = "materials__layout";
  var panels = [];
  var tabs = [];
  var selectedLink = document.createElement("a");
  selectedLink.className = "btn";
  selectedLink.textContent = "Use this selection in the job agreement";
  var preview = document.createElement("aside");
  preview.className = "materials__preview";
  preview.setAttribute("aria-label", "Selected color preview");
  var previewChip = document.createElement("span");
  previewChip.className = "materials__preview-chip";
  previewChip.setAttribute("aria-hidden", "true");
  var previewSystem = document.createElement("p");
  previewSystem.className = "materials__preview-system";
  var previewName = document.createElement("h3");
  var selectionStatus = document.createElement("p");
  selectionStatus.setAttribute("aria-live", "polite");
  selectionStatus.setAttribute("aria-atomic", "true");
  preview.append(previewChip, previewSystem, previewName, selectedLink, selectionStatus);

  function setPreview(item) {
    previewChip.style.backgroundImage = item.image ? "url('" + item.image + "')" : "none";
    previewChip.style.backgroundColor = item.color || "#d3d3c9";
    previewSystem.textContent = item.system;
    previewName.textContent = item.name;
    selectionStatus.textContent = "Selected: " + item.system + " — " + item.name;
    selectedLink.href = "agreement.html?color=" + encodeURIComponent(item.system + " — " + item.name);
  }

  function chooseTab(index, moveFocus) {
    tabs.forEach(function (tab, i) {
      var active = i === index;
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
      panels[i].hidden = !active;
    });
    if (moveFocus) tabs[index].focus();
  }

  groups.forEach(function (group, groupIndex) {
    var tabId = "materials-tab-" + groupIndex;
    var panelId = "materials-panel-" + groupIndex;
    var tab = document.createElement("button");
    tab.className = "materials__tab";
    tab.type = "button";
    tab.id = tabId;
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-controls", panelId);
    tab.setAttribute("aria-label", group.label + ", " + group.items.length + " colors");
    tab.setAttribute("aria-selected", String(groupIndex === 0));
    tab.tabIndex = groupIndex === 0 ? 0 : -1;
    var label = document.createElement("span");
    label.textContent = group.label;
    var count = document.createElement("small");
    count.textContent = group.items.length + " colors";
    tab.append(label, count);
    tab.addEventListener("click", function () { chooseTab(groupIndex, false); });
    tab.addEventListener("keydown", function (event) {
      var next = groupIndex;
      if (event.key === "ArrowRight") next = (groupIndex + 1) % tabs.length;
      else if (event.key === "ArrowLeft") next = (groupIndex + tabs.length - 1) % tabs.length;
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = tabs.length - 1;
      else return;
      event.preventDefault();
      chooseTab(next, true);
    });
    tabs.push(tab);
    tablist.appendChild(tab);

    var panel = document.createElement("section");
    panel.className = "materials__swatches";
    panel.id = panelId;
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", tabId);
    panel.tabIndex = 0;
    panel.hidden = groupIndex !== 0;
    group.items.forEach(function (item, itemIndex) {
      var button = document.createElement("button");
      button.type = "button";
      button.className = "materials__swatch";
      button.setAttribute("aria-pressed", String(groupIndex === 0 && itemIndex === 0));
      button.dataset.name = item.name;
      button.dataset.system = item.system;
      var chip = document.createElement("span");
      chip.className = "materials__chip";
      chip.setAttribute("aria-hidden", "true");
      chip.style.backgroundImage = item.image ? "url('" + item.image + "')" : "none";
      chip.style.backgroundColor = item.color || "#d3d3c9";
      var name = document.createElement("span");
      name.textContent = item.name;
      button.append(chip, name);
      button.addEventListener("click", function () {
        layout.querySelectorAll(".materials__swatch").forEach(function (other) {
          other.setAttribute("aria-pressed", String(other === button));
        });
        setPreview(item);
      });
      panel.appendChild(button);
    });
    panels.push(panel);
    layout.appendChild(panel);
  });

  layout.appendChild(preview);
  root.append(tablist, layout);
  setPreview(groups[0].items[0]);
  root.hidden = false;
  fallback.hidden = true;
})();
