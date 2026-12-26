(function () {
  // Content lives in data/apps.json and data/site.json. In the editor's preview (?preview=1 inside an iframe),
  // the editor sends a draft instead, and text marked with data-edit can be edited in place.
  let APPS = [], SITE = {}, ASSETS = {};
  const PREVIEW = new URLSearchParams(location.search).has("preview") && window.parent !== window;
  const $ = (s) => document.querySelector(s);
  const ed = (path) => (PREVIEW ? ` data-edit="${path}"` : "");
  const src = (p) => ASSETS[p] || p;
  const idx = (a) => APPS.indexOf(a);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtSize = (b) => (b > 1048576 ? (b / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(b / 1024)) + " KB");
  // A bare "YYYY-MM-DD" parses as UTC midnight, which shows the previous day west of UTC; read it as local time.
  const fmtDate = (d) => new Date(/^\d{4}-\d{2}-\d{2}$/.test(d) ? d + "T00:00:00" : d).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  const appUrl = (a) => `app.html?id=${encodeURIComponent(a.id)}`;
  const ghUrl = (a) => `https://github.com/${a.repo}`;
  const iconHtml = (a) =>
    /\.(png|jpe?g|svg|webp|gif)$/i.test(a.icon || "") ? `<img src="${esc(src(a.icon))}" alt="">` : esc(a.icon || (a.name || "?")[0]);
  // Platform tags get a small greyscale icon in front of the name
  const TAG_ICONS = { windows: "assets/platforms/windows.svg", mac: "assets/platforms/mac.png", macos: "assets/platforms/mac.png" };
  const tagHtml = (t) => {
    const icon = TAG_ICONS[String(t).toLowerCase()];
    return icon ? `<span class="tag-icon"><img src="${icon}" alt="" width="12" height="12">${esc(t)}</span>` : `<span>${esc(t)}</span>`;
  };
  const tagsHtml = (a) => (a.tags || []).map(tagHtml).join("");

  // Latest release, cached per page load
  const relCache = {};
  function latestRelease(a) {
    if (a.downloadsPublic === false) return Promise.resolve(null);
    if (!relCache[a.repo]) {
      relCache[a.repo] = fetch(`https://api.github.com/repos/${a.repo}/releases/latest`, { headers: { Accept: "application/vnd.github+json" } })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => d && { ...d, assets: (d.assets || []).filter((x) => !/\.(sha256|sig|asc|ya?ml|blockmap)$/i.test(x.name)) })
        .catch(() => null);
    }
    return relCache[a.repo];
  }

  // App tile used on Home and Apps pages
  // Tiles show their tags on one line: the first 3, then a "+N" chip listing the rest on hover
  // Official store badges (unmodified artwork in assets/badges), from an app's optional storeLinks
  const STORE_BADGES = { "app-store": { src: "assets/badges/app-store.svg", alt: "Download on the App Store" } };
  function storeBadgesHtml(a) {
    const links = (a.storeLinks || []).filter((l) => l && l.url && STORE_BADGES[l.store]);
    return links.length ? `<div class="store-badges">${links.map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener"><img src="${STORE_BADGES[l.store].src}" alt="${STORE_BADGES[l.store].alt}" height="40"></a>`).join("")}</div>` : "";
  }
  function tileTagsHtml(a) {
    const tags = a.tags || [], shown = tags.slice(0, 3), rest = tags.slice(3);
    return shown.map(tagHtml).join("") +
      (rest.length ? `<span class="more" title="${esc(tags.join(", "))}">+${rest.length}</span>` : "");
  }
  function tile(a) {
    return `
      <a class="tile" href="${appUrl(a)}" data-app="${esc(a.id)}">
        <div class="tile-top">
          <div class="app-icon">${iconHtml(a)}</div>
          <div class="tile-body">
            <h3${ed(`apps.${idx(a)}.name`)}>${esc(a.name)}</h3>
            <p class="tagline"${ed(`apps.${idx(a)}.tagline`)}>${esc(a.tagline)}</p>
          </div>
        </div>
        <div class="tile-foot">
          <div class="tags">${tileTagsHtml(a)}</div>
          <span class="arrow" aria-hidden="true">→</span>
        </div>
        <span class="tile-version" data-repo="${esc(a.repo)}"></span>
      </a>`;
  }
  function fillVersions(root) {
    root.querySelectorAll(".tile-version").forEach((el) => {
      const tileEl = el.closest("[data-app]");
      const a = APPS.find((x) => x.id === (tileEl && tileEl.dataset.app));
      if (!a) return;
      // Apps with their own download links (no public GitHub releases) show the version from the catalog
      const own = () => { if (a.version && (a.downloads || []).length) el.textContent = "v" + String(a.version).replace(/^v/i, ""); };
      if (a.repo && a.downloadsPublic !== false) latestRelease(a).then((r) => (r ? (el.textContent = r.tag_name) : own()));
      else own();
    });
  }

  function renderHome() {
    const grid = $("#featured");
    const n = Number((SITE.featured || {}).count);
    grid.innerHTML = APPS.slice(0, Number.isFinite(n) && n > 0 ? n : 6).map(tile).join("");
    fillVersions(grid);
    $("#app-count").textContent = APPS.length;
  }

  function renderApps() {
    const grid = $("#app-grid");
    const input = $("#search");
    const draw = () => {
      const q = (input.value || "").trim().toLowerCase();
      const list = APPS.filter((a) => !q || [a.name, a.tagline, ...(a.tags || [])].join(" ").toLowerCase().includes(q));
      grid.innerHTML = list.length ? list.map(tile).join("") : `<p class="muted empty">No apps match “${esc(input.value)}”.</p>`;
      fillVersions(grid);
    };
    if (!input.dataset.bound) { input.addEventListener("input", draw); input.dataset.bound = "1"; }
    draw();
  }


  // Which system a release file installs on, from its extension (null for anything that isn't an installer)
  const INSTALLER_OS = (name) =>
    /\.(exe|msi|msix)$/i.test(name) ? "windows" : /\.(dmg|pkg)$/i.test(name) ? "mac" : /\.(appimage|deb|rpm)$/i.test(name) ? "linux" : null;
  const OS_NAMES = { windows: "Windows", mac: "Mac", linux: "Linux" };

  // Apps that list their own download links (not GitHub releases)
  function detectOS() {
    const ua = navigator.userAgent, p = navigator.platform || "";
    if (/iPhone|iPad|iPod/.test(ua) || (p === "MacIntel" && navigator.maxTouchPoints > 1)) return "iphone";
    if (/Android/.test(ua)) return "android";
    if (/Win/.test(p) || /Windows/.test(ua)) return "windows";
    if (/Mac/.test(p)) return "mac";
    return "other";
  }
  function renderDirect(a) {
    const os = detectOS();
    const list = a.downloads;
    const best = list.find((d) => (d.os || "").toLowerCase() === os) || list.find((d) => d.os === "web") || list[0];
    const btn = $("#dl");
    btn.textContent = best.button || `Download for ${best.platform}`;
    btn.href = best.url;
    if (best.download !== false && best.os !== "web" && best.os !== "iphone") btn.setAttribute("download", "");
    if (best.os === "web" || best.os === "iphone") { btn.target = "_blank"; btn.rel = "noopener"; }
    $("#dl-note").textContent = [a.version && `Version ${a.version}`, "Other platforms below"].filter(Boolean).join(" · ");
    if (a.version) $("#d-version").textContent = a.version;
    if (a.released) $("#d-date").textContent = fmtDate(a.released);
    $("#downloads").innerHTML = `<ul class="dl-list">${list.map((d) => `
      <li>
        <div><strong${ed(`apps.${idx(a)}.downloads.${list.indexOf(d)}.platform`)}>${esc(d.platform)}</strong>${d.note ? `<span class="muted small"${ed(`apps.${idx(a)}.downloads.${list.indexOf(d)}.note`)}>${esc(d.note)}</span>` : ""}</div>
        ${STORE_BADGES[d.store]
          ? `<a class="store-badge" href="${esc(d.url)}" target="_blank" rel="noopener"><img src="${STORE_BADGES[d.store].src}" alt="${STORE_BADGES[d.store].alt}" height="40"></a>`
          : `<a class="btn ${d === best ? "primary" : "ghost"}" href="${esc(d.url)}"${d.os === "web" || d.os === "iphone" ? ' target="_blank" rel="noopener"' : " download"}${ed(`apps.${idx(a)}.downloads.${list.indexOf(d)}.label`)}>${esc(d.label || "Download")}</a>`}
      </li>`).join("")}</ul>`;
  }

  function renderApp() {
    const id = new URLSearchParams(location.search).get("id");
    const a = APPS.find((x) => x.id === id);
    const main = $("#app-page");
    if (!a) {
      main.innerHTML = `<section class="notfound"><h1>App not found</h1><p class="muted">We couldn't find that app.</p><a class="btn primary" href="apps.html">Back to all apps</a></section>`;
      return;
    }
    document.title = `${a.name} · Redline Development`;
    const about = (a.about || []).filter(Boolean);
    const features = (a.features || []).filter(Boolean);
    const shots = (a.screenshots || []).filter((s) => s && s.src);
    const i = idx(a);
    main.innerHTML = `
      <a class="back" href="apps.html">← All apps</a>
      <section class="app-hero">
        <div class="app-icon xl">${iconHtml(a)}</div>
        <div class="app-hero-text">
          <h1${ed(`apps.${i}.name`)}>${esc(a.name)}</h1>
          <p class="lead"${ed(`apps.${i}.tagline`)}>${esc(a.tagline)}</p>
          <div class="tags">${tagsHtml(a)}</div>
        </div>
        <div class="app-hero-cta">
          <a class="btn primary lg" id="dl" href="#downloads-sec">Download</a>
          <span class="muted small" id="dl-note">Checking…</span>
        </div>
      </section>

      <div class="app-layout">
        <div class="app-main">
          <section class="shots-sec">
            <h2>Screenshots</h2>
            <div class="shots-wrap">
              <button type="button" class="shots-btn prev" data-dir="-1" aria-label="Previous screenshot" hidden>‹</button>
              ${shots.length
                ? `<div class="shots" aria-label="Screenshots">${shots.map((s) => `<figure><a href="${esc(src(s.src))}" target="_blank" rel="noopener"><img src="${esc(src(s.src))}" alt="${esc(s.caption || a.name)}"></a>${s.caption || PREVIEW ? `<figcaption${ed(`apps.${i}.screenshots.${a.screenshots.indexOf(s)}.caption`)}>${esc(s.caption)}</figcaption>` : ""}</figure>`).join("")}</div>`
                : `<div class="shots placeholder">${[1, 2, 3].map(() => `<figure><div class="shot-ph"><span>Screenshot coming soon</span></div></figure>`).join("")}</div>`}
              <button type="button" class="shots-btn next" data-dir="1" aria-label="Next screenshot" hidden>›</button>
            </div>
          </section>
          ${about.length ? `<section><h2>About this app</h2>${about.map((p) => `<p class="prose"${ed(`apps.${i}.about.${a.about.indexOf(p)}`)}>${esc(p)}</p>`).join("")}</section>` : ""}
          ${features.length ? `<section><h2>What it does</h2><ul class="features">${features.map((f) => `<li${ed(`apps.${i}.features.${a.features.indexOf(f)}`)}>${esc(f)}</li>`).join("")}</ul></section>` : ""}
          ${(a.sections || []).map((s, si) => `<section><h2${ed(`apps.${i}.sections.${si}.title`)}>${esc(s.title)}</h2>${(s.paragraphs || []).map((p, pi) => `<p class="prose"${ed(`apps.${i}.sections.${si}.paragraphs.${pi}`)}>${esc(p)}</p>`).join("")}${(s.bullets || []).length ? `<ul class="features">${s.bullets.map((b, bi) => `<li${ed(`apps.${i}.sections.${si}.bullets.${bi}`)}>${esc(b)}</li>`).join("")}</ul>` : ""}</section>`).join("")}
          <section id="downloads-sec">
            <h2>Downloads</h2>
            <div id="downloads" class="panel"><span class="muted">Checking latest release…</span></div>
          </section>
        </div>
        <aside class="app-side">
          <div class="panel">
            <h3>Details</h3>
            <dl>
              <dt>Version</dt><dd id="d-version"${a.downloadsPublic === false || (a.downloads || []).length ? ed(`apps.${i}.version`) : ""}>—</dd>
              <dt>Released</dt><dd id="d-date">—</dd>
              <dt>Category</dt><dd>${esc((a.tags || []).join(", ") || "—")}</dd>
            </dl>
            ${(a.links || []).length ? `<div class="side-links">${a.links.map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)}</a>`).join("")}</div>` : ""}
            ${a.downloadsPublic === false ? "" : `<div class="side-links">
              <a href="${ghUrl(a)}/releases">All releases</a>
              ${a.sourcePublic !== false ? `<a href="${ghUrl(a)}">Source code</a>` : ""}
            </div>`}
          </div>
          ${storeBadgesHtml(a)}
        </aside>
      </div>`;

    // Screenshot carousel: arrows scroll about one screenshot; each hides at its end, both hide when nothing overflows
    const strip = main.querySelector(".shots");
    const prev = main.querySelector(".shots-btn.prev"), next = main.querySelector(".shots-btn.next");
    if (strip && prev && next) {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
      // Snap points: the start of each screenshot, capped at the far end of the row
      const stops = () => {
        const max = strip.scrollWidth - strip.clientWidth;
        return [...strip.children].map((f) => Math.min(f.offsetLeft - strip.offsetLeft, max));
      };
      const update = () => {
        const media = strip.querySelector("img, .shot-ph");
        if (media && media.offsetHeight) strip.parentNode.style.setProperty("--btn-top", media.offsetHeight / 2 + "px");
        const max = strip.scrollWidth - strip.clientWidth;
        const last = Math.max(...stops());
        prev.hidden = strip.scrollLeft <= 2;
        next.hidden = max <= 2 || strip.scrollLeft >= last - 2;
      };
      // Remember where a click is heading, so quick repeated clicks keep advancing while a scroll is still animating
      let target = null, settle;
      const go = (dir) => {
        const list = stops(), x = target ?? strip.scrollLeft;
        const t = dir > 0 ? list.find((p) => p > x + 2) : [...list].reverse().find((p) => p < x - 2);
        if (t === undefined) return;
        target = t;
        strip.scrollTo({ left: t, behavior: reduce.matches ? "auto" : "smooth" });
      };
      strip.addEventListener("scroll", () => { clearTimeout(settle); settle = setTimeout(() => (target = null), 150); }, { passive: true });
      prev.addEventListener("click", () => go(-1));
      next.addEventListener("click", () => go(1));
      strip.addEventListener("scroll", update, { passive: true });
      window.addEventListener("resize", update);
      strip.querySelectorAll("img").forEach((img) => img.addEventListener("load", update));
      update();
    }

    // Screenshots open in an in-page viewer instead of a new tab
    if (strip) {
      const links = [...strip.querySelectorAll("figure > a")];
      const items = links.map((l) => ({ src: l.getAttribute("href"), caption: (l.parentNode.querySelector("figcaption") || {}).textContent || "" }));
      links.forEach((l, n) => l.addEventListener("click", (e) => {
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        openViewer(items, n, l);
      }));
    }

    if (a.downloads && a.downloads.length) { renderDirect(a); return; }
    latestRelease(a).then((r) => {
      const dl = $("#downloads");
      if (!r) {
        const btn = $("#dl");
        btn.textContent = "Coming soon";
        btn.classList.add("disabled");
        btn.removeAttribute("href");
        $("#dl-note").textContent = "No public release yet";
        // Nothing is out yet, so don't show a version or release date (the editor's preview still shows them to edit)
        if (PREVIEW) {
          if (a.version) $("#d-version").textContent = a.version;
          if (a.released) $("#d-date").textContent = fmtDate(a.released);
        } else {
          ["#d-version", "#d-date"].forEach((s) => { const dd = $(s); dd.previousElementSibling.hidden = dd.hidden = true; });
        }
        dl.innerHTML = a.downloadsPublic === false
          ? `<span class="muted">Downloads for ${esc(a.name)} aren't available yet. Check back soon.</span>`
          : `<span class="muted">No release is published yet. Check <a href="${ghUrl(a)}/releases">GitHub releases</a> for updates.</span>`;
        return;
      }
      // Installers in the release, by system. Update files (.yml, .blockmap) are already filtered out;
      // archives such as a Mac .zip are left out of the list whenever there's an installer to offer.
      const installers = r.assets.filter((x) => INSTALLER_OS(x.name));
      const systems = [...new Set(installers.map((x) => INSTALLER_OS(x.name)))];
      $("#d-version").textContent = r.tag_name;
      $("#d-date").textContent = fmtDate(r.published_at);
      if (systems.length > 1) {
        // One installer per system: the big button matches the visitor's system, and each system gets its own row
        const rows = systems.map((os) => ({ os, file: installers.find((x) => INSTALLER_OS(x.name) === os) }));
        const labels = a.platformLabels || {}, notes = a.platformNotes || {};
        const label = (os) => labels[os] || OS_NAMES[os];
        const best = rows.find((x) => x.os === detectOS()) || rows[0];
        const btn = $("#dl");
        btn.textContent = `Download for ${OS_NAMES[best.os]}`;
        btn.href = best.file.browser_download_url;
        $("#dl-note").textContent = `${r.tag_name} · ${fmtDate(r.published_at)} · Other systems below`;
        dl.innerHTML = `<ul class="dl-list">${rows.map((x) => `
          <li>
            <div><strong>${esc(label(x.os))}</strong><span class="muted small">${esc([`${x.file.name} · ${fmtSize(x.file.size)}`, notes[x.os]].filter(Boolean).join(". "))}</span></div>
            <a class="btn ${x === best ? "primary" : "ghost"}" href="${esc(x.file.browser_download_url)}">Download</a>
          </li>`).join("")}</ul>`;
        return;
      }
      // One installer (or none): the button gets it, else jumps to the file list
      const main = r.assets.length === 1 ? r.assets[0] : installers.length === 1 ? installers[0] : null;
      const files = installers.length ? installers : r.assets;
      $("#dl").href = main ? main.browser_download_url : "#downloads-sec";
      $("#dl-note").textContent = `${r.tag_name} · ${fmtDate(r.published_at)}`;
      dl.innerHTML = files.length
        ? `<ul class="assets">${files.map((x) => `<li><a href="${esc(x.browser_download_url)}">${esc(x.name)}</a><span class="muted">${fmtSize(x.size)}</span></li>`).join("")}</ul>`
        : `<span class="muted">This release has no files attached. See <a href="${esc(r.html_url)}">the release on GitHub</a>.</span>`;
    });
  }

  // Site-wide text (data-site="path.in.site.json") and theme colours/sizes from data/site.json
  const get = (obj, path) => path.split(".").reduce((o, k) => (o == null ? o : o[k]), obj);
  function applySite() {
    document.querySelectorAll("[data-site]").forEach((el) => {
      const v = get(SITE, el.dataset.site);
      if (typeof v === "string") el.textContent = v;
      if (PREVIEW) el.setAttribute("data-edit", "site." + el.dataset.site);
    });
    document.querySelectorAll("[data-site-placeholder]").forEach((el) => {
      const v = get(SITE, el.dataset.sitePlaceholder);
      if (typeof v === "string") el.placeholder = v;
    });
    const t = SITE.theme || {}, root = document.documentElement.style;
    const colors = { accent: "--red", accentLight: "--red-2", background: "--bg", surface: "--surface", surface2: "--surface-2", border: "--border", text: "--text", muted: "--muted", body: "--body" };
    Object.entries(colors).forEach(([k, v]) => (t[k] ? root.setProperty(v, t[k]) : root.removeProperty(v)));
    const px = { baseFontSize: "--font-size", headingMaxSize: "--h1-max", cardRadius: "--card-radius" };
    Object.entries(px).forEach(([k, v]) => (Number.isFinite(Number(t[k])) && t[k] !== "" ? root.setProperty(v, Number(t[k]) + "px") : root.removeProperty(v)));
  }

  const page = document.body.dataset.page;
  function renderAll() {
    applySite();
    ({ home: renderHome, apps: renderApps, app: renderApp }[page] || (() => {}))();
    if (PREVIEW) markEditable();
  }

  // Preview inside the editor: edit marked text in place and report each change to the editor
  function markEditable() {
    document.querySelectorAll("[data-edit]").forEach((el) => {
      if (el.dataset.editBound) return;
      el.dataset.editBound = "1";
      try { el.contentEditable = "plaintext-only"; } catch (e) { el.contentEditable = "true"; }
      if (el.contentEditable !== "plaintext-only") el.contentEditable = "true";
      el.spellcheck = true;
      el.addEventListener("input", () => parent.postMessage({ type: "redline-edit", path: el.dataset.edit, value: el.innerText.replace(/\n+$/, "") }, location.origin));
      el.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); el.blur(); } });
    });
  }
  if (PREVIEW) {
    document.documentElement.classList.add("rd-preview");
    document.addEventListener("click", (e) => {
      const link = e.target.closest("a[href]");
      if (!link) return;
      e.preventDefault();
      if (e.target.closest("[data-edit]")) return;
      const tile = e.target.closest("[data-app]");
      if (tile) parent.postMessage({ type: "redline-open-app", id: tile.dataset.app }, location.origin);
      else if (/apps\.html$/.test(link.getAttribute("href"))) parent.postMessage({ type: "redline-open-page", page: "apps" }, location.origin);
      else if (/index\.html$/.test(link.getAttribute("href"))) parent.postMessage({ type: "redline-open-page", page: "home" }, location.origin);
    }, true);
    window.addEventListener("message", (e) => {
      if (e.origin !== location.origin || !e.data || e.data.type !== "redline-draft") return;
      APPS = e.data.apps || []; SITE = e.data.site || {}; ASSETS = e.data.assets || {};
      const y = scrollY;
      renderAll();
      scrollTo(0, y);
    });
    parent.postMessage({ type: "redline-preview-ready", page }, location.origin);
  }

  // Screenshot viewer: a dialog over the page with the image fitted to the screen, its caption,
  // previous/next (buttons, arrow keys, swipe) and close (X, Esc, click outside the image)
  function openViewer(items, start, opener) {
    let n = start;
    const many = items.length > 1;
    const box = document.createElement("div");
    box.className = "viewer";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("aria-label", "Screenshot viewer");
    box.innerHTML = `
      <div class="viewer-bar"><span class="viewer-count" aria-live="polite"></span><button type="button" class="viewer-close" aria-label="Close">×</button></div>
      <div class="viewer-stage"><figure><img alt=""><figcaption></figcaption></figure></div>
      ${many ? `<button type="button" class="viewer-nav prev" aria-label="Previous screenshot">‹</button><button type="button" class="viewer-nav next" aria-label="Next screenshot">›</button>` : ""}`;
    const img = box.querySelector("img"), cap = box.querySelector("figcaption"), count = box.querySelector(".viewer-count");
    const show = (i) => {
      n = (i + items.length) % items.length;
      img.src = items[n].src;
      img.alt = items[n].caption || "Screenshot";
      cap.textContent = items[n].caption;
      cap.hidden = !items[n].caption;
      count.textContent = many ? `${n + 1} / ${items.length}` : "";
      // Load the neighbours so moving between screenshots is instant
      if (many) [n + 1, n - 1].forEach((k) => { new Image().src = items[(k + items.length) % items.length].src; });
    };
    const close = () => {
      document.removeEventListener("keydown", onKey, true);
      box.remove();
      document.documentElement.classList.remove("viewer-open");
      document.body.style.paddingRight = "";
      if (opener) opener.focus({ preventScroll: true });
    };
    const onKey = (e) => {
      if (e.key === "Escape") { e.preventDefault(); close(); }
      else if (many && e.key === "ArrowRight") { e.preventDefault(); show(n + 1); }
      else if (many && e.key === "ArrowLeft") { e.preventDefault(); show(n - 1); }
      else if (e.key === "Tab") {
        // Keep keyboard focus inside the viewer
        const f = [...box.querySelectorAll("button")];
        const i = f.indexOf(document.activeElement);
        e.preventDefault();
        f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
      }
    };
    box.querySelector(".viewer-close").addEventListener("click", close);
    if (many) {
      box.querySelector(".viewer-nav.prev").addEventListener("click", () => show(n - 1));
      box.querySelector(".viewer-nav.next").addEventListener("click", () => show(n + 1));
    }
    // A click anywhere but the image, its caption or a button closes
    box.addEventListener("click", (e) => { if (!e.target.closest("img, figcaption, button")) close(); });
    // Swipe left or right on touch screens
    let sx = null, sy = 0;
    box.addEventListener("touchstart", (e) => { if (e.touches.length === 1) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; } }, { passive: true });
    box.addEventListener("touchend", (e) => {
      if (sx === null || !many) return;
      const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
      sx = null;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) show(n + (dx < 0 ? 1 : -1));
    });
    // Stop the page scrolling behind, without the layout jumping where a scrollbar disappears
    const gap = window.innerWidth - document.documentElement.clientWidth;
    if (gap > 0) document.body.style.paddingRight = gap + "px";
    document.documentElement.classList.add("viewer-open");
    show(n);
    document.body.appendChild(box);
    document.addEventListener("keydown", onKey, true);
    box.querySelector(".viewer-close").focus();
  }

  // Shared bits
  document.querySelectorAll("[data-year]").forEach((el) => (el.textContent = new Date().getFullYear()));
  document.querySelectorAll(`.nav nav a[data-nav="${page === "app" ? "apps" : page}"]`).forEach((el) => el.classList.add("active"));
  if (!PREVIEW) {
    const load = (f) => fetch(f, { cache: "no-cache" }).then((r) => { if (!r.ok) throw new Error(f + " " + r.status); return r.json(); });
    Promise.all([load("data/apps.json"), load("data/site.json").catch(() => ({}))])
      .then(([apps, site]) => { APPS = apps; SITE = site; renderAll(); })
      .catch(() => {
        const box = $("#featured") || $("#app-grid") || $("#app-page");
        if (box) box.innerHTML = `<p class="muted">Couldn't load the app list. Please refresh the page.</p>`;
      });
  }
})();
