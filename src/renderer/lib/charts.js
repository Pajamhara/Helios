// Graphiques en SVG (sans bibliothèque) : barres par jour avec ligne d'objectif
(function (A) {
  const NS = "http://www.w3.org/2000/svg";

  // days : [{date, <key>}] ; opts : { key, goal, color, unit, format(v) -> texte, labelEvery }
  A.charts.dayBars = (root, days, opts) => {
    const { key, goal = 0, color = "var(--accent)", format = (v) => A.n(v) } = opts;
    const W = Math.max(360, root.clientWidth || 640), H = 190, L = 40, R = 8, T = 10, B = 26;
    const max = Math.max(goal * 1.15, ...days.map((d) => d[key]), 1);
    const nice = (() => { const p = Math.pow(10, Math.floor(Math.log10(max))); return Math.ceil(max / p) * p; })();
    const y = (v) => T + (H - T - B) * (1 - v / nice);
    const bw = (W - L - R) / days.length;
    const every = opts.labelEvery || Math.ceil(days.length / 14);
    let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${A.esc(opts.label || "Graphique")}">`;
    for (const v of [0, nice / 2, nice]) svg += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--grid)"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${format(Math.round(v))}</text>`;
    days.forEach((d, i) => {
      const x = L + i * bw + bw * 0.15, w = bw * 0.7, v = d[key];
      svg += `<rect data-i="${i}" x="${x}" y="${y(0) - 0}" width="${w}" height="0" rx="${Math.min(4, w / 3)}" fill="${color}" opacity="${v ? 1 : 0}" class="bar"><animate attributeName="y" from="${y(0)}" to="${y(v)}" dur="0s" fill="freeze"/></rect>`;
      svg += `<rect data-i="${i}" x="${L + i * bw}" y="${T}" width="${bw}" height="${H - T - B}" fill="transparent" class="hit"/>`;
      if (i % every === 0 || i === days.length - 1) svg += `<text x="${L + i * bw + bw / 2}" y="${H - 8}" text-anchor="middle">${days.length <= 8 ? A.esc(A.weekday(d.date)) : A.dayOfMonth(d.date)}</text>`;
    });
    if (goal > 0) svg += `<line x1="${L}" x2="${W - R}" y1="${y(goal)}" y2="${y(goal)}" stroke="var(--warning)" stroke-dasharray="5 4" stroke-width="1.5"/><text x="${W - R}" y="${y(goal) - 5}" text-anchor="end" style="fill:var(--warning)">objectif ${format(goal)}</text>`;
    svg += "</svg>";
    root.innerHTML = svg;
    // Hauteur des barres (définie après coup : plus simple que de calculer y/height pour chaque rect)
    root.querySelectorAll("rect.bar").forEach((r, i) => {
      const v = days[i][key], top = y(v);
      r.setAttribute("y", top); r.setAttribute("height", Math.max(0, y(0) - top));
      r.querySelector("animate")?.remove();
    });
    root.querySelectorAll("rect.hit").forEach((h) => {
      const d = days[Number(h.dataset.i)];
      h.addEventListener("mousemove", (e) => A.tooltip.show(`<div class="tt-title">${A.esc(A.longDate(d.date))}</div>${opts.tooltip ? opts.tooltip(d) : A.ttLine(opts.label || key, format(d[key]))}`, e));
      h.addEventListener("mouseleave", () => A.tooltip.hide());
    });
  };

  // Barres horizontales : rows = [{label, value, text}]
  A.charts.hbars = (rows, color = "var(--accent)") => {
    const max = Math.max(...rows.map((r) => r.value), 1);
    return rows.map((r) => `<div class="hbar"><span>${A.esc(r.label)}</span><div class="track"><div class="fill" style="width:${(r.value / max) * 100}%;background:${color}"></div></div><span class="amount">${A.esc(r.text)}</span></div>`).join("");
  };

  // Répartition des calories entre protéines, glucides et lipides (en % des calories)
  A.charts.macroSplit = (t) => {
    const p = t.protein * 4, c = t.carbs * 4, f = t.fat * 9, sum = p + c + f;
    if (!sum) return `<div class="empty" style="padding:14px">Pas encore de repas sur la période.</div>`;
    const pc = (v) => Math.round((v / sum) * 100);
    return `<div class="split">
      <i style="width:${(p / sum) * 100}%;background:var(--c-prot)"></i><i style="width:${(c / sum) * 100}%;background:var(--c-carb)"></i><i style="width:${(f / sum) * 100}%;background:var(--c-fat)"></i></div>
      <div class="legend"><span><i style="background:var(--c-prot)"></i>Protéines ${pc(p)} %</span><span><i style="background:var(--c-carb)"></i>Glucides ${pc(c)} %</span><span><i style="background:var(--c-fat)"></i>Lipides ${pc(f)} %</span></div>`;
  };
})(window.Helios);
