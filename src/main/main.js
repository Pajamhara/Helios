const { app, BrowserWindow, ipcMain, dialog, Menu, Tray, nativeImage, nativeTheme } = require("electron");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const AdmZip = require("adm-zip");

const config = require("./config");
const db = require("./db");
const updater = require("./updater");

let win = null;
let tray = null;
// Au démarrage de l'ordinateur, Windows relance l'application avec cet argument : elle reste alors dans la zone de notification
const LOGIN_OPTIONS = { args: ["--hidden"] };
const startHidden = process.argv.includes("--hidden") || (process.platform === "darwin" && app.getLoginItemSettings().wasOpenedAtLogin);

let quitting = false; // vrai quand l'utilisateur quitte vraiment l'application

const iconFile = () =>
  path.join(__dirname, "../../build", process.platform === "win32" ? "icon.ico" : "icon.png");

function showWindow() {
  if (!win || win.isDestroyed()) return createWindow();
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", showWindow);
}

app.on("before-quit", () => {
  quitting = true;
});

/* ---------- Images des exercices : fichiers dans le dossier de données ---------- */

const photosDir = () => path.join(app.getPath("userData"), "photos");
const MAX_BYTES = 12 * 1024 * 1024;
const isJpeg = (b) => b && b.length > 3 && b.length <= MAX_BYTES && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
const isGif = (b) => b && b.length > 6 && b.length <= MAX_BYTES && b.subarray(0, 4).toString("latin1") === "GIF8";
const IMG_FILE = /^([A-Za-z0-9-]+?)(_t)?\.(jpg|gif)$/;

// Supprime les images qui ne sont plus rattachées à aucune fiche d'exercice
function cleanupPhotos() {
  try {
    const used = new Set(db.api.photoFiles());
    for (const f of fs.readdirSync(photosDir())) {
      const m = IMG_FILE.exec(f);
      if (m && !used.has(m[1])) fs.unlinkSync(path.join(photosDir(), f));
    }
  } catch (e) {
    console.error("[images] ménage impossible :", e.message);
  }
}

/* ---------- API exposée au renderer ---------- */

