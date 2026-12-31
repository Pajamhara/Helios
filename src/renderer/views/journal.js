// Journal : séances et repas d'une journée
(function (A) {
  const { $, esc } = A;
  const SLOTS = ["breakfast", "lunch", "snack", "dinner"];
  const num = (v) => { const n = parseFloat(String(v).replace(",", ".")); return Number.isFinite(n) ? n : null; };

  function exRow(e) {
    return `<div class="wk-ex ${e.done ? "done" : ""}" data-ex="${e.id}">
      <input type="checkbox" data-f="done" ${e.done ? "checked" : ""} aria-label="Exercice fait" />
      <div class="exn">${A.exThumb(e)}<div class="nm"><b title="${esc(e.name)}">${esc(e.name)}</b><span class="sub">${esc(e.muscle || "—")} · repos ${e.rest_s} s</span></div></div>
      <input type="number" data-f="sets" min="1" max="30" value="${e.sets}" aria-label="Séries" />
      <input type="text" data-f="reps" maxlength="20" value="${esc(e.reps)}" aria-label="Répétitions" />
      <input type="number" data-f="weight" min="0" max="1000" step="0.5" value="${e.weight ?? ""}" placeholder="—" aria-label="Charge en kg" />
      <input type="number" data-f="duration_min" min="0" max="300" value="${e.duration_min}" aria-label="Durée en minutes" />
      <button class="icon-btn danger" data-rm aria-label="Retirer l'exercice">✕</button></div>`;
  }

  function wkCard(w) {
    return `<div class="wk ${w.finished ? "finished" : ""}" data-wk="${w.id}">
      <div class="wk-head"><div><h3>${esc(w.name)}</h3>
        <div class="sub">${w.done_count}/${w.total_count} exercices · ${w.finished ? `terminée en ${A.minutes(w.duration_min)}` : `prévu ${A.minutes(w.planned_min)}`}${w.notes ? ` · ${esc(w.notes)}` : ""}</div></div>
        <div class="wk-actions">
          ${w.finished ? `<span class="badge good">Terminée</span><button class="btn small" data-act="reopen">Rouvrir</button>`
            : `<button class="btn small" data-act="all">Tout cocher</button><button class="btn small primary" data-act="finish">Terminer la séance</button>`}
          <button class="btn small" data-act="addex">＋ Exercice</button>
          <button class="icon-btn" data-act="edit" title="Modifier la séance" aria-label="Modifier la séance">✏️</button>
          <button class="icon-btn danger" data-act="del" title="Supprimer la séance" aria-label="Supprimer la séance">🗑️</button></div></div>
      ${w.exercises.length ? `<div class="wk-ex head"><span></span><span>Exercice</span><span>Séries</span><span>Reps</span><span>Charge kg</span><span>Min</span><span></span></div>${w.exercises.map(exRow).join("")}`
        : `<div class="muted" style="padding:6px 0">Aucun exercice : ajoute-en avec « ＋ Exercice ».</div>`}</div>`;
  }

  // Redessine une seule séance (sans perdre la position dans la page)
  async function rerender(el) {
    const fresh = await A.api("getWorkout", Number(el.dataset.wk));
    const tmp = document.createElement("div");
    tmp.innerHTML = wkCard(fresh);
    const node = tmp.firstElementChild;
    el.replaceWith(node);
    A.hydratePhotos(node);
    bindWk(node, fresh);
  }

  function finishModal(w) {
    const suggested = w.done_count ? w.done_min : w.planned_min;
    A.openModal({
      title: "Terminer la séance",
      html: `<form novalidate><p class="sub" style="margin-top:0">${w.done_count === 0 ? "Aucun exercice n'est coché : ils seront tous comptés comme faits." : `${w.done_count} exercice${w.done_count > 1 ? "s" : ""} sur ${w.total_count} fait${w.done_count > 1 ? "s" : ""}.`}</p>
        <label class="field"><span>Durée réelle (minutes)</span><input type="number" name="d" min="0" max="600" value="${suggested}" /></label>
        <div class="form-error" role="alert"></div>
        <div class="modal-foot"><button type="button" class="btn" data-cancel>Annuler</button><button class="btn primary">Terminer</button></div></form>`,
      onMount(modal, close) {
        $("[data-cancel]", modal).onclick = close;
        $("form", modal).onsubmit = async (e) => {
          e.preventDefault();
          try { await A.api("finishWorkout", { id: w.id, duration_min: e.target.elements.d.value }); close(); A.toast("Séance terminée, bravo !"); A.refresh(); }
          catch (err) { $(".form-error", modal).textContent = A.errMsg(err); }
        };
      },
    });
  }

  function bindWk(el, w) {
    el.querySelectorAll("[data-ex]").forEach((row) => {
      const id = Number(row.dataset.ex);
      row.querySelectorAll("[data-f]").forEach((inp) => inp.addEventListener("change", async () => {
        const f = inp.dataset.f;
        const value = f === "done" ? inp.checked : f === "reps" ? inp.value : inp.value === "" ? (f === "weight" ? null : inp.value) : num(inp.value);
        try {
          await A.api("updateWorkoutExercise", id, { [f]: value });
          if (f === "done") await rerender(el);      // les compteurs de la séance changent
        } catch (err) { A.toast(A.errMsg(err)); rerender(el); }
      }));
      $("[data-rm]", row).onclick = async () => { await A.api("removeWorkoutExercise", id); rerender(el); };
    });
    el.querySelectorAll("[data-act]").forEach((b) => (b.onclick = async () => {
      const act = b.dataset.act;
      if (act === "all") { await A.api("setAllDone", { id: w.id, done: true }); rerender(el); }
      else if (act === "finish") finishModal(await A.api("getWorkout", w.id));
      else if (act === "reopen") { await A.api("reopenWorkout", w.id); A.refresh(); }
      else if (act === "addex") A.openWorkoutExerciseForm(w.id);
      else if (act === "edit") A.openWorkoutEdit(await A.api("getWorkout", w.id));
      else if (act === "del" && (await A.confirm(`Supprimer la séance « ${w.name} » ?`))) { await A.api("deleteWorkout", w.id); A.toast("Séance supprimée"); A.refresh(); }
    }));
  }

  A.views.journal = {
    async render(root) {
      if (!A.state.date) A.state.date = A.today();
      const date = A.state.date, g = A.state.goals;
      const prev = A.shiftDay(date, -1);
      const [s, logs, prevLogs] = await Promise.all([A.api("daySummary", date), A.api("listMealLogs", date), A.api("listMealLogs", prev)]);
      const bySlot = {};
      logs.forEach((l) => (bySlot[l.slot] = bySlot[l.slot] || []).push(l));
      const t = s.totals, left = g.kcal - t.kcal;
      root.innerHTML = `
        <div class="page-head"><h1>Journal</h1>
          <div class="day-actions">${A.dayNavHtml(date)}<button class="btn small" id="today"${date === A.today() ? " disabled" : ""}>Aujourd'hui</button><input type="date" id="pick" value="${date}" aria-label="Choisir une date" /></div></div>
        <section class="card"><div class="card-head"><h2>Bilan de la journée</h2><span class="muted">${left >= 0 ? `il reste ${A.kcal(left)}` : `${A.kcal(-left)} au-dessus de l'objectif`}</span></div>
          ${A.progress(t.kcal, g.kcal)}
          <div class="sub" style="margin:-2px 0 8px">${A.kcal(t.kcal)} sur ${A.kcal(g.kcal)}</div>${A.macroRows(t, g)}</section>
        <section class="card"><div class="card-head"><h2>Entraînement</h2><div class="head-actions">${s.workout_minutes ? `<span class="muted">${A.minutes(s.workout_minutes)} aujourd'hui</span>` : ""}<button class="btn small primary" id="new-wk">＋ Séance</button></div></div>
          <div id="wks">${s.workouts.length ? s.workouts.map(wkCard).join("") : `<div class="empty" style="padding:22px 8px">Aucune séance ce jour-là.</div>`}</div></section>
        <section class="card"><div class="card-head"><h2>Repas</h2>${!logs.length && prevLogs.length ? `<button class="btn small" id="copy">Reprendre les repas de la veille</button>` : ""}</div>
          ${SLOTS.map((k) => { const list = bySlot[k] || [], kc = list.reduce((x, l) => x + l.kcal, 0);
            return `<div class="slot"><div class="slot-head"><h3>${esc(A.state.meta.slots[k])} <span class="muted" style="font-weight:400">${kc ? A.kcal(kc) : ""}</span></h3><button class="btn small" data-add="${k}">＋ Ajouter</button></div>
              ${list.map((l) => `<div class="entry" data-log="${l.id}"><div class="nm">${esc(l.name)}${l.servings !== 1 ? ` <span class="muted">× ${A.n(l.servings, 2)}</span>` : ""}<div class="sub">${A.macroChips(l)}</div></div><span class="k">${A.kcal(l.kcal)}</span>
                <span><button class="icon-btn" data-edit aria-label="Modifier">✏️</button><button class="icon-btn danger" data-del aria-label="Supprimer">🗑️</button></span></div>`).join("") || `<div class="sub" style="padding:2px 0 8px">Rien pour l'instant.</div>`}</div>`; }).join("")}
        </section>`;
      A.bindDayNav(root);
      $("#today", root).onclick = () => { A.state.date = A.today(); A.refresh(); };
      $("#pick", root).onchange = (e) => { if (e.target.value) { A.state.date = e.target.value; A.refresh(); } };
      $("#new-wk", root).onclick = () => A.openStartWorkout(date);
      A.hydratePhotos(root);
      root.querySelectorAll(".wk").forEach((el) => bindWk(el, s.workouts.find((x) => x.id === Number(el.dataset.wk))));
      root.querySelectorAll("[data-add]").forEach((b) => (b.onclick = () => A.openMealLogModal({ date, slot: b.dataset.add })));
      root.querySelectorAll("[data-log]").forEach((row) => {
        const log = logs.find((l) => l.id === Number(row.dataset.log));
        $("[data-edit]", row).onclick = () => A.openMealLogEdit(log);
        $("[data-del]", row).onclick = async () => { await A.api("deleteMealLog", log.id); A.refresh(); };
      });
      const copy = $("#copy", root);
      if (copy) copy.onclick = async () => { const n = await A.api("copyMealLogs", { from: prev, to: date }); A.toast(`${n} entrée${n > 1 ? "s" : ""} reprise${n > 1 ? "s" : ""}`); A.refresh(); };
    },
  };
})(window.Helios);
