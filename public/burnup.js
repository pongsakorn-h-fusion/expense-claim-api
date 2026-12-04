// Burn-up chart: cumulative spend of the month against the team's total budget.
// Plain SVG built from GET /claims/trend. Colours come from styles.css, so it follows the theme.

const NS = "http://www.w3.org/2000/svg";
const W = 300;
const H = 132;
const PAD = { left: 6, right: 6, top: 16, bottom: 18 };

function svg(tag, attrs = {}, text) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  if (text !== undefined) el.textContent = text;
  return el;
}

/**
 * @param {HTMLElement} container
 * @param {{month: string, budget: number, total: number, days: {date: string, count: number, amount: number, cumulative: number}[]}} trend
 * @param {(n: number) => string} fmt
 */
export function renderBurnup(container, trend, fmt) {
  const { days, budget, total } = trend;
  const top = Math.max(budget, total, 1) * 1.08;
  const x = (i) => PAD.left + (i / Math.max(1, days.length - 1)) * (W - PAD.left - PAD.right);
  const y = (v) => H - PAD.bottom - (v / top) * (H - PAD.top - PAD.bottom);
  const baseline = y(0);
  const over = total > budget;

  const line = days.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(d.cumulative).toFixed(1)}`).join(" ");
  const area = `${line} L${x(days.length - 1).toFixed(1)},${baseline} L${x(0).toFixed(1)},${baseline} Z`;

  const root = svg("svg", { viewBox: `0 0 ${W} ${H}`, class: `burnup-svg${over ? " over" : ""}`, role: "img" });
  root.append(svg("title", {}, `ยอดสะสม ${trend.month}: ${fmt(total)} จากงบทีม ${fmt(budget)} บาท`));

  const gradient = svg("linearGradient", { id: "burnup-fill", x1: 0, y1: 0, x2: 0, y2: 1 });
  gradient.append(svg("stop", { offset: "0%", class: "stop-top" }), svg("stop", { offset: "100%", class: "stop-bottom" }));
  const defs = svg("defs");
  defs.append(gradient);
  root.append(defs);

  // Budget line
  root.append(
    svg("line", { x1: PAD.left, x2: W - PAD.right, y1: y(budget), y2: y(budget), class: "budget-line" }),
    svg("text", { x: W - PAD.right, y: y(budget) - 4, class: "budget-label", "text-anchor": "end" }, `งบทีม ${fmt(budget)}`),
    svg("line", { x1: PAD.left, x2: W - PAD.right, y1: baseline, y2: baseline, class: "axis" }),
    svg("path", { d: area, class: "area" }),
    svg("path", { d: line, class: "line" }),
  );

  // One dot per day that has claims; the wide transparent circle is the hover target.
  days.forEach((d, i) => {
    if (!d.count) return;
    const hit = svg("circle", { cx: x(i), cy: y(d.cumulative), r: 9, class: "hit" });
    hit.append(svg("title", {}, `${d.date}: +${fmt(d.amount)} (${d.count} ใบ) · สะสม ${fmt(d.cumulative)}`));
    root.append(svg("circle", { cx: x(i), cy: y(d.cumulative), r: 2.6, class: "dot" }), hit);
  });

  // Day-of-month ticks
  for (const day of [1, 10, 20, days.length]) {
    const anchor = day === 1 ? "start" : day === days.length ? "end" : "middle";
    root.append(svg("text", { x: x(day - 1), y: H - 4, class: "tick", "text-anchor": anchor }, String(day)));
  }

  const pct = budget > 0 ? Math.round((total / budget) * 100) : 0;
  const head = document.createElement("p");
  head.className = "burnup-head";
  const amount = document.createElement("strong");
  amount.className = "mono";
  amount.textContent = `฿${fmt(total)}`;
  const note = document.createElement("span");
  note.className = over ? "over-text" : "muted";
  note.textContent = over ? `เกินงบทีม ${pct - 100}%` : `${pct}% ของงบทีม`;
  head.append(amount, note);

  container.replaceChildren(head, root);
}
