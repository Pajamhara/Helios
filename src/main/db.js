// Base de données Helios (SQLite) : aliments, repas, programmes, séances, journal des repas, objectifs
const Database = require("better-sqlite3");

let db = null;

const MUSCLES = ["Pectoraux", "Dos", "Épaules", "Biceps", "Triceps", "Jambes", "Fessiers", "Abdominaux", "Mollets", "Cardio", "Corps entier"];
const SLOTS = { breakfast: "Petit-déjeuner", lunch: "Déjeuner", snack: "Collation", dinner: "Dîner" };
const DEFAULT_GOALS = { kcal: 2200, protein: 130, carbs: 250, fat: 70, sessions: 3 };

// Aliments proposés au premier lancement (pour 100 g, valeurs indicatives, modifiables)
const SEED_FOODS = [
  ["Blanc de poulet (cuit)", 165, 31, 0, 3.6], ["Steak haché 5 % (cuit)", 125, 21, 0, 5], ["Saumon (cuit)", 206, 22, 0, 13],
  ["Thon au naturel (égoutté)", 116, 25.5, 0, 1], ["Œuf entier", 143, 12.6, 0.7, 9.5], ["Whey (poudre)", 400, 80, 8, 6],
  ["Riz blanc (cuit)", 130, 2.7, 28, 0.3], ["Pâtes (cuites)", 158, 5.8, 31, 0.9], ["Pomme de terre (cuite)", 87, 1.9, 20, 0.1],
  ["Patate douce (cuite)", 90, 2, 21, 0.1], ["Lentilles (cuites)", 116, 9, 20, 0.4], ["Flocons d'avoine", 372, 13.5, 58.7, 7],
  ["Pain complet", 247, 13, 41, 3.4], ["Banane", 89, 1.1, 22.8, 0.3], ["Pomme", 52, 0.3, 13.8, 0.2],
  ["Brocoli (cuit)", 35, 2.4, 7.2, 0.4], ["Tomate", 18, 0.9, 3.9, 0.2], ["Avocat", 160, 2, 8.5, 14.7],
  ["Lait demi-écrémé", 46, 3.3, 4.8, 1.6], ["Yaourt nature", 59, 3.8, 4.7, 3.2], ["Fromage blanc 0 %", 46, 8, 3.5, 0.2],
  ["Emmental", 380, 28, 0, 29], ["Amandes", 579, 21, 22, 50], ["Beurre de cacahuète", 588, 25, 20, 50], ["Huile d'olive", 884, 0, 0, 100],
];

/* ---------- Utilitaires ---------- */

const PHOTO_RE = /^[A-Za-z0-9-]{8,64}$/;
// Clé d'un nom d'exercice : sans accents ni majuscules (« Développé couché » = « developpe couche »)
const fold = (v) => (v == null ? "" : String(v).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/œ/g, "oe").replace(/æ/g, "ae"));

const pad = (n) => String(n).padStart(2, "0");
const localDate = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const isDate = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(new Date(s + "T00:00:00").getTime());
const addDays = (iso, n) => { const [y, m, d] = iso.split("-").map(Number); return localDate(new Date(y, m - 1, d + n)); };
const weekStart = (iso) => { const [y, m, d] = iso.split("-").map(Number); return addDays(iso, -((new Date(y, m - 1, d).getDay() + 6) % 7)); }; // lundi
const need = (cond, msg) => { if (!cond) throw new Error(msg); };
const str = (v, max) => String(v ?? "").trim().slice(0, max);
const r1 = (n) => Math.round((Number(n) || 0) * 10) / 10;
const clampNum = (v, lo, hi, label) => {
  const n = Number(String(v ?? "").replace(",", "."));
  need(Number.isFinite(n) && n >= lo && n <= hi, `${label} : une valeur entre ${lo} et ${hi} est attendue.`);
  return n;
};
const optNum = (v, lo, hi, label) => (v === null || v === undefined || v === "" ? null : clampNum(v, lo, hi, label));

function init(file) {
  db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  // Tri alphabétique français : insensible à la casse et aux accents
  db.function("fold", { deterministic: true }, fold);
  migrate();
}

function close() {
  if (db) { db.close(); db = null; }
}

