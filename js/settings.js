(async function () {
  const ctx = await Auth.initShell("settings");
  if (!ctx) return;

  const $ = (id) => document.getElementById(id);
  const isAdmin = ctx.profile.role === "admin";
    // Must be the same as uploadIntervalMs in the ESP32 sketch (1000 = 1 second)
  const READING_INTERVAL_MS = 1000;

  function fmtInterval(ms) {
    if (ms >= 1000 && ms % 1000 === 0) {
      const s = ms / 1000;
      return `Every ${s} second${s === 1 ? "" : "s"} (${ms} ms)`;
    }
    return `Every ${ms} ms`;
  }
  let settings = null;

  $("lblWarn").textContent = `Warning – Level 1 starts at (${unitLabel()})`;
  $("lblCrit").textContent = `Critical – Level 2 starts at (${unitLabel()})`;
  $("warningCm").step = unitStep();
  $("criticalCm").step = unitStep();

  function showError(msg) {
    $("formSuccess").classList.add("hidden");
    $("formError").textContent = msg;
    $("formError").classList.remove("hidden");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function showSuccess(msg) {
    $("formError").classList.add("hidden");
    $("formSuccess").textContent = msg;
    $("formSuccess").classList.remove("hidden");
  }

  async function loadMyNotification() {
    const { data, error } = await sb
      .from("profiles")
      .select("email, email_notifications_enabled")
      .eq("id", ctx.session.user.id)
      .single();
    if (error) {
      toast("Could not load your notification setting: " + error.message, "error");
      return;
    }
    $("myEmail").textContent = data.email || ctx.session.user.email;
    $("emailEnabled").checked = data.email_notifications_enabled;
  }

  $("emailEnabled").addEventListener("change", async (e) => {
    const box = e.target;
    const wanted = box.checked;
    box.disabled = true;
    const { data, error } = await sb
      .from("profiles")
      .update({ email_notifications_enabled: wanted })
      .eq("id", ctx.session.user.id)
      .select("email_notifications_enabled");
    box.disabled = false;

    if (error || !data || !data.length) {
      box.checked = !wanted;
      toast("Could not save your notification setting.", "error");
      return;
    }
    toast(wanted ? "Email notifications turned on." : "Email notifications turned off.", "success");
  });

  function fillForm() {
    $("warningCm").value = Number(fromCm(settings.warning_threshold_cm).toFixed(unitDecimals() + 1));
    $("criticalCm").value = Number(fromCm(settings.critical_threshold_cm).toFixed(unitDecimals() + 1));
    $("locationName").value = settings.location_name;
    updatePreview();
  }

  function updatePreview() {
    const w = parseFloat($("warningCm").value);
    const c = parseFloat($("criticalCm").value);
    if (isNaN(w) || isNaN(c)) {
      $("pvNormal").textContent = $("pvWarning").textContent = $("pvCritical").textContent = "–";
      return;
    }
    const d = unitDecimals();
    const L = unitLabel();
    $("pvNormal").textContent = `Normal: below ${w.toFixed(d)} ${L}`;
    $("pvWarning").textContent = `Warning – Level 1: ${w.toFixed(d)} ${L} to below ${c.toFixed(d)} ${L}`;
    $("pvCritical").textContent = `Critical – Level 2: ${c.toFixed(d)} ${L} and above`;
  }

  async function loadInfo() {
    const ms = Number(settings.reading_interval_ms) || Number(settings.reading_interval_seconds) * 1000;
    $("infoInterval").textContent = fmtInterval(Number(settings.reading_interval_ms) || READING_INTERVAL_MS);$("infoInterval").textContent = ms % 1000 === 0
      ? `Every ${ms} ms (${ms / 1000} second${ms === 1000 ? "" : "s"})`
      : `Every ${ms} ms`;

    sb.from("readings").select("created_at").order("created_at", { ascending: false }).limit(21).then(({ data }) => {
      if (!data || data.length < 6) return;
      const gaps = [];
      for (let i = 0; i < data.length - 1; i++) gaps.push(new Date(data[i].created_at) - new Date(data[i + 1].created_at));
      gaps.sort((a, b) => a - b);
      const median = gaps[Math.floor(gaps.length / 2)];
      if (median > 0 && median < 3600000) {
        $("infoInterval").textContent += ` · measured: about ${Math.round(median).toLocaleString("en-US")} ms`;
      }
    });
    $("infoOffline").textContent = `${fmtDuration(settings.offline_after_seconds)} without a reading`;
    $("infoUpdated").textContent = fmtDateTime(settings.updated_at);

    const [state, devices] = await Promise.all([
      sb.from("system_state").select("current_status, last_reading_at").eq("id", 1).single(),
      sb.from("devices").select("name, last_seen_at, is_active").order("created_at").limit(1)
    ]);

    $("infoStatus").innerHTML = state.data ? statusBadge(state.data.current_status) : "–";

    if (devices.error || !devices.data.length) {
      $("infoDevice").textContent = isAdmin ? "No device registered" : "ESP32 water-level sensor";
      $("infoSeen").textContent = state.data && state.data.last_reading_at ? fmtDateTime(state.data.last_reading_at) : "–";
    } else {
      const d = devices.data[0];
      $("infoDevice").textContent = d.name + (d.is_active ? "" : " (disabled)");
      $("infoSeen").textContent = d.last_seen_at ? fmtDateTime(d.last_seen_at) : "Never";
    }
  }

  async function loadSettings() {
    const { data, error } = await sb.from("system_settings").select("*").eq("id", 1).single();
    if (error) {
      showError("Could not load settings: " + error.message);
      return;
    }
    settings = data;
    fillForm();
    await loadInfo();
  }

  const round2 = (n) => Math.round(n * 100) / 100;

  async function save(e) {
    e.preventDefault();
    if (!isAdmin) return;

    const warning = round2(toCm(parseFloat($("warningCm").value)));
    const critical = round2(toCm(parseFloat($("criticalCm").value)));
    const name = $("locationName").value.trim();

    if (isNaN(warning) || isNaN(critical)) return showError("Please enter both threshold values.");
    if (warning < 0) return showError("The warning threshold cannot be negative.");
    if (critical <= warning) return showError("The critical threshold must be higher than the warning threshold.");
    if (!name) return showError("Please enter a location name.");

    const btn = $("saveBtn");
    btn.disabled = true;
    btn.querySelector("span").textContent = "Saving…";

    const { data, error } = await sb
      .from("system_settings")
      .update({
        warning_threshold_cm: warning,
        critical_threshold_cm: critical,
        location_name: name,
        updated_by: ctx.session.user.id
      })
      .eq("id", 1)
      .select();

    btn.disabled = false;
    btn.querySelector("span").textContent = "Save Changes";

    if (error) return showError("Could not save: " + error.message);
    if (!data || !data.length) return showError("Saving was blocked. Only the administrator can change these settings.");

    settings = data[0];
    fillForm();
    await loadInfo();
    showSuccess("Settings saved.");
    toast("Settings saved.", "success");
  }

  ["warningCm", "criticalCm"].forEach((id) => $(id).addEventListener("input", updatePreview));
  $("settingsForm").addEventListener("submit", save);

  if (isAdmin) {
    $("locationCard").classList.remove("hidden");
  } else {
    $("viewerNotice").classList.remove("hidden");
    $("saveWrap").classList.add("hidden");
    document.querySelectorAll(".admin-only").forEach((el) => el.classList.add("hidden"));
    ["warningCm", "criticalCm"].forEach((id) => ($(id).disabled = true));
    lucide.createIcons();
  }

  await Promise.all([loadSettings(), loadMyNotification()]);
})();