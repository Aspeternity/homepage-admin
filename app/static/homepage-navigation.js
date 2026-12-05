/* Homepage Admin navigation icons: begin */
(() => {
  const paths = {
    home: "M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
    grid: "M4 3h5a1 1 0 0 1 1 1v5a1 1 0 0 1 -1 1h-5a1 1 0 0 1 -1 -1v-5a1 1 0 0 1 1 -1ZM15 3h5a1 1 0 0 1 1 1v5a1 1 0 0 1 -1 1h-5a1 1 0 0 1 -1 -1v-5a1 1 0 0 1 1 -1ZM15 14h5a1 1 0 0 1 1 1v5a1 1 0 0 1 -1 1h-5a1 1 0 0 1 -1 -1v-5a1 1 0 0 1 1 -1ZM4 14h5a1 1 0 0 1 1 1v5a1 1 0 0 1 -1 1h-5a1 1 0 0 1 -1 -1v-5a1 1 0 0 1 1 -1Z",
    star: "M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z",
    sparkles: "M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0zM20 3v4M22 5h-4M4 17v2M5 18H3",
    bot: "M12 8V4H8M6 8h12a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2v-8a2 2 0 0 1 2 -2ZM2 14h2M20 14h2M15 13v2M9 13v2",
    brain: "M12 5a3 3 0 1 0-5.997.125 4 4 0 0 0-2.526 5.77 4 4 0 0 0 .556 6.588A4 4 0 1 0 12 18ZM12 5a3 3 0 1 1 5.997.125 4 4 0 0 1 2.526 5.77 4 4 0 0 1-.556 6.588A4 4 0 1 1 12 18ZM15 13a4.5 4.5 0 0 1-3-4 4.5 4.5 0 0 1-3 4M17.599 6.5a3 3 0 0 0 .399-1.375M6.003 5.125A3 3 0 0 0 6.401 6.5M3.477 10.896a4 4 0 0 1 .585-.396M19.938 10.5a4 4 0 0 1 .585.396M6 18a4 4 0 0 1-1.967-.516M19.967 17.484A4 4 0 0 1 18 18",
    server: "M4 2h16a2 2 0 0 1 2 2v4a2 2 0 0 1 -2 2h-16a2 2 0 0 1 -2 -2v-4a2 2 0 0 1 2 -2ZM4 14h16a2 2 0 0 1 2 2v4a2 2 0 0 1 -2 2h-16a2 2 0 0 1 -2 -2v-4a2 2 0 0 1 2 -2ZM6 6L6.01 6M6 18L6.01 18",
    cpu: "M12 20v2M12 2v2M17 20v2M17 2v2M2 12h2M2 17h2M2 7h2M20 12h2M20 17h2M20 7h2M7 20v2M7 2v2M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2v-12a2 2 0 0 1 2 -2ZM9 8h6a1 1 0 0 1 1 1v6a1 1 0 0 1 -1 1h-6a1 1 0 0 1 -1 -1v-6a1 1 0 0 1 1 -1Z",
    database: "M3 5a9 3 0 1 0 18 0a9 3 0 1 0 -18 0M3 5V19A9 3 0 0 0 21 19V5M3 12A9 3 0 0 0 21 12",
    cloud: "M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z",
    wifi: "M12 20h.01M2 8.82a15 15 0 0 1 20 0M5 12.859a10 10 0 0 1 14 0M8.5 16.429a5 5 0 0 1 7 0",
    shield: "M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z",
    activity: "M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2",
    terminal: "M12 19h8M4 17l6-6-6-6",
    code: "M18 16l4-4-4-4M6 8l-4 4 4 4M14.5 4l-5 16",
    wrench: "M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z",
    folder: "M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z",
    download: "M12 15V3M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5",
    globe: "M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20M2 12h20",
    film: "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-14a2 2 0 0 1 2 -2ZM7 3v18M3 7.5h4M3 12h18M3 16.5h4M17 3v18M17 7.5h4M17 16.5h4",
    music: "M9 18V5l12-2v13M3 18a3 3 0 1 0 6 0a3 3 0 1 0 -6 0M15 16a3 3 0 1 0 6 0a3 3 0 1 0 -6 0",
    image: "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-14a2 2 0 0 1 2 -2ZM7 9a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M21 15l-3.086-3.086a2 2 0 0 0-2.828 0L6 21",
    book: "M12 7v14M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z",
    gamepad: "M6 11L10 11M8 9L8 13M15 12L15.01 12M18 10L18.01 10M17.32 5H6.68a4 4 0 0 0-3.978 3.59c-.006.052-.01.101-.017.152C2.604 9.416 2 14.456 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.414-1.414A2 2 0 0 1 9.828 16h4.344a2 2 0 0 1 1.414.586L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.545-.604-6.584-.685-7.258-.007-.05-.011-.1-.017-.151A4 4 0 0 0 17.32 5z",
    mail: "M22 7l-8.991 5.727a2 2 0 0 1-2.009 0L2 7M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-16a2 2 0 0 1 -2 -2v-12a2 2 0 0 1 2 -2Z",
    chat: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z",
    bookmark: "M19 21l-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z",
    compass: "M16.24 7.76l-1.804 5.411a2 2 0 0 1-1.265 1.265L7.76 16.24l1.804-5.411a2 2 0 0 1 1.265-1.265zM2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0",
    zap: "M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z",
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
  for (const [rawName, group] of entries) {
    const name = String(rawName || "").trim();
    if (name && group && typeof group === "object") {
      if (group.tab && Object.hasOwn(paths, group.tabIcon) && !icons.has(group.tab)) {
        icons.set(group.tab, group.tabIcon);
      }
      let columns = null;
      if (group.style === "column") {
        columns = 1;
      } else if (group.columns !== undefined && group.columns !== null && group.columns !== "") {
        columns = Number(group.columns);
      } else if (group.useGroupColumns === true) {
        columns = 1;
      }
      if (Number.isInteger(columns) && columns >= 1 && columns <= 12) {
        groupColumns.set(name, columns);
      }
    }
  }
  if (!icons.size && !groupColumns.size) return;

  const colSelectors = [
    "html body #__next #page_container #inner_wrapper #layout-groups .services-group ul[data-homepage-admin-columns]",
    "html body #__next #page_container #inner_wrapper #layout-groups .bookmark-group ul[data-homepage-admin-columns]",
    "html body #__next #inner_wrapper #layout-groups ul[data-homepage-admin-columns]",
    "#layout-groups ul[data-homepage-admin-columns]",
    ".services-group ul[data-homepage-admin-columns]",
    ".bookmark-group ul[data-homepage-admin-columns]",
  ].join(",\n    ");

  const style = document.createElement("style");
  style.textContent = `
    html body #tabs button[role=tab][id][data-homepage-admin-icon]::before,
    #tabs button[role=tab][data-homepage-admin-icon]::before {display:none!important}
    #tabs .homepage-admin-tab-icon {display:inline-block;width:1.18em;height:1.18em;vertical-align:-.2em;flex:none;margin-inline-end:.35em}
    ${colSelectors} {
      display:grid!important;
      grid-template-columns:repeat(var(--homepage-admin-columns),minmax(0,1fr))!important;
    }
    @media(max-width:1050px) {
      ${colSelectors} {
        grid-template-columns:repeat(min(2,var(--homepage-admin-columns)),minmax(0,1fr))!important;
      }
    }
    @media(max-width:540px) {
      ${colSelectors} {grid-template-columns:minmax(0,1fr)!important;}
    }
  `;
  document.head.append(style);
  const namespace = "http://www.w3.org/2000/svg";

  function findGroupList(group) {
    let fallback = null;
    for (const ul of group.querySelectorAll("ul")) {
      if (ul.closest(".services-group, .bookmark-group") !== group) continue;
      if (ul.classList.contains("services-list") || ul.classList.contains("bookmarks-list")) return ul;
      if ([...ul.children].some(child => child.matches("li.bookmark, li.service"))) return ul;
      if (!fallback) fallback = ul;
    }
    return fallback;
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
    for (const group of document.querySelectorAll(".services-group, .bookmark-group")) {
      const name = (
        group.querySelector(".service-group-name,.bookmark-group-name")?.textContent ||
        group.getAttribute("data-name") ||
        group.querySelector("h2")?.textContent ||
        ""
      ).trim();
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
