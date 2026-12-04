// Expense Claims dashboard: plain ES module, no build step, no dependencies.
// Every API call goes through api() so it shows up in the API console.

const STATUS = {
  submitted: { label: "รออนุมัติ" },
  approved: { label: "อนุมัติแล้ว" },
  rejected: { label: "ไม่อนุมัติ" },
  cancelled: { label: "ยกเลิก" },
};
const CATEGORY = { travel: "เดินทาง", meal: "อาหาร", hotel: "ที่พัก", other: "อื่น ๆ" };

const state = {
  employees: [],
  claims: [],
  summary: null,
  filter: { status: "", category: "", employeeId: "", q: "" },
  month: "",
  openId: null,
};

const $ = (sel) => document.querySelector(sel);

/** Tiny DOM builder. Children that are strings become text nodes, so user input is never parsed as HTML. */
function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "class") el.className = v;
    else if (k === "style") el.style.cssText = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat()) {
    if (c === undefined || c === null || c === false) continue;
    el.append(c instanceof Node ? c : String(c));
  }
  return el;
}

/**
 * Shows numbers exactly as the API returns them, with thousands separators but no rounding,
 * so a floating-point total like 1250.4999999999998 stays visible.
 */
function fmt(n) {
  if (typeof n !== "number" || !Number.isFinite(n)) return String(n);
  const [int, frac] = String(n).split(".");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return frac === undefined ? grouped : `${grouped}.${frac}`;
}

const fmtDate = (iso) =>
  new Date(iso).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" });

function employeeName(id) {
  return state.employees.find((e) => e.id === id)?.name ?? id;
}

function toast(message, kind = "") {
  const el = h("div", { class: `toast ${kind}` }, message);
  $("#toasts").append(el);
  setTimeout(() => el.remove(), 3800);
}

/** Turns an error response into one readable line. */
function errorText(res) {
  const d = res.data;
  if (d?.details) return d.details.map((x) => `${x.field}: ${x.message}`).join(" · ");
  if (d?.message) return d.message;
  return `HTTP ${res.status}`;
}

// ---------------------------------------------------------------- API + console

async function api(method, path, body) {
  const started = performance.now();
  const init = { method, headers: {} };
  if (body !== undefined) {
    init.headers["content-type"] = "application/json";
    init.body = JSON.stringify(body);
  }
  let status = 0;
  let data = null;
  try {
    const res = await fetch(path, init);
    status = res.status;
    const text = await res.text();
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  } catch (err) {
    data = { error: "NetworkError", message: "ติดต่อ API ไม่ได้ — ยังรัน npm start อยู่ไหม?" };
  }
  const ms = Math.round(performance.now() - started);
  logRequest({ method, path, body, status, data, ms });
  return { ok: status >= 200 && status < 300, status, data };
}

function shellQuote(s) {
  return `'${s.replaceAll("'", `'\\''`)}'`;
}

function toCurl({ method, path, body }) {
  const parts = ["curl"];
  if (method !== "GET") parts.push(`-X ${method}`);
  parts.push(shellQuote(`${location.origin}${path}`));
  if (body !== undefined) {
    parts.push("-H 'content-type: application/json'", `-d ${shellQuote(JSON.stringify(body))}`);
  }
  return parts.join(" ");
}

async function copy(text, what) {
  try {
    await navigator.clipboard.writeText(text);
    toast(`คัดลอก ${what} แล้ว`);
  } catch {
    toast("คัดลอกไม่ได้ — เลือกข้อความแล้วกด Ctrl/⌘+C แทน", "error");
  }
}

function logRequest(entry) {
  const statusClass = `st-${String(entry.status)[0] || 5}`;
  $("#console-last").textContent = `${entry.method} ${entry.path} → ${entry.status || "ERR"} · ${entry.ms} ms`;

  const response = typeof entry.data === "string" ? entry.data : JSON.stringify(entry.data, null, 2);
  const detail = h("div", { class: "req-detail", hidden: true },
    entry.body !== undefined ? h("pre", {}, `// request\n${JSON.stringify(entry.body, null, 2)}`) : null,
    h("pre", {}, `// response ${entry.status}\n${response ?? ""}`),
    h("div", { class: "row" },
      h("button", { type: "button", onclick: () => copy(toCurl(entry), "curl") }, "Copy as curl"),
      h("button", { type: "button", onclick: () => copy(response ?? "", "response") }, "Copy response"),
    ),
  );
  const row = h("div", { class: "req", onclick: () => { detail.hidden = !detail.hidden; } },
    h("span", { class: `method m-${entry.method}` }, entry.method),
    h("span", { class: "path" }, entry.path),
    h("span", { class: `status ${statusClass}` }, entry.status || "ERR"),
    h("span", { class: "ms" }, `${entry.ms} ms`),
  );
  const log = $("#console-log");
  log.prepend(h("li", {}, row, detail));
  while (log.children.length > 50) log.lastElementChild.remove();
}

