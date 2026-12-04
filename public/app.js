// Expense Claims dashboard: plain ES modules, no build step.
// Every API call goes through api() so it shows up in the API console.
import { renderBurnup } from "./burnup.js";

const STATUS = {
  submitted: { label: "รออนุมัติ" },
  approved: { label: "อนุมัติแล้ว" },
  rejected: { label: "ไม่อนุมัติ" },
  cancelled: { label: "ยกเลิก" },
};
const CATEGORY = { travel: "เดินทาง", meal: "อาหาร", hotel: "ที่พัก", other: "อื่น ๆ" };

/** Sent as X-Client-Id so this tab can tell its own changes apart from live events caused elsewhere. */
const CLIENT_ID = crypto.randomUUID?.() ?? `tab-${Math.random().toString(36).slice(2)}`;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

const state = {
  employees: [],
  claims: [],
  summary: null,
  filter: { status: "", category: "", employeeId: "", q: "" },
  sort: { key: "", order: "asc" }, // key "" = the API's default order
  month: "",
  openId: null,
  monthClaims: [],
  scene3d: null,
  serverStartedAt: null,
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

const relativeTime = new Intl.RelativeTimeFormat("th", { numeric: "auto" });
function ago(iso) {
  const seconds = (Date.parse(iso) - Date.now()) / 1000;
  const abs = Math.abs(seconds);
  if (abs < 45) return "เมื่อสักครู่";
  if (abs < 3600) return relativeTime.format(Math.round(seconds / 60), "minute");
  if (abs < 86400) return relativeTime.format(Math.round(seconds / 3600), "hour");
  return relativeTime.format(Math.round(seconds / 86400), "day");
}

function employeeName(id) {
  return state.employees.find((e) => e.id === id)?.name ?? id;
}

/** @param {string | {kind?: string, onclick?: () => void}} [options] a kind ("error", "live") or options */
function toast(message, options = {}) {
  const { kind = "", onclick } = typeof options === "string" ? { kind: options } : options;
  const el = h("div", { class: `toast ${kind}${onclick ? " clickable" : ""}`, onclick }, message);
  $("#toasts").append(el);
  setTimeout(() => el.remove(), onclick ? 6000 : 3800);
}

/** Turns an error response into one readable line. */
function errorText(res) {
  const d = res.data;
  if (d?.details) return d.details.map((x) => `${x.field}: ${x.message}`).join(" · ");
  if (d?.message) return d.message;
  return `HTTP ${res.status}`;
}

// ---------------------------------------------------------------- API + console

/** @param {{auto?: boolean}} [options] auto = background refresh, shown dimmed in the API console */
async function api(method, path, body, { auto = false } = {}) {
  const started = performance.now();
  const init = { method, headers: { "x-client-id": CLIENT_ID } };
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
  logRequest({ method, path, body, status, data, ms, auto });
  return { ok: status >= 200 && status < 300, status, data };
}

function shellQuote(s) {
  return `'${s.replaceAll("'", `'\\''`)}'`;
}

function toCurl({ method, path, body, curl }) {
  if (curl) return curl;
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

let consoleShowsUserRequest = false;

/** Adds one row to the API console: an HTTP request, or a live event (method "EVT"). */
function logRequest(entry) {
  const isEvent = entry.method === "EVT";
  const statusText = entry.status || "ERR";
  const statusClass = isEvent ? "st-2" : `st-${String(entry.status)[0] || 5}`;
  const timing = entry.ms === undefined ? "" : `${entry.ms} ms`;

  // The collapsed bar keeps showing the last request the user caused, not background refreshes.
  if (!entry.auto || !consoleShowsUserRequest) {
    $("#console-last").textContent = `${entry.method} ${entry.path} → ${statusText}${timing ? ` · ${timing}` : ""}`;
    consoleShowsUserRequest = !entry.auto;
  }

  const response = typeof entry.data === "string" ? entry.data : JSON.stringify(entry.data, null, 2);
  const detail = h("div", { class: "req-detail", hidden: true },
    entry.body !== undefined ? h("pre", {}, `// request\n${JSON.stringify(entry.body, null, 2)}`) : null,
    h("pre", {}, `// ${isEvent ? "event" : `response ${entry.status}`}\n${response ?? ""}`),
    h("div", { class: "row" },
      h("button", { type: "button", onclick: () => copy(toCurl(entry), "curl") }, "Copy as curl"),
      h("button", { type: "button", onclick: () => copy(response ?? "", isEvent ? "event" : "response") }, isEvent ? "Copy event" : "Copy response"),
    ),
  );
  const row = h("div", { class: `req${entry.auto ? " auto" : ""}`, onclick: () => { detail.hidden = !detail.hidden; } },
    h("span", { class: `method m-${entry.method}` }, entry.method),
    h("span", { class: "path" }, entry.path),
    h("span", { class: `status ${statusClass}` }, statusText),
    h("span", { class: "ms" }, timing),
  );
  const log = $("#console-log");
  log.prepend(h("li", {}, row, detail));
  while (log.children.length > 60) log.lastElementChild.remove();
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

const hasTableFilter = () => Object.values(state.filter).some(Boolean);

function claimsQuery() {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(state.filter)) if (v) params.set(k, v);
  if (state.month) params.set("month", state.month);
  if (state.sort.key) {
    params.set("sort", state.sort.key);
    params.set("order", state.sort.order);
  }
  const qs = params.toString();
  return qs ? `/claims?${qs}` : "/claims";
}

