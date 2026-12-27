// Réglages : objectifs quotidiens et hebdomadaires
(function (A) {
  const { $ } = A;

  A.views.settings = {
    async render(root) {
      const g = await A.api("getGoals");
      root.innerHTML = `
        <div class="page-head"><h1>Réglages</h1></div>
        <section class="card"><div class="card-head"><h2>Objectifs</h2></div>
          <form id="goals" novalidate>
            <div class="row"><label class="field"><span>Calories par jour</span><input type="number" name="kcal" min="800" max="8000" step="10" value="${g.kcal}" /></label>
              <label class="field"><span>Séances par semaine</span><input type="number" name="sessions" min="0" max="14" value="${g.sessions}" /></label></div>
            <div class="row"><label class="field"><span>Protéines (g)</span><input type="number" name="protein" min="0" max="500" value="${g.protein}" /></label>
              <label class="field"><span>Glucides (g)</span><input type="number" name="carbs" min="0" max="1000" value="${g.carbs}" /></label>
              <label class="field"><span>Lipides (g)</span><input type="number" name="fat" min="0" max="400" value="${g.fat}" /></label></div>
            <div class="subbox" id="check"></div>
            <div class="form-error" role="alert" style="margin-top:8px"></div>
            <div class="head-actions" style="margin-top:6px"><button class="btn primary">Enregistrer</button></div>
          </form></section>`;
      const f = $("#goals", root);
      const check = () => {
        const v = (n) => Number(f.elements[n].value) || 0, k = v("protein") * 4 + v("carbs") * 4 + v("fat") * 9, goal = v("kcal"), diff = k - goal;
        $("#check", root).innerHTML = `Tes macronutriments représentent <b>${A.kcal(k)}</b> (4 × protéines + 4 × glucides + 9 × lipides)${goal ? ` ${Math.abs(diff) <= goal * 0.05 ? `— cohérent avec ton objectif de ${A.kcal(goal)}.` : `— soit ${A.kcal(Math.abs(diff))} de ${diff > 0 ? "plus" : "moins"} que ton objectif de ${A.kcal(goal)}.`}` : ""}`;
      };
      f.addEventListener("input", check); check();
      f.onsubmit = async (e) => {
        e.preventDefault();
        try {
          const v = (n) => f.elements[n].value;
          await A.api("setGoals", { kcal: v("kcal"), protein: v("protein"), carbs: v("carbs"), fat: v("fat"), sessions: v("sessions") });
          A.toast("Objectifs enregistrés"); A.refresh();
        } catch (err) { $(".form-error", root).textContent = A.errMsg(err); }
      };
    },
  };
})(window.Helios);