const api = {
  ...db.api,

  // Les modifications de fiche déclenchent le ménage des images devenues inutiles
  saveExerciseDetail: (d) => { const r = db.api.saveExerciseDetail(d); cleanupPhotos(); return r; },
  deleteExerciseDetail: (n) => { const r = db.api.deleteExerciseDetail(n); cleanupPhotos(); return r; },

  // Reçoit une image déjà préparée par l'interface : JPEG redimensionné + miniature, ou GIF animé conservé tel quel
  savePhoto: ({ full, thumb, format }) => {
    const f = Buffer.from(full || []), t = Buffer.from(thumb || []), gif = format === "gif";
    if (!(gif ? isGif(f) : isJpeg(f)) || !isJpeg(t)) throw new Error("Image invalide.");
    const id = crypto.randomUUID();
    fs.mkdirSync(photosDir(), { recursive: true });
    fs.writeFileSync(path.join(photosDir(), `${id}.${gif ? "gif" : "jpg"}`), f);
    fs.writeFileSync(path.join(photosDir(), `${id}_t.jpg`), t);
    return id;
  },

  // Renvoie une image sous forme d'URL de données (null si elle n'existe pas)
  getPhoto: (file, thumb) => {
    if (!db.PHOTO_RE.test(String(file))) return null;
    const dir = photosDir();
    const candidates = thumb ? [[`${file}_t.jpg`, "jpeg"]] : [[`${file}.jpg`, "jpeg"], [`${file}.gif`, "gif"]];
    for (const [name, mime] of candidates) {
      const p = path.join(dir, name);
      if (fs.existsSync(p)) return `data:image/${mime};base64,` + fs.readFileSync(p).toString("base64");
    }
    return null;
  },

  version: () => app.getVersion(),
  getConfig: () => config.get(),
  setConfig: (patch) => {
    const c = config.save(patch || {});
    if (patch && patch.theme) nativeTheme.themeSource = c.theme;
    return c;
  },

  checkUpdates: () => updater.check({ isManual: true }),
  updateDownload: () => updater.download(),
  updateInstall: () => updater.install(),
  updateOpenPage: () => updater.openPage(),

  // Sauvegarde = un fichier .zip contenant la base ET toutes les images
  backup: async () => {
    const stamp = new Date().toISOString().slice(0, 10);
    const { canceled, filePath } = await dialog.showSaveDialog(win, {
      title: "Sauvegarder les données Helios",
      defaultPath: `helios-sauvegarde-${stamp}.zip`,
      filters: [{ name: "Sauvegarde Helios", extensions: ["zip"] }],
    });
    if (canceled || !filePath) return false;
    const tmp = path.join(app.getPath("temp"), `helios-${Date.now()}.db`);
    await db.backupTo(tmp);
    try {
      const zip = new AdmZip();
      zip.addFile("helios.db", fs.readFileSync(tmp));
      if (fs.existsSync(photosDir())) {
        for (const f of fs.readdirSync(photosDir())) if (IMG_FILE.test(f)) zip.addFile(`photos/${f}`, fs.readFileSync(path.join(photosDir(), f)));
      }
      zip.writeZip(filePath);
    } finally {
      fs.rmSync(tmp, { force: true });
    }
    return true;
  },

  // Accepte les sauvegardes .zip (base + images) et les anciennes sauvegardes .db (base seule)
  restore: async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(win, {
      title: "Restaurer une sauvegarde Helios",
      filters: [{ name: "Sauvegarde Helios", extensions: ["zip", "db"] }],
      properties: ["openFile"],
    });
    if (canceled || !filePaths[0]) return false;

    const Database = require("better-sqlite3");
    const tmp = path.join(app.getPath("temp"), `helios-restore-${Date.now()}.db`);
    let entries = [];
    let hasPhotos = false;
    try {
      if (/\.zip$/i.test(filePaths[0])) {
        const zip = new AdmZip(filePaths[0]);
        entries = zip.getEntries();
        const dbEntry = entries.find((e) => e.entryName === "helios.db");
        if (!dbEntry) throw new Error("base absente");
        fs.writeFileSync(tmp, dbEntry.getData());
        hasPhotos = true;
      } else fs.copyFileSync(filePaths[0], tmp);
      // Vérifie que le fichier ressemble bien à une base Helios
      const probe = new Database(tmp, { readonly: true, fileMustExist: true });
      probe.prepare("SELECT 1 FROM foods LIMIT 1").get();
      probe.prepare("SELECT 1 FROM programs LIMIT 1").get();
      probe.prepare("SELECT 1 FROM meal_logs LIMIT 1").get();
      probe.close();
    } catch {
      fs.rmSync(tmp, { force: true });
      dialog.showErrorBox("Fichier invalide", "Ce fichier n'est pas une sauvegarde Helios valide.");
      return false;
    }

    const { response } = await dialog.showMessageBox(win, {
      type: "warning",
      title: "Restaurer la sauvegarde",
      message: hasPhotos ? "Les données et les images actuelles seront remplacées." : "Les données actuelles seront remplacées.",
      detail: "Helios va redémarrer après la restauration.",
      buttons: ["Restaurer", "Annuler"],
      defaultId: 1,
      cancelId: 1,
    });
    if (response !== 0) {
      fs.rmSync(tmp, { force: true });
      return false;
    }

    db.close();
    fs.copyFileSync(tmp, dbFile());
    fs.rmSync(tmp, { force: true });
    if (hasPhotos) {
      fs.rmSync(photosDir(), { recursive: true, force: true });
      fs.mkdirSync(photosDir(), { recursive: true });
      for (const e of entries) {
        const mm = /^photos\/([A-Za-z0-9-]+(?:_t)?\.(?:jpg|gif))$/.exec(e.entryName); // pas de chemins arbitraires
        if (mm && !e.isDirectory) fs.writeFileSync(path.join(photosDir(), mm[1]), e.getData());
      }
    }
    app.relaunch();
    app.exit(0);
    return true;
  },
};

ipcMain.handle("api", (_event, name, ...args) => {
  if (!Object.prototype.hasOwnProperty.call(api, name)) throw new Error(`API inconnue : ${name}`);
  return api[name](...args);
});