function setupConsole() {
  const toggle = $("#console-toggle");
  toggle.addEventListener("click", () => {
    const open = toggle.getAttribute("aria-expanded") !== "true";
    toggle.setAttribute("aria-expanded", String(open));
    $("#console-body").hidden = !open;
  });
}

// ---------------------------------------------------------------- data loading

function claimsQuery() {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(state.filter)) if (v) params.set(k, v);
  if (state.month) params.set("month", state.month);
  const qs = params.toString();
  return qs ? `/claims?${qs}` : "/claims";
}

async function loadClaims() {
  const res = await api("GET", claimsQuery());
  if (!res.ok) return toast(errorText(res), "error");
  state.claims = res.data;
  renderClaims();
}

async function loadSummary() {
  const res = await api("GET", state.month ? `/claims/summary?month=${state.month}` : "/claims/summary");
  if (!res.ok) return toast(errorText(res), "error");
  state.summary = res.data;
  renderKpis();
  renderCategories();
  renderBudgets();
}

const refresh = () => Promise.all([loadClaims(), loadSummary()]);

// ---------------------------------------------------------------- rendering

function badge(status) {
  return h("span", { class: `badge s-${status}` }, STATUS[status]?.label ?? status);
}

function renderKpis() {
  const s = state.summary;
  $("#kpis").replaceChildren(...Object.keys(STATUS).map((key) => {
    const b = s.byStatus[key];
    return h("button", {
      type: "button",
      class: `kpi s-${key}`,
      "aria-pressed": String(state.filter.status === key),
      title: "คลิกเพื่อกรองรายการ",
      onclick: () => setFilter("status", state.filter.status === key ? "" : key),
    },
      h("div", { class: "label" }, h("span", {}, STATUS[key].label), h("span", { class: "count" }, `${b.count} ใบ`)),
      h("div", { class: "amount" }, `฿${fmt(b.amount)}`),
    );
  }));
}

function renderCategories() {
  const entries = Object.entries(state.summary.byCategory);
  const max = Math.max(1, ...entries.map(([, b]) => b.amount));
  $("#categories").replaceChildren(...entries.map(([key, b]) =>
    h("div", { class: "bar-row" },
      h("div", { class: "bar-label" }, h("span", {}, `${CATEGORY[key] ?? key} · ${b.count}`), h("span", { class: "mono" }, fmt(b.amount))),
      h("div", { class: "track" }, h("div", { class: "fill", "data-w": (b.amount / max) * 100 })),
    )));
  animateBars("#categories");
}

function renderBudgets() {
  const rows = [...state.summary.byEmployee].sort((a, b) => b.spent / b.monthlyBudget - a.spent / a.monthlyBudget);
  $("#budgets").replaceChildren(...rows.map((e) => {
    const pct = (e.spent / e.monthlyBudget) * 100;
    const over = pct > 100;
    return h("div", { class: "bar-row" },
      h("div", { class: "bar-label" },
        h("span", {}, e.name),
        h("span", { class: `mono ${over ? "over-text" : ""}` }, `${fmt(e.spent)} / ${fmt(e.monthlyBudget)}`),
      ),
      h("div", { class: "track", title: `${Math.round(pct)}% ของงบ${state.month ? "เดือนนี้" : " (ทุกเดือนรวมกัน)"}` },
        h("div", { class: `fill ${over ? "over" : ""}`, "data-w": Math.min(pct, 100) })),
    );
  }));
  animateBars("#budgets");
}

function animateBars(sel) {
  const fills = document.querySelectorAll(`${sel} .fill`);
  void document.body.offsetWidth; // commit width: 0 first so the transition runs
  for (const el of fills) el.style.width = `${el.dataset.w}%`;
}

