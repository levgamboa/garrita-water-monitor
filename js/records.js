(async function () {
  const ctx = await Auth.initShell("records");
  if (!ctx) return;

  const $ = (id) => document.getElementById(id);
  const EXPORT_LIMIT = 50000;   // safety cap for CSV export
  const BATCH = 1000;           // Supabase returns at most 1000 rows per request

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

    // Search accepts a water level (like 1.2) or a status word (like "warn").
    // A level matches what the table DISPLAYS (rounded to 2 decimals):
    //   "1"    -> 1.00 to 1.99
    //   "1.2"  -> 1.20 to 1.29
    //   "1.20" -> exactly 1.20
    const s = f.search.trim();
    if (s) {
      const up = s.toUpperCase();
      const statusWord = up.length >= 3 && ["NORMAL", "WARNING", "CRITICAL"].find((x) => x.startsWith(up));
      if (statusWord) {
        q = q.eq("status", statusWord);
      } else if (/^\d+(\.\d+)?$/.test(s)) {
        const v = Number(s);
        const decimals = (s.split(".")[1] || "").length;
        const step = decimals >= 2 ? 0.01 : Math.pow(10, -decimals);
        q = q.gte("water_level", +(v - 0.005).toFixed(4))
             .lt("water_level", +(v + step - 0.005).toFixed(4));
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
  // Load one page
  // ------------------------------------------------------------------
  async function load() {
    if (state.loading) return;
    state.loading = true;
    $("recordsBody").innerHTML = `<tr class="empty-row"><td colspan="4">Loading…</td></tr>`;

    const from = (state.page - 1) * state.pageSize;
    const to = from + state.pageSize - 1;

    let q = sb.from("readings").select("id, water_level, status, created_at", { count: "exact" });
    q = applyFilters(q)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, to);

    const { data, error, count } = await q;
    state.loading = false;

    if (error) {
      // Page number might be beyond the last page after data changed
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
          <td>${fmtLevel(r.water_level)}</td>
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

  // ------------------------------------------------------------------
  // CSV export (respects the current filters)
  // ------------------------------------------------------------------
  function csvCell(v) {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }

  async function exportCsv() {
    const btn = $("exportBtn");
    btn.disabled = true;
    btn.querySelector("span").textContent = "Preparing…";

    try {
      const rows = [];
      let offset = 0;
      while (rows.length < EXPORT_LIMIT) {
        let q = sb.from("readings").select("id, water_level, status, created_at");
        q = applyFilters(q)
          .order("created_at", { ascending: false })
          .order("id", { ascending: false })
          .range(offset, offset + BATCH - 1);
        const { data, error } = await q;
        if (error) throw error;
        rows.push(...data);
        if (data.length < BATCH) break;
        offset += BATCH;
      }

      if (!rows.length) { toast("There are no records to export.", "error"); return; }

      const dateFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ });  // YYYY-MM-DD
      const timeFmt = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
      const lines = ["Date,Time (PHT),Water Level (m),Status"];
      rows.forEach((r) => {
        const d = new Date(r.created_at);
        lines.push([dateFmt.format(d), timeFmt.format(d), Number(r.water_level).toFixed(3), STATUS_META[r.status].label]
          .map(csvCell).join(","));
      });

      // "\ufeff" helps Excel read the file correctly
      const blob = new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `garrita-water-levels-${dateFmt.format(new Date())}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      toast(
        rows.length >= EXPORT_LIMIT
          ? `Exported the newest ${EXPORT_LIMIT.toLocaleString()} records. Narrow the date range for the rest.`
          : `Exported ${rows.length.toLocaleString()} records.`,
        "success"
      );
    } catch (err) {
      console.error(err);
      toast("Export failed: " + err.message, "error");
    } finally {
      btn.disabled = false;
      btn.querySelector("span").textContent = "Export CSV";
    }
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
      : "Search accepts a water level (for example 1.20) or a status word (normal, warning, critical). Your text was ignored.";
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

  $("exportBtn").addEventListener("click", exportCsv);

  sb.channel("records-live")
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "readings" }, () => {
      const f = state.filters;
      if (state.page === 1 && !f.from && !f.to && !f.status && !f.search.trim()) load();
    })
    .subscribe();
    
  load();
})();