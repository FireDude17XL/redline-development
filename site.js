(function () {
  const APPS = window.REDLINE_APPS || [];
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtSize = (b) => (b > 1048576 ? (b / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(b / 1024)) + " KB");
  // A bare "YYYY-MM-DD" parses as UTC midnight, which shows the previous day west of UTC; read it as local time.
  const fmtDate = (d) => new Date(/^\d{4}-\d{2}-\d{2}$/.test(d) ? d + "T00:00:00" : d).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  const appUrl = (a) => `app.html?id=${encodeURIComponent(a.id)}`;
  const ghUrl = (a) => `https://github.com/${a.repo}`;
  const iconHtml = (a) =>
    /\.(png|jpe?g|svg|webp|gif)$/i.test(a.icon || "") ? `<img src="${esc(a.icon)}" alt="">` : esc(a.icon || a.name[0]);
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
        .then((d) => d && { ...d, assets: (d.assets || []).filter((x) => !/\.(sha256|sig|asc)$/i.test(x.name)) })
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
      <a class="tile" href="${appUrl(a)}">
        <div class="tile-top">
          <div class="app-icon">${iconHtml(a)}</div>
          <div class="tile-body">
            <h3>${esc(a.name)}</h3>
            <p class="tagline">${esc(a.tagline)}</p>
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
      const a = APPS.find((x) => x.repo === el.dataset.repo);
      if (a && a.repo) latestRelease(a).then((r) => { if (r) el.textContent = r.tag_name; });
    });
  }

  function renderHome() {
    const grid = $("#featured");
    grid.innerHTML = APPS.slice(0, 6).map(tile).join("");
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
    input.addEventListener("input", draw);
    draw();
  }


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
        <div><strong>${esc(d.platform)}</strong>${d.note ? `<span class="muted small">${esc(d.note)}</span>` : ""}</div>
        ${STORE_BADGES[d.store]
          ? `<a class="store-badge" href="${esc(d.url)}" target="_blank" rel="noopener"><img src="${STORE_BADGES[d.store].src}" alt="${STORE_BADGES[d.store].alt}" height="40"></a>`
          : `<a class="btn ${d === best ? "primary" : "ghost"}" href="${esc(d.url)}"${d.os === "web" || d.os === "iphone" ? ' target="_blank" rel="noopener"' : " download"}>${esc(d.label || "Download")}</a>`}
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
    main.innerHTML = `
      <a class="back" href="apps.html">← All apps</a>
      <section class="app-hero">
        <div class="app-icon xl">${iconHtml(a)}</div>
        <div class="app-hero-text">
          <h1>${esc(a.name)}</h1>
          <p class="lead">${esc(a.tagline)}</p>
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
                ? `<div class="shots" aria-label="Screenshots">${shots.map((s) => `<figure><a href="${esc(s.src)}" target="_blank" rel="noopener"><img src="${esc(s.src)}" alt="${esc(s.caption || a.name)}"></a>${s.caption ? `<figcaption>${esc(s.caption)}</figcaption>` : ""}</figure>`).join("")}</div>`
                : `<div class="shots placeholder">${[1, 2, 3].map(() => `<figure><div class="shot-ph"><span>Screenshot coming soon</span></div></figure>`).join("")}</div>`}
              <button type="button" class="shots-btn next" data-dir="1" aria-label="Next screenshot" hidden>›</button>
            </div>
          </section>
          ${about.length ? `<section><h2>About this app</h2>${about.map((p) => `<p class="prose">${esc(p)}</p>`).join("")}</section>` : ""}
          ${features.length ? `<section><h2>What it does</h2><ul class="features">${features.map((f) => `<li>${esc(f)}</li>`).join("")}</ul></section>` : ""}
          ${(a.sections || []).map((s) => `<section><h2>${esc(s.title)}</h2>${(s.paragraphs || []).map((p) => `<p class="prose">${esc(p)}</p>`).join("")}${(s.bullets || []).length ? `<ul class="features">${s.bullets.map((b) => `<li>${esc(b)}</li>`).join("")}</ul>` : ""}</section>`).join("")}
          <section id="downloads-sec">
            <h2>Downloads</h2>
            <div id="downloads" class="panel"><span class="muted">Checking latest release…</span></div>
          </section>
        </div>
        <aside class="app-side">
          <div class="panel">
            <h3>Details</h3>
            <dl>
              <dt>Version</dt><dd id="d-version">—</dd>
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

    if (a.downloads && a.downloads.length) { renderDirect(a); return; }
    latestRelease(a).then((r) => {
      const dl = $("#downloads");
      if (!r) {
        const btn = $("#dl");
        btn.textContent = "Coming soon";
        btn.classList.add("disabled");
        btn.removeAttribute("href");
        $("#dl-note").textContent = "No public release yet";
        if (a.version) $("#d-version").textContent = a.version;
        if (a.released) $("#d-date").textContent = fmtDate(a.released);
        dl.innerHTML = a.downloadsPublic === false
          ? `<span class="muted">Downloads for ${esc(a.name)} aren't available yet. Check back soon.</span>`
          : `<span class="muted">No release is published yet. Check <a href="${ghUrl(a)}/releases">GitHub releases</a> for updates.</span>`;
        return;
      }
      $("#dl").href = r.assets.length === 1 ? r.assets[0].browser_download_url : "#downloads-sec";
      $("#d-version").textContent = r.tag_name;
      $("#d-date").textContent = fmtDate(r.published_at);
      $("#dl-note").textContent = `${r.tag_name} · ${fmtDate(r.published_at)}`;
      dl.innerHTML = r.assets.length
        ? `<ul class="assets">${r.assets.map((x) => `<li><a href="${esc(x.browser_download_url)}">${esc(x.name)}</a><span class="muted">${fmtSize(x.size)}</span></li>`).join("")}</ul>`
        : `<span class="muted">This release has no files attached. See <a href="${esc(r.html_url)}">the release on GitHub</a>.</span>`;
    });
  }

  // Shared bits
  document.querySelectorAll("[data-year]").forEach((el) => (el.textContent = new Date().getFullYear()));
  const page = document.body.dataset.page;
  document.querySelectorAll(`.nav nav a[data-nav="${page === "app" ? "apps" : page}"]`).forEach((el) => el.classList.add("active"));
  ({ home: renderHome, apps: renderApps, app: renderApp }[page] || (() => {}))();
})();
