// Redline Development website editor.
// Content lives in data/apps.json and data/site.json. The editor loads them from GitHub with the
// visitor's own fine-grained token (kept only in this browser's localStorage), shows the real pages
// in a preview iframe, and publishes every change as one commit to main through the GitHub REST API.
(function () {
  "use strict";
  const OWNER = "FireDude17XL", REPO = "redline-development", BRANCH = "main";
  const API = "https://api.github.com";
  const TOKEN_KEY = "redline-editor-token", DRAFT_KEY = "redline-editor-draft";
  const FILES = { apps: "data/apps.json", site: "data/site.json" };
  const THEME_DEFAULTS = { accent: "#e11d2e", accentLight: "#ff4757", background: "#0b0b0d", surface: "#141418", surface2: "#1c1c22", border: "#2a2a32", text: "#f2f2f4", muted: "#9a9aa6", body: "#cfcfd6", baseFontSize: 16, headingMaxSize: 64, cardRadius: 16 };

  const $ = (s, r = document) => r.querySelector(s);
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const fmt = (x) => JSON.stringify(x, null, 2) + "\n";
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const slug = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "app";

  let token = "";
  let orig = null;          // { apps, site, head, shas: { apps, site } } as loaded from GitHub
  let draft = null;         // { apps, site } being edited
  let assets = {};          // new images not yet published: path -> { dataUrl, b64 }
  let tab = "site", selApp = 0, page = "home";

  // ── storage (every access guarded: private windows can throw) ──
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} },
  };

  // ── GitHub API ──
  async function gh(path, opts = {}) {
    const res = await fetch(API + path, {
      ...opts,
      headers: { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", Authorization: "Bearer " + token, ...(opts.body ? { "Content-Type": "application/json" } : {}), ...(opts.headers || {}) },
      cache: "no-store",
    });
    if (!res.ok) {
      const err = new Error(await res.text().then((t) => { try { return JSON.parse(t).message || t; } catch (e) { return t; } }));
      err.status = res.status;
      throw err;
    }
    return res.status === 204 ? null : res.json();
  }
  const repoPath = (p) => `/repos/${OWNER}/${REPO}${p}`;
  const decode = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, "")), (c) => c.charCodeAt(0)));
  async function getFile(path, ref) {
    const f = await gh(repoPath(`/contents/${path}?ref=${encodeURIComponent(ref)}`));
    return { text: decode(f.content), sha: f.sha };
  }
  function explain(e) {
    if (e.status === 401) return "GitHub rejected the token (expired or revoked). Sign out and sign in with a new one.";
    if (e.status === 403) return "The token isn't allowed to do that. It needs Contents: Read and write on " + OWNER + "/" + REPO + ".";
    if (e.status === 404) return "GitHub couldn't find the repository with this token. Check that the token has access to " + OWNER + "/" + REPO + ".";
    if (e.conflict) return e.message;
    return "GitHub error" + (e.status ? " " + e.status : "") + ": " + e.message;
  }

  // ── sign in ──
  async function verifyToken(t) {
    token = t;
    const r = await gh(repoPath(""));
    if (!r.permissions || !r.permissions.push) { const e = new Error("no write"); e.status = 403; throw e; }
  }
  $("#signin-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const t = $("#token").value.trim();
    $("#signin-error").textContent = "Checking…";
    try {
      await verifyToken(t);
      store.set(TOKEN_KEY, t);
      $("#token").value = "";
      $("#signin-error").textContent = "";
      await openEditor();
    } catch (err) {
      token = "";
      $("#signin-error").textContent = explain(err);
    }
  });
  $("#signout").addEventListener("click", () => {
    if (isDirty() && !confirm("Sign out? Your unpublished changes stay saved in this browser as a draft.")) return;
    store.del(TOKEN_KEY);
    token = "";
    $("#editor").hidden = true;
    $("#signin").hidden = false;
  });

  // ── load ──
  async function loadContent() {
    const ref = await gh(repoPath(`/git/ref/heads/${BRANCH}`));
    const head = ref.object.sha;
    const [a, s] = await Promise.all([getFile(FILES.apps, head), getFile(FILES.site, head)]);
    orig = { apps: JSON.parse(a.text), site: JSON.parse(s.text), head, shas: { apps: a.sha, site: s.sha } };
    draft = { apps: clone(orig.apps), site: clone(orig.site) };
    assets = {};
    const saved = store.get(DRAFT_KEY);
    if (saved) {
      try {
        const d = JSON.parse(saved);
        const differs = fmt(d.apps) !== fmt(orig.apps) || fmt(d.site) !== fmt(orig.site);
        const stale = d.head !== head;
        if (differs && confirm("Restore your unpublished changes from last time?" + (stale ? "\n\nThe site was changed since then; restoring keeps your version of anything you edited." : ""))) {
          draft = { apps: d.apps, site: d.site };
          assets = d.assets || {};
        } else store.del(DRAFT_KEY);
      } catch (e) { store.del(DRAFT_KEY); }
    }
  }
  async function openEditor() {
    $("#signin").hidden = true;
    $("#editor").hidden = false;
    setStatus("Loading…");
    try {
      await loadContent();
    } catch (err) {
      setStatus("");
      $("#editor").hidden = true;
      $("#signin").hidden = false;
      $("#signin-error").textContent = explain(err);
      return;
    }
    renderPageSelect();
    renderPanel();
    loadPreview();
    changed(false);
  }

  // ── state helpers ──
  function getPath(obj, path) { return path.split(".").reduce((o, k) => (o == null ? o : o[k]), obj); }
  function setPath(obj, path, value) {
    const keys = path.split(".");
    let o = obj;
    keys.slice(0, -1).forEach((k, i) => { if (o[k] == null) o[k] = /^\d+$/.test(keys[i + 1]) ? [] : {}; o = o[k]; });
    o[keys[keys.length - 1]] = value;
  }
  function isDirty() { return !!draft && (fmt(draft.apps) !== fmt(orig.apps) || fmt(draft.site) !== fmt(orig.site)); }
  function setStatus(text, cls = "") { const s = $("#status"); s.textContent = text; s.className = "status " + cls; }
  let previewTimer;
  function changed(refreshPreview = true) {
    const dirty = isDirty();
    $("#publish").disabled = !dirty;
    $("#undo").disabled = !dirty && !Object.keys(assets).length;
    setStatus(dirty ? "Unpublished changes" : "No changes", dirty ? "dirty" : "");
    if (dirty) store.set(DRAFT_KEY, JSON.stringify({ head: orig.head, apps: draft.apps, site: draft.site, assets })) || store.set(DRAFT_KEY, JSON.stringify({ head: orig.head, apps: draft.apps, site: draft.site }));
    else store.del(DRAFT_KEY);
    if (refreshPreview) { clearTimeout(previewTimer); previewTimer = setTimeout(sendDraft, 200); }
  }
  // "field changed" from a panel input: write to the draft and refresh the preview
  function bindInput(el, path, parse = (v) => v) {
    el.dataset.path = path;
    el.addEventListener("input", () => { setPath(draft, path, parse(el.type === "checkbox" ? el.checked : el.value)); changed(); });
  }

  // ── preview ──
  const frame = $("#preview");
  function previewUrl() {
    if (page === "home") return "index.html?preview=1";
    if (page === "apps") return "apps.html?preview=1";
    return "app.html?preview=1&id=" + encodeURIComponent(page.slice(4));
  }
  function loadPreview() { frame.src = previewUrl(); }
  function sendDraft() {
    if (!frame.contentWindow || !draft) return;
    const map = {};
    Object.entries(assets).forEach(([p, a]) => (map[p] = a.dataUrl));
    frame.contentWindow.postMessage({ type: "redline-draft", apps: draft.apps, site: draft.site, assets: map }, location.origin);
  }
  window.addEventListener("message", (e) => {
    if (e.origin !== location.origin || e.source !== frame.contentWindow || !e.data) return;
    const m = e.data;
    if (m.type === "redline-preview-ready") sendDraft();
    if (m.type === "redline-edit" && typeof m.path === "string" && /^(apps|site)\./.test(m.path)) {
      setPath(draft, m.path, m.value);
      const input = document.querySelector(`[data-path="${CSS.escape(m.path)}"]`);
      if (input && input.value !== m.value) input.value = m.value;
      if (/^apps\.\d+\.name$/.test(m.path)) { renderPageSelect(); if (tab === "apps") renderAppsList(); }
      changed(false);
    }
    if (m.type === "redline-open-app") {
      const i = draft.apps.findIndex((a) => a.id === m.id);
      if (i >= 0) { selApp = i; setPage("app:" + m.id); if (tab === "apps") renderPanel(); }
    }
    if (m.type === "redline-open-page") setPage(m.page);
  });
  function renderPageSelect() {
    const sel = $("#page-select");
    sel.innerHTML = `<option value="home">Home page</option><option value="apps">Apps page</option>` +
      draft.apps.map((a) => `<option value="app:${esc(a.id)}">App: ${esc(a.name || a.id)}</option>`).join("");
    if (![...sel.options].some((o) => o.value === page)) page = "home";
    sel.value = page;
  }
  $("#page-select").addEventListener("change", (e) => setPage(e.target.value));
  function setPage(p) { page = p; $("#page-select").value = p; loadPreview(); }
  $("#phone").addEventListener("change", (e) => $("#editor").classList.toggle("phone", e.target.checked));

  // ── tabs ──
  document.querySelectorAll(".tabs button").forEach((b) => b.addEventListener("click", () => { tab = b.dataset.tab; renderPanel(); }));
  function renderPanel() {
    document.querySelectorAll(".tabs button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === tab)));
    const p = $("#panel");
    p.innerHTML = "";
    ({ site: renderSiteTab, apps: renderAppsTab, theme: renderThemeTab })[tab](p);
  }

  // ── small form builders ──
  function el(html) { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; }
  function textField(parent, label, path, { multiline = false, placeholder = "", type = "text", note = "" } = {}) {
    const f = el(`<label class="field"><span>${esc(label)}</span>${multiline ? "<textarea></textarea>" : `<input type="${type}">`}${note ? `<small class="note">${esc(note)}</small>` : ""}</label>`);
    const input = f.querySelector("input,textarea");
    input.value = getPath(draft, path) ?? "";
    input.placeholder = placeholder;
    bindInput(input, path, type === "number" ? (v) => (v === "" ? "" : Number(v)) : (v) => v);
    parent.appendChild(f);
    return input;
  }
  function heading(parent, text) { parent.appendChild(el(`<h3>${esc(text)}</h3>`)); }
  function move(arr, i, d) { const j = i + d; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; }
  function itemTools(arr, i, rerender) {
    const t = el(`<div class="tools"><button type="button" class="icon-btn" title="Move up" aria-label="Move up">↑</button><button type="button" class="icon-btn" title="Move down" aria-label="Move down">↓</button><button type="button" class="icon-btn danger" title="Remove" aria-label="Remove">✕</button></div>`);
    const [up, down, del] = t.querySelectorAll("button");
    up.disabled = i === 0; down.disabled = i === arr.length - 1;
    up.onclick = () => { move(arr, i, -1); changed(); rerender(); };
    down.onclick = () => { move(arr, i, 1); changed(); rerender(); };
    del.onclick = () => { arr.splice(i, 1); changed(); rerender(); };
    return t;
  }
  // A list of strings at `path` (features, paragraphs, bullets)
  function stringList(parent, label, path, { multiline = true, addLabel = "Add" } = {}) {
    if (label) heading(parent, label);
    const box = el(`<div class="list"></div>`);
    parent.appendChild(box);
    const draw = () => {
      box.innerHTML = "";
      let arr = getPath(draft, path);
      if (!Array.isArray(arr)) { arr = []; }
      arr.forEach((v, i) => {
        const it = el(`<div class="item">${multiline ? "<textarea rows='2'></textarea>" : "<input type='text'>"}</div>`);
        const input = it.firstElementChild;
        input.value = v;
        bindInput(input, `${path}.${i}`);
        it.appendChild(itemTools(arr, i, draw));
        box.appendChild(it);
      });
      const add = el(`<button type="button" class="btn ghost small">+ ${esc(addLabel)}</button>`);
      add.onclick = () => { const a = Array.isArray(getPath(draft, path)) ? getPath(draft, path) : (setPath(draft, path, []), getPath(draft, path)); a.push(""); changed(); draw(); const last = box.querySelectorAll("textarea,input"); last[last.length - 1]?.focus(); };
      box.appendChild(add);
    };
    draw();
  }
  // A list of objects at `path` with the given fields
  function objectList(parent, label, path, fields, { addLabel = "Add", blank = {} } = {}) {
    heading(parent, label);
    const box = el(`<div class="list"></div>`);
    parent.appendChild(box);
    const draw = () => {
      box.innerHTML = "";
      const arr = getPath(draft, path) || [];
      arr.forEach((obj, i) => {
        const sub = el(`<div class="sub"></div>`);
        fields.forEach((f) => {
          if (f.options) {
            const w = el(`<label class="field"><span>${esc(f.label)}</span><select>${f.options.map((o) => `<option value="${esc(o[0])}">${esc(o[1])}</option>`).join("")}</select></label>`);
            const s = w.querySelector("select");
            s.value = obj[f.key] ?? "";
            s.dataset.path = `${path}.${i}.${f.key}`;
            s.addEventListener("change", () => { if (s.value) obj[f.key] = s.value; else delete obj[f.key]; changed(); });
            sub.appendChild(w);
          } else textField(sub, f.label, `${path}.${i}.${f.key}`, { placeholder: f.placeholder || "", multiline: !!f.multiline });
        });
        const tools = itemTools(arr, i, draw);
        tools.style.flexDirection = "row";
        sub.appendChild(tools);
        box.appendChild(sub);
      });
      const add = el(`<button type="button" class="btn ghost small">+ ${esc(addLabel)}</button>`);
      add.onclick = () => { if (!Array.isArray(getPath(draft, path))) setPath(draft, path, []); getPath(draft, path).push(clone(blank)); changed(); draw(); };
      box.appendChild(add);
    };
    draw();
  }

  // ── Site tab ──
  function renderSiteTab(p) {
    heading(p, "Home page");
    textField(p, "Headline, line 1", "site.hero.titleLine1");
    textField(p, "Headline, line 2 (red)", "site.hero.titleLine2");
    textField(p, "Intro", "site.hero.lead", { multiline: true });
    textField(p, "Button", "site.hero.button");
    heading(p, "Featured apps");
    textField(p, "Section title", "site.featured.title");
    textField(p, "How many apps to feature", "site.featured.count", { type: "number", note: "The first apps in the Apps tab order are featured." });
    textField(p, "\u201cView all\u201d link", "site.featured.viewAll");
    heading(p, "About section");
    textField(p, "Title", "site.about.title");
    textField(p, "Text", "site.about.text", { multiline: true });
    heading(p, "Apps page");
    textField(p, "Title", "site.appsPage.title");
    textField(p, "Intro", "site.appsPage.lead", { multiline: true });
    textField(p, "Search box hint", "site.appsPage.searchPlaceholder");
    heading(p, "Footer");
    textField(p, "Text after \u00a9 year", "site.footer.text");
  }

  // ── Theme tab ──
  function renderThemeTab(p) {
    if (!draft.site.theme) draft.site.theme = clone(THEME_DEFAULTS);
    const t = draft.site.theme;
    p.appendChild(el(`<p class="note">Changes show in the preview right away and go live when you publish.</p>`));
    heading(p, "Colours");
    const colors = [["accent", "Accent (buttons, highlights)"], ["accentLight", "Accent, lighter (links, hover)"], ["background", "Page background"], ["surface", "Cards and panels"], ["surface2", "Tags and inputs"], ["border", "Borders"], ["text", "Headings and main text"], ["body", "Paragraph text"], ["muted", "Secondary text"]];
    colors.forEach(([k, label]) => {
      const row = el(`<label class="field"><span>${esc(label)}</span><div class="row"><input type="color"><input type="text" spellcheck="false"></div></label>`);
      const [c, txt] = row.querySelectorAll("input");
      c.value = t[k] || THEME_DEFAULTS[k];
      txt.value = t[k] || THEME_DEFAULTS[k];
      c.style.flex = "none";
      c.addEventListener("input", () => { t[k] = c.value; txt.value = c.value; changed(); });
      txt.addEventListener("input", () => { if (/^#[0-9a-f]{6}$/i.test(txt.value)) { t[k] = txt.value; c.value = txt.value; changed(); } });
      p.appendChild(row);
    });
    heading(p, "Sizes");
    [["baseFontSize", "Body text size (px)", 13, 20], ["headingMaxSize", "Largest headline size (px)", 36, 96], ["cardRadius", "Card corner radius (px)", 0, 32]].forEach(([k, label, min, max]) => {
      const row = el(`<label class="field"><span>${esc(label)}</span><div class="row"><input type="range" min="${min}" max="${max}" step="1"><input type="number" min="${min}" max="${max}" style="flex:none;width:72px"></div></label>`);
      const [r, n] = row.querySelectorAll("input");
      r.value = n.value = t[k] ?? THEME_DEFAULTS[k];
      const set = (v) => { t[k] = Number(v); r.value = n.value = v; changed(); };
      r.addEventListener("input", () => set(r.value));
      n.addEventListener("input", () => { if (n.value !== "") set(n.value); });
      p.appendChild(row);
    });
    const reset = el(`<button type="button" class="btn ghost">Reset theme to the original look</button>`);
    reset.onclick = () => { draft.site.theme = clone(THEME_DEFAULTS); changed(); renderPanel(); };
    p.appendChild(reset);
  }

  // ── Apps tab ──
  let appsListBox;
  function renderAppsList() {
    if (!appsListBox) return;
    appsListBox.innerHTML = "";
    draft.apps.forEach((a, i) => {
      const iconSrc = a.icon && /\.(png|jpe?g|svg|webp|gif)$/i.test(a.icon) ? (assets[a.icon]?.dataUrl || a.icon) : "";
      const it = el(`<div class="item${i === selApp ? " sel" : ""}">${iconSrc ? `<img src="${esc(iconSrc)}" alt="">` : `<img alt="">`}<span class="name">${esc(a.name || a.id || "Untitled")}</span></div>`);
      it.onclick = (e) => { if (e.target.closest(".tools")) return; selApp = i; setPage("app:" + a.id); renderPanel(); };
      const tools = itemTools(draft.apps, i, () => { renderPageSelect(); renderPanel(); });
      const del = tools.querySelector(".danger");
      del.onclick = () => {
        if (!confirm(`Remove ${a.name || a.id} from the website? Its page will stop working when you publish.`)) return;
        draft.apps.splice(i, 1);
        selApp = Math.min(selApp, draft.apps.length - 1);
        if (page === "app:" + a.id) setPage("apps");
        changed(); renderPageSelect(); renderPanel();
      };
      it.appendChild(tools);
      appsListBox.appendChild(it);
    });
  }
  function renderAppsTab(p) {
    heading(p, "Apps (in display order)");
    appsListBox = el(`<div class="list apps-list"></div>`);
    p.appendChild(appsListBox);
    renderAppsList();
    const add = el(`<button type="button" class="btn ghost small">+ Add app</button>`);
    add.onclick = () => {
      const name = prompt("Name of the new app?");
      if (!name) return;
      let id = slug(name), n = 2;
      while (draft.apps.some((a) => a.id === id)) id = slug(name) + "-" + n++;
      draft.apps.push({ id, name, repo: "", downloadsPublic: false, sourcePublic: false, tagline: "", tags: [], icon: name.slice(0, 2), version: "", about: [], features: [], screenshots: [] });
      selApp = draft.apps.length - 1;
      changed(); renderPageSelect(); setPage("app:" + id); renderPanel();
    };
    p.appendChild(add);
    const a = draft.apps[selApp];
    if (!a) return;
    const base = `apps.${selApp}`;
    p.appendChild(el(`<hr style="border:0;border-top:1px solid var(--border);margin:16px 0">`));
    heading(p, a.name || "App");
    textField(p, "Name", `${base}.name`).addEventListener("input", () => { renderPageSelect(); renderAppsList(); });
    // The id only changes when the field is left, so the preview doesn't lose the page while typing
    const idField = el(`<label class="field"><span>Page id (used in the link app.html?id=…)</span><input type="text" spellcheck="false">${orig.apps.some((o) => o.id === a.id) ? `<small class="note">Changing this breaks existing links to the page.</small>` : ""}</label>`);
    const idInput = idField.querySelector("input");
    idInput.value = a.id;
    idInput.addEventListener("change", () => {
      let id = slug(idInput.value);
      if (draft.apps.some((x, j) => j !== selApp && x.id === id)) { alert("Another app already uses that id."); id = a.id; }
      idInput.value = id; a.id = id; changed(); renderPageSelect(); setPage("app:" + id);
    });
    p.appendChild(idField);
    textField(p, "Tagline", `${base}.tagline`, { multiline: true });
    const tags = el(`<label class="field"><span>Tags (comma separated)</span><input type="text"></label>`);
    const tagIn = tags.querySelector("input");
    tagIn.value = (a.tags || []).join(", ");
    tagIn.addEventListener("input", () => { a.tags = tagIn.value.split(",").map((s) => s.trim()).filter(Boolean); changed(); });
    p.appendChild(tags);
    const row = el(`<div class="row"></div>`);
    p.appendChild(row);
    textField(row, "Version", `${base}.version`);
    textField(row, "Released", `${base}.released`, { type: "date" });

    // icon
    heading(p, "Icon");
    const ip = el(`<div class="icon-preview"><img alt=""><div><label class="btn ghost small file-btn">Upload image<input type="file" accept="image/*"></label><p class="note" style="margin:6px 0 0">Square images work best. Saved as a 256 px PNG.</p></div></div>`);
    const iimg = ip.querySelector("img");
    const showIcon = () => { iimg.src = a.icon && /\.(png|jpe?g|svg|webp|gif)$/i.test(a.icon) ? (assets[a.icon]?.dataUrl || a.icon) : ""; };
    showIcon();
    ip.querySelector("input").addEventListener("change", async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try {
        const out = await processImage(f, { square: 256 });
        const path = `assets/apps/${a.id}/icon-${Date.now().toString(36)}.${out.ext}`;
        assets[path] = out;
        a.icon = path;
        showIcon(); renderAppsList(); changed();
      } catch (err) { alert("Couldn't read that image: " + err.message); }
    });
    p.appendChild(ip);

    stringList(p, "About this app (paragraphs)", `${base}.about`, { addLabel: "Add paragraph" });
    stringList(p, "What it does (features)", `${base}.features`, { addLabel: "Add feature" });

    // screenshots
    heading(p, "Screenshots");
    const shotBox = el(`<div class="list"></div>`);
    p.appendChild(shotBox);
    const drawShots = () => {
      shotBox.innerHTML = "";
      if (!Array.isArray(a.screenshots)) a.screenshots = [];
      a.screenshots.forEach((s, i) => {
        const it = el(`<div class="shot"><img alt=""><div class="grow"><input type="text" placeholder="Caption"></div></div>`);
        it.querySelector("img").src = assets[s.src]?.dataUrl || s.src;
        const cap = it.querySelector("input");
        cap.value = s.caption || "";
        bindInput(cap, `${base}.screenshots.${i}.caption`);
        it.appendChild(itemTools(a.screenshots, i, drawShots));
        shotBox.appendChild(it);
      });
      const up = el(`<label class="btn ghost small file-btn">+ Add screenshots<input type="file" accept="image/*" multiple></label>`);
      up.querySelector("input").addEventListener("change", async (e) => {
        const files = [...e.target.files];
        for (const [n, f] of files.entries()) {
          try {
            const out = await processImage(f, { maxWidth: 1600 });
            const path = `assets/apps/${a.id}/screenshots/${Date.now().toString(36)}-${n + 1}.${out.ext}`;
            assets[path] = out;
            a.screenshots.push({ src: path, caption: "" });
          } catch (err) { alert(`Couldn't read ${f.name}: ${err.message}`); }
        }
        changed(); drawShots();
      });
      shotBox.appendChild(up);
    };
    drawShots();

    // other sections (e.g. Requirements)
    heading(p, "More sections (e.g. Requirements)");
    const secBox = el(`<div></div>`);
    p.appendChild(secBox);
    const drawSecs = () => {
      secBox.innerHTML = "";
      if (!Array.isArray(a.sections)) a.sections = [];
      a.sections.forEach((s, si) => {
        const sub = el(`<div class="sub"></div>`);
        textField(sub, "Section title", `${base}.sections.${si}.title`);
        stringList(sub, "", `${base}.sections.${si}.paragraphs`, { addLabel: "Add paragraph" });
        sub.appendChild(el(`<p class="note" style="margin:4px 0">Bullet points</p>`));
        stringList(sub, "", `${base}.sections.${si}.bullets`, { addLabel: "Add bullet" });
        const tools = itemTools(a.sections, si, drawSecs);
        tools.style.flexDirection = "row";
        sub.appendChild(tools);
        secBox.appendChild(sub);
      });
      const add = el(`<button type="button" class="btn ghost small">+ Add section</button>`);
      add.onclick = () => { a.sections.push({ title: "New section", paragraphs: [], bullets: [] }); changed(); drawSecs(); };
      secBox.appendChild(add);
    };
    drawSecs();

    // downloads
    heading(p, "Downloads");
    const dlPub = el(`<label class="check"><input type="checkbox"> Show downloads from the GitHub releases repo below</label>`);
    const dlBox = dlPub.querySelector("input");
    dlBox.checked = a.downloadsPublic !== false;
    dlBox.addEventListener("change", () => { if (dlBox.checked) delete a.downloadsPublic; else a.downloadsPublic = false; changed(); });
    p.appendChild(dlPub);
    textField(p, "Releases repo (owner/name, must be public)", `${base}.repo`, { placeholder: "FireDude17XL/app-releases" });
    const srcPub = el(`<label class="check"><input type="checkbox"> Show a "Source code" link to that repo</label>`);
    const srcBox = srcPub.querySelector("input");
    srcBox.checked = a.sourcePublic !== false;
    srcBox.addEventListener("change", () => { if (srcBox.checked) delete a.sourcePublic; else a.sourcePublic = false; changed(); });
    p.appendChild(srcPub);
    p.appendChild(el(`<p class="note">Or list download links yourself (these replace the GitHub release downloads):</p>`));
    objectList(p, "Download links", `${base}.downloads`, [
      { key: "os", label: "Platform type (picks the big button)", options: [["windows", "Windows"], ["mac", "Mac"], ["iphone", "iPhone / iPad"], ["android", "Android"], ["web", "Web"]] },
      { key: "platform", label: "Platform name", placeholder: "Windows" },
      { key: "label", label: "Button text", placeholder: "Download installer (86 MB)" },
      { key: "url", label: "Link", placeholder: "https://…" },
      { key: "note", label: "Note under the name", multiline: true },
      { key: "store", label: "Show as a store badge", options: [["", "No, a normal button"], ["app-store", "App Store badge"]] },
    ], { addLabel: "Add download link", blank: { os: "windows", platform: "", label: "Download", url: "", note: "" } });
    objectList(p, "Store badges (under Details)", `${base}.storeLinks`, [
      { key: "store", label: "Store", options: [["app-store", "App Store"]] },
      { key: "url", label: "Link", placeholder: "https://apps.apple.com/…" },
    ], { addLabel: "Add store badge", blank: { store: "app-store", url: "" } });
    objectList(p, "Extra links (under Details)", `${base}.links`, [
      { key: "label", label: "Text" }, { key: "url", label: "Link", placeholder: "https://…" },
    ], { addLabel: "Add link", blank: { label: "", url: "" } });

    // raw JSON for anything else
    heading(p, "Advanced: this app as JSON");
    const raw = el(`<div><textarea rows="8" spellcheck="false" style="font:12px ui-monospace,Consolas,monospace"></textarea><div class="row" style="margin-top:6px"><button type="button" class="btn ghost small" style="flex:none">Apply JSON</button><span class="error" style="margin:0"></span></div></div>`);
    const ta = raw.querySelector("textarea");
    ta.value = JSON.stringify(a, null, 2);
    raw.querySelector("button").onclick = () => {
      try {
        const v = JSON.parse(ta.value);
        if (!v || typeof v !== "object" || !v.id || !v.name) throw new Error("It needs at least an id and a name.");
        draft.apps[selApp] = v;
        changed(); renderPageSelect(); setPage("app:" + v.id); renderPanel();
      } catch (err) { raw.querySelector(".error").textContent = err.message; }
    };
    p.appendChild(raw);
  }

  // ── images: resized and compressed in the browser before upload ──
  async function processImage(file, { square, maxWidth }) {
    const bmp = await createImageBitmap(file);
    const c = document.createElement("canvas");
    let sx = 0, sy = 0, sw = bmp.width, sh = bmp.height;
    if (square) {
      const s = Math.min(bmp.width, bmp.height);
      sx = (bmp.width - s) / 2; sy = (bmp.height - s) / 2; sw = sh = s;
      c.width = c.height = Math.min(square, s);
    } else {
      const scale = Math.min(1, maxWidth / bmp.width);
      c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    }
    const ctx = c.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bmp, sx, sy, sw, sh, 0, 0, c.width, c.height);
    let type = square ? "image/png" : "image/webp";
    let blob = await new Promise((r) => c.toBlob(r, type, 0.86));
    if (!blob || blob.type !== type) { type = "image/jpeg"; blob = await new Promise((r) => c.toBlob(r, type, 0.86)); }
    const dataUrl = await new Promise((r, j) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.onerror = j; fr.readAsDataURL(blob); });
    return { dataUrl, b64: dataUrl.split(",")[1], ext: { "image/png": "png", "image/webp": "webp", "image/jpeg": "jpg" }[type] };
  }

  // ── undo ──
  $("#undo").addEventListener("click", () => {
    if (!confirm("Throw away all unpublished changes?")) return;
    draft = { apps: clone(orig.apps), site: clone(orig.site) };
    assets = {};
    selApp = Math.min(selApp, draft.apps.length - 1);
    store.del(DRAFT_KEY);
    renderPageSelect(); renderPanel(); changed();
  });

  // ── what changed (for the publish summary and commit message) ──
  function diff() {
    const lines = [], short = [];
    const siteNames = { hero: "Home headline and intro", featured: "Featured apps section", about: "About section", appsPage: "Apps page text", footer: "Footer", theme: "Theme" };
    const keys = new Set([...Object.keys(orig.site), ...Object.keys(draft.site)]);
    keys.forEach((k) => { if (fmt(orig.site[k] ?? null) !== fmt(draft.site[k] ?? null)) { lines.push("Site: " + (siteNames[k] || k)); short.push(k === "theme" ? "theme" : "site " + k); } });
    const ob = new Map(orig.apps.map((a) => [a.id, a])), db = new Map(draft.apps.map((a) => [a.id, a]));
    draft.apps.forEach((a) => {
      const o = ob.get(a.id);
      if (!o) { lines.push(`Added app: ${a.name}`); short.push("add " + a.name); return; }
      const fields = [...new Set([...Object.keys(o), ...Object.keys(a)])].filter((k) => fmt(o[k] ?? null) !== fmt(a[k] ?? null));
      if (fields.length) { lines.push(`${a.name}: ${fields.join(", ")}`); short.push(a.name + " " + fields.slice(0, 3).join("/")); }
    });
    orig.apps.forEach((o) => { if (!db.has(o.id)) { lines.push(`Removed app: ${o.name}`); short.push("remove " + o.name); } });
    const oo = orig.apps.map((a) => a.id).filter((id) => db.has(id)).join(), no = draft.apps.map((a) => a.id).filter((id) => ob.has(id)).join();
    if (oo !== no) { lines.push("App order changed"); short.push("app order"); }
    const imgs = usedAssets();
    if (imgs.length) lines.push(`${imgs.length} new image${imgs.length > 1 ? "s" : ""}`);
    return { lines, short };
  }
  function usedAssets() { const all = fmt(draft.apps); return Object.keys(assets).filter((p) => all.includes(JSON.stringify(p))); }

  // ── publish: one commit with every changed file ──
  const dlg = $("#publish-dialog");
  $("#publish").addEventListener("click", () => {
    const d = diff();
    $("#diff-list").innerHTML = d.lines.map((l) => `<li>${esc(l)}</li>`).join("") || "<li>No changes</li>";
    let msg = "Edit via editor: " + d.short.join(", ");
    if (msg.length > 72) msg = msg.slice(0, 71) + "…";
    $("#commit-msg").value = msg;
    $("#publish-error").textContent = "";
    $("#publish-go").disabled = false;
    dlg.showModal();
  });
  $("#publish-go").addEventListener("click", async (e) => {
    e.preventDefault();
    $("#publish-go").disabled = true;
    $("#publish-error").textContent = "Publishing…";
    try {
      await commit($("#commit-msg").value.trim() || "Edit via editor");
      dlg.close();
      setStatus("Published. Live in about a minute.", "ok");
    } catch (err) {
      $("#publish-error").textContent = explain(err);
      $("#publish-go").disabled = false;
    }
  });
  async function commit(message) {
    const files = [];
    if (fmt(draft.apps) !== fmt(orig.apps)) files.push({ path: FILES.apps, content: fmt(draft.apps), key: "apps" });
    if (fmt(draft.site) !== fmt(orig.site)) files.push({ path: FILES.site, content: fmt(draft.site), key: "site" });
    const imgs = usedAssets();
    imgs.forEach((p) => files.push({ path: p, b64: assets[p].b64 }));
    if (!files.length) return;
    for (let attempt = 0; attempt < 3; attempt++) {
      const head = (await gh(repoPath(`/git/ref/heads/${BRANCH}`))).object.sha;
      if (head !== orig.head) {
        // Someone else committed since the editor loaded: only safe if they didn't touch the same content files
        for (const f of files.filter((x) => x.key)) {
          const now = await gh(repoPath(`/contents/${f.path}?ref=${head}`));
          if (now.sha !== orig.shas[f.key]) {
            const err = new Error(`${f.path} was changed on GitHub after you opened the editor. Copy anything you need, then reload the page to get the latest version and redo your edits.`);
            err.conflict = true;
            throw err;
          }
        }
      }
      const baseTree = (await gh(repoPath(`/git/commits/${head}`))).tree.sha;
      const tree = [];
      for (const f of files) {
        const blob = await gh(repoPath("/git/blobs"), { method: "POST", body: JSON.stringify(f.b64 ? { content: f.b64, encoding: "base64" } : { content: f.content, encoding: "utf-8" }) });
        tree.push({ path: f.path, mode: "100644", type: "blob", sha: blob.sha });
      }
      const newTree = await gh(repoPath("/git/trees"), { method: "POST", body: JSON.stringify({ base_tree: baseTree, tree }) });
      const c = await gh(repoPath("/git/commits"), { method: "POST", body: JSON.stringify({ message, tree: newTree.sha, parents: [head] }) });
      try {
        await gh(repoPath(`/git/refs/heads/${BRANCH}`), { method: "PATCH", body: JSON.stringify({ sha: c.sha, force: false }) });
      } catch (err) {
        if (err.status === 422 && attempt < 2) continue; // main moved while committing: try again on top of it
        throw err;
      }
      // Success: what was just committed is the new baseline (a file's blob sha is its content sha on GitHub)
      const shaOf = (key) => tree[files.findIndex((f) => f.key === key)]?.sha || orig.shas[key];
      orig = { apps: clone(draft.apps), site: clone(draft.site), head: c.sha, shas: { apps: shaOf("apps"), site: shaOf("site") } };
      store.del(DRAFT_KEY);
      changed(false);
      $("#undo").disabled = true;
      return;
    }
  }

  window.addEventListener("beforeunload", (e) => { if (isDirty()) { e.preventDefault(); e.returnValue = ""; } });

  // ── start ──
  const saved = store.get(TOKEN_KEY);
  if (saved) {
    token = saved;
    openEditor();
  } else {
    $("#signin").hidden = false;
  }
})();
