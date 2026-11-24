(async function () {
  const ctx = await Auth.initShell("users");
  if (!ctx) return;

  // Only the admin may open this page (the database enforces this too)
  if (ctx.profile.role !== "admin") {
    location.replace("dashboard.html");
    return;
  }

  const $ = (id) => document.getElementById(id);
  const state = {
    view: "active",            // "active" or "archived"
    page: 1,
    pageSize: 25,
    total: 0,
    filters: { search: "", date: "", notify: "all" },
    loading: false
  };
  let pending = null;          // { id, name, email, activate }

  const todayPH = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
  const cols = () => (state.view === "archived" ? 7 : 8);

  async function fetchUsers(filters, archived, limit, offset) {
    const { data, error } = await sb.rpc("admin_list_users", {
      p_search: filters.search || null,
      p_date: filters.date || null,
      p_notify: filters.notify,
      p_archived: archived,
      p_limit: limit,
      p_offset: offset
    });
    if (error) throw error;
    return data || [];
  }

  // ------------------------------------------------------------------
  // Summary cards
  // ------------------------------------------------------------------
  async function loadStats() {
    try {
      const none = { search: "", date: "", notify: "all" };
      const [act, arc, on, today] = await Promise.all([
        fetchUsers(none, "active", 1, 0),
        fetchUsers(none, "archived", 1, 0),
        fetchUsers({ ...none, notify: "on" }, "active", 1, 0),
        fetchUsers({ ...none, date: todayPH() }, "active", 1, 0)
      ]);
      const n = (r) => (r.length ? Number(r[0].total_count) : 0);
      $("statActive").textContent = n(act);
      $("statArchived").textContent = n(arc);
      $("statOn").textContent = n(on);
      $("statToday").textContent = n(today);
    } catch (err) {
      console.error(err);
    }
  }

  // ------------------------------------------------------------------
  // Table
  // ------------------------------------------------------------------
  function renderHead() {
    $("usersHead").innerHTML = state.view === "archived"
      ? "<tr><th>Name</th><th>Email</th><th>User ID</th><th>Registered</th><th>Archived on</th><th>Last login</th><th>Actions</th></tr>"
      : "<tr><th>Name</th><th>Email</th><th>User ID</th><th>Registered</th><th>Status</th><th>Email alerts</th><th>Last login</th><th>Actions</th></tr>";
  }

  function accountBadge(u) {
    return u.confirmed
      ? `<span class="badge normal"><span class="badge-dot"></span>Active</span>`
      : `<span class="badge warning"><span class="badge-dot"></span>Pending confirmation</span>`;
  }

  function alertsBadge(on) {
    return on
      ? `<span class="badge normal"><span class="badge-dot"></span>On</span>`
      : `<span class="badge off"><span class="badge-dot"></span>Off</span>`;
  }

  function renderRows(rows) {
    const body = $("usersBody");
    if (!rows.length) {
      body.innerHTML = `<tr class="empty-row"><td colspan="${cols()}">${state.view === "archived" ? "No archived accounts." : "No users found."}</td></tr>`;
      return;
    }
    body.innerHTML = rows.map((u) => {
      const isAdmin = u.role === "admin";
      const attrs = `data-id="${escapeHtml(u.id)}" data-name="${escapeHtml(u.full_name || "")}" data-email="${escapeHtml(u.email || "")}"`;
      let action;
      if (isAdmin) {
        action = `<span class="badge admin">Admin</span>`;
      } else if (state.view === "archived") {
        action = `<button class="btn btn-ghost btn-sm" type="button" data-activate="1" ${attrs}><i data-lucide="rotate-ccw"></i> Activate</button>`;
      } else {
        action = `<button class="btn btn-danger btn-sm" type="button" data-archive="1" ${attrs}><i data-lucide="archive"></i> Archive</button>`;
      }
      const common = `
        <td>${escapeHtml(u.full_name || "–")}</td>
        <td>${escapeHtml(u.email || "–")}</td>
        <td><span class="id-chip" data-copy="${escapeHtml(u.id)}" title="${escapeHtml(u.id)} (click to copy)">${escapeHtml(u.id.slice(0, 8))}…</span></td>
        <td>${fmtDateTime(u.created_at)}</td>`;
      const lastLogin = `<td>${u.last_sign_in_at ? fmtDateTime(u.last_sign_in_at) : "Never"}</td>`;

      if (state.view === "archived") {
        return `<tr>${common}<td>${u.archived_at ? fmtDateTime(u.archived_at) : "–"}</td>${lastLogin}<td>${action}</td></tr>`;
      }
      return `<tr>${common}<td>${accountBadge(u)}</td><td>${alertsBadge(u.email_notifications_enabled)}</td>${lastLogin}<td>${action}</td></tr>`;
    }).join("");
    lucide.createIcons();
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

  function renderSummary() {
    const f = state.filters;
    let text = `${state.total.toLocaleString()} user${state.total === 1 ? "" : "s"} found`;
    if (f.date) text += ` registered on ${f.date}`;
    $("summary").textContent = text;

    const first = state.total === 0 ? 0 : (state.page - 1) * state.pageSize + 1;
    const last = Math.min(state.page * state.pageSize, state.total);
    $("rangeInfo").textContent = `Showing ${first.toLocaleString()}–${last.toLocaleString()} of ${state.total.toLocaleString()}`;
  }

  async function load() {
    if (state.loading) return;
    state.loading = true;
    $("usersBody").innerHTML = `<tr class="empty-row"><td colspan="${cols()}">Loading…</td></tr>`;
    try {
      const rows = await fetchUsers(state.filters, state.view, state.pageSize, (state.page - 1) * state.pageSize);
      state.total = rows.length ? Number(rows[0].total_count) : 0;
      if (!rows.length && state.page > 1) {
        state.loading = false;
        state.page = 1;
        return load();
      }
      renderRows(rows);
      renderSummary();
      renderPager();
    } catch (err) {
      console.error(err);
      $("usersBody").innerHTML = `<tr class="empty-row"><td colspan="${cols()}">Could not load users.</td></tr>`;
      toast("Could not load users: " + err.message + " (did you run 05_changes.sql?)", "error");
    } finally {
      state.loading = false;
    }
  }

  // ------------------------------------------------------------------
  // Archive / activate
  // ------------------------------------------------------------------
  function openModal(user) {
    pending = user;
    $("modalTitle").textContent = user.activate ? "Activate this account?" : "Archive this account?";
    $("modalText").textContent = user.activate
      ? `This will activate the account of ${user.name || "this user"} (${user.email}). They will be able to log in again.`
      : `This will archive the account of ${user.name || "this user"} (${user.email}). They will no longer be able to log in or receive email alerts until you activate the account again.`;
    const btn = $("confirmBtn");
    btn.textContent = user.activate ? "Activate account" : "Archive account";
    btn.className = user.activate ? "btn btn-primary" : "btn btn-danger";
    $("modal").classList.remove("hidden");
    $("cancelBtn").focus();
  }

  function closeModal() {
    pending = null;
    $("modal").classList.add("hidden");
  }

  async function confirmAction() {
    if (!pending) return;
    const btn = $("confirmBtn");
    const label = btn.textContent;
    const activate = pending.activate;
    btn.disabled = true;
    btn.textContent = activate ? "Activating…" : "Archiving…";

    const { error } = await sb.rpc("admin_set_user_active", { p_user_id: pending.id, p_active: activate });

    btn.disabled = false;
    btn.textContent = label;
    if (error) {
      toast((activate ? "Could not activate: " : "Could not archive: ") + error.message, "error");
      return;
    }
    toast(activate ? "Account activated." : "Account archived.", "success");
    closeModal();
    await Promise.all([load(), loadStats()]);
  }

  // ------------------------------------------------------------------
  // Events
  // ------------------------------------------------------------------
  $("viewSeg").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-view]");
    if (!b || b.dataset.view === state.view) return;
    state.view = b.dataset.view;
    state.page = 1;
    document.querySelectorAll("#viewSeg button").forEach((x) => x.classList.toggle("active", x === b));
    renderHead();
    load();
  });

  $("filterForm").addEventListener("submit", (e) => {
    e.preventDefault();
    state.filters = { search: $("fSearch").value.trim(), date: $("fDate").value, notify: $("fNotify").value };
    state.page = 1;
    load();
  });

  $("resetBtn").addEventListener("click", () => {
    $("filterForm").reset();
    state.filters = { search: "", date: "", notify: "all" };
    state.page = 1;
    load();
  });

  $("pager").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-page]");
    if (!b || b.disabled) return;
    state.page = Number(b.dataset.page);
    load();
  });

  $("pageSize").addEventListener("change", (e) => {
    state.pageSize = Number(e.target.value);
    state.page = 1;
    load();
  });

  $("usersBody").addEventListener("click", async (e) => {
    const arch = e.target.closest("button[data-archive]");
    if (arch) {
      openModal({ id: arch.dataset.id, name: arch.dataset.name, email: arch.dataset.email, activate: false });
      return;
    }
    const act = e.target.closest("button[data-activate]");
    if (act) {
      openModal({ id: act.dataset.id, name: act.dataset.name, email: act.dataset.email, activate: true });
      return;
    }
    const chip = e.target.closest("[data-copy]");
    if (chip) {
      try {
        await navigator.clipboard.writeText(chip.dataset.copy);
        toast("User ID copied.", "success");
      } catch {
        toast("Could not copy the ID.", "error");
      }
    }
  });

  $("cancelBtn").addEventListener("click", closeModal);
  $("confirmBtn").addEventListener("click", confirmAction);
  $("modal").addEventListener("click", (e) => { if (e.target === $("modal")) closeModal(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); });

  renderHead();
  loadStats();
  load();
})();