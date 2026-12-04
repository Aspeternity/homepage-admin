/* Homepage Admin navigation icons: begin */
(() => {
  const paths = {
    grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
    server: "M3 4h18v7H3zM3 13h18v7H3zM7 7.5h.1M7 16.5h.1",
    mail: "M3 5h18v14H3zM3 6l9 7 9-7",
    chat: "M3 4h18v13H9l-6 4z",
    activity: "M2 12h5l3-8 4 16 3-8h5",
    globe: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM2 12h20M12 2c5 6 5 14 0 20M12 2c-5 6-5 14 0 20",
    home: "M2 11l10-8 10 8M5 9v11h14V9M10 20v-6h4v6",
    star: "m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2-5.5-2.9-5.5 2.9 1-6.2L3 9.6l6.2-.9z",
  };
  const data = document.getElementById("__NEXT_DATA__");
  if (!data) return;
  let rawLayout;
  try {
    rawLayout = JSON.parse(data.textContent).props.pageProps.initialSettings.layout;
  } catch { return; }

  const entries = [];
  if (Array.isArray(rawLayout)) {
    for (const item of rawLayout) {
      if (item && typeof item === "object") {
        for (const [name, cfg] of Object.entries(item)) {
          entries.push([name, cfg]);
          break;
        }
      }
    }
  } else if (rawLayout && typeof rawLayout === "object") {
    for (const [name, cfg] of Object.entries(rawLayout)) {
      entries.push([name, cfg]);
    }
  }

  const icons = new Map();
  const groupColumns = new Map();
  for (const [name, group] of entries) {
    if (group && typeof group === "object") {
      if (group.tab && Object.hasOwn(paths, group.tabIcon) && !icons.has(group.tab)) {
        icons.set(group.tab, group.tabIcon);
      }
      if (group.useGroupColumns === true) {
        const columns = group.style === "row" ? Number(group.columns) : 1;
        if (Number.isInteger(columns) && columns >= 1 && columns <= 12) {
          groupColumns.set(name, columns);
        }
      }
    }
  }
  if (!icons.size && !groupColumns.size) return;

  const style = document.createElement("style");
  style.textContent = `
    #tabs button[role=tab][data-homepage-admin-icon]::before {display:none!important}
    #tabs .homepage-admin-tab-icon {display:inline-block;width:1.18em;height:1.18em;vertical-align:-.2em;flex:none;margin-inline-end:.35em}
    #layout-groups ul[data-homepage-admin-columns] {
      grid-template-columns:repeat(var(--homepage-admin-columns),minmax(0,1fr))!important;
    }
    @media(max-width:1050px) {
      #layout-groups ul[data-homepage-admin-columns] {
        grid-template-columns:repeat(min(2,var(--homepage-admin-columns)),minmax(0,1fr))!important;
      }
    }
    @media(max-width:540px) {
      #layout-groups ul[data-homepage-admin-columns] {grid-template-columns:minmax(0,1fr)!important;}
    }
  `;
  document.head.append(style);
  const namespace = "http://www.w3.org/2000/svg";

  function findGroupList(group) {
    for (const ul of group.querySelectorAll("ul")) {
      if (ul.closest(".services-group, .bookmark-group") !== group) continue;
      if (ul.classList.contains("services-list")) return ul;
      if ([...ul.children].some(child => child.matches("li.bookmark"))) return ul;
    }
    return null;
  }

  function applyLayout() {
    for (const button of document.querySelectorAll("#tabs button[role=tab]")) {
      const tabKey = button.id.replace(/-tab$/, "");
      const type = icons.get(tabKey) || icons.get(button.textContent.trim());
      if (!type || button.querySelector(".homepage-admin-tab-icon")) continue;
      const icon = document.createElementNS(namespace, "svg");
      icon.setAttribute("class", "homepage-admin-tab-icon");
      icon.setAttribute("viewBox", "0 0 24 24");
      icon.setAttribute("aria-hidden", "true");
      const path = document.createElementNS(namespace, "path");
      path.setAttribute("d", paths[type]);
      path.setAttribute("fill", "none");
      path.setAttribute("stroke", "currentColor");
      path.setAttribute("stroke-width", "1.7");
      path.setAttribute("stroke-linecap", "round");
      path.setAttribute("stroke-linejoin", "round");
      icon.append(path);
      button.dataset.homepageAdminIcon = type;
      button.prepend(icon);
    }
    if (!groupColumns.size) return;
    for (const group of document.querySelectorAll("#layout-groups .services-group, #layout-groups .bookmark-group")) {
      const name = group.querySelector(".service-group-name,.bookmark-group-name")?.textContent.trim();
      if (!name || !groupColumns.has(name)) continue;
      const list = findGroupList(group);
      if (!list) continue;
      list.dataset.homepageAdminColumns = "";
      list.style.setProperty("--homepage-admin-columns", String(groupColumns.get(name)));
    }
  }

  applyLayout();
  let scheduled = false;
  new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      applyLayout();
    });
  }).observe(document.getElementById("__next") || document.body, { childList: true, subtree: true });
})();
/* Homepage Admin navigation icons: end */
