// Chat assistant widget with saved conversations (history, new chat, rename, delete)
(async function () {
  const PAGES = ["dashboard", "records", "settings", "users"];
  if (!PAGES.includes(document.body.dataset.page)) return;

  const session = await Auth.getSession();
  if (!session) return;
  const profile = await Auth.getProfile(session.user.id);
  if (profile.is_active === false) return;
  const isAdmin = profile.role === "admin";

  const CHAT_URL = `${window.APP_CONFIG.SUPABASE_URL}/functions/v1/chat`;
  const STORE_KEY = "garrita_chat_conv_" + session.user.id;
  const PH = "Asia/Manila";
  const lang = () => (window.I18N ? I18N.getLang() : "en");

  const T = {
    en: {
      title: "Garrita Assistant", sub: "Ask about the water level and the system",
      placeholder: "Type your question…", send: "Send",
      note: "AI answers can be wrong. This is not an official flood warning. Follow your barangay and MDRRMO. Do not enter personal information.",
      hello: "Hello! I can answer questions about the river water level, the readings at a specific date and time, the sensor, the dashboard, and how to use this website.",
      typing: "Thinking…", expired: "Your session expired. Please log in again.",
      forbidden: "This account cannot use the chatbot.", fail: "Sorry, something went wrong. Please try again.",
      notFound: "That chat was not found. A new chat was started.",
      history: "Chat history", newChat: "New chat", close: "Close",
      searchPlaceholder: "Search chats…", noChats: "No saved chats yet.",
      today: "Today", yesterday: "Yesterday", week: "Previous 7 days", older: "Older",
      rename: "Rename", del: "Delete", renamePrompt: "New name for this chat:",
      deleteConfirm: "Delete this chat? This cannot be undone.",
      chips: ["What is the latest reading?", "What are the warning and critical thresholds?",
        "What was the water level yesterday at 4:00 PM?", "Summarize today hour by hour"],
      adminChips: ["How do I export the history?", "How many accounts are active and archived?"]
    },
    tl: {
      title: "Garrita Assistant", sub: "Magtanong tungkol sa antas ng tubig at sa sistema",
      placeholder: "I-type ang tanong mo…", send: "Ipadala",
      note: "Maaaring magkamali ang AI. Hindi ito opisyal na babala sa baha. Sundin ang barangay at ang MDRRMO. Huwag maglagay ng personal na impormasyon.",
      hello: "Kumusta! Masasagot ko ang mga tanong tungkol sa antas ng tubig sa ilog, sa reading sa isang partikular na petsa at oras, sa sensor, sa dashboard, at kung paano gamitin ang website na ito.",
      typing: "Nag-iisip…", expired: "Nag-expire ang session mo. Mag-login ulit.",
      forbidden: "Hindi magagamit ng account na ito ang chatbot.", fail: "Pasensya na, may nagkamali. Pakisubukan ulit.",
      notFound: "Hindi nakita ang chat na iyon. Nagsimula ng bagong chat.",
      history: "Kasaysayan ng chat", newChat: "Bagong chat", close: "Isara",
      searchPlaceholder: "Maghanap ng chat…", noChats: "Wala pang naka-save na chat.",
      today: "Ngayon", yesterday: "Kahapon", week: "Nakaraang 7 araw", older: "Mas luma",
      rename: "Palitan ang pangalan", del: "Burahin", renamePrompt: "Bagong pangalan ng chat na ito:",
      deleteConfirm: "Burahin ang chat na ito? Hindi na ito maibabalik.",
      chips: ["Ano ang pinakabagong reading?", "Ilang cm ang warning at critical?",
        "Ano ang antas ng tubig kahapon ng 4:00 PM?", "Ibuod ang araw na ito kada oras"],
      adminChips: ["Paano mag-export ng kasaysayan?", "Ilan ang aktibo at naka-archive na account?"]
    }
  };
  const t = () => T[lang()] || T.en;

  // ---------------------------------------------------------------- styles
  const style = document.createElement("style");
  style.textContent = `
    .cb-fab{position:fixed;right:20px;bottom:20px;z-index:80;width:54px;height:54px;border-radius:50%;border:none;cursor:pointer;
      background:linear-gradient(135deg,#2563eb,#38bdf8);color:#fff;display:grid;place-items:center;box-shadow:0 10px 30px rgba(2,8,23,.45)}
    .cb-fab svg{width:26px;height:26px}
    .cb-panel{position:fixed;right:20px;bottom:86px;z-index:85;width:380px;max-width:calc(100vw - 24px);height:560px;max-height:calc(100vh - 110px);
      display:flex;flex-direction:column;background:#0e2240;border:1px solid var(--border);border-radius:16px;box-shadow:0 20px 50px rgba(2,8,23,.6);overflow:hidden}
    .cb-head{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid var(--border);background:rgba(37,99,235,.18)}
    .cb-head strong{display:block;font-size:.95rem}
    .cb-head span{font-size:.72rem;color:var(--muted)}
    .cb-tools{display:flex;gap:2px}
    .cb-tools button,.cb-conv-act{background:none;border:none;color:var(--text);cursor:pointer;width:32px;height:32px;border-radius:8px;display:grid;place-items:center}
    .cb-tools button:hover,.cb-conv-act:hover{background:rgba(148,197,255,.15)}
    .cb-tools button svg,.cb-conv-act svg{width:17px;height:17px}
    .cb-view{display:flex;flex-direction:column;flex:1;min-height:0}
    .cb-body{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:10px}
    .cb-msg{max-width:88%;padding:9px 12px;border-radius:12px;font-size:.88rem;line-height:1.45;word-wrap:break-word}
    .cb-msg.bot{align-self:flex-start;background:rgba(148,197,255,.12)}
    .cb-msg.me{align-self:flex-end;background:#2563eb;color:#fff}
    .cb-msg.err{align-self:flex-start;background:rgba(239,68,68,.18);color:#fecaca}
    .cb-chips{display:flex;flex-wrap:wrap;gap:6px;padding:0 14px 10px}
    .cb-chips button{background:rgba(148,197,255,.1);border:1px solid var(--border);color:var(--text);border-radius:999px;padding:6px 11px;font-size:.78rem;cursor:pointer;text-align:left}
    .cb-chips button:hover{background:rgba(148,197,255,.2)}
    .cb-form{display:flex;gap:8px;padding:10px 12px;border-top:1px solid var(--border)}
    .cb-form input{flex:1;padding:10px 12px}
    .cb-form button{border:none;border-radius:10px;background:#2563eb;color:#fff;width:42px;cursor:pointer;display:grid;place-items:center}
    .cb-form button:disabled{opacity:.5;cursor:not-allowed}
    .cb-note{margin:0;padding:0 14px 10px;font-size:.7rem;color:var(--muted);line-height:1.35}
    .cb-search{padding:10px 12px}
    .cb-search input{width:100%;padding:9px 12px}
    .cb-list{flex:1;overflow-y:auto;padding:0 8px 12px}
    .cb-group{font-size:.7rem;text-transform:uppercase;letter-spacing:.08em;color:var(--muted);padding:12px 8px 4px}
    .cb-conv{display:flex;align-items:center;border-radius:10px}
    .cb-conv:hover{background:rgba(148,197,255,.1)}
    .cb-conv.active{background:rgba(37,99,235,.28)}
    .cb-conv-main{flex:1;min-width:0;text-align:left;background:none;border:none;color:var(--text);padding:9px 8px;font-size:.86rem;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .cb-empty{padding:24px 12px;text-align:center;color:var(--muted);font-size:.85rem}
    .cb-dots span{display:inline-block;width:6px;height:6px;margin-right:3px;border-radius:50%;background:var(--muted);animation:cbd 1s infinite}
    .cb-dots span:nth-child(2){animation-delay:.15s}.cb-dots span:nth-child(3){animation-delay:.3s}
    @keyframes cbd{0%,80%,100%{opacity:.25}40%{opacity:1}}
    @media(max-width:560px){.cb-panel{right:8px;left:8px;width:auto;bottom:80px;height:72vh}}
  `;
  document.head.appendChild(style);

  // ------------------------------------------------------------------ DOM
  const root = document.createElement("div");
  root.innerHTML = `
    <button class="cb-fab" id="cbFab" type="button" aria-label="Chat assistant"><i data-lucide="message-circle"></i></button>
    <section class="cb-panel hidden" id="cbPanel" role="dialog" aria-label="Chat assistant">
      <header class="cb-head">
        <div><strong id="cbTitle"></strong><span id="cbSub"></span></div>
        <div class="cb-tools">
          <button type="button" id="cbNew"><i data-lucide="square-pen"></i></button>
          <button type="button" id="cbHist"><i data-lucide="history"></i></button>
          <button type="button" id="cbClose"><i data-lucide="x"></i></button>
        </div>
      </header>
      <div class="cb-view" id="cbChatView">
        <div class="cb-body" id="cbBody" aria-live="polite"></div>
        <div class="cb-chips" id="cbChips"></div>
        <form class="cb-form" id="cbForm">
          <input type="text" id="cbInput" maxlength="500" autocomplete="off" />
          <button type="submit" id="cbSend"><i data-lucide="send"></i></button>
        </form>
        <p class="cb-note" id="cbNote"></p>
      </div>
      <div class="cb-view hidden" id="cbHistView">
        <div class="cb-search"><input type="search" id="cbSearch" autocomplete="off" /></div>
        <div class="cb-list" id="cbList"></div>
      </div>
    </section>`;
  document.body.appendChild(root);

  const $ = (id) => document.getElementById(id);
  let convId = null;            // the open conversation (null = a new chat that is not saved yet)
  let convs = [];               // the saved conversations
  let messages = [];            // the messages of the open conversation: { role, text }
  let busy = false;
  try { convId = sessionStorage.getItem(STORE_KEY) || null; } catch (e) { convId = null; }
  let loadedOnce = false;

  const rememberConv = () => {
    try { convId ? sessionStorage.setItem(STORE_KEY, convId) : sessionStorage.removeItem(STORE_KEY); } catch (e) { /* ignore */ }
  };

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

  function showView(name) {
    $("cbChatView").classList.toggle("hidden", name !== "chat");
    $("cbHistView").classList.toggle("hidden", name !== "history");
  }

  function renderStatic() {
    $("cbTitle").textContent = t().title;
    $("cbSub").textContent = t().sub;
    $("cbInput").placeholder = t().placeholder;
    $("cbNote").textContent = t().note;
    $("cbSearch").placeholder = t().searchPlaceholder;
    $("cbSend").setAttribute("aria-label", t().send);
    $("cbNew").setAttribute("aria-label", t().newChat);
    $("cbNew").title = t().newChat;
    $("cbHist").setAttribute("aria-label", t().history);
    $("cbHist").title = t().history;
    $("cbClose").setAttribute("aria-label", t().close);
    const chips = [...t().chips, ...(isAdmin ? t().adminChips : [])];
    $("cbChips").innerHTML = chips.map((c) => `<button type="button">${escapeHtml(c)}</button>`).join("");
  }

  function renderChat() {
    $("cbBody").innerHTML = "";
    addMessage("bot", t().hello);
    messages.forEach((m) => addMessage(m.role === "user" ? "me" : "bot", m.text));
    $("cbChips").classList.toggle("hidden", messages.length > 0);
  }

  // -------------------------------------------------------- conversations
  async function loadMessages(id) {
    const { data, error } = await sb.from("chat_messages").select("role, content").eq("conversation_id", id).order("id", { ascending: true });
    if (error) { messages = []; return false; }
    messages = (data || []).map((m) => ({ role: m.role, text: m.content }));
    return true;
  }

  async function loadConversations() {
    const { data, error } = await sb.from("chat_conversations").select("id, title, updated_at").order("updated_at", { ascending: false }).limit(50);
    convs = error ? [] : data || [];
  }

  const dayNum = (iso) =>
    Date.parse(new Intl.DateTimeFormat("en-CA", { timeZone: PH }).format(new Date(iso)) + "T00:00:00Z") / 86400000;

  function groupOf(iso) {
    const diff = dayNum(new Date().toISOString()) - dayNum(iso);
    if (diff <= 0) return "today";
    if (diff === 1) return "yesterday";
    if (diff <= 7) return "week";
    return "older";
  }

  function renderList() {
    const q = $("cbSearch").value.trim().toLowerCase();
    const list = convs.filter((c) => !q || c.title.toLowerCase().includes(q));
    if (!list.length) {
      $("cbList").innerHTML = `<div class="cb-empty">${escapeHtml(t().noChats)}</div>`;
      return;
    }
    let html = "";
    for (const g of ["today", "yesterday", "week", "older"]) {
      const items = list.filter((c) => groupOf(c.updated_at) === g);
      if (!items.length) continue;
      html += `<div class="cb-group">${escapeHtml(t()[g])}</div>`;
      html += items.map((c) => `
        <div class="cb-conv ${c.id === convId ? "active" : ""}" data-id="${escapeHtml(c.id)}">
          <button type="button" class="cb-conv-main" data-act="open" title="${escapeHtml(c.title)}">${escapeHtml(c.title)}</button>
          <button type="button" class="cb-conv-act" data-act="rename" aria-label="${escapeHtml(t().rename)}" title="${escapeHtml(t().rename)}"><i data-lucide="pencil"></i></button>
          <button type="button" class="cb-conv-act" data-act="delete" aria-label="${escapeHtml(t().del)}" title="${escapeHtml(t().del)}"><i data-lucide="trash-2"></i></button>
        </div>`).join("");
    }
    $("cbList").innerHTML = html;
    lucide.createIcons();
  }

  async function openHistory() {
    showView("history");
    $("cbSearch").value = "";
    $("cbList").innerHTML = "";
    await loadConversations();
    renderList();
  }

  async function openConversation(id) {
    convId = id;
    rememberConv();
    await loadMessages(id);
    renderChat();
    showView("chat");
    $("cbInput").focus();
  }

  function newChat() {
    convId = null;
    messages = [];
    rememberConv();
    renderChat();
    showView("chat");
    $("cbInput").focus();
  }

  async function renameConversation(id) {
    const current = (convs.find((c) => c.id === id) || {}).title || "";
    const name = window.prompt(t().renamePrompt, current);
    if (name === null) return;
    const clean = name.trim().slice(0, 80);
    if (!clean) return;
    const { error } = await sb.from("chat_conversations").update({ title: clean }).eq("id", id);
    if (error) { toast(error.message, "error"); return; }
    await loadConversations();
    renderList();
  }

  async function deleteConversation(id) {
    if (!window.confirm(t().deleteConfirm)) return;
    const { error } = await sb.from("chat_conversations").delete().eq("id", id);
    if (error) { toast(error.message, "error"); return; }
    if (id === convId) { convId = null; messages = []; rememberConv(); renderChat(); }
    await loadConversations();
    renderList();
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
    const typing = addMessage("bot", "");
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
        body: JSON.stringify({ conversation_id: convId, message: text, lang: lang() })
      });
      const out = await res.json().catch(() => ({}));
      typing.remove();

      if (!res.ok) {
        let msg;
        if (res.status === 401) msg = t().expired;
        else if (res.status === 403) msg = t().forbidden;
        else if (res.status === 404) { convId = null; messages = []; rememberConv(); msg = t().notFound; }
        else msg = out.message ? out.message : t().fail;
        addMessage("err", msg);
      } else {
        addMessage("bot", out.answer);
        messages.push({ role: "user", text }, { role: "assistant", text: out.answer });
        if (out.conversation_id) { convId = out.conversation_id; rememberConv(); }
      }
    } catch (err) {
      typing.remove();
      addMessage("err", err && err.status === 401 ? t().expired : t().fail);
    } finally {
      busy = false;
      $("cbSend").disabled = false;
      $("cbInput").focus();
    }
  }

  // --------------------------------------------------------------- events
  async function openPanel() {
    $("cbPanel").classList.remove("hidden");
    if (!loadedOnce) {
      loadedOnce = true;
      if (convId) {
        const ok = await loadMessages(convId);
        if (!ok || !messages.length) { convId = null; rememberConv(); }
      }
      renderChat();
    }
    $("cbInput").focus();
    $("cbBody").scrollTop = $("cbBody").scrollHeight;
  }
  const closePanel = () => $("cbPanel").classList.add("hidden");

  $("cbFab").addEventListener("click", () => ($("cbPanel").classList.contains("hidden") ? openPanel() : closePanel()));
  $("cbClose").addEventListener("click", closePanel);
  $("cbNew").addEventListener("click", () => { if (!busy) newChat(); });
  $("cbHist").addEventListener("click", () => {
    if ($("cbHistView").classList.contains("hidden")) openHistory();
    else showView("chat");
  });
  $("cbForm").addEventListener("submit", (e) => { e.preventDefault(); send($("cbInput").value); });
  $("cbChips").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (b) send(b.textContent);
  });
  $("cbSearch").addEventListener("input", renderList);
  $("cbList").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-act]");
    const row = e.target.closest(".cb-conv");
    if (!btn || !row) return;
    const id = row.dataset.id;
    if (btn.dataset.act === "open") openConversation(id);
    else if (btn.dataset.act === "rename") renameConversation(id);
    else if (btn.dataset.act === "delete") deleteConversation(id);
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closePanel(); });
  window.addEventListener("langchange", () => {
    renderStatic();
    if (loadedOnce) renderChat();
    if (!$("cbHistView").classList.contains("hidden")) renderList();
  });

  renderStatic();
  renderChat();
  lucide.createIcons();
})();