function migrate() {
  const version = db.pragma("user_version", { simple: true });
  if (version < 1) {
    db.exec(`
      CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);

      CREATE TABLE foods (
        id      INTEGER PRIMARY KEY AUTOINCREMENT,
        name    TEXT NOT NULL,
        brand   TEXT NOT NULL DEFAULT '',
        kcal    REAL NOT NULL,           -- pour 100 g
        protein REAL NOT NULL DEFAULT 0,
        carbs   REAL NOT NULL DEFAULT 0,
        fat     REAL NOT NULL DEFAULT 0
      );
      CREATE TABLE meals (
        id       INTEGER PRIMARY KEY AUTOINCREMENT,
        name     TEXT NOT NULL,
        servings REAL NOT NULL DEFAULT 1, -- nombre de portions que donne la recette
        notes    TEXT NOT NULL DEFAULT ''
      );
      CREATE TABLE meal_items (
        id       INTEGER PRIMARY KEY AUTOINCREMENT,
        meal_id  INTEGER NOT NULL REFERENCES meals(id) ON DELETE CASCADE,
        food_id  INTEGER NOT NULL REFERENCES foods(id) ON DELETE RESTRICT,
        grams    REAL NOT NULL,
        position INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX idx_meal_items_meal ON meal_items(meal_id);

      CREATE TABLE programs (
        id    INTEGER PRIMARY KEY AUTOINCREMENT,
        name  TEXT NOT NULL,
        notes TEXT NOT NULL DEFAULT ''
      );
      CREATE TABLE program_exercises (
        id           INTEGER PRIMARY KEY AUTOINCREMENT,
        program_id   INTEGER NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
        position     INTEGER NOT NULL DEFAULT 0,
        name         TEXT NOT NULL,
        muscle       TEXT NOT NULL DEFAULT '',
        sets         INTEGER NOT NULL DEFAULT 3,
        reps         TEXT NOT NULL DEFAULT '10',
        weight       REAL,                 -- kg, facultatif
        rest_s       INTEGER NOT NULL DEFAULT 60,
        duration_min INTEGER NOT NULL DEFAULT 5,
        notes        TEXT NOT NULL DEFAULT ''
      );
      CREATE INDEX idx_prog_ex ON program_exercises(program_id);

      CREATE TABLE workouts (
        id           INTEGER PRIMARY KEY AUTOINCREMENT,
        date         TEXT NOT NULL,
        program_id   INTEGER REFERENCES programs(id) ON DELETE SET NULL,
        name         TEXT NOT NULL,
        notes        TEXT NOT NULL DEFAULT '',
        finished     INTEGER NOT NULL DEFAULT 0,
        duration_min INTEGER                -- durée réelle, renseignée à la fin de la séance
      );
      CREATE INDEX idx_workouts_date ON workouts(date);
      CREATE TABLE workout_exercises (
        id           INTEGER PRIMARY KEY AUTOINCREMENT,
        workout_id   INTEGER NOT NULL REFERENCES workouts(id) ON DELETE CASCADE,
        position     INTEGER NOT NULL DEFAULT 0,
        name         TEXT NOT NULL,
        muscle       TEXT NOT NULL DEFAULT '',
        sets         INTEGER NOT NULL DEFAULT 3,
        reps         TEXT NOT NULL DEFAULT '10',
        weight       REAL,
        rest_s       INTEGER NOT NULL DEFAULT 60,
        duration_min INTEGER NOT NULL DEFAULT 5,
        done         INTEGER NOT NULL DEFAULT 0,
        notes        TEXT NOT NULL DEFAULT ''
      );
      CREATE INDEX idx_workout_ex ON workout_exercises(workout_id);

      -- Journal des repas : les apports sont figés à l'enregistrement (modifier un aliment ne change pas l'historique)
      CREATE TABLE meal_logs (
        id       INTEGER PRIMARY KEY AUTOINCREMENT,
        date     TEXT NOT NULL,
        slot     TEXT NOT NULL CHECK (slot IN ('breakfast','lunch','snack','dinner')),
        name     TEXT NOT NULL,
        meal_id  INTEGER REFERENCES meals(id) ON DELETE SET NULL,
        servings REAL NOT NULL DEFAULT 1,
        kcal     REAL NOT NULL DEFAULT 0,
        protein  REAL NOT NULL DEFAULT 0,
        carbs    REAL NOT NULL DEFAULT 0,
        fat      REAL NOT NULL DEFAULT 0
      );
      CREATE INDEX idx_meal_logs_date ON meal_logs(date);
    `);
    const ins = db.prepare("INSERT INTO foods (name, kcal, protein, carbs, fat) VALUES (?, ?, ?, ?, ?)");
    for (const f of SEED_FOODS) ins.run(...f);
    db.pragma("user_version = 1");
  }
  if (version < 2) {
    db.exec(`
      -- Fiche d'un exercice, reliée à son NOM : elle vaut pour tous les programmes et toutes les séances qui l'utilisent
      CREATE TABLE exercise_info (
        key         TEXT PRIMARY KEY,          -- nom sans accents ni majuscules
        name        TEXT NOT NULL,
        muscle      TEXT NOT NULL DEFAULT '',
        description TEXT NOT NULL DEFAULT ''
      );
      CREATE TABLE exercise_images (
        id       INTEGER PRIMARY KEY AUTOINCREMENT,
        key      TEXT NOT NULL,
        file     TEXT NOT NULL,
        position INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX idx_exercise_images_key ON exercise_images(key);
    `);
    db.pragma("user_version = 2");
  }
}

/* ---------- Nutrition ---------- */

