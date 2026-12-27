// Aliments : valeurs nutritionnelles pour 100 g
(function (A) {
  const { $, esc } = A;

  const table = (foods) => foods.length ? `<div style="overflow-x:auto"><table>
    <thead><tr><th>Aliment</th><th class="num">Calories</th><th class="num">Protéines</th><th class="num">Glucides</th><th class="num">Lipides</th><th class="num">Utilisé</th><th></th></tr></thead>
    <tbody>${foods.map((f) => `<tr data-id="${f.id}"><td class="item-name">${esc(f.name)}${f.brand ? `<small>${esc(f.brand)}</small>` : ""}</td><td class="num">${A.n(f.kcal)}</td><td class="num">${A.n(f.protein, 1)}</td><td class="num">${A.n(f.carbs, 1)}</td><td class="num">${A.n(f.fat, 1)}</td>
      <td class="num muted">${f.used_in ? `${f.used_in} repas` : "—"}</td><td class="actions"><button class="icon-btn" data-edit aria-label="Modifier">✏️</button><button class="icon-btn danger" data-del aria-label="Supprimer">🗑️</button></td></tr>`).join("")}</tbody></table></div>`
    : A.emptyState("Aucun aliment ne correspond à cette recherche.");

  A.views.foods = {
    async render(root) {
      root.innerHTML = `
        <div class="page-head"><div><h1>Aliments</h1><div class="sub">Valeurs pour 100 g, modifiables</div></div><div class="head-actions"><button class="btn primary" id="new">＋ Aliment</button></div></div>
        <section class="card"><div class="toolbar"><input type="search" id="q" placeholder="Rechercher un aliment…" value="${esc(A.state.foodQ)}" /></div><div id="list"></div></section>`;
      const list = $("#list", root);
      const load = async () => {
        const foods = await A.api("listFoods", { q: A.state.foodQ });
        list.innerHTML = table(foods);
        list.querySelectorAll("tr[data-id]").forEach((tr) => {
          const f = foods.find((x) => x.id === Number(tr.dataset.id));
          $("[data-edit]", tr).onclick = () => A.openFoodForm(f);
          $("[data-del]", tr).onclick = async () => {
            if (!(await A.confirm(`Supprimer « ${f.name} » ?`))) return;
            try { await A.api("deleteFood", f.id); A.toast("Aliment supprimé"); load(); } catch (err) { A.toast(A.errMsg(err)); }
          };
        });
      };
      let t;
      $("#q", root).oninput = (e) => { A.state.foodQ = e.target.value; clearTimeout(t); t = setTimeout(load, 200); };
      $("#new", root).onclick = () => A.openFoodForm();
      load();
    },
  };
})(window.Helios);
