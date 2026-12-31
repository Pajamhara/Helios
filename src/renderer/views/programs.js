// Programmes de musculation : liste d'exercices avec séries, répétitions, charge, repos et durée
(function (A) {
  const { $, esc } = A;

  A.views.programs = {
    async render(root) {
      if (A.state.programId) {
        try { return await detail(root, A.state.programId); } catch { A.state.programId = null; } // supprimé : retour à la liste
      }
      const list = await A.api("listPrograms");
      root.innerHTML = `
        <div class="page-head"><h1>Programmes</h1><div class="head-actions"><button class="btn primary" id="new">＋ Programme</button></div></div>
        ${list.length ? `<div class="cards-grid">${list.map((p) => `<button class="card pcard" data-id="${p.id}">
          <h3>${esc(p.name)}</h3><div class="sub">${esc(p.notes || "")}</div>
          <div class="stats"><div><div class="l">Exercices</div><div class="v">${p.exercise_count}</div></div><div><div class="l">Durée</div><div class="v">${A.minutes(p.total_min)}</div></div></div>
          <div>${p.muscles.map(A.muscleChip).join(" ")}</div></button>`).join("")}</div>`
          : `<section class="card">${A.emptyState("Aucun programme pour l'instant. Crée ta première séance type (par exemple « Push », « Pull », « Jambes ») avec ses exercices et leur durée : tu pourras la lancer en un clic dans le journal.", "＋ Créer un programme", "empty-new")}</section>`}`;
      $("#new", root).onclick = () => A.openProgramForm();
      const e = $("#empty-new", root); if (e) e.onclick = () => A.openProgramForm();
      root.querySelectorAll(".pcard").forEach((c) => (c.onclick = () => { A.state.programId = Number(c.dataset.id); A.refresh(); }));
    },
  };

  async function detail(root, id) {
    const p = await A.api("getProgram", id);
    root.innerHTML = `
      <button class="btn small back" id="back">← Programmes</button>
      <div class="page-head"><div><h1>${esc(p.name)}</h1><div class="sub">${p.exercise_count} exercices · ${A.minutes(p.total_min)}${p.notes ? ` · ${esc(p.notes)}` : ""}</div></div>
        <div class="head-actions"><button class="btn primary" id="start">▶ Démarrer aujourd'hui</button><button class="btn" id="edit">Modifier</button><button class="btn" id="dup">Dupliquer</button><button class="btn danger" id="del">Supprimer</button></div></div>
      <section class="card"><div style="overflow-x:auto"><table>
        <thead><tr><th>#</th><th>Exercice</th><th>Muscle</th><th class="num">Séries × reps</th><th class="num">Charge</th><th class="num">Repos</th><th class="num">Durée</th></tr></thead>
        <tbody>${p.exercises.map((e, i) => `<tr><td class="muted">${i + 1}</td><td class="item-name"><div class="withthumb">${A.exThumb(e)}<div>${esc(e.name)}${e.notes ? `<small>${esc(e.notes)}</small>` : ""}</div></div></td><td>${A.muscleChip(e.muscle)}</td>
          <td class="num">${e.sets} × ${esc(e.reps)}</td><td class="num">${e.weight != null ? `${A.n(e.weight, 1)} kg` : "—"}</td><td class="num">${e.rest_s} s</td><td class="num">${e.duration_min} min</td></tr>`).join("")}
          <tr class="total"><td colspan="6">Durée totale</td><td class="num">${A.minutes(p.total_min)}</td></tr></tbody></table></div></section>`;
    A.hydratePhotos(root);
    $("#back", root).onclick = () => { A.state.programId = null; A.refresh(); };
    $("#start", root).onclick = async () => { await A.api("startWorkout", { date: A.today(), program_id: id }); A.toast("Séance démarrée"); A.goJournal(A.today()); };
    $("#edit", root).onclick = () => A.openProgramForm(p);
    $("#dup", root).onclick = async () => { A.state.programId = await A.api("duplicateProgram", id); A.toast("Programme dupliqué"); A.refresh(); };
    $("#del", root).onclick = async () => {
      if (await A.confirm(`Supprimer le programme « ${p.name} » ? Les séances déjà faites sont conservées.`)) { await A.api("deleteProgram", id); A.state.programId = null; A.toast("Programme supprimé"); A.refresh(); }
    };
  }
})(window.Helios);