function renderClaims(flashId) {
  const rows = state.claims.map((c) =>
    h("tr", { "data-id": c.id, class: c.id === flashId ? "flash" : "", onclick: () => openDrawer(c.id) },
      h("td", { class: "mono" }, c.id),
      h("td", { class: "mono" }, c.date),
      h("td", {}, h("div", { class: "emp" }, employeeName(c.employeeId), h("small", {}, c.employeeId))),
      h("td", { class: "desc", title: c.description }, c.description),
      h("td", { class: "cat" }, CATEGORY[c.category] ?? c.category),
      h("td", { class: "num" }, fmt(c.total)),
      h("td", {}, c.receiptUrl ? h("span", { class: "receipt-yes", title: c.receiptUrl }, "✓ มี") : h("span", { class: "receipt-no" }, "—")),
      h("td", {}, badge(c.status)),
    ));
  $("#claim-rows").replaceChildren(...rows);
  $("#empty").hidden = rows.length > 0;
  $("#claim-count").textContent = `${rows.length} ใบ`;
}

function renderFilters() {
  $("#status-chips").replaceChildren(
    ...[["", "ทั้งหมด"], ...Object.entries(STATUS).map(([k, v]) => [k, v.label])].map(([key, label]) =>
      h("button", {
        type: "button",
        class: "chip",
        "aria-pressed": String(state.filter.status === key),
        onclick: () => setFilter("status", key),
      }, label)),
  );
}

function setFilter(key, value) {
  state.filter[key] = value;
  renderFilters();
  if (state.summary) renderKpis();
  loadClaims();
}

// ---------------------------------------------------------------- drawer

async function openDrawer(id) {
  state.openId = id;
  const res = await api("GET", `/claims/${encodeURIComponent(id)}`);
  if (!res.ok) return toast(errorText(res), "error");
  renderDrawer(res.data);
  $("#drawer-backdrop").hidden = false;
  $("#drawer").classList.add("open");
  $("#drawer").setAttribute("aria-hidden", "false");
  $("#drawer-close").focus();
}

function closeDrawer() {
  state.openId = null;
  $("#drawer").classList.remove("open");
  $("#drawer").setAttribute("aria-hidden", "true");
  $("#drawer-backdrop").hidden = true;
}

function renderDrawer(c) {
  $("#d-id").textContent = c.id;
  $("#d-title").textContent = c.description || "(ไม่มีรายละเอียด)";

  const meta = h("dl", { class: "meta" },
    h("dt", {}, "สถานะ"), h("dd", {}, badge(c.status)),
    h("dt", {}, "พนักงาน"), h("dd", {}, `${employeeName(c.employeeId)} (${c.employeeId})`),
    h("dt", {}, "วันที่"), h("dd", { class: "mono" }, c.date),
    h("dt", {}, "หมวด"), h("dd", {}, CATEGORY[c.category] ?? c.category),
    h("dt", {}, "ใบเสร็จ"), h("dd", {}, c.receiptUrl
      ? h("a", { href: c.receiptUrl, target: "_blank", rel: "noopener noreferrer" }, c.receiptUrl)
      : h("span", { class: "muted" }, "ไม่ได้แนบ")),
  );

  const lines = h("table", { class: "lines-table" },
    h("thead", {}, h("tr", {}, h("th", {}, "รายการ"), h("th", { class: "num" }, "ราคา"), h("th", { class: "num" }, "จำนวน"), h("th", { class: "num" }, "รวม"))),
    h("tbody", {}, c.lines.map((l) => h("tr", {},
      h("td", {}, l.description),
      h("td", { class: "num" }, fmt(l.amount)),
      h("td", { class: "num" }, l.quantity),
      h("td", { class: "num" }, fmt(l.amount * l.quantity)),
    ))),
    h("tfoot", {}, h("tr", {}, h("td", { colspan: 3 }, "ยอดรวม (total จาก API)"), h("td", { class: "num" }, fmt(c.total)))),
  );

  const timeline = h("ol", { class: "timeline" }, c.history.map((e) =>
    h("li", { class: `s-${e.status}` },
      h("span", { class: "dot" }),
      h("div", {},
        h("div", {}, STATUS[e.status]?.label ?? e.status),
        h("div", { class: "when" }, fmtDate(e.at)),
        e.note ? h("div", { class: "note" }, `“${e.note}”`) : null,
      ),
    )));

  $("#drawer-body").replaceChildren(
    meta,
    h("section", {}, h("p", { class: "section-title" }, "รายการค่าใช้จ่าย"), lines),
    h("section", {}, h("p", { class: "section-title" }, "ประวัติ"), timeline),
    renderActions(c),
  );
}