async function loadClaims({ auto = false } = {}) {
  const res = await api("GET", claimsQuery(), undefined, { auto });
  if (!res.ok) return toast(errorText(res), "error");
  state.claims = res.data;
  renderClaims();
}

async function loadSummary() {
  const res = await api("GET", state.month ? `/claims/summary?month=${state.month}` : "/claims/summary", undefined, { auto: true });
  if (!res.ok) return toast(errorText(res), "error");
  state.summary = res.data;
  renderKpis();
  renderCategories();
  renderBudgets();
}

/** All claims of the selected month (ignoring table filters) for the 3D overview. */
async function loadMatrix() {
  if (hasTableFilter()) {
    const res = await api("GET", state.month ? `/claims?month=${state.month}` : "/claims", undefined, { auto: true });
    if (!res.ok) return;
    state.monthClaims = res.data;
  } else {
    state.monthClaims = state.claims; // the table already holds the whole month
  }
  updateScene();
}

async function loadTrend() {
  const box = $("#burnup");
  if (!state.month) {
    box.replaceChildren(h("p", { class: "muted small" }, "เลือกเดือนเพื่อดูยอดสะสมเทียบงบ"));
    return;
  }
  const res = await api("GET", `/claims/trend?month=${state.month}`, undefined, { auto: true });
  if (res.ok) renderBurnup(box, res.data, fmt);
}

async function loadActivity() {
  const res = await api("GET", "/claims/activity?limit=12", undefined, { auto: true });
  if (res.ok) renderActivity(res.data);
}

async function refresh() {
  await Promise.all([loadClaims({ auto: true }), loadSummary(), loadTrend(), loadActivity()]);
  await loadMatrix();
}

// ---------------------------------------------------------------- live updates (Server-Sent Events)

function setLive(mode) {
  const el = $("#live");
  el.dataset.state = mode;
  el.textContent = { on: "Live", off: "ขาดการเชื่อมต่อ", connecting: "กำลังเชื่อมต่อ" }[mode];
}

/**
 * Keeps one EventSource open on GET /events. When another tab, curl or a test script changes a claim,
 * the dashboard refreshes by itself. EventSource reconnects on its own after an API restart.
 */
