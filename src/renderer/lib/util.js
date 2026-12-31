// Utilitaires partagés (espace de noms global : window.Helios)
window.Helios = {
  state: {
    config: { theme: "dark" }, meta: { muscles: [], slots: {} }, goals: { kcal: 2200, protein: 130, carbs: 250, fat: 70, sessions: 3 },
    view: "dashboard", date: null, programId: null, mealId: null, foodQ: "", mealQ: "", statsDays: 30,
  },
  views: {},
  charts: {},
};

(function (A) {
  const $ = (sel, root = document) => root.querySelector(sel);
  A.$ = $;
  A.api = (name, ...args) => window.helios.call(name, ...args);

  A.esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* ----- Formats ----- */
  A.n = (x, d = 0) => (Number(x) || 0).toLocaleString("fr-FR", { maximumFractionDigits: d });
  A.kcal = (x) => `${A.n(x)} kcal`;
  A.g = (x) => `${A.n(x, 1)} g`;
  A.minutes = (m) => {
    m = Math.round(m || 0);
    return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`;
  };

  const pad = (n) => String(n).padStart(2, "0");
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  A.today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };
  A.shiftDay = (iso, n) => {
    const [y, m, d] = iso.split("-").map(Number);
    const x = new Date(y, m - 1, d + n);
    return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
  };
  const parse = (iso) => new Date(iso + "T00:00:00");
  A.longDate = (iso) => cap(parse(iso).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }));
  A.fmtDate = (iso) => parse(iso).toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" });
  A.weekday = (iso, style = "short") => parse(iso).toLocaleDateString("fr-FR", { weekday: style }).replace(".", "");
  A.dayOfMonth = (iso) => Number(iso.slice(8));
  A.cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  /* ----- Barres de progression et macronutriments ----- */
  A.progress = (value, goal, { over = "bad" } = {}) => {
    const pct = goal > 0 ? (value / goal) * 100 : 0;
    return `<div class="progress${pct > 105 ? " over" : pct >= 95 ? " done" : ""}"><i style="width:${Math.min(100, pct)}%"></i></div>`;
  };
  A.macroRows = (t, g) =>
    [["Protéines", t.protein, g.protein, "var(--c-prot)"], ["Glucides", t.carbs, g.carbs, "var(--c-carb)"], ["Lipides", t.fat, g.fat, "var(--c-fat)"]]
      .map(([l, v, goal, c]) => `<div class="mrow"><span class="ml">${l}</span><div class="mtrack"><i style="width:${goal > 0 ? Math.min(100, (v / goal) * 100) : 0}%;background:${c}"></i></div><span class="mv">${A.n(v)} / ${A.n(goal)} g</span></div>`)
      .join("");
  A.macroChips = (m) =>
    `<span class="mc p" title="Protéines">P ${A.n(m.protein, 1)}</span><span class="mc c" title="Glucides">G ${A.n(m.carbs, 1)}</span><span class="mc f" title="Lipides">L ${A.n(m.fat, 1)}</span>`;

  /* ----- Navigation par jour ----- */
  A.dayNavHtml = (date) => `
    <div class="month-nav" data-day-nav>
      <button data-shift="-1" aria-label="Jour précédent">‹</button>
      <span class="label">${A.esc(A.longDate(date))}</span>
      <button data-shift="1" aria-label="Jour suivant">›</button>
    </div>`;
  A.bindDayNav = (root) => {
    const nav = $("[data-day-nav]", root);
    if (!nav) return;
    nav.addEventListener("click", (e) => {
      const b = e.target.closest("[data-shift]");
      if (!b) return;
      A.state.date = A.shiftDay(A.state.date, Number(b.dataset.shift));
      A.refresh();
    });
  };

  /* ----- Infobulle ----- */
  const tip = () => $("#tooltip");
  A.tooltip = {
    show(html, evt) {
      const t = tip();
      t.innerHTML = html;
      t.classList.add("on");
      A.tooltip.move(evt);
    },
    move(evt) {
      const t = tip(), pad = 14, w = t.offsetWidth, h = t.offsetHeight;
      let x = evt.clientX + pad, y = evt.clientY + pad;
      if (x + w > window.innerWidth - 8) x = evt.clientX - w - pad;
      if (y + h > window.innerHeight - 8) y = evt.clientY - h - pad;
      t.style.left = `${Math.max(8, x)}px`;
      t.style.top = `${Math.max(8, y)}px`;
    },
    hide() { tip().classList.remove("on"); },
  };
  A.ttLine = (label, value, cls = "") => `<div class="tt-line ${cls}"><span>${A.esc(label)}</span><span>${value}</span></div>`;

  /* ----- Toast ----- */
  let toastTimer;
  A.toast = (msg) => {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("on"), 2400);
  };

  /* ----- Fenêtres modales ----- */
  A.openModal = ({ title, html, onMount, size = "", onClose }) => {
    const root = $("#modal-root");
    root.innerHTML = `
      <div class="overlay">
        <div class="modal card ${size}" role="dialog" aria-modal="true" aria-label="${A.esc(title)}">
          <div class="modal-head"><h2>${A.esc(title)}</h2><button class="icon-btn" data-close aria-label="Fermer">✕</button></div>
          ${html}
        </div>
      </div>`;
    const overlay = $(".overlay", root);
    const close = () => {
      root.innerHTML = "";
      document.removeEventListener("keydown", onKey);
      if (onClose) onClose();
    };
    const onKey = (e) => e.key === "Escape" && close();
    document.addEventListener("keydown", onKey);
    overlay.addEventListener("mousedown", (e) => e.target === overlay && close());
    $("[data-close]", root).addEventListener("click", close);
    const first = root.querySelector("input:not([type=hidden]), select");
    if (first) first.focus();
    if (onMount) onMount($(".modal", root), close);
    return close;
  };

  A.confirm = (message, okLabel = "Supprimer") =>
    new Promise((resolve) => {
      A.openModal({
        title: "Confirmation",
        html: `<p>${A.esc(message)}</p>
          <div class="modal-foot"><button class="btn" data-no>Annuler</button><button class="btn primary" data-yes>${A.esc(okLabel)}</button></div>`,
        onClose: () => resolve(false),
        onMount(m, close) {
          $("[data-no]", m).onclick = close;
          $("[data-yes]", m).onclick = () => { resolve(true); close(); };
        },
      });
    });


  /* ----- Images des exercices ----- */
  A.photoCache = new Map();
  // URL de données d'une image (les miniatures sont mises en cache)
  A.photo = (file, thumb) => {
    const key = file + (thumb ? ":t" : "");
    if (thumb && A.photoCache.has(key)) return A.photoCache.get(key);
    const p = A.api("getPhoto", file, !!thumb);
    if (thumb) A.photoCache.set(key, p);
    return p;
  };
  A.hydratePhotos = (root) =>
    root.querySelectorAll("img[data-photo]").forEach((img) =>
      A.photo(img.dataset.photo, img.dataset.thumb === "1").then((src) => {
        if (src && img.isConnected) { img.src = src; img.classList.add("loaded"); }
      })
    );

  // Prépare une image choisie par l'utilisateur puis l'enregistre : JPEG de 1600 px maximum + miniature.
  // Un GIF animé est conservé tel quel (la miniature est tirée de sa première image).
  A.importImage = async (file) => {
    if (file.size > 12 * 1024 * 1024) throw new Error("Image trop lourde (12 Mo au maximum).");
    const bmp = await createImageBitmap(file); // respecte l'orientation EXIF des photos de téléphone
    const render = (max, quality) => new Promise((resolve, reject) => {
      const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height); // fond blanc pour les PNG transparents
      ctx.drawImage(bmp, 0, 0, c.width, c.height);
      c.toBlob((b) => (b ? b.arrayBuffer().then((buf) => resolve(new Uint8Array(buf))) : reject(new Error("Image illisible."))), "image/jpeg", quality);
    });
    try {
      const thumb = await render(420, 0.8);
      if (file.type === "image/gif") return await A.api("savePhoto", { full: new Uint8Array(await file.arrayBuffer()), thumb, format: "gif" });
      return await A.api("savePhoto", { full: await render(1600, 0.86), thumb });
    } finally { if (bmp.close) bmp.close(); }
  };

  // Vignette cliquable d'un exercice (ouvre sa fiche) : première image, ou une icône
  A.exThumb = (e) => `<button type="button" class="ex-thumb" data-info="${A.esc(e.name)}" title="Voir la fiche de l'exercice" aria-label="Fiche de l'exercice ${A.esc(e.name)}">${
    e.cover ? `<img data-photo="${A.esc(e.cover)}" data-thumb="1" alt="" />` : `<span>🏋️</span>`}${e.image_count > 1 ? `<i class="cnt">${e.image_count}</i>` : ""}</button>`;

  A.muscleChip = (m) => (m ? `<span class="chip">${A.esc(m)}</span>` : "");
  A.emptyState = (text, btnLabel, btnId) =>
    `<div class="empty"><div>${A.esc(text)}</div>${btnLabel ? `<button class="btn primary" id="${btnId}">${A.esc(btnLabel)}</button>` : ""}</div>`;
})(window.Helios);

// Message d'erreur lisible (retire le préfixe ajouté par Electron IPC)
window.Helios.errMsg = (err) =>
  String((err && err.message) || err || "Une erreur est survenue.").replace(/^Error invoking remote method 'api': (Error: )?/, "");