function renderActions(c) {
  if (c.status !== "submitted" && c.status !== "approved") {
    return h("p", { class: "muted" }, "ใบเบิกนี้ปิดแล้ว — ไม่มี action");
  }
  const note = h("textarea", { placeholder: "หมายเหตุ / เหตุผล (ต้องกรอกเมื่อไม่อนุมัติ)", "aria-label": "หมายเหตุ" });
  const act = (action, bodyKey) => async () => {
    const value = note.value.trim();
    const res = await api("POST", `/claims/${encodeURIComponent(c.id)}/${action}`, value ? { [bodyKey]: value } : {});
    if (!res.ok) return toast(errorText(res), "error");
    toast(`${c.id} → ${STATUS[res.data.status].label}`);
    renderDrawer(res.data);
    await refresh();
    renderClaims(c.id);
  };
  return h("section", { class: "actions" },
    h("p", { class: "section-title" }, "ดำเนินการ"),
    note,
    h("div", { class: "row" },
      c.status === "submitted" ? h("button", { class: "btn ok small", type: "button", onclick: act("approve", "note") }, "✓ อนุมัติ") : null,
      c.status === "submitted" ? h("button", { class: "btn danger small", type: "button", onclick: act("reject", "reason") }, "✕ ไม่อนุมัติ") : null,
      h("button", { class: "btn ghost small", type: "button", onclick: act("cancel", "note") }, "ยกเลิกใบเบิก"),
    ),
  );
}

// ---------------------------------------------------------------- new-claim form

function lineRow(i, line = { description: "", amount: "", quantity: 1 }) {
  const input = (field, attrs) => h("div", {},
    h("input", { "data-field": `lines[${i}].${field}`, value: line[field], ...attrs, oninput: updateLiveTotal }),
    h("span", { class: "err", "data-err": `lines[${i}].${field}` }));
  return h("div", { class: "line-row" },
    input("description", { placeholder: "เช่น Taxi", "aria-label": "รายการ" }),
    input("amount", { type: "number", step: "0.01", min: "0", placeholder: "0.00", "aria-label": "ราคาต่อหน่วย" }),
    input("quantity", { type: "number", step: "1", min: "1", "aria-label": "จำนวน" }),
    h("button", { class: "icon-btn", type: "button", "aria-label": "ลบรายการ", onclick: (e) => removeLine(e.currentTarget) }, "✕"),
  );
}

function readLines() {
  return [...document.querySelectorAll("#f-lines .line-row")].map((row) => {
    const [d, a, q] = row.querySelectorAll("input");
    return { description: d.value, amount: a.value === "" ? 0 : Number(a.value), quantity: q.value === "" ? 0 : Number(q.value) };
  });
}

function renumberLines() {
  document.querySelectorAll("#f-lines .line-row").forEach((row, i) => {
    for (const el of row.querySelectorAll("[data-field], [data-err]")) {
      for (const attr of ["data-field", "data-err"]) {
        const v = el.getAttribute(attr);
        if (v) el.setAttribute(attr, v.replace(/lines\[\d+\]/, `lines[${i}]`));
      }
    }
  });
}

function removeLine(btn) {
  btn.closest(".line-row").remove();
  renumberLines();
  updateLiveTotal();
}

function updateLiveTotal() {
  // Same naive sum the API uses, so the preview matches what the API will return.
  const total = readLines().reduce((sum, l) => sum + l.amount * l.quantity, 0);
  $("#f-total").textContent = fmt(total);
}

function clearErrors() {
  for (const el of document.querySelectorAll("#claim-form [data-err]")) el.textContent = "";
  for (const el of document.querySelectorAll("#claim-form .invalid")) el.classList.remove("invalid");
}