function connectLive() {
  if (!("EventSource" in window)) return setLive("off");
  const source = new EventSource("/events");
  source.addEventListener("hello", (e) => {
    const { startedAt } = JSON.parse(e.data);
    if (state.serverStartedAt) {
      const restarted = startedAt !== state.serverStartedAt;
      toast(restarted ? "API เริ่มใหม่ — ข้อมูลกลับเป็นชุดตัวอย่าง" : "เชื่อมต่อ API ได้อีกครั้ง");
      refresh();
    }
    state.serverStartedAt = startedAt;
    setLive("on");
  });
  for (const type of ["claim.created", "claim.status", "store.reset"]) {
    source.addEventListener(type, (e) => onLiveEvent(JSON.parse(e.data)));
  }
  source.addEventListener("error", () => setLive("off"));
}

let liveTimer;
let liveFlashId;

function onLiveEvent(event) {
  const own = event.clientId === CLIENT_ID;
  logRequest({
    method: "EVT",
    path: `${event.type}${event.claim ? ` · ${event.claim.id}` : ""}`,
    status: "live",
    data: event,
    auto: own,
    curl: `curl -N ${location.origin}/events`,
  });
  if (event.claim) state.scene3d?.pulse(event.claim);
  if (own) return; // this tab made the change and has already refreshed

  if (event.type === "store.reset") {
    toast("ข้อมูลถูกรีเซ็ตเป็นชุดตัวอย่าง", "live");
  } else {
    const c = event.claim;
    const what = event.type === "claim.created" ? "ใบเบิกใหม่" : STATUS[c.status]?.label ?? c.status;
    toast(`Live · ${c.id} ${what} · ฿${fmt(c.total)} — คลิกเพื่อดู`, { kind: "live", onclick: () => showClaim(c) });
    liveFlashId = c.id;
  }
  clearTimeout(liveTimer);
  liveTimer = setTimeout(async () => {
    await refresh();
    if (liveFlashId) renderClaims(liveFlashId);
    if (state.openId && state.openId === liveFlashId) openDrawer(state.openId);
    liveFlashId = undefined;
  }, 150);
}

/** Opens a claim, switching the month filter first when the claim is outside it. */
async function showClaim(claim) {
  if (state.month && !claim.date.startsWith(state.month)) {
    state.month = claim.date.slice(0, 7);
    $("#month").value = state.month;
    await refresh();
  }
  openDrawer(claim.id);
}

// ---------------------------------------------------------------- 3D overview (Three.js via CDN)

function matrixCells() {
  const cells = new Map();
  for (const c of state.monthClaims) {
    const key = `${c.category}|${c.status}`;
    const cell = cells.get(key) ?? { category: c.category, status: c.status, count: 0, amount: 0 };
    cell.count += 1;
    cell.amount += c.total;
    cells.set(key, cell);
  }
  return [...cells.values()];
}

function updateScene() {
  if (!state.scene3d) return;
  state.scene3d.update(matrixCells());
  state.scene3d.highlight(state.filter);
}

async function initScene() {
  const stage = $("#stage3d");
  try {
    const { createScene3D } = await import("./scene3d.js");
    state.scene3d = createScene3D(stage, {
      categories: CATEGORY,
      statuses: Object.fromEntries(Object.entries(STATUS).map(([k, v]) => [k, v.label])),
      format: fmt,
      onPick: ({ category, status }) => {
        const same = state.filter.category === category && state.filter.status === status;
        state.filter.category = same ? "" : category;
        $("#category-filter").value = state.filter.category;
        setFilter("status", same ? "" : status);
      },
    });
    $("#stage-msg").remove();
    updateScene();
  } catch (err) {
    console.warn("3D overview disabled:", err);
    $("#stage-msg").textContent = "โหลด Three.js จาก CDN ไม่ได้ (offline หรือ network บล็อก) — ส่วนอื่นของ dashboard ใช้งานได้ตามปกติ";
    $("#o3d-hint").hidden = true;
    stage.classList.add("failed");
  }
}

// ---------------------------------------------------------------- rendering

function badge(status) {
  return h("span", { class: `badge s-${status}` }, STATUS[status]?.label ?? status);
}

const kpiShown = {}; // amount last drawn per status, so a changed number counts up from it

