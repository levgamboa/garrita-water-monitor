(async function () {
  const ctx = await Auth.initShell("dashboard");
  if (!ctx) return;

  const $ = (id) => document.getElementById(id);
  const tr = (s) => (window.I18N ? I18N.t(s) : s);
  const RECENT_LIMIT = 8;
  const MAX_CHART_POINTS = 400;

  // The unit shown on this page comes from the account of the user
  $("unitName").textContent = unitName();
  $("thLevel").textContent = `Water Level (${unitLabel()})`;

  const state = {
    settings: null,
    recent: [],        // newest first
    range: 1,          // chart range in hours
    chart: null,
    chartTimes: [],
    lastConn: null,
    age: { seconds: null, at: 0 }     // seconds since the last reading, measured by the SERVER
  };

  // ------------------------------------------------------------------
  // Data loading
  // ------------------------------------------------------------------
  async function loadSettings() {
    const { data, error } = await sb.from("system_settings").select("*").eq("id", 1).single();
    if (error) throw error;
    state.settings = data;
  }

  async function loadRecent() {
    const { data, error } = await sb
      .from("readings")
      .select("id, water_level_cm, status, created_at")
      .order("created_at", { ascending: false })
      .limit(RECENT_LIMIT);
    if (error) throw error;
    state.recent = data;
  }

  // Age of the last reading according to the SERVER clock (not the clock of this device)
  async function loadAge() {
    const { data, error } = await sb.rpc("reading_age_seconds");
    if (error) { console.error("Could not read the reading age:", error.message); return; }
    state.age = { seconds: data === null ? null : Number(data), at: performance.now() };
  }

  function currentAge() {
    if (state.age.seconds === null) return null;
    return state.age.seconds + (performance.now() - state.age.at) / 1000;
  }

  // Time only for ranges up to 24 hours, date and time for the 7-day range
  function chartLabel(value) {
    if (state.range <= 24) return fmtTime(value);
    return new Intl.DateTimeFormat("en-PH", {
      timeZone: TZ, month: "short", day: "numeric", hour: "numeric", minute: "2-digit", hour12: true
    }).format(new Date(value));
  }

  async function loadChart() {
    const { data, error } = await sb.rpc("chart_readings", { p_hours: state.range });
    if (error) {
      toast("Could not load chart. Did you run 02_chart_function.sql?", "error");
      console.error(error);
      return;
    }
    const s = state.settings;
    state.chartTimes = data.map((d) => d.bucket);
    const c = state.chart;
    c.data.labels = data.map((d) => chartLabel(d.bucket));
    c.data.datasets[0].data = data.map((d) => fromCm(d.water_level_cm));
    c.data.datasets[1].data = data.map(() => fromCm(s.warning_threshold_cm));
    c.data.datasets[2].data = data.map(() => fromCm(s.critical_threshold_cm));
    c.update();
    $("chartEmpty").classList.toggle("hidden", data.length > 0);
  }

  // ------------------------------------------------------------------
  // Rendering
  // ------------------------------------------------------------------
  function polar(pct, r) {
    const a = Math.PI * (1 - pct);
    return [100 + r * Math.cos(a), 100 - r * Math.sin(a)];
  }

  function renderLocation() {
    const s = state.settings;
    $("locName").textContent = s.location_name;
    $("topLocation").textContent = s.location_name;
    const w = fmtLevel(s.warning_threshold_cm);
    const c = fmtLevel(s.critical_threshold_cm);
    $("thNormal").textContent = `Normal: below ${w} ${unitLabel()}`;
    $("thWarning").textContent = `Warning – Level 1: ${w} ${unitLabel()} to below ${c} ${unitLabel()}`;
    $("thCritical").textContent = `Critical – Level 2: ${c} ${unitLabel()} and above`;
  }

  // The gauge works in centimeters inside (only ratios matter). Only the labels use the chosen unit.
  function renderGauge(level) {
    const s = state.settings;
    const warn = Number(s.warning_threshold_cm);
    const crit = Number(s.critical_threshold_cm);

    let max = Math.ceil(crit * 1.3 * 2) / 2;
    if (level !== null && level > max * 0.98) max = Math.ceil(level * 1.15 * 2) / 2;

    const wp = (warn / max) * 100;
    const cp = (crit / max) * 100;

    const zn = $("zoneNormal"), zw = $("zoneWarning"), zc = $("zoneCritical");
    zn.setAttribute("stroke-dasharray", `${wp} 100`);
    zn.setAttribute("stroke-dashoffset", "0");
    zw.setAttribute("stroke-dasharray", `${cp - wp} 100`);
    zw.setAttribute("stroke-dashoffset", `${-wp}`);
    zc.setAttribute("stroke-dasharray", `${100 - cp} 100`);
    zc.setAttribute("stroke-dashoffset", `${-cp}`);

    const pct = level === null ? 0 : Math.min(level / max, 1) * 100;
    $("gaugeValue").setAttribute("stroke-dasharray", `${pct} 100`);

    const ticks = [warn, crit].map((v) => {
      const f = v / max;
      const [x1, y1] = polar(f, 70);
      const [x2, y2] = polar(f, 90);
      const [tx, ty] = polar(f, 99);
      return `<line class="g-tick" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>
              <text class="g-label" x="${tx}" y="${ty + 2}">${fmtLevel(v)}</text>`;
    }).join("");
    $("gaugeTicks").innerHTML = ticks +
      `<text class="g-label" x="20" y="114">0</text><text class="g-label" x="180" y="114">${fmtLevel(max)} ${unitLabel()}</text>`;
  }

  function renderReading() {
    const s = state.settings;
    if (!s) return;
    const latest = state.recent[0] || null;
    const level = latest ? Number(latest.water_level_cm) : null;      // centimeters
    const status = latest ? latest.status : null;
    const key = status ? status.toLowerCase() : "none";

    $("gaugeCard").dataset.status = key;
    $("statusCard").dataset.status = key;

    $("levelValue").textContent = level === null ? "--" : fmtLevel(level);
    renderGauge(level);

    const meta = status ? STATUS_META[status] : null;
    $("statusLabel").textContent = meta ? meta.label : "No data yet";
    $("statusIcon").innerHTML = `<i data-lucide="${meta ? meta.icon : "radio-tower"}"></i>`;
    $("statusHero").classList.toggle("pulse", status === "WARNING" || status === "CRITICAL");

    const warn = fmtLevel(s.warning_threshold_cm);
    const crit = fmtLevel(s.critical_threshold_cm);
    const desc = {
      NORMAL: "Water level is within the normal range. Keep monitoring for updates.",
      WARNING: `Water level has reached the warning threshold (${warn} ${unitLabel()}). Stay alert.`,
      CRITICAL: `Water level has reached the critical threshold (${crit} ${unitLabel()}). Take precautions.`
    };
    $("statusDesc").textContent = status ? desc[status] : "Waiting for the first reading from the sensor.";

    $("latestTime").textContent = latest ? fmtDateTime(latest.created_at) : "–";

    const panel = $("alertPanel");
    if (status === "WARNING" || status === "CRITICAL") {
      panel.dataset.status = key;
      $("alertIcon").innerHTML = `<i data-lucide="${meta.icon}"></i>`;
      $("alertTitle").textContent = meta.label;
      $("alertText").textContent =
        `Detected water level: ${fmtLevel(level)} ${unitLabel()} at ${fmtDateTime(latest.created_at)}. ` +
        (status === "CRITICAL"
          ? "Critical level reached. Follow the barangay emergency procedures."
          : "Stay alert and monitor for further updates.");
      panel.classList.remove("hidden");
    } else {
      panel.classList.add("hidden");
    }
    lucide.createIcons();
  }

  // Runs every second so the "x seconds ago" text and online/offline status stay accurate
  function renderConnection() {
    const s = state.settings;
    const age = currentAge();
    let conn, text, detail, icon, stat;

    if (age === null || !s) {
      conn = "none"; stat = "none"; text = "No data"; detail = "No readings received yet"; icon = "wifi-off";
    } else {
      const online = age <= Number(s.offline_after_seconds);
      conn = online ? "online" : "offline";
      stat = online ? "normal" : "critical";
      text = online ? "Online" : "Offline";
      detail = `Last reading ${timeAgo(age)} ago`;
      icon = online ? "wifi" : "wifi-off";
      $("gaugeCard").classList.toggle("stale", !online);
      $("staleNote").classList.toggle("hidden", online);
    }
    $("sensorState").textContent = text;
    $("sensorDetail").textContent = detail;
    $("sensorCard").dataset.status = stat;
    if (state.lastConn !== conn) {
      state.lastConn = conn;
      $("sensorIcon").innerHTML = `<i data-lucide="${icon}"></i>`;
      lucide.createIcons();
    }
  }

  function renderRecent(flashFirst = false) {
    const body = $("recentBody");
    if (!state.recent.length) {
      body.innerHTML = `<tr class="empty-row"><td colspan="3">No readings yet.</td></tr>`;
      return;
    }
    body.innerHTML = state.recent.map((r, i) => `
      <tr class="${flashFirst && i === 0 ? "new-row" : ""}">
        <td>${fmtDateTime(r.created_at)}</td>
        <td>${fmtLevel(r.water_level_cm)}</td>
        <td>${statusBadge(r.status)}</td>
      </tr>`).join("");
  }

  function renderAll() {
    renderLocation();
    renderReading();
    renderRecent();
    renderConnection();
  }

  // ------------------------------------------------------------------
  // Chart
  // ------------------------------------------------------------------
  function buildChart() {
    Chart.defaults.color = "#8aa3c6";
    Chart.defaults.font.family = "Inter, system-ui, sans-serif";
    const grid = "rgba(148,197,255,.07)";
    state.chart = new Chart($("trendChart").getContext("2d"), {
      type: "line",
      data: {
        labels: [],
        datasets: [
          { label: tr(`Water level (${unitLabel()})`), data: [], borderColor: "#38bdf8", backgroundColor: "rgba(56,189,248,.14)",
            fill: true, tension: 0.3, pointRadius: 0, pointHoverRadius: 4, borderWidth: 2 },
          { label: tr("Warning"), data: [], borderColor: "#f59e0b", borderDash: [6, 6], pointRadius: 0, borderWidth: 1.2, fill: false },
          { label: tr("Critical"), data: [], borderColor: "#ef4444", borderDash: [6, 6], pointRadius: 0, borderWidth: 1.2, fill: false }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 350 },
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: { labels: { usePointStyle: true, boxWidth: 8 } },
          tooltip: {
            callbacks: {
              title: (items) => fmtDateTime(state.chartTimes[items[0].dataIndex]),
              label: (c) => `${c.dataset.label}: ${Number(c.parsed.y).toFixed(unitDecimals())} ${unitLabel()}`
            }
          }
        },
        scales: {
          x: { grid: { color: grid }, ticks: { maxTicksLimit: 8, maxRotation: 0 } },
          y: { beginAtZero: true, grid: { color: grid }, title: { display: true, text: tr(unitName()) } }
        }
      }
    });
  }

  function appendChartPoint(row) {
    const s = state.settings;
    const c = state.chart;
    state.chartTimes.push(row.created_at);
    c.data.labels.push(chartLabel(row.created_at));
    c.data.datasets[0].data.push(fromCm(row.water_level_cm));
    c.data.datasets[1].data.push(fromCm(s.warning_threshold_cm));
    c.data.datasets[2].data.push(fromCm(s.critical_threshold_cm));
    if (c.data.labels.length > MAX_CHART_POINTS) {
      state.chartTimes.shift();
      c.data.labels.shift();
      c.data.datasets.forEach((d) => d.data.shift());
    }
    c.update("none");
    $("chartEmpty").classList.add("hidden");
  }

  function bindRange() {
    $("rangeSeg").addEventListener("click", async (e) => {
      const btn = e.target.closest("button[data-range]");
      if (!btn) return;
      state.range = Number(btn.dataset.range);
      document.querySelectorAll("#rangeSeg button").forEach((b) => b.classList.toggle("active", b === btn));
      await loadChart();
    });
  }

  // ------------------------------------------------------------------
  // Realtime: new readings appear automatically, no page refresh
  // ------------------------------------------------------------------
  function onNewReading(row) {
    if (state.recent.some((r) => r.id === row.id)) return;
    state.recent.unshift(row);
    state.age = { seconds: 0, at: performance.now() };   // a reading has just arrived
    state.recent = state.recent.slice(0, RECENT_LIMIT);
    renderReading();
    renderRecent(true);
    renderConnection();
    if (state.range === 1) appendChartPoint(row);
  }

  function setLive(ok) {
    const pill = $("livePill");
    pill.classList.toggle("live", ok);
    pill.classList.toggle("retry", !ok);
    $("liveText").textContent = ok ? "Live" : "Reconnecting…";
  }

  function subscribe() {
    const channel = sb
      .channel("dashboard-live")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "readings" },
          (payload) => onNewReading(payload.new))
      .subscribe((status) => setLive(status === "SUBSCRIBED"));
    window.addEventListener("pagehide", () => sb.removeChannel(channel));
  }

  // ------------------------------------------------------------------
  // Start
  // ------------------------------------------------------------------
  function tickClock() { $("clock").textContent = fmtDateTime(new Date()); }

  async function refreshData() {
    try {
      await Promise.all([loadSettings(), loadRecent(), loadAge()]);
      renderAll();
    } catch (err) {
      console.error(err);
      toast("Unable to refresh data: " + err.message, "error");
    }
  }

  try {
    buildChart();
    bindRange();
    await refreshData();
    await loadChart();
    subscribe();
  } catch (err) {
    console.error(err);
    toast("Could not load the dashboard: " + err.message, "error");
  }

  // Update the chart's own labels when the language is switched
  window.addEventListener("langchange", () => {
    if (!state.chart) return;
    const c = state.chart;
    c.data.datasets[0].label = tr(`Water level (${unitLabel()})`);
    c.data.datasets[1].label = tr("Warning");
    c.data.datasets[2].label = tr("Critical");
    c.options.scales.y.title.text = tr(unitName());
    c.update();
  });

  tickClock();
  setInterval(tickClock, 1000);
  setInterval(renderConnection, 1000);
  setInterval(refreshData, 5000);      // backup in case a realtime message is missed
  setInterval(loadChart, 60000);

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) { refreshData(); loadChart(); }
  });
})();