const macrosOf = (grams, f) => ({
  kcal: (grams / 100) * f.kcal, protein: (grams / 100) * f.protein, carbs: (grams / 100) * f.carbs, fat: (grams / 100) * f.fat,
});
const sumMacros = (list) => list.reduce((t, m) => ({ kcal: t.kcal + m.kcal, protein: t.protein + m.protein, carbs: t.carbs + m.carbs, fat: t.fat + m.fat }), { kcal: 0, protein: 0, carbs: 0, fat: 0 });
const roundMacros = (m) => ({ kcal: Math.round(m.kcal), protein: r1(m.protein), carbs: r1(m.carbs), fat: r1(m.fat) });
const scaleMacros = (m, k) => ({ kcal: m.kcal * k, protein: m.protein * k, carbs: m.carbs * k, fat: m.fat * k });

function mealItems(id) {
  return db
    .prepare(
      `SELECT mi.id, mi.food_id, mi.grams, f.name, f.brand, f.kcal, f.protein, f.carbs, f.fat
       FROM meal_items mi JOIN foods f ON f.id = mi.food_id WHERE mi.meal_id = ? ORDER BY mi.position, mi.id`
    )
    .all(id)
    .map((i) => ({ ...i, macros: roundMacros(macrosOf(i.grams, i)) }));
}
function mealView(m) {
  const items = mealItems(m.id);
  const total = sumMacros(items.map((i) => macrosOf(i.grams, i)));
  return { ...m, items, item_count: items.length, total: roundMacros(total), per_serving: roundMacros(scaleMacros(total, 1 / (m.servings || 1))) };
}

function cleanFood(d) {
  const name = str(d.name, 80);
  need(name, "Le nom de l'aliment est obligatoire.");
  const protein = clampNum(d.protein ?? 0, 0, 100, "Protéines"), carbs = clampNum(d.carbs ?? 0, 0, 100, "Glucides"), fat = clampNum(d.fat ?? 0, 0, 100, "Lipides");
  need(protein + carbs + fat <= 100.5, "Protéines + glucides + lipides ne peuvent pas dépasser 100 g pour 100 g d'aliment.");
  const kcal = d.kcal === "" || d.kcal == null ? Math.round(4 * protein + 4 * carbs + 9 * fat) : clampNum(d.kcal, 0, 900, "Calories");
  return { name, brand: str(d.brand, 60), kcal: r1(kcal), protein: r1(protein), carbs: r1(carbs), fat: r1(fat) };
}

function cleanMeal(d) {
  const name = str(d.name, 80);
  need(name, "Le nom du repas est obligatoire.");
  const servings = clampNum(d.servings ?? 1, 0.25, 50, "Portions");
  const items = (Array.isArray(d.items) ? d.items : []).map((i) => ({ food_id: Number(i.food_id), grams: clampNum(i.grams, 1, 5000, "Quantité") }));
  need(items.length > 0, "Ajoute au moins un ingrédient.");
  for (const i of items) need(db.prepare("SELECT 1 FROM foods WHERE id = ?").get(i.food_id), "Un des ingrédients n'existe plus.");
  return { name, servings, notes: str(d.notes, 500), items };
}
function setMealItems(id, items) {
  db.prepare("DELETE FROM meal_items WHERE meal_id = ?").run(id);
  const ins = db.prepare("INSERT INTO meal_items (meal_id, food_id, grams, position) VALUES (?, ?, ?, ?)");
  items.forEach((i, n) => ins.run(id, i.food_id, i.grams, n));
}

/* ---------- Exercices et séances ---------- */

// Estimation de la durée d'un exercice quand elle n'est pas renseignée : séries × (45 s d'effort + repos)
const estimateMinutes = (sets, rest) => Math.max(1, Math.round((sets * (45 + rest)) / 60));

function cleanExercise(d) {
  const name = str(d.name, 80);
  need(name, "Chaque exercice doit avoir un nom.");
  const sets = Math.round(clampNum(d.sets ?? 3, 1, 30, "Séries"));
  const rest_s = Math.round(clampNum(d.rest_s ?? 60, 0, 900, "Repos"));
  const given = d.duration_min === "" || d.duration_min == null ? null : Math.round(clampNum(d.duration_min, 0, 300, "Durée"));
  return {
    name, muscle: MUSCLES.includes(d.muscle) ? d.muscle : "", sets, reps: str(d.reps, 20) || "10",
    weight: optNum(d.weight, 0, 1000, "Charge"), rest_s,
    duration_min: given && given > 0 ? given : estimateMinutes(sets, rest_s), notes: str(d.notes, 300),
  };
}

// Couverture et nombre d'images de la fiche d'un exercice (jointure par nom)
const MEDIA_COLS = `(SELECT file FROM exercise_images i WHERE i.key = fold(e.name) ORDER BY i.position, i.id LIMIT 1) AS cover,
  (SELECT COUNT(*) FROM exercise_images i WHERE i.key = fold(e.name)) AS image_count`;

