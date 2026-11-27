// Chat assistant widget. Shown on the pages after login. Talks to the Edge Function "chat".
(async function () {
  const PAGES = ["dashboard", "records", "settings", "users"];
  if (!PAGES.includes(document.body.dataset.page)) return;

  const session = await Auth.getSession();
  if (!session) return;
  const profile = await Auth.getProfile(session.user.id);
  if (profile.is_active === false) return;
  const isAdmin = profile.role === "admin";

  const CHAT_URL = `${window.APP_CONFIG.SUPABASE_URL}/functions/v1/chat`;
  const STORE_KEY = "garrita_chat_" + session.user.id;
  const lang = () => (window.I18N ? I18N.getLang() : "en");

  const T = {
    en: {
      title: "Garrita Assistant",
      sub: "Ask about the water level and the system",
      placeholder: "Type your question…",
      send: "Send",
      note: "AI answers can be wrong. This is not an official flood warning. Follow your barangay and MDRRMO. Do not enter personal information.",
      hello: "Hello! I can answer questions about the river water level, the sensor, the dashboard, and how to use this website.",
      typing: "Thinking…",
      expired: "Your session expired. Please log in again.",
      forbidden: "This account cannot use the chatbot.",
      fail: "Sorry, something went wrong. Please try again.",
      clear: "Clear chat",
      chips: ["What is the water level now?", "Is the sensor online?", "What do Warning and Critical mean?", "How do I get email alerts?"],
      adminChips: ["Summarize the last 24 hours", "How do I export the history?", "How many accounts are active and archived?"]
    },
    tl: {
      title: "Garrita Assistant",
      sub: "Magtanong tungkol sa antas ng tubig at sa sistema",
      placeholder: "I-type ang tanong mo…",
      send: "Ipadala",
      note: "Maaaring magkamali ang AI. Hindi ito opisyal na babala sa baha. Sundin ang barangay at ang MDRRMO. Huwag maglagay ng personal na impormasyon.",
      hello: "Kumusta! Masasagot ko ang mga tanong tungkol sa antas ng tubig sa ilog, sa sensor, sa dashboard, at kung paano gamitin ang website na ito.",
      typing: "Nag-iisip…",
      expired: "Nag-expire ang session mo. Mag-login ulit.",
      forbidden: "Hindi magagamit ng account na ito ang chatbot.",
      fail: "Pasensya na, may nagkamali. Pakisubukan ulit.",
      clear: "I-clear ang chat",
      chips: ["Ano ang antas ng tubig ngayon?", "Online ba ang sensor?", "Ano ang ibig sabihin ng Warning at Critical?", "Paano ako makakatanggap ng email alert?"],
      adminChips: ["Ibuod ang nakalipas na 24 oras", "Paano mag-export ng kasaysayan?", "Ilan ang aktibo at naka-archive na account?"]
    }
  };
  const t = () => T[lang()] || T.en;

  // ---------------------------------------------------------------- styles
  const style = document.createElement("style");
  style.textContent = `
    .cb-fab{position:fixed;right:20px;bottom:20px;z-index:80;width:54px;height:54px;border-radius:50%;border:none;cursor:pointer;
      background:linear-gradient(135deg,#2563eb,#38bdf8);color:#fff;display:grid;place-items:center;box-shadow:0 10px 30px rgba(2,8,23,.45)}
    .cb-fab svg{width:26px;height:26px}
    .cb-panel{position:fixed;right:20px;bottom:86px;z-index:85;width:370px;max-width:calc(100vw - 24px);height:520px;max-height:calc(100vh - 110px);
      display:flex;flex-direction:column;background:#0e2240;border:1px solid var(--border);border-radius:16px;box-shadow:0 20px 50px rgba(2,8,23,.6);overflow:hidden}
    .cb-head{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid var(--border);background:rgba(37,99,235,.18)}
    .cb-head strong{display:block;font-size:.95rem}
    .cb-head span{font-size:.75rem;color:var(--muted)}
    .cb-head button{background:none;border:none;color:var(--text);cursor:pointer;width:32px;height:32px;border-radius:8px}
    .cb-head button:hover{background:rgba(148,197,255,.15)}
    .cb-body{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:10px}
    .cb-msg{max-width:88%;padding:9px 12px;border-radius:12px;font-size:.88rem;line-height:1.45;word-wrap:break-word}
    .cb-msg.bot{align-self:flex-start;background:rgba(148,197,255,.12)}
    .cb-msg.me{align-self:flex-end;background:#2563eb;color:#fff}
    .cb-msg.err{align-self:flex-start;background:rgba(239,68,68,.18);color:#fecaca}
    .cb-chips{display:flex;flex-wrap:wrap;gap:6px;padding:0 14px 10px}
    .cb-chips button{background:rgba(148,197,255,.1);border:1px solid var(--border);color:var(--text);border-radius:999px;padding:6px 11px;font-size:.78rem;cursor:pointer}
    .cb-chips button:hover{background:rgba(148,197,255,.2)}
    .cb-form{display:flex;gap:8px;padding:10px 12px;border-top:1px solid var(--border)}
    .cb-form input{flex:1;padding:10px 12px}
    .cb-form button{border:none;border-radius:10px;background:#2563eb;color:#fff;width:42px;cursor:pointer;display:grid;place-items:center}
    .cb-form button:disabled{opacity:.5;cursor:not-allowed}
    .cb-note{margin:0;padding:0 14px 10px;font-size:.7rem;color:var(--muted);line-height:1.35}
    .cb-dots span{display:inline-block;width:6px;height:6px;margin-right:3px;border-radius:50%;background:var(--muted);animation:cbd 1s infinite}
    .cb-dots span:nth-child(2){animation-delay:.15s}.cb-dots span:nth-child(3){animation-delay:.3s}
    @keyframes cbd{0%,80%,100%{opacity:.25}40%{opacity:1}}
    @media(max-width:560px){.cb-panel{right:8px;left:8px;width:auto;bottom:80px;height:70vh}}
  `;
  document.head.appendChild(style);

  // ------------------------------------------------------------------ DOM
  const root = document.createElement("div");
  root.innerHTML = `
    <button class="cb-fab" id="cbFab" type="button" aria-label="Chat assistant"><i data-lucide="message-circle"></i></button>
    <section class="cb-panel hidden" id="cbPanel" role="dialog" aria-label="Chat assistant">
      <header class="cb-head">
        <div><strong id="cbTitle"></strong><span id="cbSub"></span></div>
        <div>
          <button type="button" id="cbClear" aria-label="Clear chat"><i data-lucide="trash-2"></i></button>
          <button type="button" id="cbClose" aria-label="Close"><i data-lucide="x"></i></button>
        </div>
      </header>
      <div class="cb-body" id="cbBody" aria-live="polite"></div>
      <div class="cb-chips" id="cbChips"></div>
      <form class="cb-form" id="cbForm">
        <input type="text" id="cbInput" maxlength="500" autocomplete="off" />
        <button type="submit" id="cbSend"><i data-lucide="send"></i></button>
      </form>
      <p class="cb-note" id="cbNote"></p>
    </section>`;
  document.body.appendChild(root);

  const $ = (id) => document.getElementById(id);
  let history = [];            // { role: "user" | "assistant", text }
  let busy = false;

  try { history = JSON.parse(sessionStorage.getItem(STORE_KEY) || "[]"); } catch (e) { history = []; }
  const save = () => { try { sessionStorage.setItem(STORE_KEY, JSON.stringify(history.slice(-20))); } catch (e) { /* ignore */ } };

  function format(text) {
    return escapeHtml(text).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\n/g, "<br>");
  }

  function addMessage(kind, text) {
    const div = document.createElement("div");
    div.className = "cb-msg " + kind;
    div.innerHTML = format(text);
    $("cbBody").appendChild(div);
    $("cbBody").scrollTop = $("cbBody").scrollHeight;
    return div;
  }

  function renderStatic() {
    $("cbTitle").textContent = t().title;
    $("cbSub").textContent = t().sub;
    $("cbInput").placeholder = t().placeholder;
    $("cbNote").textContent = t().note;
    $("cbSend").setAttribute("aria-label", t().send);
    $("cbClear").setAttribute("aria-label", t().clear);
    const chips = [...t().chips, ...(isAdmin ? t().adminChips : [])];
    $("cbChips").innerHTML = chips.map((c) => `<button type="button">${escapeHtml(c)}</button>`).join("");
  }

  function renderHistory() {
    $("cbBody").innerHTML = "";
    addMessage("bot", t().hello);
    history.forEach((m) => addMessage(m.role === "user" ? "me" : "bot", m.text));
  }

  // ----------------------------------------------------------------- send
  async function send(text) {
    text = (text || "").trim();
    if (!text || busy) return;
    busy = true;
    $("cbSend").disabled = true;
    $("cbInput").value = "";
    $("cbChips").classList.add("hidden");

    addMessage("me", text);
    history.push({ role: "user", text });
    const typing = addMessage("bot", `<span class="cb-dots"><span></span><span></span><span></span></span>`);
    typing.innerHTML = `<span class="cb-dots"><span></span><span></span><span></span></span> ${escapeHtml(t().typing)}`;

    try {
      const { data } = await sb.auth.getSession();
      const token = data.session && data.session.access_token;
      if (!token) throw { status: 401 };

      const res = await fetch(CHAT_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
          apikey: window.APP_CONFIG.SUPABASE_ANON_KEY
        },
        body: JSON.stringify({ messages: history.slice(-6), lang: lang() })
      });
      const out = await res.json().catch(() => ({}));
      typing.remove();

      if (!res.ok) {
        const msg = res.status === 401 ? t().expired
          : res.status === 403 ? t().forbidden
          : out.message ? out.message
          : t().fail;
        addMessage("err", msg);
        history.pop();
      } else {
        addMessage("bot", out.answer);
        history.push({ role: "assistant", text: out.answer });
      }
    } catch (err) {
      typing.remove();
      addMessage("err", err && err.status === 401 ? t().expired : t().fail);
      history.pop();
    } finally {
      busy = false;
      $("cbSend").disabled = false;
      save();
      $("cbInput").focus();
    }
  }

  // --------------------------------------------------------------- events
  function open() {
    $("cbPanel").classList.remove("hidden");
    $("cbChips").classList.toggle("hidden", history.length > 0);
    $("cbInput").focus();
    $("cbBody").scrollTop = $("cbBody").scrollHeight;
  }
  const close = () => $("cbPanel").classList.add("hidden");

  $("cbFab").addEventListener("click", () => ($("cbPanel").classList.contains("hidden") ? open() : close()));
  $("cbClose").addEventListener("click", close);
  $("cbClear").addEventListener("click", () => {
    history = [];
    save();
    renderHistory();
    $("cbChips").classList.remove("hidden");
  });
  $("cbForm").addEventListener("submit", (e) => { e.preventDefault(); send($("cbInput").value); });
  $("cbChips").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (b) send(b.textContent);
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
  window.addEventListener("langchange", () => { renderStatic(); renderHistory(); });

  renderStatic();
  renderHistory();
  lucide.createIcons();
})();