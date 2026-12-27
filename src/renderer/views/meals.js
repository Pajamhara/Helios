// Repas : recettes composées d'ingrédients, avec leurs apports
(function (A) {
  const { $, esc } = A;

  A.views.meals = {
    async render(root) {
      if (A.state.mealId) {
        try { return await detail(root, A.state.mealId); } catch { A.state.mealId = null; }
      }
      const list = await A.api("listMeals", { q: A.state.mealQ });
      root.innerHTML = `
        <div class="page-head"><h1>Repas</h1><div class="head-actions"><button class="btn primary" id="new">＋ Repas</button></div></div>
        <div class="toolbar"><input type="search" id="q" placeholder="Rechercher un repas…" value="${esc(A.state.mealQ)}" /></div>
        ${list.length ? `<div class="cards-grid">${list.map((m) => `<button class="card pcard" data-id="${m.id}">
          <h3>${esc(m.name)}</h3><div class="sub">${m.item_count} ingrédient${m.item_count > 1 ? "s" : ""} · ${A.n(m.servings, 2)} portion${m.servings > 1 ? "s" : ""}</div>
          <div class="stats"><div><div class="l">Par portion</div><div class="v">${A.kcal(m.per_serving.kcal)}</div></div></div><div>${A.macroChips(m.per_serving)}</div></button>`).join("")}</div>`
          : `<section class="card">${A.state.mealQ ? A.emptyState("Aucun repas ne correspond à cette recherche.") : A.emptyState("Aucun repas pour l'instant. Compose un repas avec ses ingrédients : Helios calcule les calories et les macronutriments, puis tu l'ajoutes au journal en un clic.", "＋ Créer un repas", "empty-new")}</section>`}`;
      $("#new", root).onclick = () => A.openMealForm();
      const e = $("#empty-new", root); if (e) e.onclick = () => A.openMealForm();
      let t; $("#q", root).oninput = (ev) => { clearTimeout(t); t = setTimeout(() => { A.state.mealQ = ev.target.value; A.refresh().then(() => { const q = $("#q"); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }); }, 250); };
      root.querySelectorAll(".pcard").forEach((c) => (c.onclick = () => { A.state.mealId = Number(c.dataset.id); A.refresh(); }));
    },
  };

  async function detail(root, id) {
    const m = await A.api("getMeal", id);
    root.innerHTML = `
      <button class="btn small back" id="back">← Repas</button>
      <div class="page-head"><div><h1>${esc(m.name)}</h1><div class="sub">${A.n(m.servings, 2)} portion${m.servings > 1 ? "s" : ""}${m.notes ? ` · ${esc(m.notes)}` : ""}</div></div>
        <div class="head-actions"><button class="btn primary" id="log">＋ Ajouter au journal</button><button class="btn" id="edit">Modifier</button><button class="btn danger" id="del">Supprimer</button></div></div>
      <div class="kpis"><div class="kpi"><div class="label">Par portion</div><div class="value">${A.kcal(m.per_serving.kcal)}</div><div class="sub">${A.macroChips(m.per_serving)}</div></div>
        <div class="kpi"><div class="label">Total de la recette</div><div class="value">${A.kcal(m.total.kcal)}</div><div class="sub">${A.macroChips(m.total)}</div></div>
        <div class="kpi"><div class="label">Poids total</div><div class="value">${A.n(m.items.reduce((s, i) => s + i.grams, 0))} g</div></div></div>
      <section class="card"><table><thead><tr><th>Ingrédient</th><th class="num">Quantité</th><th class="num">Calories</th><th class="num">Protéines</th><th class="num">Glucides</th><th class="num">Lipides</th></tr></thead>
        <tbody>${m.items.map((i) => `<tr><td>${esc(i.name)}${i.brand ? ` <span class="muted">— ${esc(i.brand)}</span>` : ""}</td><td class="num">${A.n(i.grams)} g</td><td class="num">${A.n(i.macros.kcal)}</td><td class="num">${A.n(i.macros.protein, 1)} g</td><td class="num">${A.n(i.macros.carbs, 1)} g</td><td class="num">${A.n(i.macros.fat, 1)} g</td></tr>`).join("")}
          <tr class="total"><td>Total</td><td class="num">${A.n(m.items.reduce((s, i) => s + i.grams, 0))} g</td><td class="num">${A.n(m.total.kcal)}</td><td class="num">${A.n(m.total.protein, 1)} g</td><td class="num">${A.n(m.total.carbs, 1)} g</td><td class="num">${A.n(m.total.fat, 1)} g</td></tr></tbody></table></section>`;
    $("#back", root).onclick = () => { A.state.mealId = null; A.refresh(); };
    $("#log", root).onclick = () => A.openMealLogModal({ date: A.today(), mealId: id });
    $("#edit", root).onclick = () => A.openMealForm(m);
    $("#del", root).onclick = async () => {
      if (await A.confirm(`Supprimer le repas « ${m.name} » ? Les entrées déjà enregistrées dans le journal sont conservées.`)) { await A.api("deleteMeal", id); A.state.mealId = null; A.toast("Repas supprimé"); A.refresh(); }
    };
  }
})(window.Helios);
