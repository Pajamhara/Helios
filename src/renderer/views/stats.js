// Statistiques : tendances sur 7, 30 ou 90 jours
(function (A) {
  const { $, esc } = A;

  // Regroupe les jours par semaine (du lundi) pour le graphique des séances
  const weeks = (days) => {
    const out = [];
    for (const d of days) {
      const [y, m, dd] = d.date.split("-").map(Number);
      const monday = A.shiftDay(d.date, -((new Date(y, m - 1, dd).getDay() + 6) % 7));
      let w = out.find((x) => x.date === monday);
      if (!w) out.push((w = { date: monday, sessions: 0, minutes: 0 }));
      w.sessions += d.sessions; w.minutes += d.minutes;
    }
    return out;
  };

  A.views.stats = {
    async render(root) {
      const n = A.state.statsDays, to = A.today(), from = A.shiftDay(to, -(n - 1)), g = A.state.goals;
      const [r, muscles] = await Promise.all([A.api("rangeStats", { from, to }), A.api("muscleStats", { from, to })]);
      const s = r.summary, wk = weeks(r.days);
      root.innerHTML = `
        <div class="page-head"><h1>Statistiques</h1>
          <div class="segmented" style="max-width:300px" role="group" aria-label="Période">${[7, 30, 90].map((d) => `<button data-days="${d}" class="${d === n ? "on" : ""}">${d} jours</button>`).join("")}</div></div>
        <div class="kpis four">
          <div class="kpi"><div class="label">Calories par jour</div><div class="value">${A.n(s.avg_kcal)}</div><div class="sub">objectif ${A.n(g.kcal)} · moyenne des jours suivis</div></div>
          <div class="kpi"><div class="label">Protéines par jour</div><div class="value">${A.n(s.avg_protein)} <small>g</small></div><div class="sub">objectif ${A.n(g.protein)} g</div></div>
          <div class="kpi"><div class="label">Séances terminées</div><div class="value">${s.sessions}</div><div class="sub">${A.n((s.sessions / s.days) * 7, 1)} par semaine · objectif ${g.sessions}</div></div>
          <div class="kpi"><div class="label">Temps d'entraînement</div><div class="value">${A.minutes(s.minutes)}</div><div class="sub">${s.days_logged} jour${s.days_logged > 1 ? "s" : ""} de repas suivis sur ${s.days}</div></div>
        </div>
        <section class="card"><div class="card-head"><h2>Calories par jour</h2></div><div class="chart" id="c-kcal"></div></section>
        <div class="grid-2" style="margin-top:16px">
          <section class="card"><div class="card-head"><h2>Protéines par jour</h2></div><div class="chart" id="c-prot"></div></section>
          <section class="card"><div class="card-head"><h2>Séances par semaine</h2></div><div class="chart" id="c-sess"></div></section>
        </div>
        <div class="grid-2" style="margin-top:16px">
          <section class="card"><div class="card-head"><h2>Répartition des calories</h2><span class="muted">moyenne des jours suivis</span></div>${A.charts.macroSplit({ protein: s.avg_protein, carbs: s.avg_carbs, fat: s.avg_fat })}</section>
          <section class="card"><div class="card-head"><h2>Séries par muscle</h2></div>${muscles.length ? A.charts.hbars(muscles.map((m) => ({ label: m.muscle, value: m.sets, text: `${m.sets} série${m.sets > 1 ? "s" : ""}` }))) : `<div class="empty" style="padding:14px">Aucune séance terminée sur la période.</div>`}</section>
        </div>`;
      root.querySelectorAll("[data-days]").forEach((b) => (b.onclick = () => { A.state.statsDays = Number(b.dataset.days); A.refresh(); }));
      const nice = (v) => A.n(v);
      A.charts.dayBars($("#c-kcal", root), r.days, { key: "kcal", goal: g.kcal, label: "Calories", format: nice, tooltip: (d) => A.ttLine("Calories", d.logged ? A.kcal(d.kcal) : "non suivi") + (d.logged ? A.ttLine("Protéines", A.g(d.protein)) + A.ttLine("Glucides", A.g(d.carbs)) + A.ttLine("Lipides", A.g(d.fat)) : "") });
      A.charts.dayBars($("#c-prot", root), r.days, { key: "protein", goal: g.protein, color: "var(--c-prot)", label: "Protéines", format: nice, tooltip: (d) => A.ttLine("Protéines", d.logged ? A.g(d.protein) : "non suivi") });
      A.charts.dayBars($("#c-sess", root), wk, { key: "sessions", goal: g.sessions, color: "var(--success)", label: "Séances", format: nice, labelEvery: 1,
        tooltip: (d) => `${A.ttLine("Semaine du", esc(A.fmtDate(d.date)))}${A.ttLine("Séances", String(d.sessions))}${A.ttLine("Durée", A.minutes(d.minutes))}` });
    },
  };
})(window.Helios);