function showErrors(details) {
  const unmatched = [];
  for (const { field, message } of details) {
    const slot = document.querySelector(`#claim-form [data-err="${CSS.escape(field)}"]`);
    const input = document.querySelector(`#claim-form [name="${CSS.escape(field)}"], #claim-form [data-field="${CSS.escape(field)}"]`);
    if (slot) slot.textContent = message;
    else unmatched.push(`${field}: ${message}`);
    input?.classList.add("invalid");
  }
  if (unmatched.length) toast(unmatched.join(" · "), "error");
  document.querySelector("#claim-form .invalid")?.focus();
}

function openForm() {
  const form = $("#claim-form");
  form.reset();
  clearErrors();
  form.date.value = new Date().toISOString().slice(0, 10);
  $("#f-lines").replaceChildren(lineRow(0));
  updateLiveTotal();
  $("#claim-dialog").showModal();
}

async function submitForm(e) {
  e.preventDefault();
  clearErrors();
  const form = e.currentTarget;
  const body = {
    employeeId: form.employeeId.value,
    date: form.date.value,
    category: form.category.value,
    description: form.description.value.trim(),
    lines: readLines(),
  };
  const receiptUrl = form.receiptUrl.value.trim();
  if (receiptUrl) body.receiptUrl = receiptUrl;

  const res = await api("POST", "/claims", body);
  if (res.status === 400 && res.data?.details) return showErrors(res.data.details);
  if (!res.ok) return toast(errorText(res), "error");
  $("#claim-dialog").close();
  toast(`สร้าง ${res.data.id} แล้ว · ยอด ฿${fmt(res.data.total)}`);
  if (state.month && !res.data.date.startsWith(state.month)) {
    state.month = res.data.date.slice(0, 7); // jump to the new claim's month so it is visible
    $("#month").value = state.month;
  }
  await refresh();
  renderClaims(res.data.id);
}

function setupForm() {
  $("#f-employee").replaceChildren(...state.employees.map((e) => h("option", { value: e.id }, `${e.id} · ${e.name}`)));
  $("#f-category").replaceChildren(...Object.entries(CATEGORY).map(([k, v]) => h("option", { value: k }, `${v} (${k})`)));
  $("#new-claim").addEventListener("click", openForm);
  $("#add-line").addEventListener("click", () => {
    $("#f-lines").append(lineRow($("#f-lines").children.length));
    updateLiveTotal();
  });
  $("#claim-form").addEventListener("submit", submitForm);
  for (const btn of document.querySelectorAll("#claim-dialog [data-close]")) {
    btn.addEventListener("click", () => $("#claim-dialog").close());
  }
}

// ---------------------------------------------------------------- boot

async function boot() {
  setupConsole();

  const [emps, all] = await Promise.all([api("GET", "/employees"), api("GET", "/claims")]);
  if (!emps.ok || !all.ok) {
    toast("โหลดข้อมูลไม่สำเร็จ — ดูรายละเอียดใน API console", "error");
    return;
  }
  state.employees = emps.data;

  // Default to the month of the latest claim so the dashboard opens on real seed data.
  const latest = all.data.map((c) => c.date).sort().at(-1);
  state.month = latest ? latest.slice(0, 7) : "";
  $("#month").value = state.month;
  $("#month").addEventListener("change", (e) => { state.month = e.target.value; refresh(); });

  $("#category-filter").replaceChildren(
    h("option", { value: "" }, "ทุกหมวด"),
    ...Object.entries(CATEGORY).map(([k, v]) => h("option", { value: k }, v)),
  );
  $("#category-filter").addEventListener("change", (e) => setFilter("category", e.target.value));
  $("#employee-filter").replaceChildren(
    h("option", { value: "" }, "ทุกคน"),
    ...state.employees.map((e) => h("option", { value: e.id }, e.name)),
  );
  $("#employee-filter").addEventListener("change", (e) => setFilter("employeeId", e.target.value));

  let timer;
  $("#search").addEventListener("input", (e) => {
    clearTimeout(timer);
    timer = setTimeout(() => setFilter("q", e.target.value.trim()), 250);
  });

  $("#drawer-close").addEventListener("click", closeDrawer);
  $("#drawer-backdrop").addEventListener("click", closeDrawer);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && state.openId && !$("#claim-dialog").open) closeDrawer();
  });

  setupForm();
  renderFilters();
  await refresh();
}

boot();
