const Auth = {
  async getSession() {
    const { data } = await sb.auth.getSession();
    return data.session;
  },

  async requireAuth() {
    const session = await this.getSession();
    if (!session) {
      location.replace("index.html");
      return null;
    }
    return session;
  },

  async getProfile(userId) {
    const { data, error } = await sb.from("profiles").select("full_name, role, email, is_active, display_unit").eq("id", userId).single();
    if (error) {
      console.error("Could not load profile:", error.message);
      return { full_name: "User", role: "viewer", email: null };
    }
    return data;
  },

  async logout() {
    await sb.auth.signOut();
    location.replace("index.html");
  },

  pageUrl(file) {
    return new URL(file, location.href).href;   
  },

  showMessage(el, text) {
    el.textContent = text;
    el.classList.remove("hidden");
  },

  bindPasswordToggle(inputId, buttonId) {
    const input = document.getElementById(inputId);
    const btn = document.getElementById(buttonId);
    btn.addEventListener("click", () => {
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      btn.innerHTML = `<i data-lucide="${show ? "eye-off" : "eye"}"></i>`;
      lucide.createIcons();
    });
  },

  bindPasswordRules(inputId, listId) {
    const input = document.getElementById(inputId);
    const list = document.getElementById(listId);
    list.innerHTML = Object.entries(PASSWORD_RULES)
      .map(([key, r]) => `<li data-rule="${key}">${r.text}</li>`).join("");
    const update = () => {
      Object.entries(PASSWORD_RULES).forEach(([key, r]) => {
        list.querySelector(`[data-rule="${key}"]`).classList.toggle("ok", r.test(input.value));
      });
    };
    input.addEventListener("input", update);
    update();
  },

  async initShell(page) {
    const session = await this.requireAuth();
    if (!session) return null;
    const profile = await this.getProfile(session.user.id);
    Units.apply(profile.display_unit);

        if (profile.is_active === false) {
      await sb.auth.signOut();
      location.replace("index.html?archived=1");
      return null;
    }

    const nav = [
      { id: "dashboard", href: "dashboard.html", icon: "layout-dashboard", label: "Dashboard" },
      { id: "records",   href: "records.html",   icon: "history",          label: "Historical Records" },
      ...(profile.role === "admin"
        ? [{ id: "users", href: "users.html", icon: "users", label: "Users" }]
        : []),
      { id: "settings",  href: "settings.html",  icon: "settings",         label: "Settings" }
    ];

    const name = profile.full_name || session.user.email;
    const initials = name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
    const roleLabel = profile.role === "admin" ? "Barangay Monitor (Admin)" : "User";

    document.getElementById("sidebar").innerHTML = `
      <div class="brand">
        <div class="brand-icon"><i data-lucide="waves"></i></div>
        <div><strong>Garrita River</strong><span>Water Level Monitoring</span></div>
      </div>
      <nav class="nav">
        ${nav.map((n) => `
          <a href="${n.href}" class="nav-link ${n.id === page ? "active" : ""}">
            <i data-lucide="${n.icon}"></i><span>${n.label}</span>
          </a>`).join("")}
      </nav>
      <div class="sidebar-foot">
        <label class="unit-pick"><span>Unit</span>
          <select id="unitSelect" class="plain" aria-label="Unit"></select>
        </label>
      <div class="user-chip">
          <div class="avatar">${escapeHtml(initials)}</div>
          <div><strong>${escapeHtml(name)}</strong><span>${roleLabel}</span></div>
        </div>
        <button class="btn btn-ghost btn-block" id="logoutBtn"><i data-lucide="log-out"></i> Logout</button>
      </div>`;

    document.getElementById("logoutBtn").addEventListener("click", () => this.logout());
    const unitSelect = document.getElementById("unitSelect");
    unitSelect.innerHTML = Units.options();
    unitSelect.value = Units.current();
    unitSelect.addEventListener("change", async () => {
      unitSelect.disabled = true;
      await Units.save(unitSelect.value, session.user.id);
      location.reload();                       // apply the new unit on this page
    });

    const menuBtn = document.getElementById("menuBtn");
    const scrim = document.getElementById("scrim");
    if (menuBtn) menuBtn.addEventListener("click", () => document.body.classList.toggle("nav-open"));
    if (scrim) scrim.addEventListener("click", () => document.body.classList.remove("nav-open"));

    sb.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") location.replace("index.html");
    });

    lucide.createIcons();
    return { session, profile };
  },

  async initLogin() {
    if (new URLSearchParams(location.search).has("reset")) {
      this.showMessage(document.getElementById("loginNotice"), "Your password was updated. Please log in with your new password.");
    } else if (await this.getSession()) {
      location.replace("dashboard.html");
      return;
    }

    const form = document.getElementById("loginForm");
    const errorBox = document.getElementById("loginError");
        if (new URLSearchParams(location.search).has("archived")) {
      this.showMessage(errorBox, "This account has been archived. Please contact the administrator.");
    }
    const btn = document.getElementById("loginBtn");
    const pw = document.getElementById("password");
    this.bindPasswordToggle("password", "togglePw");

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      errorBox.classList.add("hidden");
      btn.disabled = true;
      btn.textContent = "Signing in…";

      const { error } = await sb.auth.signInWithPassword({
        email: document.getElementById("email").value.trim(),
        password: pw.value
      });

      if (error) {
        const msg = /invalid login/i.test(error.message) ? "Incorrect email or password."
          : /not confirmed/i.test(error.message) ? "Please confirm your email first. Check your inbox for the confirmation link."
          : /banned/i.test(error.message) ? "This account has been archived. Please contact the administrator."
          : "Unable to sign in: " + error.message;
        this.showMessage(errorBox, msg);
        btn.disabled = false;
        btn.textContent = "Login";
        return;
      }
      location.replace("dashboard.html");
    });
  },

  async initRegister() {
    if (await this.getSession()) {
      location.replace("dashboard.html");
      return;
    }
    const $ = (id) => document.getElementById(id);
    const errorBox = $("formError");
    const okBox = $("formSuccess");
    const btn = $("submitBtn");

    this.bindPasswordToggle("password", "togglePw");
    this.bindPasswordToggle("confirm", "toggleConfirm");
    this.bindPasswordRules("password", "pwRules");

    $("regForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      errorBox.classList.add("hidden");
      okBox.classList.add("hidden");

      const name = $("fullName").value.trim();
      const email = $("email").value.trim().toLowerCase();
      const password = $("password").value;
      const confirm = $("confirm").value;

      if (name.length < 2) return this.showMessage(errorBox, "Please enter your full name.");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return this.showMessage(errorBox, "Please enter a valid email address.");
      const unmet = validatePassword(password);
      if (unmet.length) return this.showMessage(errorBox, "Password requirements not met: " + unmet.join("; ") + ".");
      if (password !== confirm) return this.showMessage(errorBox, "The passwords do not match.");

      const { data: taken } = await sb.rpc("email_is_registered", { p_email: email });
      if (taken === true) {
        return this.showMessage(errorBox, "This email is already registered. Please log in instead.");
      }
      btn.disabled = true;
      btn.textContent = "Creating account…";

      const { data, error } = await sb.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: name },
          emailRedirectTo: this.pageUrl("dashboard.html")
        }
      });

      btn.disabled = false;
      btn.textContent = "Create Account";

      if (error) {
        const msg = /already registered|database error saving new user/i.test(error.message) ? "This email is already registered. Try logging in instead."
          : /rate limit|too many/i.test(error.message) ? "Too many attempts. Please wait a few minutes and try again."
          : /signups? not allowed|disabled/i.test(error.message) ? "Registration is currently turned off."
          : "Could not create the account: " + error.message;
        return this.showMessage(errorBox, msg);
      }

      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        return this.showMessage(errorBox, "This email is already registered. Try logging in instead.");
      }

      if (data.session) {
        location.replace("dashboard.html");           
      } else {
        $("regForm").classList.add("hidden");
        this.showMessage(okBox, "Account created. Check your email and click the confirmation link, then log in.");
      }
    });
  },

  initForgot() {
    const $ = (id) => document.getElementById(id);
    const errorBox = $("formError");
    const okBox = $("formSuccess");
    const btn = $("submitBtn");

    $("forgotForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      errorBox.classList.add("hidden");
      okBox.classList.add("hidden");

      const email = $("email").value.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return this.showMessage(errorBox, "Please enter a valid email address.");

      btn.disabled = true;
      btn.textContent = "Sending…";
      const { error } = await sb.auth.resetPasswordForEmail(email, {
        redirectTo: this.pageUrl("reset-password.html")
      });
      btn.disabled = false;
      btn.textContent = "Send Reset Link";

      if (error && /rate limit|too many|seconds/i.test(error.message)) {
        return this.showMessage(errorBox, "Too many requests. Please wait a few minutes and try again.");
      }
      if (error) {
        console.error(error);
        return this.showMessage(errorBox, "Could not send the reset link: " + error.message);
      }
      this.showMessage(okBox, "If an account exists for that email, a password reset link has been sent. Please check your inbox and spam folder.");
    });
  },

  initReset() {
    const $ = (id) => document.getElementById(id);
    const errorBox = $("formError");
    const btn = $("submitBtn");
    let ready = false;

    this.bindPasswordToggle("password", "togglePw");
    this.bindPasswordToggle("confirm", "toggleConfirm");
    this.bindPasswordRules("password", "pwRules");

    const showForm = () => {
      ready = true;
      $("checking").classList.add("hidden");
      $("invalid").classList.add("hidden");
      $("resetForm").classList.remove("hidden");
    };

    sb.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || (event === "SIGNED_IN" && session)) showForm();
    });
    setTimeout(async () => {
      if (ready) return;
      if (await this.getSession()) return showForm();
      $("checking").classList.add("hidden");
      $("invalid").classList.remove("hidden");
    }, 2500);

    $("resetForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      errorBox.classList.add("hidden");
      const password = $("password").value;
      const unmet = validatePassword(password);
      if (unmet.length) return this.showMessage(errorBox, "Password requirements not met: " + unmet.join("; ") + ".");
      if (password !== $("confirm").value) return this.showMessage(errorBox, "The passwords do not match.");

      btn.disabled = true;
      btn.textContent = "Saving…";
      const { error } = await sb.auth.updateUser({ password });
      if (error) {
        btn.disabled = false;
        btn.textContent = "Update Password";
        const msg = /different from the old/i.test(error.message)
          ? "Your new password must be different from your old password."
          : "Could not update the password: " + error.message;
        return this.showMessage(errorBox, msg);
      }
      await sb.auth.signOut();
      location.replace("index.html?reset=1");
    });
  }
};

const pageName = document.body.dataset.page;
if (pageName === "login") Auth.initLogin();
if (pageName === "register") Auth.initRegister();
if (pageName === "forgot") Auth.initForgot();
if (pageName === "reset") Auth.initReset();