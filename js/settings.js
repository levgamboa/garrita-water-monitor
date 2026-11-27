(async function () {
  const ctx = await Auth.initShell("settings");
  if (!ctx) return;

  const $ = (id) => document.getElementById(id);
  const isAdmin = ctx.profile.role === "admin";
  let settings = null;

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

  // ------------------------------------------------------------------
  // My email notification (saved immediately when the switch is changed)
  // ------------------------------------------------------------------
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

  // ------------------------------------------------------------------
  // Thresholds (everyone can view, admin can edit) and location (admin)
  // ------------------------------------------------------------------
  function fillForm() {
    $("warningCm").value = Number(settings.warning_threshold_cm);
    $("criticalCm").value = Number(settings.critical_threshold_cm);
    $("locationName").value = settings.location_name;
    $("lat").value = settings.latitude ?? "";
    $("lng").value = settings.longitude ?? "";
    updatePreview();
  }

  function updatePreview() {
    const w = parseFloat($("warningCm").value);
    const c = parseFloat($("criticalCm").value);
    if (isNaN(w) || isNaN(c)) {
      $("pvNormal").textContent = $("pvWarning").textContent = $("pvCritical").textContent = "–";
      return;
    }
    $("pvNormal").textContent = `Normal: below ${w.toFixed(1)} cm`;
    $("pvWarning").textContent = `Warning – Level 1: ${w.toFixed(1)} cm to below ${c.toFixed(1)} cm`;
    $("pvCritical").textContent = `Critical – Level 2: ${c.toFixed(1)} cm and above`;
  }

  async function loadInfo() {
    $("infoInterval").textContent = `Every ${settings.reading_interval_seconds} seconds`;
    $("infoOffline").textContent = `${settings.offline_after_seconds} seconds without a reading`;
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

  async function save(e) {
    e.preventDefault();
    if (!isAdmin) return;

    const warning = parseFloat($("warningCm").value);
    const critical = parseFloat($("criticalCm").value);
    const name = $("locationName").value.trim();
    const latText = $("lat").value.trim();
    const lngText = $("lng").value.trim();
    const lat = latText === "" ? null : parseFloat(latText);
    const lng = lngText === "" ? null : parseFloat(lngText);

    if (isNaN(warning) || isNaN(critical)) return showError("Please enter both threshold values.");
    if (warning < 0) return showError("The warning threshold cannot be negative.");
    if (critical <= warning) return showError("The critical threshold must be higher than the warning threshold.");
    if (!name) return showError("Please enter a location name.");
    if ((lat === null) !== (lng === null)) return showError("Enter both latitude and longitude, or leave both empty.");
    if (lat !== null && (lat < -90 || lat > 90 || lng < -180 || lng > 180)) return showError("The coordinates are out of range.");

    const btn = $("saveBtn");
    btn.disabled = true;
    btn.querySelector("span").textContent = "Saving…";

    const { data, error } = await sb
      .from("system_settings")
      .update({
        warning_threshold_cm: warning,
        critical_threshold_cm: critical,
        location_name: name,
        latitude: lat,
        longitude: lng,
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

  // ------------------------------------------------------------------
  // Start
  // ------------------------------------------------------------------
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