const dbFile = () => path.join(app.getPath("userData"), "helios.db");


/* ---------- Fenêtre ---------- */

function createWindow() {
  const cfg = config.get();
  nativeTheme.themeSource = cfg.theme;

  const iconPath = iconFile();
  win = new BrowserWindow({
    width: cfg.windowWidth,
    height: cfg.windowHeight,
    minWidth: 980,
    minHeight: 640,
    backgroundColor: cfg.theme === "dark" ? "#0d1517" : "#f1f8fa",
    title: `Helios v${app.getVersion()}`,
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.loadFile(path.join(__dirname, "../renderer/index.html"));
  win.once("ready-to-show", () => { if (!startHidden || !tray) win.show(); });

  // Garde la version dans le titre de la fenêtre
  win.on("page-title-updated", (e) => e.preventDefault());

  // Fermer la fenêtre = réduire dans la zone de notification (sauf « Quitter »)
  win.on("close", (e) => {
    if (quitting || !config.get().closeToTray) return;
    e.preventDefault();
    win.hide();
    if (tray && !config.get().trayHintShown && process.platform === "win32") {
      config.save({ trayHintShown: true });
      tray.displayBalloon({
        iconType: "info",
        title: "Helios continue de tourner",
        content: "Clique sur l'icône de la zone de notification pour rouvrir l'application, ou fais un clic droit pour la quitter.",
      });
    }
  });

  // Mémorise la taille de la fenêtre
  let timer = null;
  win.on("resize", () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!win || win.isDestroyed() || win.isMaximized() || win.isMinimized()) return;
      const [w, h] = win.getSize();
      config.save({ windowWidth: w, windowHeight: h });
    }, 400);
  });

  // Les liens externes s'ouvrent dans le navigateur
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) require("electron").shell.openExternal(url);
    return { action: "deny" };
  });

  // Vérifie les mises à jour au démarrage, puis toutes les 6 heures (l'appli reste ouverte)
  updater.init(win);
  win.webContents.once("did-finish-load", () => setTimeout(() => updater.check(), 2500));
  if (!updateTimer) updateTimer = setInterval(() => updater.check(), 6 * 60 * 60 * 1000);
}

let updateTimer = null;

function createTray() {
  const file = iconFile();
  if (!fs.existsSync(file)) return;
  // Windows lit directement l'.ico multi-tailles ; macOS/Linux ont besoin d'une petite image
  tray = new Tray(process.platform === "win32" ? file : nativeImage.createFromPath(file).resize({ width: 18, height: 18 }));
  tray.setToolTip(`Helios v${app.getVersion()}`);
  const items = [{ label: `Ouvrir ${app.getName()}`, click: showWindow }];
  // Le démarrage automatique n'existe que sous Windows et macOS, et n'a de sens que pour l'application installée
  if (process.platform !== "linux") {
    items.push({
      label: "Lancer au démarrage de l'ordinateur",
      type: "checkbox",
      enabled: app.isPackaged,
      checked: app.getLoginItemSettings(LOGIN_OPTIONS).openAtLogin,
      click: (item) => app.setLoginItemSettings({ ...LOGIN_OPTIONS, openAtLogin: item.checked }),
    });
  }
  items.push({
    label: "Quitter",
    click: () => {
      quitting = true;
      app.quit();
    },
  });
  tray.setContextMenu(Menu.buildFromTemplate(items));
  tray.on("click", showWindow);
}

app.whenReady().then(() => {
  config.init(app.getPath("userData"));
  db.init(dbFile());
  fs.mkdirSync(photosDir(), { recursive: true });
  cleanupPhotos();
  Menu.setApplicationMenu(null);
  createWindow();
  createTray();
  if (process.platform === "win32") app.setAppUserModelId("com.pajamhara.helios");
  app.on("activate", showWindow); // clic sur l'icône du Dock (macOS)
});

app.on("window-all-closed", () => {
  // Avec la réduction en zone de notification, cet événement n'arrive qu'à la vraie fermeture
  if (quitting || !config.get().closeToTray) {
    db.close();
    if (process.platform !== "darwin") app.quit();
  }
});

app.on("will-quit", () => db.close());