function countUp(el, from, to) {
  if (from === to || reducedMotion.matches) return;
  const started = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - started) / 600);
    if (t >= 1 || !el.isConnected) {
      el.textContent = `฿${fmt(to)}`;
      return;
    }
    el.textContent = `฿${fmt(Math.round(from + (to - from) * (1 - (1 - t) ** 3)))}`;
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function renderKpis() {
  const s = state.summary;
  $("#kpis").replaceChildren(...Object.keys(STATUS).map((key) => {
    const b = s.byStatus[key];
    const amount = h("div", { class: "amount" }, `฿${fmt(b.amount)}`);
    countUp(amount, kpiShown[key] ?? 0, b.amount);
    kpiShown[key] = b.amount;
    return h("button", {
      type: "button",
      class: `kpi s-${key}`,
      "aria-pressed": String(state.filter.status === key),
      title: "คลิกเพื่อกรองรายการ",
      onclick: () => setFilter("status", state.filter.status === key ? "" : key),
    },
      h("div", { class: "label" }, h("span", {}, STATUS[key].label), h("span", { class: "count" }, `${b.count} ใบ`)),
      amount,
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

let feedShown = null; // entries already on screen, so only new ones slide in

function renderActivity(entries) {
  const keyOf = (e) => `${e.claimId}|${e.at}|${e.status}`;
  $("#feed").replaceChildren(...entries.map((e) =>
    h("li", { class: `feed-item s-${e.status}${feedShown && !feedShown.has(keyOf(e)) ? " new" : ""}` },
      h("button", { type: "button", onclick: () => openDrawer(e.claimId) },
        h("span", { class: "dot" }),
        h("span", { class: "feed-main" },
          h("span", { class: "feed-title" }, h("span", { class: "mono" }, e.claimId), ` · ${STATUS[e.status]?.label ?? e.status}`),
          h("span", { class: "feed-sub" }, `${e.description || "(ไม่มีรายละเอียด)"} · ${employeeName(e.employeeId)} · ฿${fmt(e.total)}`),
          e.note ? h("span", { class: "feed-note" }, `“${e.note}”`) : null,
        ),
        h("time", { datetime: e.at, title: fmtDate(e.at) }, ago(e.at)),
      ))));
  feedShown = new Set(entries.map(keyOf));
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
  state.scene3d?.highlight(state.filter);
  loadClaims();
}

/** Column headers sort on the server (GET /claims?sort=&order=): asc → desc → back to the default order. */
function setupSort() {
  const buttons = document.querySelectorAll("th button[data-sort]");
  const paint = () => {
    for (const btn of buttons) {
      const active = btn.dataset.sort === state.sort.key;
      btn.closest("th").setAttribute("aria-sort", !active ? "none" : state.sort.order === "asc" ? "ascending" : "descending");
    }
  };
  for (const btn of buttons) {
    btn.addEventListener("click", () => {
      const key = btn.dataset.sort;
      if (state.sort.key !== key) state.sort = { key, order: "asc" };
      else if (state.sort.order === "asc") state.sort.order = "desc";
      else state.sort = { key: "", order: "asc" };
      paint();
      loadClaims();
    });
  }
  paint();
}

// ---------------------------------------------------------------- drawer

async function openDrawer(id) {
  state.openId = id;
  const res = await api("GET", `/claims/${encodeURIComponent(id)}`);
  if (!res.ok) {
    state.openId = null;
    return toast(errorText(res), "error");
  }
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

// Same naive sum the API uses, so the preview matches what the API will return.
const liveTotal = () => readLines().reduce((sum, l) => sum + l.amount * l.quantity, 0);

function updateLiveTotal() {
  $("#f-total").textContent = fmt(liveTotal());
  renderFormBudget();
}

let formBudget = null; // { key: "EMP-001|2026-11", data } from GET /employees/:id/budget

/** Fetches the employee's budget for the claim's month, once per employee + month. */
async function loadFormBudget() {
  const form = $("#claim-form");
  const month = form.date.value.slice(0, 7);
  const key = `${form.employeeId.value}|${month}`;
  if (!/^\d{4}-\d{2}$/.test(month)) {
    formBudget = null;
  } else if (formBudget?.key !== key) {
    formBudget = { key, data: null };
    const res = await api("GET", `/employees/${encodeURIComponent(form.employeeId.value)}/budget?month=${month}`, undefined, { auto: true });
    if (formBudget?.key !== key) return; // the form moved on while this was loading
    formBudget.data = res.ok ? res.data : null;
  }
  renderFormBudget();
}

/** Budget impact of the claim being typed. Information only: the API does not enforce budgets. */
function renderFormBudget() {
  const box = $("#f-budget");
  const b = formBudget?.data;
  box.hidden = !b;
  if (!b) return;
  const adding = liveTotal();
  const after = b.spent + adding;
  const over = after > b.monthlyBudget;
  const pct = (v) => `${Math.min(100, Math.max(0, (v / b.monthlyBudget) * 100))}%`;
  $("#f-budget-text").textContent = `งบ ${b.name} · ${b.month}`;
  $("#f-budget-num").textContent = over
    ? `เกินงบ ฿${fmt(after - b.monthlyBudget)}`
    : `ใช้ไป ${fmt(b.spent)} + ใบนี้ ${fmt(adding)} / ${fmt(b.monthlyBudget)}`;
  $("#f-budget-num").classList.toggle("over-text", over);
  $("#f-budget-spent").style.width = pct(b.spent);
  $("#f-budget-add").style.width = pct(Math.min(adding, b.monthlyBudget - Math.min(b.spent, b.monthlyBudget)));
  $("#f-budget-add").classList.toggle("over", over);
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
  loadFormBudget();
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
  $("#f-employee").addEventListener("change", loadFormBudget);
  $("#claim-form").date.addEventListener("change", loadFormBudget);
  $("#claim-form").addEventListener("submit", submitForm);
  for (const btn of document.querySelectorAll("#claim-dialog [data-close]")) {
    btn.addEventListener("click", () => $("#claim-dialog").close());
  }
}

// ---------------------------------------------------------------- demo reset + keyboard shortcuts

/** Two clicks instead of a confirm() dialog: the first arms the button for 3 seconds. */
function setupReset() {
  const btn = $("#reset-demo");
  const label = btn.textContent;
  let armed;
  const disarm = () => {
    clearTimeout(armed);
    armed = undefined;
    btn.textContent = label;
    btn.classList.remove("danger");
  };
  btn.addEventListener("click", async () => {
    if (!armed) {
      btn.textContent = "กดอีกครั้งเพื่อยืนยัน";
      btn.classList.add("danger");
      armed = setTimeout(disarm, 3000);
      return;
    }
    disarm();
    const res = await api("POST", "/demo/reset", {});
    if (!res.ok) return toast(errorText(res), "error");
    closeDrawer();
    toast(`รีเซ็ตแล้ว — ใบเบิกตัวอย่าง ${res.data.claims} รายการ`);
    await refresh();
  });
}

function setupShortcuts() {
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && state.openId && !$("#claim-dialog").open) return closeDrawer();
    const typing = e.target instanceof HTMLElement && e.target.closest("input, textarea, select, [contenteditable]");
    if (typing || e.metaKey || e.ctrlKey || e.altKey || $("#claim-dialog").open) return;
    if (e.key === "n" || e.key === "N") {
      e.preventDefault();
      openForm();
    } else if (e.key === "/") {
      e.preventDefault();
      $("#search").focus();
    } else if (e.key === "?") {
      toast("คีย์ลัด: N = สร้างใบเบิก · / = ค้นหา · Esc = ปิด");
    }
  });
}

// ---------------------------------------------------------------- boot

async function boot() {
  setupConsole();

  const [emps, all] = await Promise.all([
    api("GET", "/employees", undefined, { auto: true }),
    api("GET", "/claims", undefined, { auto: true }),
  ]);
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

  setupForm();
  setupSort();
  setupReset();
  setupShortcuts();
  renderFilters();
  initScene(); // async, never blocks the rest of the dashboard
  await refresh();
  connectLive();
}

boot();
