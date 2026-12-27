// Tableau de bord : aujourd'hui, la semaine en cours, la série de jours suivis
(function (A) {
  A.views.dashboard = {
    async render(root) {
      const d = await A.api("dashboard");
      const t = d.today, g = d.goals, w = d.week, tot = t.totals;
      const hour = new Date().getHours(), hello = hour < 5 ? "Bonne nuit" : hour < 18 ? "Bonjour" : "Bonsoir";
      const left = g.kcal - tot.kcal;
      const sessions = w.sessions, goalS = w.sessions_goal;
      root.innerHTML = `
        <div class="page-head"><div><h1>${hello}</h1><div class="sub">${A.esc(A.longDate(t.date))}</div></div>
          <div class="head-actions"><button class="btn" id="add-meal">＋ Repas</button><button class="btn primary" id="add-workout">＋ Séance</button></div></div>
        <div class="kpis four">
          <div class="kpi"><div class="label">Calories aujourd'hui</div><div class="value">${A.n(tot.kcal)} <small>/ ${A.n(g.kcal)}</small></div><div class="sub">${left >= 0 ? `il reste ${A.kcal(left)}` : `${A.kcal(-left)} au-dessus de l'objectif`}</div></div>
          <div class="kpi"><div class="label">Protéines</div><div class="value">${A.n(tot.protein)} <small>/ ${A.n(g.protein)} g</small></div><div class="sub">${tot.protein >= g.protein ? "objectif atteint" : `encore ${A.n(g.protein - tot.protein)} g`}</div></div>
          <div class="kpi"><div class="label">Séances cette semaine</div><div class="value">${sessions} <small>/ ${goalS}</small></div><div class="sub">${A.minutes(w.minutes)} d'entraînement</div></div>
          <div class="kpi"><div class="label">Série de suivi</div><div class="value">${d.streak} <small>jour${d.streak > 1 ? "s" : ""}</small></div><div class="sub">${d.streak ? "de suivi consécutifs" : "ajoute un repas ou une séance"}</div></div>
        </div>
        <div class="grid-2">
          <section class="card"><div class="card-head"><h2>Nutrition du jour</h2><button class="btn small" id="go-journal">Ouvrir le journal</button></div>
            ${A.progress(tot.kcal, g.kcal)}
            <div class="sub" style="margin:-2px 0 8px">${A.kcal(tot.kcal)} sur ${A.kcal(g.kcal)} · ${t.meal_count} entrée${t.meal_count > 1 ? "s" : ""}</div>
            ${A.macroRows(tot, g)}
          </section>
          <section class="card"><div class="card-head"><h2>Entraînement du jour</h2><button class="btn small" id="start-wk">＋ Séance</button></div>
            ${t.workouts.length ? t.workouts.map((x) => `<div class="entry" style="grid-template-columns:1fr auto"><div class="nm"><b>${A.esc(x.name)}</b><div class="sub">${x.done_count}/${x.total_count} exercices · ${x.finished ? A.minutes(x.duration_min) : `prévu ${A.minutes(x.planned_min)}`}</div></div>${x.finished ? '<span class="badge good">Terminée</span>' : '<span class="badge accent">En cours</span>'}</div>`).join("")
              : `<div class="empty" style="padding:22px 8px">Pas de séance aujourd'hui.<br><span class="sub">Objectif de la semaine : ${goalS} séance${goalS > 1 ? "s" : ""}, il t'en reste ${Math.max(0, goalS - sessions)}.</span></div>`}
          </section>
        </div>
        <section class="card"><div class="card-head"><h2>Cette semaine</h2><span class="muted">${A.esc(A.fmtDate(w.from))} – ${A.esc(A.fmtDate(w.to))}</span></div>
          <div class="chart" id="week-chart"></div>
          <div class="dots" aria-label="Séances de la semaine">${Array.from({ length: Math.max(goalS, sessions) }, (_, i) => `<i class="${i < sessions ? "on" : ""}"></i>`).join("")}<span class="sub" style="margin-left:6px">${sessions} séance${sessions > 1 ? "s" : ""} sur ${goalS} visée${goalS > 1 ? "s" : ""}</span></div>
        </section>`;
      A.$("#add-meal", root).onclick = () => A.openMealLogModal({ date: t.date });
      A.$("#add-workout", root).onclick = A.$("#start-wk", root).onclick = () => A.openStartWorkout(t.date);
      A.$("#go-journal", root).onclick = () => A.goJournal(t.date);
      A.charts.dayBars(A.$("#week-chart", root), w.days, {
        key: "kcal", goal: g.kcal, color: "var(--accent)", label: "Calories", format: (v) => A.n(v),
        tooltip: (x) => A.ttLine("Calories", A.kcal(x.kcal)) + A.ttLine("Protéines", A.g(x.protein)) + (x.sessions ? A.ttLine("Entraînement", `${x.sessions} séance · ${A.minutes(x.minutes)}`) : ""),
      });
    },
  };
})(window.Helios);
