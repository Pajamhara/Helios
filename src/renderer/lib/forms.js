// Fenêtres de saisie : aliments, repas, programmes, journal, séances
(function (A) {
  const { $, esc } = A;
  const num = (v) => { const n = parseFloat(String(v ?? "").replace(",", ".")); return Number.isFinite(n) ? n : null; };
  const foodLabel = (f) => (f.brand ? `${f.name} — ${f.brand}` : f.name);
  const estimate = (sets, rest) => Math.max(1, Math.round((sets * (45 + rest)) / 60)); // même estimation que la base

  A.goJournal = (date) => { A.state.date = date; A.go("journal"); };

  /* ================= Aliment ================= */
  A.openFoodForm = (food = null) => {
    A.openModal({
      title: food ? "Modifier l'aliment" : "Nouvel aliment",
      html: `<form novalidate>
        <div class="row"><label class="field" style="flex:2"><span>Nom</span><input type="text" name="name" maxlength="80" placeholder="Ex. : Skyr nature" value="${esc(food ? food.name : "")}" /></label>
          <label class="field"><span>Marque (facultatif)</span><input type="text" name="brand" maxlength="60" value="${esc(food ? food.brand : "")}" /></label></div>
        <div class="row">
          <label class="field"><span>Calories</span><input type="number" name="kcal" min="0" max="900" step="0.1" placeholder="auto" value="${food ? food.kcal : ""}" /></label>
          <label class="field"><span>Protéines (g)</span><input type="number" name="protein" min="0" max="100" step="0.1" value="${food ? food.protein : ""}" /></label>
          <label class="field"><span>Glucides (g)</span><input type="number" name="carbs" min="0" max="100" step="0.1" value="${food ? food.carbs : ""}" /></label>
          <label class="field"><span>Lipides (g)</span><input type="number" name="fat" min="0" max="100" step="0.1" value="${food ? food.fat : ""}" /></label>
        </div>
        <div class="hint">Valeurs pour 100 g. Si tu laisses les calories vides, elles sont calculées : 4 × protéines + 4 × glucides + 9 × lipides.</div>
        <div class="form-error" role="alert"></div>
        <div class="modal-foot"><button type="button" class="btn" data-cancel>Annuler</button><button class="btn primary">${food ? "Enregistrer" : "Ajouter"}</button></div>
      </form>`,
      onMount(modal, close) {
        const f = $("form", modal);
        $("[data-cancel]", modal).onclick = close;
        f.onsubmit = async (e) => {
          e.preventDefault();
          const v = (n) => f.elements[n].value;
          const data = { name: v("name"), brand: v("brand"), kcal: v("kcal"), protein: v("protein") || 0, carbs: v("carbs") || 0, fat: v("fat") || 0 };
          try {
            if (food) await A.api("updateFood", food.id, data); else await A.api("addFood", data);
            close(); A.toast(food ? "Aliment modifié" : "Aliment ajouté"); A.refresh();
          } catch (err) { $(".form-error", modal).textContent = A.errMsg(err); }
        };
      },
    });
  };

  /* ================= Repas (recette) ================= */
  A.openMealForm = async (meal = null) => {
    const foods = await A.api("listFoods");
    const byLabel = new Map(foods.map((f) => [foodLabel(f).toLowerCase(), f]));
    const byId = new Map(foods.map((f) => [f.id, f]));
    const rows = meal ? meal.items.map((i) => ({ label: foodLabel(byId.get(i.food_id) || i), grams: i.grams })) : [{ label: "", grams: "" }];
    A.openModal({
      title: meal ? "Modifier le repas" : "Nouveau repas", size: "xl",
      html: `<form novalidate>
        <div class="row"><label class="field" style="flex:3"><span>Nom du repas</span><input type="text" name="name" maxlength="80" placeholder="Ex. : Poulet, riz et brocoli" value="${esc(meal ? meal.name : "")}" /></label>
          <label class="field"><span>Portions obtenues</span><input type="number" name="servings" min="0.25" max="50" step="0.25" value="${meal ? meal.servings : 1}" /></label></div>
        <div class="field"><span>Ingrédients</span>
          <div class="ing-grid head"><span>Aliment</span><span>Quantité (g)</span><span class="r">Apports</span><span></span></div>
          <div id="ings"></div>
          <button type="button" class="btn small" id="add-ing" style="margin-top:8px">＋ Ingrédient</button>
        </div>
        <datalist id="food-dl">${foods.map((f) => `<option value="${esc(foodLabel(f))}"></option>`).join("")}</datalist>
        <div class="totals" id="totals"></div>
        <label class="field"><span>Notes (facultatif)</span><input type="text" name="notes" maxlength="500" value="${esc(meal ? meal.notes : "")}" /></label>
        <div class="form-error" role="alert"></div>
        <div class="modal-foot"><button type="button" class="btn" data-cancel>Annuler</button><button class="btn primary">${meal ? "Enregistrer" : "Créer le repas"}</button></div>
      </form>`,
      onMount(modal, close) {
        const f = $("form", modal), box = $("#ings", modal);
        $("[data-cancel]", modal).onclick = close;
        const macros = (r) => { const fd = byLabel.get(String(r.label).trim().toLowerCase()), g = num(r.grams); return fd && g > 0 ? { kcal: (g / 100) * fd.kcal, protein: (g / 100) * fd.protein, carbs: (g / 100) * fd.carbs, fat: (g / 100) * fd.fat } : null; };
        const recompute = () => {
          let t = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
          box.querySelectorAll(".ing-grid").forEach((el, i) => {
            const m = macros(rows[i]);
            $(".am", el).textContent = m ? `${A.n(m.kcal)} kcal · P ${A.n(m.protein, 1)} · G ${A.n(m.carbs, 1)} · L ${A.n(m.fat, 1)}` : "—";
            if (m) t = { kcal: t.kcal + m.kcal, protein: t.protein + m.protein, carbs: t.carbs + m.carbs, fat: t.fat + m.fat };
          });
          const s = Math.max(0.25, num(f.elements.servings.value) || 1);
          $("#totals", modal).innerHTML = `<div><b>Total</b> : ${A.kcal(t.kcal)} · P ${A.n(t.protein, 1)} g · G ${A.n(t.carbs, 1)} g · L ${A.n(t.fat, 1)} g</div>
            <div><b>Par portion</b> (${A.n(s, 2)}) : <span class="accent">${A.kcal(t.kcal / s)}</span> · P ${A.n(t.protein / s, 1)} g · G ${A.n(t.carbs / s, 1)} g · L ${A.n(t.fat / s, 1)} g</div>`;
        };
        const paint = () => {
          box.innerHTML = rows.map((r, i) => `<div class="ing-grid" data-i="${i}">
            <input type="text" list="food-dl" data-k="label" placeholder="Choisis un aliment…" value="${esc(r.label)}" aria-label="Aliment" />
            <input type="number" data-k="grams" min="1" max="5000" step="1" placeholder="g" value="${esc(r.grams)}" aria-label="Quantité en grammes" />
            <span class="am muted r"></span><button type="button" class="icon-btn danger" data-rm aria-label="Retirer">✕</button></div>`).join("");
          box.querySelectorAll(".ing-grid").forEach((el) => {
            const i = Number(el.dataset.i);
            el.querySelectorAll("input").forEach((inp) => inp.addEventListener("input", () => { rows[i][inp.dataset.k] = inp.value; recompute(); }));
            $("[data-rm]", el).onclick = () => { rows.splice(i, 1); if (!rows.length) rows.push({ label: "", grams: "" }); paint(); };
          });
          recompute();
        };
        $("#add-ing", modal).onclick = () => { rows.push({ label: "", grams: "" }); paint(); box.querySelector(".ing-grid:last-child input").focus(); };
        f.elements.servings.addEventListener("input", recompute);
        paint();
        f.onsubmit = async (e) => {
          e.preventDefault();
          const err = $(".form-error", modal);
          const items = [];
          for (const r of rows.filter((x) => String(x.label).trim() || String(x.grams).trim())) {
            const fd = byLabel.get(String(r.label).trim().toLowerCase());
            if (!fd) return (err.textContent = `Choisis « ${String(r.label).trim() || "…"} » dans la liste des aliments (ajoute-le d'abord dans l'onglet Aliments s'il n'existe pas).`);
            items.push({ food_id: fd.id, grams: num(r.grams) });
          }
          try {
            const data = { name: f.elements.name.value, servings: num(f.elements.servings.value) || 1, notes: f.elements.notes.value, items };
            if (meal) await A.api("updateMeal", meal.id, data); else A.state.mealId = await A.api("addMeal", data);
            close(); A.toast(meal ? "Repas modifié" : "Repas créé"); A.refresh();
          } catch (e2) { err.textContent = A.errMsg(e2); }
        };
      },
    });
  };

  /* ================= Programme de musculation ================= */
  A.openProgramForm = async (program = null) => {
    const names = await A.api("exerciseNames");
    const known = new Map(names.map((n) => [n.name.toLowerCase(), n.muscle]));
    const blank = () => ({ name: "", muscle: "", sets: 3, reps: "10", weight: "", rest_s: 60, duration_min: "", notes: "" });
    const rows = program ? program.exercises.map((e) => ({ ...e, weight: e.weight ?? "" })) : [blank()];
    const muscles = A.state.meta.muscles;
    A.openModal({
      title: program ? "Modifier le programme" : "Nouveau programme", size: "xl",
      html: `<form novalidate>
        <div class="row"><label class="field" style="flex:2"><span>Nom du programme</span><input type="text" name="name" maxlength="80" placeholder="Ex. : Push (pectoraux, épaules, triceps)" value="${esc(program ? program.name : "")}" /></label>
          <label class="field" style="flex:2"><span>Notes (facultatif)</span><input type="text" name="notes" maxlength="500" value="${esc(program ? program.notes : "")}" /></label></div>
        <div class="field"><span>Exercices</span>
          <div class="ex-grid head"><span>Exercice</span><span>Muscle</span><span>Séries</span><span>Reps</span><span>Charge (kg)</span><span>Repos (s)</span><span>Durée (min)</span><span></span></div>
          <div id="exs"></div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px"><button type="button" class="btn small" id="add-ex">＋ Exercice</button><span class="muted" id="dur"></span></div>
        </div>
        <datalist id="ex-dl">${names.map((n) => `<option value="${esc(n.name)}"></option>`).join("")}</datalist>
        <div class="hint">La durée de chaque exercice est estimée (séries × (45 s d'effort + repos)) si tu ne la renseignes pas.</div>
        <div class="form-error" role="alert"></div>
        <div class="modal-foot"><button type="button" class="btn" data-cancel>Annuler</button><button class="btn primary">${program ? "Enregistrer" : "Créer le programme"}</button></div>
      </form>`,
      onMount(modal, close) {
        const f = $("form", modal), box = $("#exs", modal);
        $("[data-cancel]", modal).onclick = close;
        const total = () => {
          const t = rows.reduce((s, r) => s + (num(r.duration_min) > 0 ? num(r.duration_min) : estimate(num(r.sets) || 3, num(r.rest_s) ?? 60)), 0);
          $("#dur", modal).textContent = `Durée totale : ${A.minutes(t)}`;
        };
        const paint = () => {
          box.innerHTML = rows.map((r, i) => `<div class="ex-row" data-i="${i}"><div class="ex-grid">
            <input type="text" list="ex-dl" data-k="name" placeholder="Nom de l'exercice" value="${esc(r.name)}" aria-label="Exercice" />
            <select data-k="muscle" aria-label="Muscle"><option value="">—</option>${muscles.map((m) => `<option ${m === r.muscle ? "selected" : ""}>${esc(m)}</option>`).join("")}</select>
            <input type="number" data-k="sets" min="1" max="30" value="${esc(r.sets)}" aria-label="Séries" />
            <input type="text" data-k="reps" maxlength="20" value="${esc(r.reps)}" aria-label="Répétitions" />
            <input type="number" data-k="weight" min="0" max="1000" step="0.5" placeholder="—" value="${esc(r.weight)}" aria-label="Charge" />
            <input type="number" data-k="rest_s" min="0" max="900" step="5" value="${esc(r.rest_s)}" aria-label="Repos" />
            <input type="number" data-k="duration_min" min="0" max="300" placeholder="auto" value="${esc(r.duration_min)}" aria-label="Durée" />
            <span class="acts"><button type="button" class="icon-btn" data-up aria-label="Monter" ${i === 0 ? "disabled" : ""}>↑</button><button type="button" class="icon-btn" data-down aria-label="Descendre" ${i === rows.length - 1 ? "disabled" : ""}>↓</button><button type="button" class="icon-btn danger" data-rm aria-label="Retirer">✕</button></span></div>
            <input type="text" class="ex-note" data-k="notes" maxlength="300" placeholder="Note (tempo, variante, consigne…)" value="${esc(r.notes)}" aria-label="Note" /></div>`).join("");
          box.querySelectorAll(".ex-row").forEach((el) => {
            const i = Number(el.dataset.i);
            el.querySelectorAll("[data-k]").forEach((inp) => {
              inp.addEventListener("input", () => { rows[i][inp.dataset.k] = inp.value; total(); });
              if (inp.dataset.k === "name") inp.addEventListener("change", () => { // exercice déjà connu : on retrouve son muscle
                const m = known.get(inp.value.trim().toLowerCase());
                if (m && !rows[i].muscle) { rows[i].muscle = m; el.querySelector("[data-k=muscle]").value = m; }
              });
            });
            $("[data-up]", el).onclick = () => { [rows[i - 1], rows[i]] = [rows[i], rows[i - 1]]; paint(); };
            $("[data-down]", el).onclick = () => { [rows[i + 1], rows[i]] = [rows[i], rows[i + 1]]; paint(); };
            $("[data-rm]", el).onclick = () => { rows.splice(i, 1); if (!rows.length) rows.push(blank()); paint(); };
          });
          total();
        };
        $("#add-ex", modal).onclick = () => { rows.push({ ...blank(), muscle: rows.length ? rows[rows.length - 1].muscle : "" }); paint(); box.querySelector(".ex-row:last-child input").focus(); };
        paint();
        f.onsubmit = async (e) => {
          e.preventDefault();
          const exercises = rows.filter((r) => String(r.name).trim()).map((r) => ({ ...r, weight: r.weight === "" ? null : num(r.weight), sets: num(r.sets), rest_s: num(r.rest_s), duration_min: r.duration_min === "" ? null : num(r.duration_min) }));
          try {
            const data = { name: f.elements.name.value, notes: f.elements.notes.value, exercises };
            if (program) await A.api("updateProgram", program.id, data); else A.state.programId = await A.api("addProgram", data);
            close(); A.toast(program ? "Programme modifié" : "Programme créé"); A.refresh();
          } catch (err) { $(".form-error", modal).textContent = A.errMsg(err); }
        };
      },
    });
  };


  /* ================= Fiche d'un exercice : images, description, historique ================= */
  A.openExerciseDetail = async (name) => {
    const d = await A.api("getExerciseDetail", name);
    let images = [...d.images], sel = 0;
    const best = d.history.reduce((m, h) => Math.max(m, h.weight || 0), 0);
    A.openModal({
      title: d.name, size: "xl",
      html: `<form novalidate><div class="ex-detail">
        <div class="ex-media">
          <div class="viewer"><div class="main" id="ex-main"></div><div class="thumbs" id="ex-thumbs"></div></div>
          <div class="dropzone" id="drop" tabindex="0">📷 Ajouter des images ou des GIF : clique ici, glisse-les ou colle une image (Ctrl+V)</div>
          <input type="file" accept="image/*" multiple hidden id="file" />
        </div>
        <div class="ex-info">
          <label class="field"><span>Groupe musculaire</span><select name="muscle"><option value="">—</option>${A.state.meta.muscles.map((m) => `<option ${m === d.muscle ? "selected" : ""}>${esc(m)}</option>`).join("")}</select></label>
          <label class="field"><span>Description et consignes d'exécution</span><textarea name="description" rows="7" maxlength="2000" placeholder="Position de départ, mouvement, respiration, erreurs à éviter…">${esc(d.description)}</textarea></label>
          <div class="hint">${d.programs.length ? `Utilisé dans : ${d.programs.map((p) => esc(p.name)).join(", ")}.` : "Cet exercice n'est dans aucun programme pour l'instant."}</div>
          ${d.history.length ? `<div class="subbox"><b>Dernières séances</b>${best ? ` <span class="muted">· record de charge ${A.n(best, 1)} kg</span>` : ""}
            <table style="margin-top:6px"><tbody>${d.history.map((h) => `<tr><td>${esc(A.fmtDate(h.date))}</td><td class="num">${h.sets} × ${esc(h.reps)}</td><td class="num">${h.weight != null ? `${A.n(h.weight, 1)} kg` : "—"}</td></tr>`).join("")}</tbody></table></div>`
            : `<div class="hint">Aucune séance terminée avec cet exercice pour l'instant.</div>`}
        </div></div>
        <div class="form-error" role="alert"></div>
        <div class="modal-foot"><button type="button" class="btn danger" data-remove style="margin-right:auto">Retirer la fiche</button><button type="button" class="btn" data-cancel>Fermer</button><button class="btn primary">Enregistrer</button></div>
      </form>`,
      onMount(modal, close) {
        const form = $("form", modal), err = $(".form-error", modal);
        $("[data-cancel]", modal).onclick = close;
        const main = $("#ex-main", modal), thumbs = $("#ex-thumbs", modal), drop = $("#drop", modal), input = $("#file", modal);
        const label = drop.textContent;

        const render = () => {
          if (sel >= images.length) sel = Math.max(0, images.length - 1);
          main.innerHTML = images.length ? `<img alt="" />` : `<div class="empty-ph">Aucune image pour cet exercice</div>`;
          if (images.length) A.photo(images[sel], false).then((src) => { const im = $("img", main); if (src && im && main.isConnected) im.src = src; });
          thumbs.innerHTML = images.map((file, i) => `<div class="th ${i === sel ? "on" : ""}" data-i="${i}"><img data-photo="${esc(file)}" data-thumb="1" alt="" />
            <button type="button" class="x" data-rm="${i}" aria-label="Retirer l'image">✕</button><button type="button" class="star ${i === 0 ? "on" : ""}" data-cover="${i}" title="Image de couverture">${i === 0 ? "★" : "☆"}</button></div>`).join("");
          A.hydratePhotos(thumbs);
          thumbs.querySelectorAll(".th").forEach((el) => (el.onclick = (e) => {
            if (e.target.closest("[data-rm],[data-cover]")) return;
            sel = Number(el.dataset.i); render();
          }));
          thumbs.querySelectorAll("[data-rm]").forEach((b) => (b.onclick = () => { images.splice(Number(b.dataset.rm), 1); render(); }));
          thumbs.querySelectorAll("[data-cover]").forEach((b) => (b.onclick = () => { const i = Number(b.dataset.cover); if (i > 0) { images.unshift(images.splice(i, 1)[0]); sel = 0; render(); } }));
        };
        const add = async (files) => {
          const list = [...files].filter((x) => x.type.startsWith("image/"));
          if (!list.length) return;
          err.textContent = ""; drop.textContent = "Import en cours…";
          let failed = "";
          for (const file of list) {
            if (images.length >= 8) { failed = "8 images au maximum par exercice."; break; }
            try { images.push(await A.importImage(file)); sel = images.length - 1; render(); } catch (e) { failed = A.errMsg(e) || "Image non prise en charge."; }
          }
          drop.textContent = label;
          if (failed) err.textContent = failed;
        };
        drop.onclick = () => input.click();
        drop.onkeydown = (e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), input.click());
        input.onchange = () => { add(input.files); input.value = ""; };
        drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("over"); });
        drop.addEventListener("dragleave", () => drop.classList.remove("over"));
        drop.addEventListener("drop", (e) => { e.preventDefault(); drop.classList.remove("over"); add(e.dataTransfer.files); });
        const onPaste = (e) => {
          if (!modal.isConnected) return document.removeEventListener("paste", onPaste);
          const files = [...(e.clipboardData ? e.clipboardData.files : [])];
          if (files.length) { e.preventDefault(); add(files); }
        };
        document.addEventListener("paste", onPaste);
        render();

        $("[data-remove]", modal).onclick = async () => {
          if (!(await A.confirm(`Retirer les images et la description de « ${d.name} » ? L'exercice reste dans tes programmes et tes séances.`, "Retirer"))) return;
          await A.api("deleteExerciseDetail", d.name); A.toast("Fiche retirée"); A.refresh();
        };
        form.onsubmit = async (e) => {
          e.preventDefault();
          try {
            await A.api("saveExerciseDetail", { name: d.name, muscle: form.elements.muscle.value, description: form.elements.description.value, images });
            close(); A.toast("Fiche enregistrée"); A.refresh();
          } catch (e2) { err.textContent = A.errMsg(e2); }
        };
      },
    });
  };

  // Créer la fiche d'un exercice qui n'est encore dans aucun programme
  A.openNewExercise = async () => {
    const names = await A.api("exerciseNames");
    A.openModal({
      title: "Nouvel exercice",
      html: `<form novalidate><label class="field"><span>Nom de l'exercice</span><input type="text" name="name" list="ex-dl3" maxlength="80" placeholder="Ex. : Pompes diamant" /></label>
        <datalist id="ex-dl3">${names.map((n) => `<option value="${esc(n.name)}"></option>`).join("")}</datalist>
        <div class="form-error" role="alert"></div>
        <div class="modal-foot"><button type="button" class="btn" data-cancel>Annuler</button><button class="btn primary">Continuer</button></div></form>`,
      onMount(modal, close) {
        $("[data-cancel]", modal).onclick = close;
        $("form", modal).onsubmit = (e) => {
          e.preventDefault();
          const name = e.target.elements.name.value.trim();
          if (!name) return ($(".form-error", modal).textContent = "Saisis le nom de l'exercice.");
          close(); A.openExerciseDetail(name);
        };
      },
    });
  };

  /* ================= Ajouter au journal des repas ================= */
  const defaultSlot = () => { const h = new Date().getHours() + new Date().getMinutes() / 60; return h < 10.5 ? "breakfast" : h < 15 ? "lunch" : h < 18 ? "snack" : "dinner"; };

  A.openMealLogModal = async ({ date, slot, mealId = null }) => {
    const [meals, foods] = await Promise.all([A.api("listMeals"), A.api("listFoods")]);
    const byLabel = new Map(foods.map((f) => [foodLabel(f).toLowerCase(), f]));
    let tab = mealId || meals.length ? "meal" : "food";
    A.openModal({
      title: `Ajouter au journal — ${A.longDate(date)}`,
      html: `<form novalidate>
        <div class="row"><label class="field"><span>Moment</span><select name="slot">${Object.entries(A.state.meta.slots).map(([k, v]) => `<option value="${k}" ${k === (slot || defaultSlot()) ? "selected" : ""}>${esc(v)}</option>`).join("")}</select></label></div>
        <div class="segmented" role="tablist"><button type="button" data-tab="meal">Repas enregistré</button><button type="button" data-tab="food">Aliment</button><button type="button" data-tab="free">Saisie libre</button></div>
        <div data-pane="meal">${meals.length ? `<div class="row"><label class="field" style="flex:3"><span>Repas</span><select name="meal">${meals.map((m) => `<option value="${m.id}" ${m.id === mealId ? "selected" : ""}>${esc(m.name)} — ${A.kcal(m.per_serving.kcal)} / portion</option>`).join("")}</select></label>
            <label class="field"><span>Portions</span><input type="number" name="servings" min="0.25" max="50" step="0.25" value="1" /></label></div>`
          : `<div class="empty" style="padding:14px">Aucun repas enregistré. Crée-en un dans l'onglet « Repas », ou ajoute un aliment ci-dessus.</div>`}</div>
        <div data-pane="food"><div class="row"><label class="field" style="flex:3"><span>Aliment</span><input type="text" name="food" list="food-dl2" placeholder="Choisis un aliment…" /></label>
            <label class="field"><span>Quantité (g)</span><input type="number" name="grams" min="1" max="5000" step="1" value="100" /></label></div>
          <datalist id="food-dl2">${foods.map((f) => `<option value="${esc(foodLabel(f))}"></option>`).join("")}</datalist></div>
        <div data-pane="free"><label class="field"><span>Nom</span><input type="text" name="fname" maxlength="80" placeholder="Ex. : Restaurant, barre de céréales…" /></label>
          <div class="row"><label class="field"><span>Calories</span><input type="number" name="kcal" min="0" max="10000" /></label><label class="field"><span>Protéines (g)</span><input type="number" name="p" min="0" step="0.1" /></label>
            <label class="field"><span>Glucides (g)</span><input type="number" name="c" min="0" step="0.1" /></label><label class="field"><span>Lipides (g)</span><input type="number" name="l" min="0" step="0.1" /></label></div></div>
        <div class="totals" id="preview"></div>
        <div class="form-error" role="alert"></div>
        <div class="modal-foot"><button type="button" class="btn" data-cancel>Annuler</button><button class="btn primary">Ajouter</button></div>
      </form>`,
      onMount(modal, close) {
        const f = $("form", modal);
        $("[data-cancel]", modal).onclick = close;
        const preview = () => {
          let m = null;
          if (tab === "meal" && f.elements.meal) { const x = meals.find((q) => q.id === Number(f.elements.meal.value)); const s = num(f.elements.servings.value) || 0; if (x && s > 0) m = { kcal: x.per_serving.kcal * s, protein: x.per_serving.protein * s, carbs: x.per_serving.carbs * s, fat: x.per_serving.fat * s }; }
          if (tab === "food") { const x = byLabel.get(f.elements.food.value.trim().toLowerCase()), g = num(f.elements.grams.value); if (x && g > 0) m = { kcal: (g / 100) * x.kcal, protein: (g / 100) * x.protein, carbs: (g / 100) * x.carbs, fat: (g / 100) * x.fat }; }
          if (tab === "free") m = { kcal: num(f.elements.kcal.value) || 0, protein: num(f.elements.p.value) || 0, carbs: num(f.elements.c.value) || 0, fat: num(f.elements.l.value) || 0 };
          $("#preview", modal).innerHTML = m ? `<b>Apports</b> : <span class="accent">${A.kcal(m.kcal)}</span> · P ${A.n(m.protein, 1)} g · G ${A.n(m.carbs, 1)} g · L ${A.n(m.fat, 1)} g` : "";
        };
        const show = (t) => {
          tab = t;
          modal.querySelectorAll("[data-tab]").forEach((b) => b.classList.toggle("on", b.dataset.tab === t));
          modal.querySelectorAll("[data-pane]").forEach((p) => (p.hidden = p.dataset.pane !== t));
          preview();
        };
        modal.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => show(b.dataset.tab)));
        f.addEventListener("input", preview);
        show(tab);
        f.onsubmit = async (e) => {
          e.preventDefault();
          const err = $(".form-error", modal);
          const base = { date, slot: f.elements.slot.value };
          try {
            if (tab === "meal") { if (!f.elements.meal) return (err.textContent = "Aucun repas enregistré."); await A.api("addMealLog", { ...base, meal_id: Number(f.elements.meal.value), servings: num(f.elements.servings.value) }); }
            else if (tab === "food") {
              const x = byLabel.get(f.elements.food.value.trim().toLowerCase());
              if (!x) return (err.textContent = "Choisis un aliment dans la liste.");
              await A.api("addMealLog", { ...base, food_id: x.id, grams: num(f.elements.grams.value) });
            } else await A.api("addMealLog", { ...base, name: f.elements.fname.value, kcal: num(f.elements.kcal.value) || 0, protein: num(f.elements.p.value) || 0, carbs: num(f.elements.c.value) || 0, fat: num(f.elements.l.value) || 0 });
            close(); A.toast("Ajouté au journal"); A.state.date = date; if (A.state.view === "journal" || A.state.view === "dashboard") A.refresh(); else A.go("journal");
          } catch (e2) { err.textContent = A.errMsg(e2); }
        };
      },
    });
  };

  // Modifier le nombre de portions ou le moment d'une entrée du journal
  A.openMealLogEdit = (log) => {
    A.openModal({
      title: log.name,
      html: `<form novalidate><div class="row">
          <label class="field"><span>Moment</span><select name="slot">${Object.entries(A.state.meta.slots).map(([k, v]) => `<option value="${k}" ${k === log.slot ? "selected" : ""}>${esc(v)}</option>`).join("")}</select></label>
          <label class="field"><span>Portions</span><input type="number" name="servings" min="0.25" max="50" step="0.25" value="${log.servings}" /></label></div>
        <div class="hint">Les apports sont recalculés proportionnellement aux portions.</div><div class="form-error" role="alert"></div>
        <div class="modal-foot"><button type="button" class="btn" data-cancel>Annuler</button><button class="btn primary">Enregistrer</button></div></form>`,
      onMount(modal, close) {
        const f = $("form", modal);
        $("[data-cancel]", modal).onclick = close;
        f.onsubmit = async (e) => {
          e.preventDefault();
          try { await A.api("updateMealLog", log.id, { slot: f.elements.slot.value, servings: num(f.elements.servings.value) }); close(); A.refresh(); }
          catch (err) { $(".form-error", modal).textContent = A.errMsg(err); }
        };
      },
    });
  };

  /* ================= Séances ================= */
  A.openStartWorkout = async (date) => {
    const programs = await A.api("listPrograms");
    A.openModal({
      title: `Nouvelle séance — ${A.longDate(date)}`,
      html: `<form novalidate>
        ${programs.length ? `<label class="field"><span>Programme</span><select name="program"><option value="">Séance libre (sans programme)</option>${programs.map((p) => `<option value="${p.id}">${esc(p.name)} — ${p.exercise_count} exercices, ${A.minutes(p.total_min)}</option>`).join("")}</select></label>` : `<div class="hint" style="margin-bottom:10px">Tu n'as pas encore de programme : crée-en un dans l'onglet « Programmes », ou démarre une séance libre.</div><input type="hidden" name="program" value="" />`}
        <label class="field" id="name-field"><span>Nom de la séance</span><input type="text" name="name" maxlength="80" placeholder="Ex. : Footing, Cardio, Étirements…" /></label>
        <div class="form-error" role="alert"></div>
        <div class="modal-foot"><button type="button" class="btn" data-cancel>Annuler</button><button class="btn primary">Démarrer</button></div></form>`,
      onMount(modal, close) {
        const f = $("form", modal);
        $("[data-cancel]", modal).onclick = close;
        const sync = () => { $("#name-field", modal).hidden = !!f.elements.program.value; };
        f.elements.program.addEventListener("change", sync); sync();
        f.onsubmit = async (e) => {
          e.preventDefault();
          try { await A.api("startWorkout", { date, program_id: f.elements.program.value ? Number(f.elements.program.value) : null, name: f.elements.name.value }); close(); A.goJournal(date); }
          catch (err) { $(".form-error", modal).textContent = A.errMsg(err); }
        };
      },
    });
  };

  // Ajouter (ou modifier) un exercice dans une séance
  A.openWorkoutExerciseForm = async (workoutId) => {
    const names = await A.api("exerciseNames");
    const known = new Map(names.map((n) => [n.name.toLowerCase(), n.muscle]));
    A.openModal({
      title: "Ajouter un exercice",
      html: `<form novalidate>
        <div class="row"><label class="field" style="flex:2"><span>Exercice</span><input type="text" name="name" list="ex-dl2" maxlength="80" /></label>
          <label class="field"><span>Muscle</span><select name="muscle"><option value="">—</option>${A.state.meta.muscles.map((m) => `<option>${esc(m)}</option>`).join("")}</select></label></div>
        <datalist id="ex-dl2">${names.map((n) => `<option value="${esc(n.name)}"></option>`).join("")}</datalist>
        <div class="row"><label class="field"><span>Séries</span><input type="number" name="sets" min="1" max="30" value="3" /></label><label class="field"><span>Répétitions</span><input type="text" name="reps" maxlength="20" value="10" /></label>
          <label class="field"><span>Charge (kg)</span><input type="number" name="weight" min="0" step="0.5" /></label><label class="field"><span>Repos (s)</span><input type="number" name="rest_s" min="0" step="5" value="60" /></label>
          <label class="field"><span>Durée (min)</span><input type="number" name="duration_min" min="0" placeholder="auto" /></label></div>
        <div class="form-error" role="alert"></div>
        <div class="modal-foot"><button type="button" class="btn" data-cancel>Annuler</button><button class="btn primary">Ajouter</button></div></form>`,
      onMount(modal, close) {
        const f = $("form", modal);
        $("[data-cancel]", modal).onclick = close;
        f.elements.name.addEventListener("change", () => { const m = known.get(f.elements.name.value.trim().toLowerCase()); if (m && !f.elements.muscle.value) f.elements.muscle.value = m; });
        f.onsubmit = async (e) => {
          e.preventDefault();
          const v = (n) => f.elements[n].value;
          try {
            await A.api("addWorkoutExercise", { workout_id: workoutId, name: v("name"), muscle: v("muscle"), sets: num(v("sets")), reps: v("reps"), weight: v("weight") === "" ? null : num(v("weight")), rest_s: num(v("rest_s")), duration_min: v("duration_min") === "" ? null : num(v("duration_min")) });
            close(); A.refresh();
          } catch (err) { $(".form-error", modal).textContent = A.errMsg(err); }
        };
      },
    });
  };

  // Renommer une séance, noter un commentaire, corriger la durée réelle
  A.openWorkoutEdit = (w) => {
    A.openModal({
      title: "Modifier la séance",
      html: `<form novalidate>
        <div class="row"><label class="field" style="flex:3"><span>Nom</span><input type="text" name="name" maxlength="80" value="${esc(w.name)}" /></label>
          <label class="field"><span>Durée réelle (min)</span><input type="number" name="duration" min="0" max="600" placeholder="auto" value="${w.duration_min ?? ""}" /></label></div>
        <label class="field"><span>Notes (ressenti, charges, fatigue…)</span><input type="text" name="notes" maxlength="500" value="${esc(w.notes)}" /></label>
        <div class="form-error" role="alert"></div>
        <div class="modal-foot"><button type="button" class="btn" data-cancel>Annuler</button><button class="btn primary">Enregistrer</button></div></form>`,
      onMount(modal, close) {
        const f = $("form", modal);
        $("[data-cancel]", modal).onclick = close;
        f.onsubmit = async (e) => {
          e.preventDefault();
          try { await A.api("updateWorkout", w.id, { name: f.elements.name.value, notes: f.elements.notes.value, duration_min: f.elements.duration.value === "" ? null : num(f.elements.duration.value) }); close(); A.refresh(); }
          catch (err) { $(".form-error", modal).textContent = A.errMsg(err); }
        };
      },
    });
  };
})(window.Helios);