function programRow(p) {
  const exercises = db.prepare(`SELECT e.*, ${MEDIA_COLS} FROM program_exercises e WHERE e.program_id = ? ORDER BY e.position, e.id`).all(p.id);
  return { ...p, exercises, exercise_count: exercises.length, total_min: exercises.reduce((t, e) => t + e.duration_min, 0), muscles: [...new Set(exercises.map((e) => e.muscle).filter(Boolean))] };
}
function setProgramExercises(id, list) {
  db.prepare("DELETE FROM program_exercises WHERE program_id = ?").run(id);
  const ins = db.prepare("INSERT INTO program_exercises (program_id, position, name, muscle, sets, reps, weight, rest_s, duration_min, notes) VALUES (@program_id, @position, @name, @muscle, @sets, @reps, @weight, @rest_s, @duration_min, @notes)");
  list.forEach((e, n) => ins.run({ ...e, program_id: id, position: n }));
}

function workoutView(w) {
  const exercises = db.prepare(`SELECT e.*, ${MEDIA_COLS} FROM workout_exercises e WHERE e.workout_id = ? ORDER BY e.position, e.id`).all(w.id).map((e) => ({ ...e, done: !!e.done }));
  const done = exercises.filter((e) => e.done);
  return {
    ...w, finished: !!w.finished, exercises, done_count: done.length, total_count: exercises.length,
    planned_min: exercises.reduce((t, e) => t + e.duration_min, 0), done_min: done.reduce((t, e) => t + e.duration_min, 0),
    minutes: w.finished ? w.duration_min || 0 : 0,
  };
}

/* ---------- API ---------- */

