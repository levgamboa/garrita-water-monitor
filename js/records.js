(async function () {
  const ctx = await Auth.initShell("records");
  if (!ctx) return;

  const $ = (id) => document.getElementById(id);
  const isAdmin = ctx.profile.role === "admin";

  $("thLevel").textContent = `Water Level (${unitLabel()})`;
  $("fSearch").placeholder = `e.g. ${fmtLevel(6.5)} or warning`;

  const state = {
    page: 1,
    pageSize: 25,
    total: 0,
    filters: { from: "", to: "", status: "", search: "" },
    loading: false
  };

  const DAY_MS = 24 * 60 * 60 * 1000;
  const startOfDay = (d) => new Date(`${d}T00:00:00+08:00`);

  function applyFilters(q) {
    const f = state.filters;
    if (f.from) q = q.gte("created_at", startOfDay(f.from).toISOString());
    if (f.to)   q = q.lt("created_at", new Date(startOfDay(f.to).getTime() + DAY_MS).toISOString());
    if (f.status) q = q.eq("status", f.status);

    const s = f.search.trim();
    if (s) {
      const up = s.toUpperCase();
      const statusWord = up.length >= 3 && ["NORMAL", "WARNING", "CRITICAL"].find((x) => x.startsWith(up));
      if (statusWord) {
        q = q.eq("status", statusWord);
      } else if (/^\d+(\.\d+)?$/.test(s)) {
        const v = Number(s);                                    
        const typedDecimals = (s.split(".")[1] || "").length;
        const shown = unitDecimals();                           
        const step = typedDecimals >= shown ? Math.pow(10, -shown) : Math.pow(10, -typedDecimals);
        const half = Math.pow(10, -shown) / 2;
        q = q.gte("water_level_cm", +toCm(v - half).toFixed(4))
             .lt("water_level_cm", +toCm(v + step - half).toFixed(4));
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
  const PAGE = 1000;                  // at most 1000 rows per request
  const PARALLEL = 5;                 // requests made at the same time
  const MAX_EXPORT_ROWS = 400000;
  const WEEK_STARTS_ON = 1;           // 1 = the week starts on Monday, 0 = on Sunday
  const MONTHS = ["January", "February", "March", "April", "May", "June",
                  "July", "August", "September", "October", "November", "December"];
  const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const exp = { mode: "day", format: "xlsx", busy: false, token: 0, weekStart: null, cal: { y: 0, m: 0 } };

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

  // The first day of the week that contains this date
  function weekStartOf(ymd) {
    const dow = new Date(`${ymd}T00:00:00Z`).getUTCDay();      // 0 = Sunday
    return addDays(ymd, -((dow - WEEK_STARTS_ON + 7) % 7));
  }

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
      const start = exp.weekStart;
      if (!start) return null;
      const end = addDays(start, 6);
      return {
        from: phStart(start), to: phStart(addDays(start, 7)), name: "Weekly", fileKey: `${start}_to_${end}`,
        label: `${fmtYmd(start, { weekday: "long", month: "short", day: "numeric" })} to ${fmtYmd(end, { weekday: "long", month: "short", day: "numeric", year: "numeric" })}`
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
    const { data, error } = await sb.rpc("admin_export_count", {
      p_from: p.from.toISOString(),
      p_to: p.to.toISOString()
    });
    if (error) throw error;
    return Number(data) || 0;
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
      if (token !== exp.token) return;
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

  // ---- Week picker: a calendar where a whole week is selected with one click ----
  function renderCalendar() {
    const { y, m } = exp.cal;
    const today = todayYmd();
    const ty = Number(today.slice(0, 4));
    const tm = Number(today.slice(5, 7));

    $("calTitle").textContent = `${MONTHS[m - 1]} ${y}`;
    $("calNext").disabled = y > ty || (y === ty && m >= tm);       // no future months

    let html = `<div class="cal-dow">` +
      Array.from({ length: 7 }, (_, i) => `<span>${WEEKDAYS[(WEEK_STARTS_ON + i) % 7]}</span>`).join("") + `</div>`;

    let weekStart = weekStartOf(`${y}-${pad(m)}-01`);
    for (let guard = 0; guard < 6; guard++) {
      const disabled = weekStart > today;                           // a week that has not started yet
      const selected = weekStart === exp.weekStart;
      let cells = "";
      for (let i = 0; i < 7; i++) {
        const d = addDays(weekStart, i);
        const inMonth = Number(d.slice(5, 7)) === m;
        cells += `<span class="cal-day${inMonth ? "" : " out"}${d === today ? " today" : ""}">${Number(d.slice(8, 10))}</span>`;
      }
      html += `<button type="button" class="cal-week${selected ? " selected" : ""}" data-start="${weekStart}" ${disabled ? "disabled" : ""} aria-label="Week starting ${weekStart}">${cells}</button>`;
      weekStart = addDays(weekStart, 7);
      if (Number(weekStart.slice(5, 7)) !== m) break;               // the next week is already in the next month
    }
    $("calGrid").innerHTML = html;
  }

  function selectWeek(start, moveCalendar) {
    exp.weekStart = start;
    if (moveCalendar) {
      const mid = addDays(start, 3);
      exp.cal = { y: Number(mid.slice(0, 4)), m: Number(mid.slice(5, 7)) };
    }
    renderCalendar();
    updateWeekHint();
    refreshSummary();
  }

  function setMode(mode) {
    exp.mode = mode;
    document.querySelectorAll("#expMode button").forEach((b) => b.classList.toggle("active", b.dataset.mode === mode));
    $("expDay").classList.toggle("hidden", mode !== "day");
    $("expWeek").classList.toggle("hidden", mode !== "week");
    $("expMonthBox").classList.toggle("hidden", mode !== "month");
    $("expPickTitle").textContent =
      mode === "day" ? "2. Choose the day"
      : mode === "week" ? "2. Choose the week (click the week you want)"
      : "2. Choose the month";
    if (mode === "week") renderCalendar();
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

  async function fetchRows(p, total, onProgress) {
    const pages = Math.ceil(total / PAGE);
    const results = new Array(pages);
    let next = 0;
    let done = 0;

    async function worker() {
      while (true) {
        const i = next++;
        if (i >= pages) return;
        const { data, error } = await sb.rpc("admin_export_readings", {
          p_from: p.from.toISOString(),
          p_to: p.to.toISOString(),
          p_limit: PAGE,
          p_offset: i * PAGE
        });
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

  // The export uses the unit chosen by the administrator. The unit is written in the header.
  function downloadCsv(rows, p) {
    const lines = [`Date,Time (PHT),Water Level (${unitLabel()}),Status`];
    for (const r of rows) {
      const iso = new Date(new Date(r.created_at).getTime() + PH_MS).toISOString();
      lines.push([iso.slice(0, 10), iso.slice(11, 19), fromCm(r.water_level_cm).toFixed(unitDecimals() + 1), statusLabel(r.status)]
        .map(csvCell).join(","));
    }
    downloadBlob(new Blob(["\ufeff" + lines.join("\r\n") + "\r\n"], { type: "text/csv;charset=utf-8" }), fileName(p, "csv"));
  }

  function downloadXlsx(rows, p, meta) {
    const L = unitLabel();
    const dec = unitDecimals() + 1;
    const aoa = [["Date", "Time (PHT)", `Water Level (${L})`, "Status"]];
    let min = Infinity, max = -Infinity, sum = 0;
    const counts = { NORMAL: 0, WARNING: 0, CRITICAL: 0 };

    for (const r of rows) {
      const ms = new Date(r.created_at).getTime() + PH_MS;
      const day = Math.floor(ms / 86400000);
      const level = fromCm(r.water_level_cm);
      aoa.push([day + 25569, (ms - day * 86400000) / 86400000, level, statusLabel(r.status)]);
      if (level < min) min = level;
      if (level > max) max = level;
      sum += level;
      if (counts[r.status] !== undefined) counts[r.status]++;
    }

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    for (let i = 2; i <= aoa.length; i++) {
      ws["A" + i].z = "yyyy-mm-dd";
      ws["B" + i].z = "hh:mm:ss";
      ws["C" + i].z = "0." + "0".repeat(dec);
    }
    ws["!cols"] = [{ wch: 13 }, { wch: 12 }, { wch: 20 }, { wch: 20 }];
    ws["!autofilter"] = { ref: `A1:D${aoa.length}` };

    const n = rows.length;
    const r2 = (x) => Number(x.toFixed(dec));
    const summary = [
      ["Garrita River Water Level Monitoring System"],
      [],
      ["Location", meta.location],
      ["Report", `${p.name} history`],
      ["Period", p.label],
      ["Unit", unitName()],
      ["Generated (PHT)", fmtDateTime(new Date())],
      ["Generated by", ctx.profile.full_name || ctx.session.user.email],
      ["Total readings", n],
      [],
      [`Water level (${L})`],
      ["Lowest", r2(min)],
      ["Highest", r2(max)],
      ["Average", r2(sum / n)],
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
    $("expDate").value = today;
    $("expMonth").innerHTML = MONTHS.map((m, i) => `<option value="${i + 1}">${m}</option>`).join("");
    $("expYear").innerHTML = Array.from({ length: 6 }, (_, k) => `<option value="${thisYear - k}">${thisYear - k}</option>`).join("");
    $("expMonth").value = String(thisMonth);
    $("expYear").value = String(thisYear);

    exp.weekStart = weekStartOf(today);                  // the current week is selected at the start
    exp.cal = { y: thisYear, m: thisMonth };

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

    ["expDate", "expMonth", "expYear"].forEach((id) =>
      $(id).addEventListener("change", () => refreshSummary())
    );

    // week picker
    $("calGrid").addEventListener("click", (e) => {
      const row = e.target.closest(".cal-week");
      if (row && !row.disabled && !exp.busy) selectWeek(row.dataset.start, false);
    });
    $("calPrev").addEventListener("click", () => {
      let { y, m } = exp.cal;
      m--; if (m < 1) { m = 12; y--; }
      exp.cal = { y, m };
      renderCalendar();
    });
    $("calNext").addEventListener("click", () => {
      let { y, m } = exp.cal;
      m++; if (m > 12) { m = 1; y++; }
      exp.cal = { y, m };
      renderCalendar();
    });
    $("wkThis").addEventListener("click", () => { if (!exp.busy) selectWeek(weekStartOf(todayYmd()), true); });
    $("wkLast").addEventListener("click", () => { if (!exp.busy) selectWeek(weekStartOf(addDays(todayYmd(), -7)), true); });

    $("expGo").addEventListener("click", runExport);
    $("expCancel").addEventListener("click", () => { if (!exp.busy) hideExport(); });
    $("exportModal").addEventListener("click", (e) => { if (e.target === $("exportModal") && !exp.busy) hideExport(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !exp.busy) hideExport(); });
  }
  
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
      : `Search accepts a water level (for example ${fmtLevel(6.5)}) or a status word (normal, warning, critical). Your text was ignored.`;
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

  sb.channel("records-live")
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "readings" }, () => {
      const f = state.filters;
      if (state.page === 1 && !f.from && !f.to && !f.status && !f.search.trim()) load();
    })
    .subscribe();

  if (isAdmin) initExport();
  load();
})();