const TZ = "Asia/Manila";

const STATUS_META = {
  NORMAL:   { label: "Normal",             cls: "normal",   icon: "circle-check" },
  WARNING:  { label: "Warning – Level 1",  cls: "warning",  icon: "triangle-alert" },
  CRITICAL: { label: "Critical – Level 2", cls: "critical", icon: "siren" }
};

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
  ));
}

function fmtDateTime(value) {
  return new Intl.DateTimeFormat("en-PH", {
    timeZone: TZ, year: "numeric", month: "short", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true
  }).format(new Date(value));
}

function fmtTime(value) {
  return new Intl.DateTimeFormat("en-PH", {
    timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: true
  }).format(new Date(value));
}

function timeAgo(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  if (s < 60) return s + " s";
  if (s < 3600) return Math.floor(s / 60) + " min";
  if (s < 86400) return Math.floor(s / 3600) + " hr";
  return Math.floor(s / 86400) + " d";
}

function statusBadge(status) {
  const m = STATUS_META[status];
  if (!m) return "";
  return `<span class="badge ${m.cls}"><span class="badge-dot"></span>${m.label}</span>`;
}

function toast(message, type = "info") {
  let box = document.getElementById("toasts");
  if (!box) {
    box = document.createElement("div");
    box.id = "toasts";
    document.body.appendChild(box);
  }
  const t = document.createElement("div");
  t.className = "toast " + type;
  t.textContent = message;
  box.appendChild(t);
  setTimeout(() => t.classList.add("show"), 10);
  setTimeout(() => { t.classList.remove("show"); setTimeout(() => t.remove(), 300); }, 4500);
}

const PASSWORD_RULES = {
  length:  { test: (p) => p.length >= 8 && p.length <= 72, text: "8 to 72 characters" },
  upper:   { test: (p) => /[A-Z]/.test(p),                 text: "At least one uppercase letter (A–Z)" },
  special: { test: (p) => /[^A-Za-z0-9\s]/.test(p),         text: "At least one special character (such as ! @ # $ %)" }
};

function validatePassword(p) {
  return Object.values(PASSWORD_RULES).filter((r) => !r.test(p)).map((r) => r.text);
}

// 60 -> "1 minute", 120 -> "2 minutes", 90 -> "90 seconds"
function fmtDuration(seconds) {
  const s = Number(seconds);
  if (s >= 60 && s % 60 === 0) {
    const m = s / 60;
    return `${m} minute${m === 1 ? "" : "s"}`;
  }
  return `${s} seconds`;
}

// ---------------------------------------------------------------------
// DISPLAY UNIT. Each user chooses one. The database ALWAYS stores centimeters (cm).
// ---------------------------------------------------------------------
const UNITS = {
  cm: { key: "cm", name: "centimeters", option: "Centimeters (cm)", label: "cm", perCm: 1,         decimals: 1, step: 0.1 },
  m:  { key: "m",  name: "meters",      option: "Meters (m)",       label: "m",  perCm: 0.01,      decimals: 3, step: 0.001 },
  ft: { key: "ft", name: "feet",        option: "Feet (ft)",        label: "ft", perCm: 1 / 30.48, decimals: 3, step: 0.001 },
  in: { key: "in", name: "inches",      option: "Inches (in)",      label: "in", perCm: 1 / 2.54,  decimals: 2, step: 0.01 }
};

const Units = {
  // starts from the last choice saved in this browser, then the account (profile) decides
  _key: (() => {
    try { const k = localStorage.getItem("garrita_unit"); return UNITS[k] ? k : "cm"; } catch (e) { return "cm"; }
  })(),
  current() { return this._key; },
  get() { return UNITS[this._key]; },
  apply(key) {
    if (!UNITS[key]) return;
    this._key = key;
    try { localStorage.setItem("garrita_unit", key); } catch (e) { /* ignore */ }
  },
  async save(key, userId) {
    if (!UNITS[key]) return;
    this.apply(key);
    const { error } = await sb.from("profiles").update({ display_unit: key }).eq("id", userId);
    if (error) console.error("Could not save the unit:", error.message);
  },
  options() {
    return Object.values(UNITS).map((u) => `<option value="${u.key}">${u.option}</option>`).join("");
  }
};

const fromCm       = (cm) => Number(cm) * Units.get().perCm;        // database value -> value to show
const toCm         = (value) => Number(value) / Units.get().perCm;  // value typed by the admin -> value for the database
const unitLabel    = () => Units.get().label;                        // "ft"
const unitName     = () => Units.get().name;                         // "feet"
const unitDecimals = () => Units.get().decimals;
const unitStep     = () => Units.get().step;
function fmtLevel(cm) { return fromCm(cm).toFixed(unitDecimals()); }

// 60 -> "1 minute", 120 -> "2 minutes", 90 -> "90 seconds"
function fmtDuration(seconds) {
  const s = Number(seconds);
  if (s >= 60 && s % 60 === 0) {
    const m = s / 60;
    return `${m} minute${m === 1 ? "" : "s"}`;
  }
  return `${s} seconds`;
}