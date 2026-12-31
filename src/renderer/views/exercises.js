// Exercices : la bibliothèque de fiches (images, description, historique)
(function (A) {
  const { $, esc } = A;
  const plural = (n, w) => `${n} ${w}${n > 1 ? "s" : ""}`;

  A.views.exercises = {
    async render(root) {
      const list = await A.api("exerciseCatalog", { q: A.state.exQ, muscle: A.state.exMuscle });
      root.innerHTML = `
        <div class="page-head"><div><h1>Exercices</h1><div class="sub">Une fiche par exercice : images, GIF, consignes et historique de tes charges</div></div>
          <div class="head-actions"><button class="btn primary" id="new">＋ Exercice</button></div></div>
        <div class="toolbar"><input type="search" id="q" placeholder="Rechercher un exercice…" value="${esc(A.state.exQ || "")}" />
          <select id="m" aria-label="Groupe musculaire"><option value="">Tous les muscles</option>${A.state.meta.muscles.map((m) => `<option ${m === A.state.exMuscle ? "selected" : ""}>${esc(m)}</option>`).join("")}</select></div>
        ${list.length ? `<div class="cards-grid ex-grid-cards">${list.map((e) => `<button class="card ecard" data-info="${esc(e.name)}">
          <div class="cover">${e.cover ? `<img data-photo="${esc(e.cover)}" data-thumb="1" alt="" />` : `<span>🏋️</span>`}</div>
          <div class="meta"><h3>${esc(e.name)}</h3><div>${A.muscleChip(e.muscle)}</div>
            <div class="sub">${e.image_count ? plural(e.image_count, "image") : "Pas d'image"}${e.has_description ? " · consignes" : ""}</div>
            <div class="sub">${e.programs ? plural(e.programs, "programme") : "aucun programme"} · ${plural(e.sessions, "séance")}</div></div></button>`).join("")}</div>`
          : `<section class="card">${A.state.exQ || A.state.exMuscle ? A.emptyState("Aucun exercice ne correspond.") : A.emptyState("Aucun exercice pour l'instant. Les exercices de tes programmes apparaissent ici ; tu peux aussi créer une fiche à la main.", "＋ Créer une fiche", "empty-new")}</section>`}`;
      A.hydratePhotos(root);
      $("#new", root).onclick = () => A.openNewExercise();
      const e = $("#empty-new", root); if (e) e.onclick = () => A.openNewExercise();
      let t; $("#q", root).oninput = (ev) => { clearTimeout(t); t = setTimeout(() => { A.state.exQ = ev.target.value; A.refresh().then(() => { const q = $("#q"); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }); }, 250); };
      $("#m", root).onchange = (ev) => { A.state.exMuscle = ev.target.value; A.refresh(); };
    },
  };
})(window.Helios);