const api = {
  meta: () => ({ muscles: MUSCLES, slots: SLOTS }),

  /* ----- Objectifs ----- */
  getGoals: () => {
    const r = db.prepare("SELECT value FROM settings WHERE key = 'goals'").get();
    let saved = {};
    try { saved = r ? JSON.parse(r.value) : {}; } catch { saved = {}; }
    return { ...DEFAULT_GOALS, ...saved };
  },
  setGoals: (d) => {
    const g = {
      kcal: Math.round(clampNum(d.kcal, 800, 8000, "Calories")), protein: Math.round(clampNum(d.protein, 0, 500, "Protéines")),
      carbs: Math.round(clampNum(d.carbs, 0, 1000, "Glucides")), fat: Math.round(clampNum(d.fat, 0, 400, "Lipides")),
      sessions: Math.round(clampNum(d.sessions, 0, 14, "Séances par semaine")),
    };
    db.prepare("INSERT INTO settings (key, value) VALUES ('goals', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(JSON.stringify(g));
    return g;
  },

  /* ----- Aliments ----- */
  listFoods: ({ q } = {}) => {
    const term = String(q || "").trim();
    return db
      .prepare(`SELECT f.*, (SELECT COUNT(*) FROM meal_items mi WHERE mi.food_id = f.id) AS used_in FROM foods f
                WHERE (@q = '' OR fold(f.name || ' ' || f.brand) LIKE '%' || fold(@q) || '%') ORDER BY fold(f.name)`)
      .all({ q: term });
  },
  addFood: (d) => {
    const c = cleanFood(d);
    return db.prepare("INSERT INTO foods (name, brand, kcal, protein, carbs, fat) VALUES (@name, @brand, @kcal, @protein, @carbs, @fat)").run(c).lastInsertRowid;
  },
  updateFood: (id, d) => db.prepare("UPDATE foods SET name=@name, brand=@brand, kcal=@kcal, protein=@protein, carbs=@carbs, fat=@fat WHERE id=@id").run({ ...cleanFood(d), id }).changes,
  deleteFood: (id) => {
    const n = db.prepare("SELECT COUNT(*) AS n FROM meal_items WHERE food_id = ?").get(id).n;
    need(!n, `Cet aliment est utilisé dans ${n} repas : retire-le d'abord de ces repas.`);
    return db.prepare("DELETE FROM foods WHERE id = ?").run(id).changes;
  },

  /* ----- Repas (recettes) ----- */
  listMeals: ({ q } = {}) => {
    const term = String(q || "").trim();
    return db.prepare("SELECT * FROM meals WHERE (@q = '' OR fold(name) LIKE '%' || fold(@q) || '%') ORDER BY fold(name)").all({ q: term }).map(mealView);
  },
  getMeal: (id) => {
    const m = db.prepare("SELECT * FROM meals WHERE id = ?").get(id);
    need(m, "Repas introuvable.");
    return mealView(m);
  },
  addMeal: (d) =>
    db.transaction(() => {
      const c = cleanMeal(d);
      const id = db.prepare("INSERT INTO meals (name, servings, notes) VALUES (?, ?, ?)").run(c.name, c.servings, c.notes).lastInsertRowid;
      setMealItems(id, c.items);
      return id;
    })(),
  updateMeal: (id, d) =>
    db.transaction(() => {
      const c = cleanMeal(d);
      const r = db.prepare("UPDATE meals SET name = ?, servings = ?, notes = ? WHERE id = ?").run(c.name, c.servings, c.notes, id).changes;
      setMealItems(id, c.items);
      return r;
    })(),
  deleteMeal: (id) => db.prepare("DELETE FROM meals WHERE id = ?").run(id).changes,

  /* ----- Programmes de musculation ----- */
  listPrograms: () => db.prepare("SELECT * FROM programs ORDER BY fold(name)").all().map(programRow),
  getProgram: (id) => {
    const p = db.prepare("SELECT * FROM programs WHERE id = ?").get(id);
    need(p, "Programme introuvable.");
    return programRow(p);
  },
  addProgram: (d) =>
    db.transaction(() => {
      const name = str(d.name, 80);
      need(name, "Le nom du programme est obligatoire.");
      const ex = (Array.isArray(d.exercises) ? d.exercises : []).map(cleanExercise);
      need(ex.length > 0, "Ajoute au moins un exercice.");
      const id = db.prepare("INSERT INTO programs (name, notes) VALUES (?, ?)").run(name, str(d.notes, 500)).lastInsertRowid;
      setProgramExercises(id, ex);
      return id;
    })(),
  updateProgram: (id, d) =>
    db.transaction(() => {
      const name = str(d.name, 80);
      need(name, "Le nom du programme est obligatoire.");
      const ex = (Array.isArray(d.exercises) ? d.exercises : []).map(cleanExercise);
      need(ex.length > 0, "Ajoute au moins un exercice.");
      const r = db.prepare("UPDATE programs SET name = ?, notes = ? WHERE id = ?").run(name, str(d.notes, 500), id).changes;
      setProgramExercises(id, ex);
      return r;
    })(),
  deleteProgram: (id) => db.prepare("DELETE FROM programs WHERE id = ?").run(id).changes,
  duplicateProgram: (id) =>
    db.transaction(() => {
      const p = api.getProgram(id);
      return api.addProgram({ name: `${p.name} (copie)`, notes: p.notes, exercises: p.exercises });
    })(),
  // Noms d'exercices déjà utilisés (aide à la saisie) avec leur groupe musculaire
  exerciseNames: () =>
    db.prepare(`SELECT name, MAX(muscle) AS muscle FROM (SELECT name, muscle FROM program_exercises UNION ALL SELECT name, muscle FROM workout_exercises) GROUP BY fold(name) ORDER BY fold(name)`).all(),

  /* ----- Fiches d'exercices : images, description, historique ----- */
  // Tous les exercices connus (programmes, séances, fiches créées à la main), avec leur couverture
  exerciseCatalog: ({ q, muscle } = {}) => {
    const rows = db.prepare(
      `SELECT key, MIN(name) AS name, MAX(muscle) AS muscle, COUNT(DISTINCT pid) AS programs, COUNT(DISTINCT wid) AS sessions FROM (
         SELECT fold(name) AS key, name, muscle, program_id AS pid, NULL AS wid FROM program_exercises
         UNION ALL SELECT fold(name), name, muscle, NULL, workout_id FROM workout_exercises
         UNION ALL SELECT key, name, muscle, NULL, NULL FROM exercise_info) GROUP BY key`
    ).all();
    const imgs = new Map(db.prepare("SELECT key, COUNT(*) AS n, (SELECT file FROM exercise_images i2 WHERE i2.key = i.key ORDER BY position, id LIMIT 1) AS cover FROM exercise_images i GROUP BY key").all().map((r) => [r.key, r]));
    const desc = new Map(db.prepare("SELECT key, description FROM exercise_info").all().map((r) => [r.key, r.description]));
    const term = fold(String(q || "").trim());
    return rows
      .filter((r) => (!term || r.key.includes(term)) && (!muscle || r.muscle === muscle))
      .map((r) => ({ ...r, image_count: imgs.has(r.key) ? imgs.get(r.key).n : 0, cover: imgs.has(r.key) ? imgs.get(r.key).cover : null, has_description: !!(desc.get(r.key) || "").trim() }))
      .sort((a, b) => a.key.localeCompare(b.key, "fr"));
  },

  getExerciseDetail: (name) => {
    const nm = str(name, 80);
    need(nm, "Nom d'exercice manquant.");
    const key = fold(nm);
    const info = db.prepare("SELECT * FROM exercise_info WHERE key = ?").get(key);
    const used = db.prepare("SELECT MAX(muscle) AS muscle, MIN(name) AS name FROM (SELECT name, muscle FROM program_exercises UNION ALL SELECT name, muscle FROM workout_exercises) WHERE fold(name) = ?").get(key);
    return {
      key, name: (info && info.name) || used.name || nm, muscle: (info && info.muscle) || used.muscle || "", description: info ? info.description : "",
      images: db.prepare("SELECT file FROM exercise_images WHERE key = ? ORDER BY position, id").all(key).map((r) => r.file),
      programs: db.prepare("SELECT DISTINCT p.id, p.name FROM program_exercises e JOIN programs p ON p.id = e.program_id WHERE fold(e.name) = ? ORDER BY fold(p.name)").all(key),
      sessions: db.prepare("SELECT COUNT(DISTINCT workout_id) AS n FROM workout_exercises WHERE fold(name) = ? AND done = 1").get(key).n,
      // Dernières performances (exercices cochés dans une séance), de la plus récente à la plus ancienne
      history: db.prepare("SELECT w.date, e.sets, e.reps, e.weight FROM workout_exercises e JOIN workouts w ON w.id = e.workout_id WHERE fold(e.name) = ? AND e.done = 1 ORDER BY w.date DESC, e.id DESC LIMIT 8").all(key),
    };
  },

  // Enregistre la fiche : description, groupe musculaire et images (la première sert de couverture)
  saveExerciseDetail: ({ name, muscle, description, images }) =>
    db.transaction(() => {
      const nm = str(name, 80);
      need(nm, "Le nom de l'exercice est obligatoire.");
      const key = fold(nm), files = [...new Set((Array.isArray(images) ? images : []).filter((f) => PHOTO_RE.test(String(f))))].slice(0, 8);
      const m = MUSCLES.includes(muscle) ? muscle : "", d = str(description, 2000);
      db.prepare("DELETE FROM exercise_images WHERE key = ?").run(key);
      if (!d && !m && !files.length) { db.prepare("DELETE FROM exercise_info WHERE key = ?").run(key); return key; }
      db.prepare("INSERT INTO exercise_info (key, name, muscle, description) VALUES (?, ?, ?, ?) ON CONFLICT(key) DO UPDATE SET name = excluded.name, muscle = excluded.muscle, description = excluded.description").run(key, nm, m, d);
      const ins = db.prepare("INSERT INTO exercise_images (key, file, position) VALUES (?, ?, ?)");
      files.forEach((f, i) => ins.run(key, f, i));
      return key;
    })(),

  // Retire la fiche (images et description) ; l'exercice reste dans les programmes et les séances
  deleteExerciseDetail: (name) =>
    db.transaction(() => {
      const key = fold(str(name, 80));
      db.prepare("DELETE FROM exercise_images WHERE key = ?").run(key);
      return db.prepare("DELETE FROM exercise_info WHERE key = ?").run(key).changes;
    })(),

  // Fichiers d'images référencés (ménage des fichiers orphelins)
  photoFiles: () => db.prepare("SELECT DISTINCT file FROM exercise_images").all().map((r) => r.file),

  /* ----- Séances ----- */
  startWorkout: ({ date, program_id, name } = {}) =>
    db.transaction(() => {
      const d = isDate(date) ? date : localDate();
      let title = str(name, 80), exercises = [], pid = null;
      if (program_id) {
        const p = db.prepare("SELECT * FROM programs WHERE id = ?").get(program_id);
        need(p, "Programme introuvable.");
        pid = p.id; title = title || p.name;
        exercises = db.prepare("SELECT * FROM program_exercises WHERE program_id = ? ORDER BY position, id").all(p.id);
      }
      const id = db.prepare("INSERT INTO workouts (date, program_id, name) VALUES (?, ?, ?)").run(d, pid, title || "Séance libre").lastInsertRowid;
      const ins = db.prepare("INSERT INTO workout_exercises (workout_id, position, name, muscle, sets, reps, weight, rest_s, duration_min, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
      exercises.forEach((e, n) => ins.run(id, n, e.name, e.muscle, e.sets, e.reps, e.weight, e.rest_s, e.duration_min, e.notes));
      return id;
    })(),
  getWorkout: (id) => {
    const w = db.prepare("SELECT * FROM workouts WHERE id = ?").get(id);
    need(w, "Séance introuvable.");
    return workoutView(w);
  },
  listDayWorkouts: (date) => db.prepare("SELECT * FROM workouts WHERE date = ? ORDER BY id").all(date).map(workoutView),
  updateWorkout: (id, d) => {
    const name = str(d.name, 80);
    need(name, "Le nom de la séance est obligatoire.");
    return db.prepare("UPDATE workouts SET name = ?, notes = ?, duration_min = ? WHERE id = ?").run(name, str(d.notes, 500), optNum(d.duration_min, 0, 600, "Durée"), id).changes;
  },
  deleteWorkout: (id) => db.prepare("DELETE FROM workouts WHERE id = ?").run(id).changes,
  addWorkoutExercise: ({ workout_id, ...d }) => {
    need(db.prepare("SELECT 1 FROM workouts WHERE id = ?").get(workout_id), "Séance introuvable.");
    const e = cleanExercise(d);
    const pos = db.prepare("SELECT COALESCE(MAX(position), -1) + 1 AS p FROM workout_exercises WHERE workout_id = ?").get(workout_id).p;
    return db.prepare("INSERT INTO workout_exercises (workout_id, position, name, muscle, sets, reps, weight, rest_s, duration_min, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .run(workout_id, pos, e.name, e.muscle, e.sets, e.reps, e.weight, e.rest_s, e.duration_min, e.notes).lastInsertRowid;
  },
  // Modifie un exercice d'une séance (case « fait », séries, répétitions, charge…)
  updateWorkoutExercise: (id, patch) => {
    const cur = db.prepare("SELECT * FROM workout_exercises WHERE id = ?").get(id);
    need(cur, "Exercice introuvable.");
    const e = cleanExercise({ ...cur, ...patch });
    const done = patch.done === undefined ? cur.done : patch.done ? 1 : 0;
    return db.prepare("UPDATE workout_exercises SET name=?, muscle=?, sets=?, reps=?, weight=?, rest_s=?, duration_min=?, notes=?, done=? WHERE id=?")
      .run(e.name, e.muscle, e.sets, e.reps, e.weight, e.rest_s, e.duration_min, e.notes, done, id).changes;
  },
  removeWorkoutExercise: (id) => db.prepare("DELETE FROM workout_exercises WHERE id = ?").run(id).changes,
  setAllDone: ({ id, done }) => db.prepare("UPDATE workout_exercises SET done = ? WHERE workout_id = ?").run(done ? 1 : 0, id).changes,
  // Termine la séance : durée = celle donnée, sinon celle des exercices faits (ou prévue s'il n'y en a aucun de coché)
  finishWorkout: ({ id, duration_min }) => {
    const w = api.getWorkout(id);
    const given = duration_min === "" || duration_min == null ? null : Math.round(clampNum(duration_min, 0, 600, "Durée"));
    const minutes = given != null ? given : w.done_count ? w.done_min : w.planned_min;
    if (!w.done_count) db.prepare("UPDATE workout_exercises SET done = 1 WHERE workout_id = ?").run(id); // séance terminée sans rien cocher : tout est considéré comme fait
    return db.prepare("UPDATE workouts SET finished = 1, duration_min = ? WHERE id = ?").run(minutes, id).changes;
  },
  reopenWorkout: (id) => db.prepare("UPDATE workouts SET finished = 0 WHERE id = ?").run(id).changes,

  /* ----- Journal des repas ----- */
  listMealLogs: (date) =>
    db.prepare("SELECT * FROM meal_logs WHERE date = ? ORDER BY CASE slot WHEN 'breakfast' THEN 1 WHEN 'lunch' THEN 2 WHEN 'snack' THEN 3 ELSE 4 END, id").all(date)
      .map((l) => ({ ...l, ...roundMacros(l) })),
  // Trois façons d'ajouter : un repas enregistré (× portions), un aliment (en grammes) ou une saisie libre
  addMealLog: (d) => {
    need(isDate(d.date), "Date invalide.");
    need(Object.prototype.hasOwnProperty.call(SLOTS, d.slot), "Choisis un moment de la journée.");
    let name, meal_id = null, servings = 1, m;
    if (d.meal_id) {
      const meal = api.getMeal(Number(d.meal_id));
      servings = clampNum(d.servings ?? 1, 0.25, 50, "Portions");
      name = meal.name; meal_id = meal.id;
      m = scaleMacros(meal.items.reduce((t, i) => ({ kcal: t.kcal + (i.grams / 100) * i.kcal, protein: t.protein + (i.grams / 100) * i.protein, carbs: t.carbs + (i.grams / 100) * i.carbs, fat: t.fat + (i.grams / 100) * i.fat }), { kcal: 0, protein: 0, carbs: 0, fat: 0 }), servings / (meal.servings || 1));
    } else if (d.food_id) {
      const f = db.prepare("SELECT * FROM foods WHERE id = ?").get(Number(d.food_id));
      need(f, "Aliment introuvable.");
      const grams = clampNum(d.grams, 1, 5000, "Quantité");
      name = `${f.name} (${Math.round(grams)} g)`; m = macrosOf(grams, f);
    } else {
      name = str(d.name, 80);
      need(name, "Donne un nom à cette entrée.");
      m = { kcal: clampNum(d.kcal ?? 0, 0, 10000, "Calories"), protein: clampNum(d.protein ?? 0, 0, 1000, "Protéines"), carbs: clampNum(d.carbs ?? 0, 0, 1000, "Glucides"), fat: clampNum(d.fat ?? 0, 0, 1000, "Lipides") };
    }
    return db.prepare("INSERT INTO meal_logs (date, slot, name, meal_id, servings, kcal, protein, carbs, fat) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .run(d.date, d.slot, name, meal_id, servings, m.kcal, m.protein, m.carbs, m.fat).lastInsertRowid;
  },
  // Change le moment de la journée ou le nombre de portions (les apports sont recalculés proportionnellement)
  updateMealLog: (id, d) => {
    const cur = db.prepare("SELECT * FROM meal_logs WHERE id = ?").get(id);
    need(cur, "Entrée introuvable.");
    const slot = d.slot === undefined ? cur.slot : d.slot;
    need(Object.prototype.hasOwnProperty.call(SLOTS, slot), "Moment de la journée invalide.");
    const servings = d.servings === undefined ? cur.servings : clampNum(d.servings, 0.25, 50, "Portions");
    const k = servings / (cur.servings || 1);
    return db.prepare("UPDATE meal_logs SET slot = ?, servings = ?, kcal = ?, protein = ?, carbs = ?, fat = ? WHERE id = ?")
      .run(slot, servings, cur.kcal * k, cur.protein * k, cur.carbs * k, cur.fat * k, id).changes;
  },
  deleteMealLog: (id) => db.prepare("DELETE FROM meal_logs WHERE id = ?").run(id).changes,
  // Reprend les repas d'un autre jour (« comme hier »)
  copyMealLogs: ({ from, to }) => {
    need(isDate(from) && isDate(to) && from !== to, "Dates invalides.");
    return db.prepare("INSERT INTO meal_logs (date, slot, name, meal_id, servings, kcal, protein, carbs, fat) SELECT ?, slot, name, meal_id, servings, kcal, protein, carbs, fat FROM meal_logs WHERE date = ?").run(to, from).changes;
  },

  /* ----- Synthèses ----- */
  daySummary: (date) => {
    const t = db.prepare("SELECT COALESCE(SUM(kcal),0) AS kcal, COALESCE(SUM(protein),0) AS protein, COALESCE(SUM(carbs),0) AS carbs, COALESCE(SUM(fat),0) AS fat, COUNT(*) AS n FROM meal_logs WHERE date = ?").get(date);
    const workouts = api.listDayWorkouts(date);
    return { date, totals: roundMacros(t), meal_count: t.n, workouts, workout_minutes: workouts.reduce((s, w) => s + w.minutes, 0), goals: api.getGoals() };
  },

  // Statistiques jour par jour entre deux dates incluses
  rangeStats: ({ from, to }) => {
    need(isDate(from) && isDate(to) && from <= to, "Période invalide.");
    const meals = new Map(db.prepare("SELECT date, SUM(kcal) AS kcal, SUM(protein) AS protein, SUM(carbs) AS carbs, SUM(fat) AS fat, COUNT(*) AS n FROM meal_logs WHERE date BETWEEN ? AND ? GROUP BY date").all(from, to).map((r) => [r.date, r]));
    const works = new Map(db.prepare("SELECT date, COUNT(*) AS n, COALESCE(SUM(duration_min),0) AS minutes FROM workouts WHERE finished = 1 AND date BETWEEN ? AND ? GROUP BY date").all(from, to).map((r) => [r.date, r]));
    const days = [];
    for (let d = from; d <= to; d = addDays(d, 1)) {
      const m = meals.get(d), w = works.get(d);
      days.push({ date: d, logged: !!m, kcal: m ? Math.round(m.kcal) : 0, protein: m ? r1(m.protein) : 0, carbs: m ? r1(m.carbs) : 0, fat: m ? r1(m.fat) : 0, sessions: w ? w.n : 0, minutes: w ? w.minutes : 0 });
    }
    const logged = days.filter((x) => x.logged), avg = (k) => (logged.length ? r1(logged.reduce((s, x) => s + x[k], 0) / logged.length) : 0);
    return {
      from, to, days,
      summary: { days: days.length, days_logged: logged.length, avg_kcal: Math.round(avg("kcal")), avg_protein: avg("protein"), avg_carbs: avg("carbs"), avg_fat: avg("fat"),
        sessions: days.reduce((s, x) => s + x.sessions, 0), minutes: days.reduce((s, x) => s + x.minutes, 0) },
    };
  },

  // Séries effectuées par groupe musculaire (exercices cochés des séances terminées)
  muscleStats: ({ from, to }) =>
    db.prepare(
      `SELECT CASE WHEN e.muscle = '' THEN 'Autre' ELSE e.muscle END AS muscle, SUM(e.sets) AS sets, COUNT(*) AS exercises
       FROM workout_exercises e JOIN workouts w ON w.id = e.workout_id
       WHERE w.finished = 1 AND e.done = 1 AND w.date BETWEEN ? AND ? GROUP BY 1 ORDER BY sets DESC, fold(muscle)`
    ).all(from, to),

  // Tableau de bord : aujourd'hui, la semaine en cours (lundi à dimanche) et la série de jours suivis
  dashboard: (todayArg) => {
    const today = isDate(todayArg) ? todayArg : localDate();
    const start = weekStart(today), end = addDays(start, 6);
    const week = api.rangeStats({ from: start, to: end });
    const tracked = new Set([
      ...db.prepare("SELECT DISTINCT date FROM meal_logs WHERE date >= ?").all(addDays(today, -400)).map((r) => r.date),
      ...db.prepare("SELECT DISTINCT date FROM workouts WHERE finished = 1 AND date >= ?").all(addDays(today, -400)).map((r) => r.date),
    ]);
    let streak = 0, d = tracked.has(today) ? today : addDays(today, -1); // la journée en cours ne casse pas la série
    while (tracked.has(d)) { streak++; d = addDays(d, -1); }
    const goals = api.getGoals();
    return { today: api.daySummary(today), week: { from: start, to: end, ...week.summary, days: week.days, sessions_goal: goals.sessions }, streak, goals };
  },
};

function backupTo(file) {
  return db.backup(file);
}

module.exports = { init, close, backupTo, api, PHOTO_RE, MUSCLES, SLOTS, DEFAULT_GOALS, _internals: { localDate, addDays, weekStart, estimateMinutes } };
