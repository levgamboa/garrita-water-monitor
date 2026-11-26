(async function () {
  const ctx = await Auth.initShell("records");
  if (!ctx) return;

  const $ = (id) => document.getElementById(id);
  const isAdmin = ctx.profile.role === "admin";

  const state = {
    page: 1,
    pageSize: 25,
    total: 0,
    filters: { from: "", to: "", status: "", search: "" },
    loading: false
  };

  // ------------------------------------------------------------------
  // Filters. Dates are interpreted in Philippine Time (UTC+8).
  // ------------------------------------------------------------------
  const DAY_MS = 24 * 60 * 60 * 1000;
  const startOfDay = (d) => new Date(`${d}T00:00:00+08:00`);

  function applyFilters(q) {
    const f = state.filters;
    if (f.from) q = q.gte("created_at", startOfDay(f.from).toISOString());
    if (f.to)   q = q.lt("created_at", new Date(startOfDay(f.to).getTime() + DAY_MS).toISOString());
    if (f.status) q = q.eq("status", f.status);

    // Search: a water level in cm (like 6.5) or a status word (like "warn").
    // A level matches what the table DISPLAYS (rounded to 1 decimal): "6" -> 6.0 to 6.9, "6.5" -> 6.5
    const s = f.search.trim();
    if (s) {
      const up = s.toUpperCase();
      const statusWord = up.length >= 3 && ["NORMAL", "WARNING", "CRITICAL"].find((x) => x.startsWith(up));
      if (statusWord) {
        q = q.eq("status", statusWord);
      } else if (/^\d+(\.\d+)?$/.test(s)) {
        const v = Number(s);
        const decimals = (s.split(".")[1] || "").length;
        const step = decimals >= 1 ? 0.1 : 1;
        q = q.gte("water_level_cm", +(v - 0.05).toFixed(3))
             .lt("water_level_cm", +(v + step - 0.05).toFixed(3));
      }
    }
    return q;
  }

  function searchIsUnderstood(s) {
    s = s.trim();
    if (!s) return true;
    const up = s.toUpperCase();
    return /^\d+(\.\d+)?$/.test(s) ||
      (up.length >= 3 && ["NORMAL", "WARNING", "CRITICAL"].some((x) => x.startsWith(up)));
  }

  // ------------------------------------------------------------------
  // Load one page of the table
  // ------------------------------------------------------------------
  async function load() {
    if (state.loading) return;
    state.loading = true;
    $("recordsBody").innerHTML = `<tr class="empty-row"><td colspan="4">Loading…</td></tr>`;

    const from = (state.page - 1) * state.pageSize;
    const to = from + state.pageSize - 1;

    let q = sb.from("readings").select("id, water_level_cm, status, created_at", { count: "exact" });
    q = applyFilters(q)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, to);

    const { data, error, count } = await q;
    state.loading = false;

    if (error) {
      if (state.page > 1) { state.page = 1; return load(); }
      console.error(error);
      $("recordsBody").innerHTML = `<tr class="empty-row"><td colspan="4">Could not load records.</td></tr>`;
      toast("Could not load records: " + error.message, "error");
      return;
    }

    state.total = count || 0;
    render(data || []);
  }

  function render(rows) {
    const body = $("recordsBody");
    if (!rows.length) {
      body.innerHTML = `<tr class="empty-row"><td colspan="4">No records found.</td></tr>`;
    } else {
      const dateFmt = new Intl.DateTimeFormat("en-PH", { timeZone: TZ, year: "numeric", month: "short", day: "2-digit" });
      const timeFmt = new Intl.DateTimeFormat("en-PH", { timeZone: TZ, hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true });
      body.innerHTML = rows.map((r) => {
        const d = new Date(r.created_at);
        return `<tr>
          <td>${dateFmt.format(d)}</td>
          <td>${timeFmt.format(d)}</td>
          <td>${fmtLevel(r.water_level_cm)}</td>
          <td>${statusBadge(r.status)}</td>
        </tr>`;
      }).join("");
    }

    const first = state.total === 0 ? 0 : (state.page - 1) * state.pageSize + 1;
    const last = Math.min(state.page * state.pageSize, state.total);
    $("rangeInfo").textContent = `Showing ${first.toLocaleString()}–${last.toLocaleString()} of ${state.total.toLocaleString()} records`;
    renderPager();
  }

  function renderPager() {
    const pages = Math.max(1, Math.ceil(state.total / state.pageSize));
    const cur = state.page;
    const btn = (label, page, opts = {}) =>
      `<button type="button" data-page="${page}" ${opts.disabled ? "disabled" : ""} class="${opts.active ? "active" : ""}" aria-label="${opts.aria || "Page " + label}">${label}</button>`;

    let html = btn("‹", cur - 1, { disabled: cur === 1, aria: "Previous page" });
    const start = Math.max(1, cur - 2);
    const end = Math.min(pages, cur + 2);
    if (start > 1) html += btn("1", 1) + (start > 2 ? `<button disabled>…</button>` : "");
    for (let p = start; p <= end; p++) html += btn(p, p, { active: p === cur });
    if (end < pages) html += (end < pages - 1 ? `<button disabled>…</button>` : "") + btn(pages, pages);
    html += btn("›", cur + 1, { disabled: cur === pages, aria: "Next page" });
    $("pager").innerHTML = html;
  }

  // ==================================================================
  // EXPORT (administrator only): Day / Week / Month, then the exact period
  // ==================================================================
  const PH_MS = 8 * 3600 * 1000;      // Philippine Time = UTC+8
  const PAGE = 1000;                  // Supabase returns at most 1000 rows per request
  const PARALLEL = 5;                 // requests made at the same time
  const MAX_EXPORT_ROWS = 400000;
  const MONTHS = ["January", "February", "March", "April", "May", "June",
                  "July", "August", "September", "October", "November", "December"];
  const exp = { mode: "day", format: "xlsx", busy: false, token: 0 };

  const pad = (n) => String(n).padStart(2, "0");
  const phStart = (ymd) => new Date(`${ymd}T00:00:00+08:00`);
  const todayYmd = () => new Date(Date.now() + PH_MS).toISOString().slice(0, 10);
  const statusLabel = (s) => (STATUS_META[s] ? STATUS_META[s].label : s);

  function addDays(ymd, n) {
    const [y, m, d] = ymd.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
  }

  function fmtYmd(ymd, opts) {
    return new Intl.DateTimeFormat("en-PH", { timeZone: "UTC", ...opts }).format(new Date(`${ymd}T00:00:00Z`));
  }

  // The chosen period: { from, to (exclusive), label, fileKey, name } or null if incomplete
  function getPeriod() {
    if (exp.mode === "day") {
      const d = $("expDate").value;
      if (!d) return null;
      return {
        from: phStart(d), to: phStart(addDays(d, 1)), name: "Daily", fileKey: d,
        label: fmtYmd(d, { weekday: "long", year: "numeric", month: "long", day: "numeric" })
      };
    }
    if (exp.mode === "week") {
      const d = $("expWeekDate").value;
      if (!d) return null;
      const dow = new Date(`${d}T00:00:00Z`).getUTCDay();        // 0 = Sunday
      const monday = addDays(d, -((dow + 6) % 7));
      const sunday = addDays(monday, 6);
      return {
        from: phStart(monday), to: phStart(addDays(monday, 7)), name: "Weekly", fileKey: `${monday}_to_${sunday}`,
        label: `${fmtYmd(monday, { month: "short", day: "numeric" })} to ${fmtYmd(sunday, { month: "short", day: "numeric", year: "numeric" })} (Monday to Sunday)`
      };
    }
    const y = Number($("expYear").value);
    const m = Number($("expMonth").value);
    if (!y || !m) return null;
    const first = `${y}-${pad(m)}-01`;
    const next = m === 12 ? `${y + 1}-01-01` : `${y}-${pad(m + 1)}-01`;
    return { from: phStart(first), to: phStart(next), name: "Monthly", fileKey: `${y}-${pad(m)}`, label: `${MONTHS[m - 1]} ${y}` };
  }

  async function countRows(p) {
    const { count, error } = await sb
      .from("readings")
      .select("id", { count: "exact", head: true })
      .gte("created_at", p.from.toISOString())
      .lt("created_at", p.to.toISOString());
    if (error) throw error;
    return count || 0;
  }

  async function refreshSummary() {
    const token = ++exp.token;
    const p = getPeriod();
    const box = $("expSummary");
    $("expGo").disabled = true;
    if (!p) { box.textContent = "Choose the period above."; return; }

    box.textContent = `${p.label}: checking…`;
    try {
      const n = await countRows(p);
      if (token !== exp.token) return;              // a newer choice was made meanwhile
      box.textContent = `${p.label}: ${n.toLocaleString()} record${n === 1 ? "" : "s"}`;
      $("expGo").disabled = n === 0 || exp.busy;
    } catch (err) {
      if (token !== exp.token) return;
      console.error(err);
      box.textContent = "Could not check the records: " + err.message;
    }
  }

  function updateWeekHint() {
    const p = exp.mode === "week" ? getPeriod() : null;
    $("expWeekHint").textContent = p ? p.label : "";
  }

  function setMode(mode) {
    exp.mode = mode;
    document.querySelectorAll("#expMode button").forEach((b) => b.classList.toggle("active", b.dataset.mode === mode));
    $("expDay").classList.toggle("hidden", mode !== "day");
    $("expWeek").classList.toggle("hidden", mode !== "week");
    $("expMonthBox").classList.toggle("hidden", mode !== "month");
    $("expPickTitle").textContent =
      mode === "day" ? "2. Choose the day"
      : mode === "week" ? "2. Choose the week (pick any day in that week)"
      : "2. Choose the month";
    updateWeekHint();
    refreshSummary();
  }

  function setBusy(on) {
    exp.busy = on;
    $("expGo").disabled = on;
    $("expCancel").disabled = on;
    $("expProgress").classList.toggle("hidden", !on);
    if (!on) $("expBar").style.width = "0%";
  }

  function setProgress(fraction) {
    const pct = Math.round(fraction * 100);
    $("expBar").style.width = pct + "%";
    $("expProgressText").textContent = `Fetching records… ${pct}%`;
  }

  // Downloads all rows of the period, several pages at a time
  async function fetchRows(p, total, onProgress) {
    const pages = Math.ceil(total / PAGE);
    const results = new Array(pages);
    let next = 0;
    let done = 0;

    async function worker() {
      while (true) {
        const i = next++;
        if (i >= pages) return;
        const { data, error } = await sb
          .from("readings")
          .select("id, water_level_cm, status, created_at")
          .gte("created_at", p.from.toISOString())
          .lt("created_at", p.to.toISOString())
          .order("created_at", { ascending: true })
          .order("id", { ascending: true })
          .range(i * PAGE, i * PAGE + PAGE - 1);
        if (error) throw error;
        results[i] = data;
        done++;
        onProgress(done / pages);
      }
    }

    await Promise.all(Array.from({ length: Math.min(PARALLEL, pages) }, worker));
    return results.flat();
  }

  const fileName = (p, ext) => `garrita-water-levels_${p.name.toLowerCase()}_${p.fileKey}.${ext}`;

  function downloadBlob(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  function csvCell(v) {
    const s = String(v ?? "");
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }

  // CSV: one header row, one row per reading, UTF-8 with BOM so Excel reads it correctly
  function downloadCsv(rows, p) {
    const lines = ["Date,Time (PHT),Water Level (cm),Status"];
    for (const r of rows) {
      const iso = new Date(new Date(r.created_at).getTime() + PH_MS).toISOString();   // Philippine wall clock
      lines.push([iso.slice(0, 10), iso.slice(11, 19), Number(r.water_level_cm).toFixed(2), statusLabel(r.status)]
        .map(csvCell).join(","));
    }
    downloadBlob(new Blob(["\ufeff" + lines.join("\r\n") + "\r\n"], { type: "text/csv;charset=utf-8" }), fileName(p, "csv"));
  }

  // Excel: real date, time and number cells, fixed column widths, a filter on the header,
  // and a second sheet with a summary
  function downloadXlsx(rows, p, meta) {
    const aoa = [["Date", "Time (PHT)", "Water Level (cm)", "Status"]];
    let min = Infinity, max = -Infinity, sum = 0;
    const counts = { NORMAL: 0, WARNING: 0, CRITICAL: 0 };

    for (const r of rows) {
      const ms = new Date(r.created_at).getTime() + PH_MS;       // Philippine wall clock, in milliseconds
      const day = Math.floor(ms / 86400000);
      const level = Number(r.water_level_cm);
      aoa.push([day + 25569, (ms - day * 86400000) / 86400000, level, statusLabel(r.status)]);   // 25569 = 1970-01-01 in Excel
      if (level < min) min = level;
      if (level > max) max = level;
      sum += level;
      if (counts[r.status] !== undefined) counts[r.status]++;
    }

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    for (let i = 2; i <= aoa.length; i++) {
      ws["A" + i].z = "yyyy-mm-dd";
      ws["B" + i].z = "hh:mm:ss";
      ws["C" + i].z = "0.00";
    }
    ws["!cols"] = [{ wch: 13 }, { wch: 12 }, { wch: 18 }, { wch: 20 }];
    ws["!autofilter"] = { ref: `A1:D${aoa.length}` };

    const n = rows.length;
    const summary = [
      ["Garrita River Water Level Monitoring System"],
      [],
      ["Location", meta.location],
      ["Report", `${p.name} history`],
      ["Period", p.label],
      ["Generated (PHT)", fmtDateTime(new Date())],
      ["Generated by", ctx.profile.full_name || ctx.session.user.email],
      ["Total readings", n],
      [],
      ["Water level (cm)"],
      ["Lowest", min],
      ["Highest", max],
      ["Average", Number((sum / n).toFixed(2))],
      [],
      ["Readings per status"],
      ["Normal", counts.NORMAL],
      ["Warning – Level 1", counts.WARNING],
      ["Critical – Level 2", counts.CRITICAL]
    ];
    const ws2 = XLSX.utils.aoa_to_sheet(summary);
    ws2["!cols"] = [{ wch: 26 }, { wch: 56 }];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Readings");
    XLSX.utils.book_append_sheet(wb, ws2, "Summary");
    XLSX.writeFile(wb, fileName(p, "xlsx"));
  }

  function hideExport() {
    $("exportModal").classList.add("hidden");
  }

  async function runExport() {
    if (exp.busy) return;
    const p = getPeriod();
    if (!p) return;

    setBusy(true);
    setProgress(0);
    try {
      const total = await countRows(p);
      if (total === 0) { toast("There are no records for this period.", "error"); return; }
      if (total > MAX_EXPORT_ROWS) { toast("Too many records. Choose a shorter period.", "error"); return; }

      const rows = await fetchRows(p, total, setProgress);
      const { data: st } = await sb.from("system_settings").select("location_name").eq("id", 1).single();
      const meta = { total: rows.length, location: st ? st.location_name : "" };

      let format = exp.format;
      if (format === "xlsx" && !window.XLSX) {
        toast("The Excel library could not be loaded. Downloading CSV instead.", "error");
        format = "csv";
      }
      if (format === "xlsx") downloadXlsx(rows, p, meta);
      else downloadCsv(rows, p);

      toast(`Exported ${rows.length.toLocaleString()} records.`, "success");
      hideExport();
    } catch (err) {
      console.error(err);
      toast("Export failed: " + err.message, "error");
    } finally {
      setBusy(false);
      if (!$("exportModal").classList.contains("hidden")) refreshSummary();
    }
  }

  function initExport() {
    const today = todayYmd();
    const thisYear = Number(today.slice(0, 4));
    const thisMonth = Number(today.slice(5, 7));

    $("expDate").max = today;
    $("expWeekDate").max = today;
    $("expDate").value = today;
    $("expWeekDate").value = today;
    $("expMonth").innerHTML = MONTHS.map((m, i) => `<option value="${i + 1}">${m}</option>`).join("");
    $("expYear").innerHTML = Array.from({ length: 6 }, (_, k) => `<option value="${thisYear - k}">${thisYear - k}</option>`).join("");
    $("expMonth").value = String(thisMonth);
    $("expYear").value = String(thisYear);

    $("exportBtn").classList.remove("hidden");
    $("exportBtn").addEventListener("click", () => {
      $("exportModal").classList.remove("hidden");
      setMode(exp.mode);
      lucide.createIcons();
    });

    $("expMode").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-mode]");
      if (b && !exp.busy) setMode(b.dataset.mode);
    });

    $("expFormat").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-format]");
      if (!b) return;
      exp.format = b.dataset.format;
      document.querySelectorAll("#expFormat button").forEach((x) => x.classList.toggle("active", x === b));
    });

    ["expDate", "expWeekDate", "expMonth", "expYear"].forEach((id) =>
      $(id).addEventListener("change", () => { updateWeekHint(); refreshSummary(); })
    );

    $("expGo").addEventListener("click", runExport);
    $("expCancel").addEventListener("click", () => { if (!exp.busy) hideExport(); });
    $("exportModal").addEventListener("click", (e) => { if (e.target === $("exportModal") && !exp.busy) hideExport(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !exp.busy) hideExport(); });
  }

  // ------------------------------------------------------------------
  // Events
  // ------------------------------------------------------------------
  function readFilters() {
    const f = {
      from: $("fFrom").value,
      to: $("fTo").value,
      status: $("fStatus").value,
      search: $("fSearch").value
    };
    if (f.from && f.to && f.from > f.to) {
      $("filterHint").textContent = "The “From” date must be earlier than or the same as the “To” date.";
      return null;
    }
    $("filterHint").textContent = searchIsUnderstood(f.search)
      ? ""
      : "Search accepts a water level (for example 6.5) or a status word (normal, warning, critical). Your text was ignored.";
    return f;
  }

  $("filterForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const f = readFilters();
    if (!f) return;
    state.filters = f;
    state.page = 1;
    load();
  });

  $("resetBtn").addEventListener("click", () => {
    $("filterForm").reset();
    $("filterHint").textContent = "";
    state.filters = { from: "", to: "", status: "", search: "" };
    state.page = 1;
    load();
  });

  $("pager").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-page]");
    if (!b || b.disabled) return;
    state.page = Number(b.dataset.page);
    load();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  $("pageSize").addEventListener("change", (e) => {
    state.pageSize = Number(e.target.value);
    state.page = 1;
    load();
  });

  // Refresh page 1 automatically when a new reading arrives (only when no filters are used)
  sb.channel("records-live")
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "readings" }, () => {
      const f = state.filters;
      if (state.page === 1 && !f.from && !f.to && !f.status && !f.search.trim()) load();
    })
    .subscribe();

  if (isAdmin) initExport();
  load();
})();