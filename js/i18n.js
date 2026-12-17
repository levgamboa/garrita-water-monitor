
(function () {
  "use strict";

  const STORAGE_KEY = "garrita_lang";
  const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA"]);
  const ATTRS = ["placeholder", "title", "aria-label"];
  const ATTR_SELECTOR = "[placeholder],[title],[aria-label]";
  const FLOATING_PAGES = ["login", "register", "forgot", "reset"];

  const TL = {
    "Dashboard": "Dashboard",
    "Historical Records": "Mga Nakaraang Talaan",
    "Users": "Mga User",
    "Settings": "Mga Setting",
    "Logout": "Mag-logout",
    "Water Level Monitoring": "Pagsubaybay sa Antas ng Tubig",
    "User": "User",
    "Language": "Wika",
    "Loading…": "Naglo-load…",
    "Cancel": "Kanselahin",
    "Apply": "Ilapat",
    "Reset": "I-reset",
    "Search": "Maghanap",
    "Status": "Status",
    "Name": "Pangalan",
    "Email": "Email",
    "Date": "Petsa",
    "Time": "Oras",
    "Normal": "Normal",
    "Warning": "Babala",
    "Critical": "Kritikal",
    "Warning – Level 1": "Babala – Antas 1",
    "Critical – Level 2": "Kritikal – Antas 2",
    "Previous page": "Nakaraang pahina",
    "Next page": "Susunod na pahina",

    "Login": "Mag-login",
    "Enter your email and password to continue.": "Ilagay ang iyong email at password para magpatuloy.",
    "Email Address": "Email Address",
    "Password": "Password",
    "Show or hide password": "Ipakita o itago ang password",
    "Forgot password?": "Nakalimutan ang password?",
    "Don't have an account?": "Wala pang account?",
    "Create one": "Gumawa ng account",
    "IoT-Based Water Level Monitoring System": "Sistema sa Pagsubaybay ng Antas ng Tubig na Nakabatay sa IoT",
    "Garrita River at Bani, Pangasinan. River monitoring with automatic status alerts for the barangay.": "Garrita River sa Bani, Pangasinan. Real-time na pagsubaybay sa ilog na may awtomatikong abiso sa status para sa barangay.",
    "Safe Communities, Prepared Barangays.": "Ligtas na Pamayanan, Handang Barangay.",
    "Your password was updated. Please log in with your new password.": "Na-update na ang iyong password. Mag-login gamit ang iyong bagong password.",
    "Incorrect email or password.": "Maling email o password.",
    "Please confirm your email first. Check your inbox for the confirmation link.": "Kumpirmahin muna ang iyong email. Tingnan ang iyong inbox para sa confirmation link.",
    "Signing in…": "Nagla-login…",

    "Create Account": "Gumawa ng Account",
    "Your email is your login and also the address where alerts are sent if you turn on notifications in Settings.": "Ang iyong email ang gagamitin mo sa pag-login at ito rin ang tatanggap ng mga alerto kapag binuksan mo ang mga notification sa Settings.",
    "Full Name": "Buong Pangalan",
    "Enter your full name": "Ilagay ang iyong buong pangalan",
    "Enter your email address": "Ilagay ang iyong email address",
    "Create a password": "Gumawa ng password",
    "Confirm Password": "Kumpirmahin ang Password",
    "Confirm your password": "Kumpirmahin ang iyong password",
    "Already have an account?": "May account ka na?",
    "Creating account…": "Ginagawa ang account…",
    "Please enter your full name.": "Ilagay ang iyong buong pangalan.",
    "Please enter a valid email address.": "Maglagay ng wastong email address.",
    "The passwords do not match.": "Hindi magkapareho ang mga password.",
    "This email is already registered. Try logging in instead.": "Rehistrado na ang email na ito. Subukang mag-login.",
    "Too many attempts. Please wait a few minutes and try again.": "Napakaraming pagsubok. Maghintay ng ilang minuto at subukan muli.",
    "Registration is currently turned off.": "Nakasara ang pagpaparehistro sa ngayon.",
    "Account created. Check your email and click the confirmation link, then log in.": "Nagawa na ang account. Tingnan ang iyong email at i-click ang confirmation link, pagkatapos ay mag-login.",
    "8 to 72 characters": "8 hanggang 72 character",
    "At least one uppercase letter (A–Z)": "Kahit isang malaking titik (A–Z)",
    "At least one special character (such as ! @ # $ %)": "Kahit isang special character (tulad ng ! @ # $ %)",

    "Forgot Password": "Nakalimutan ang Password",
    "Reset Password": "I-reset ang Password",
    "Enter your account email and we'll send you a link to reset your password.": "Ilagay ang email ng iyong account at padadalhan ka namin ng link para i-reset ang iyong password.",
    "Send Reset Link": "Ipadala ang Reset Link",
    "Sending…": "Ipinapadala…",
    "← Back to login": "← Bumalik sa login",
    "Too many requests. Please wait a few minutes and try again.": "Napakaraming request. Maghintay ng ilang minuto at subukan muli.",
    "If an account exists for that email, a password reset link has been sent. Please check your inbox and spam folder.": "Kung may account para sa email na iyon, naipadala na ang password reset link. Tingnan ang iyong inbox at spam folder.",
    "Set a New Password": "Magtakda ng Bagong Password",
    "Choose a new password for your account.": "Pumili ng bagong password para sa iyong account.",
    "Checking your reset link…": "Sinusuri ang iyong reset link…",
    "This reset link is invalid or has expired.": "Hindi wasto o nag-expire na ang reset link na ito.",
    "Request a new link": "Humiling ng bagong link",
    "New Password": "Bagong Password",
    "New password": "Bagong password",
    "Confirm New Password": "Kumpirmahin ang Bagong Password",
    "Confirm new password": "Kumpirmahin ang bagong password",
    "Update Password": "I-update ang Password",
    "Saving…": "Sine-save…",
    "Your new password must be different from your old password.": "Dapat na iba ang bagong password sa luma mong password.",

    "Connecting…": "Kumokonekta…",
    "Live": "Live",
    "Reconnecting…": "Muling kumokonekta…",
    "Current Water Level": "Kasalukuyang Antas ng Tubig",
    "centimeters": "sentimetro",
    "Sensor offline. Showing the last known value.": "Offline ang sensor. Ipinapakita ang huling kilalang halaga.",
    "Water-Level Status": "Status ng Antas ng Tubig",
    "No data yet": "Wala pang datos",
    "Waiting for the first reading from the sensor.": "Hinihintay ang unang reading mula sa sensor.",
    "Sensor Connection": "Koneksyon ng Sensor",
    "Checking…": "Sinusuri…",
    "Latest Reading": "Pinakabagong Reading",
    "Philippine Time": "Oras sa Pilipinas",
    "Water-Level Trend": "Takbo ng Antas ng Tubig",
    "1 hr": "1 oras",
    "6 hr": "6 oras",
    "24 hr": "24 oras",
    "7 days": "7 araw",
    "No readings in this period.": "Walang reading sa panahong ito.",
    "Monitoring Location": "Lokasyon ng Pagsubaybay",
    "Site": "Lugar",
    "Coordinates": "Mga Coordinate",
    "Not set": "Hindi pa naitakda",
    "Status Thresholds": "Mga Threshold ng Status",
    "Recent Water-Level Readings": "Mga Kamakailang Reading ng Antas ng Tubig",
    "View all": "Tingnan lahat",
    "Date & Time": "Petsa at Oras",
    "Water Level (cm)": "Antas ng Tubig (cm)",
    "No readings yet.": "Wala pang reading.",
    "No data": "Walang datos",
    "No readings received yet": "Wala pang natatanggap na reading",
    "Online": "Online",
    "Offline": "Offline",
    "Water level is within the normal range. Keep monitoring for updates.": "Nasa normal na saklaw ang antas ng tubig. Patuloy na subaybayan para sa mga update.",
    "Critical level reached. Follow the barangay emergency procedures.": "Naabot na ang kritikal na antas. Sundin ang mga pamamaraan ng barangay sa emerhensiya.",
    "Stay alert and monitor for further updates.": "Manatiling alerto at subaybayan ang mga susunod na update.",
    "Water level (cm)": "Antas ng tubig (cm)",
    "Could not load chart. Did you run 02_chart_function.sql?": "Hindi ma-load ang chart. Pinatakbo mo ba ang 02_chart_function.sql?",

    "Historical Water Level Records": "Mga Nakaraang Talaan ng Antas ng Tubig",
    "All readings stored in the online database": "Lahat ng reading na nakaimbak sa online database",
    "Export CSV": "I-export ang CSV",
    "From date": "Mula sa petsa",
    "To date": "Hanggang petsa",
    "All statuses": "Lahat ng status",
    "e.g. 1.20 or warning": "hal. 1.20 o warning",
    "Rows per page": "Mga hilera bawat pahina",
    "No records found.": "Walang nahanap na talaan.",
    "Could not load records.": "Hindi ma-load ang mga talaan.",
    "The “From” date must be earlier than or the same as the “To” date.": "Dapat mas maaga o kapareho ng petsang “Hanggang” ang petsang “Mula”.",
    "Search accepts a water level (for example 6.5) or a status word (normal, warning, critical). Your text was ignored.": "Tumatanggap ang paghahanap ng antas ng tubig (halimbawa 6.5) o salitang status (normal, warning, critical). Hindi pinansin ang iyong inilagay.",
    "Preparing…": "Inihahanda…",
    "There are no records to export.": "Walang talaan na maaaring i-export.",

    "Notifications, thresholds and system information": "Mga notification, threshold at impormasyon ng sistema",
    "My Email Notification": "Aking Email Notification",
    "Email me when the water-level status changes": "I-email ako kapag nagbago ang status ng antas ng tubig",
    "Alerts are sent to": "Ipinapadala ang mga alerto sa",
    "only when the status changes (Normal, Warning, Critical).": "lamang kapag nagbago ang status (Normal, Babala, Kritikal).",
    "Enable email notifications": "Paganahin ang email notification",
    "The water-level thresholds are set by the administrator. You can view them here but cannot change them.": "Ang administrator ang nagtatakda ng mga threshold ng antas ng tubig. Makikita mo ang mga ito rito ngunit hindi mo mababago.",
    "Water-Level Thresholds": "Mga Threshold ng Antas ng Tubig",
    "Warning – Level 1 starts at (cm)": "Magsisimula ang Babala – Antas 1 sa (cm)",
    "Critical – Level 2 starts at (cm)": "Magsisimula ang Kritikal – Antas 2 sa (cm)",
    "Changes apply from the next sensor reading. The ESP32 receives the new thresholds automatically.": "Ipapatupad ang mga pagbabago simula sa susunod na reading ng sensor. Awtomatikong natatanggap ng ESP32 ang mga bagong threshold.",
    "Location name": "Pangalan ng lokasyon",
    "Latitude (optional)": "Latitude (opsyonal)",
    "Longitude (optional)": "Longitude (opsyonal)",
    "Save Changes": "I-save ang mga Pagbabago",
    "Sensor & System Information": "Impormasyon ng Sensor at Sistema",
    "Device": "Device",
    "Device last seen": "Huling nakita ang device",
    "Reading interval": "Pagitan ng reading",
    "Marked offline after": "Ituturing na offline pagkatapos ng",
    "Current status": "Kasalukuyang status",
    "Settings last updated": "Huling na-update ang mga setting",
    "ESP32 water-level sensor": "ESP32 sensor ng antas ng tubig",
    "No device registered": "Walang rehistradong device",
    "Never": "Hindi pa",
    "Please enter both threshold values.": "Ilagay ang dalawang halaga ng threshold.",
    "The warning threshold cannot be negative.": "Hindi maaaring negatibo ang threshold ng babala.",
    "The critical threshold must be higher than the warning threshold.": "Dapat mas mataas ang kritikal na threshold kaysa sa threshold ng babala.",
    "Please enter a location name.": "Maglagay ng pangalan ng lokasyon.",
    "Enter both latitude and longitude, or leave both empty.": "Ilagay ang latitude at longitude, o iwanang walang laman ang dalawa.",
    "The coordinates are out of range.": "Wala sa saklaw ang mga coordinate.",
    "Saving was blocked. Only the administrator can change these settings.": "Na-block ang pag-save. Ang administrator lamang ang makakapagbago ng mga setting na ito.",
    "Settings saved.": "Na-save ang mga setting.",
    "Could not save your notification setting.": "Hindi ma-save ang iyong notification setting.",
    "Email notifications turned on.": "Naka-on na ang email notification.",
    "Email notifications turned off.": "Naka-off na ang email notification.",

    "User Management": "Pamamahala ng User",
    "Registered accounts and email notification status": "Mga rehistradong account at status ng email notification",
    "Registered accounts": "Mga rehistradong account",
    "Email alerts ON": "Naka-ON ang email alerts",
    "Registered today": "Nagparehistro ngayong araw",
    "Registered on": "Nagparehistro noong",
    "Email alerts": "Email alerts",
    "Email, name or user ID": "Email, pangalan o user ID",
    "All users": "Lahat ng user",
    "Alerts ON": "Alerts ON",
    "Alerts OFF": "Alerts OFF",
    "Accounts": "Mga Account",
    "User ID": "User ID",
    "Registered": "Nagparehistro",
    "Last login": "Huling login",
    "Actions": "Mga Aksyon",
    "Delete this account?": "Burahin ang account na ito?",
    "Delete account": "Burahin ang account",
    "Delete": "Burahin",
    "Deleting…": "Binubura…",
    "Active": "Aktibo",
    "Pending confirmation": "Naghihintay ng kumpirmasyon",
    "On": "Naka-on",
    "Off": "Naka-off",
    "Admin": "Admin",
    "No users found.": "Walang nahanap na user.",
    "Could not load users.": "Hindi ma-load ang mga user.",
    "Account deleted.": "Nabura na ang account.",
    "User ID copied.": "Nakopya ang User ID.",
    "Could not copy the ID.": "Hindi makopya ang ID.",
        "Archive": "I-archive",
    "Activate": "I-activate",
    "Archive account": "I-archive ang account",
    "Activate account": "I-activate ang account",
    "Archive this account?": "I-archive ang account na ito?",
    "Activate this account?": "I-activate ang account na ito?",
    "Archiving…": "Ina-archive…",
    "Activating…": "Ina-activate…",
    "Account archived.": "Na-archive na ang account.",
    "Account activated.": "Na-activate na ang account.",
    "Active accounts": "Mga aktibong account",
    "Archived accounts": "Mga naka-archive na account",
    "Archived on": "Na-archive noong",
    "No archived accounts.": "Walang naka-archive na account.",
    "This account has been archived. Please contact the administrator.": "Na-archive ang account na ito. Makipag-ugnayan sa administrator.",
    "This email is already registered. Please log in instead.": "Rehistrado na ang email na ito. Mag-login na lang.",
        "Export": "I-export",
    "Export history": "I-export ang kasaysayan",
    "Choose the period, then the exact day, week or month.": "Piliin ang panahon, at pagkatapos ang eksaktong araw, linggo o buwan.",
    "1. Export for": "1. I-export para sa",
    "Day": "Araw",
    "Week": "Linggo",
    "Month": "Buwan",
    "2. Choose the day": "2. Piliin ang araw",
    "2. Choose the week (pick any day in that week)": "2. Piliin ang linggo (pumili ng kahit anong araw sa linggong iyon)",
    "2. Choose the month": "2. Piliin ang buwan",
    "3. File type": "3. Uri ng file",
    "Excel (.xlsx)": "Excel (.xlsx)",
    "CSV": "CSV",
    "Choose the period above.": "Piliin ang panahon sa itaas.",
    "Download": "I-download",
    "There are no records for this period.": "Walang talaan sa panahong ito.",
    "Too many records. Choose a shorter period.": "Masyadong maraming talaan. Pumili ng mas maikling panahon.",
    "The Excel library could not be loaded. Downloading CSV instead.": "Hindi na-load ang Excel library. CSV ang ida-download.",

    "Unit": "Yunit",
    "Centimeters (cm)": "Sentimetro (cm)",
    "Meters (m)": "Metro (m)",
    "Feet (ft)": "Talampakan (ft)",
    "Inches (in)": "Pulgada (in)",
    "centimeters": "sentimetro",
    "meters": "metro",
    "feet": "talampakan",
    "inches": "pulgada",

        "This week": "Ngayong linggo",
    "Last week": "Nakaraang linggo",
    "2. Choose the week (click the week you want)": "2. Piliin ang linggo (i-click ang linggong gusto mo)",
    "Previous month": "Nakaraang buwan",
    "Next month": "Susunod na buwan",
    "Mon": "Lun",
    "Tue": "Mar",
    "Wed": "Miy",
    "Thu": "Huw",
    "Fri": "Biy",
    "Sat": "Sab",
    "Sun": "Lin"
  };

  const PREFIXES = [
    ["Unable to sign in:", "Hindi makapag-sign in:"],
    ["Could not create the account:", "Hindi magawa ang account:"],
    ["Could not send the reset link:", "Hindi maipadala ang reset link:"],
    ["Could not update the password:", "Hindi ma-update ang password:"],
    ["Could not load records:", "Hindi ma-load ang mga talaan:"],
    ["Export failed:", "Nabigo ang pag-export:"],
    ["Could not load settings:", "Hindi ma-load ang mga setting:"],
    ["Could not load your notification setting:", "Hindi ma-load ang iyong notification setting:"],
    ["Could not save:", "Hindi ma-save:"],
    ["Could not load users:", "Hindi ma-load ang mga user:"],
    ["Could not delete:", "Hindi mabura:"],
    ["Unable to refresh data:", "Hindi ma-refresh ang datos:"],
    ["Could not load the dashboard:", "Hindi ma-load ang dashboard:"],
    ["Could not archive:", "Hindi ma-archive:"],
    ["Could not activate:", "Hindi ma-activate:"],
    ["Could not check the records:", "Hindi masuri ang mga talaan:"],
  ];

  const exact = (s) => (Object.prototype.hasOwnProperty.call(TL, s) ? TL[s] : s);
  const AGO_UNITS = { s: "seg", min: "min", hr: "oras", d: "araw" };

  const PATTERNS = [
    [/^(\d+) minutes? without a reading$/, (m) => `${m[1]} minuto na walang reading`],
    [/^(.+) – Garrita River Water Level Monitoring$/,
      (m) => `${exact(m[1])} – Garrita River Water Level Monitoring`],

    [/^Last reading (\d+) (s|min|hr|d) ago$/,
      (m) => `Huling reading ${m[1]} ${AGO_UNITS[m[2]]} na ang nakalipas`],

    [/^Normal: below ([\d.]+) (cm|m|ft|in)$/,
      (m) => `Normal: mas mababa sa ${m[1]} ${m[2]}`],
    [/^Warning – Level 1: ([\d.]+) (cm|m|ft|in) to below ([\d.]+) (cm|m|ft|in)$/,
      (m) => `Babala – Antas 1: ${m[1]} ${m[2]} hanggang mas mababa sa ${m[3]} ${m[4]}`],
    [/^Critical – Level 2: ([\d.]+) (cm|m|ft|in) and above$/,
      (m) => `Kritikal – Antas 2: ${m[1]} ${m[2]} pataas`],
    [/^Water level has reached the warning threshold \(([\d.]+) (cm|m|ft|in)\)\. Stay alert\.$/,
      (m) => `Naabot na ng antas ng tubig ang threshold ng babala (${m[1]} ${m[2]}). Manatiling alerto.`],
    [/^Water level has reached the critical threshold \(([\d.]+) (cm|m|ft|in)\)\. Take precautions\.$/,
      (m) => `Naabot na ng antas ng tubig ang kritikal na threshold (${m[1]} ${m[2]}). Mag-ingat at maghanda.`],
    [/^Detected water level: ([\d.]+) (cm|m|ft|in) at (.+?)\. (Critical level reached\. Follow the barangay emergency procedures\.|Stay alert and monitor for further updates\.)$/,
      (m) => `Natukoy na antas ng tubig: ${m[1]} ${m[2]} noong ${m[3]}. ${exact(m[4])}`],
    [/^Water Level \((cm|m|ft|in)\)$/, (m) => `Antas ng Tubig (${m[1]})`],
    [/^Water level \((cm|m|ft|in)\)$/, (m) => `Antas ng tubig (${m[1]})`],
    [/^Warning – Level 1 starts at \((cm|m|ft|in)\)$/, (m) => `Magsisimula ang Babala – Antas 1 sa (${m[1]})`],
    [/^Critical – Level 2 starts at \((cm|m|ft|in)\)$/, (m) => `Magsisimula ang Kritikal – Antas 2 sa (${m[1]})`],
    [/^e\.g\. ([\d.]+) or warning$/, (m) => `hal. ${m[1]} o warning`],
    [/^Search accepts a water level \(for example ([\d.]+)\) or a status word \(normal, warning, critical\)\. Your text was ignored\.$/,
      (m) => `Tumatanggap ang paghahanap ng antas ng tubig (halimbawa ${m[1]}) o salitang status (normal, warning, critical). Hindi pinansin ang iyong inilagay.`],
      
    [/^Showing ([\d,]+)–([\d,]+) of ([\d,]+) records$/,
      (m) => `Ipinapakita ang ${m[1]}–${m[2]} sa ${m[3]} talaan`],
    [/^Showing ([\d,]+)–([\d,]+) of ([\d,]+)$/,
      (m) => `Ipinapakita ang ${m[1]}–${m[2]} sa ${m[3]}`],

    [/^([\d,]+) users? found(?: registered on (.+))?$/,
      (m) => `${m[1]} user ang nahanap` + (m[2] ? ` na nagparehistro noong ${m[2]}` : "")],

    [/^Exported ([\d,]+) records\.$/,
      (m) => `Na-export ang ${m[1]} talaan.`],
    [/^Exported the newest ([\d,]+) records\. Narrow the date range for the rest\.$/,
      (m) => `Na-export ang pinakabagong ${m[1]} talaan. Paliitin ang saklaw ng petsa para sa iba pa.`],

    [/^Page (\d+)$/, (m) => `Pahina ${m[1]}`],
    [/^Every (\d+) seconds$/, (m) => `Bawat ${m[1]} segundo`],
    [/^(\d+) seconds without a reading$/, (m) => `${m[1]} segundo na walang reading`],

    [/^(.+) \(click to copy\)$/, (m) => `${m[1]} (i-click para kopyahin)`],

    [/^This will permanently delete the account of (.+) \((.*)\)\. They will no longer be able to log in or receive email alerts\. This cannot be undone\.$/,
      (m) => `Permanenteng buburahin nito ang account ni ${m[1]} (${m[2]}). Hindi na siya makakapag-login o makakatanggap ng email alerts. Hindi na ito maibabalik.`],

    [/^Password requirements not met: (.+)\.$/,
      (m) => `Hindi natutugunan ang mga kinakailangan ng password: ${m[1].split("; ").map(exact).join("; ")}.`],
    [/^This will archive the account of (.+) \((.*)\)\. They will no longer be able to log in or receive email alerts until you activate the account again\.$/,
      (m) => `I-aarchive nito ang account ni ${m[1]} (${m[2]}). Hindi na siya makakapag-login o makakatanggap ng email alerts hanggang i-activate mo ulit ang account.`],
    [/^This will activate the account of (.+) \((.*)\)\. They will be able to log in again\.$/,
      (m) => `Ia-activate nito ang account ni ${m[1]} (${m[2]}). Makakapag-login na siya ulit.`],
    [/^Every (\d+) ms(?: \((\d+) seconds?\))?(?: · measured: about ([\d,]+) ms)?$/,
      (m) => `Bawat ${m[1]} ms` + (m[2] ? ` (${m[2]} segundo)` : "") + (m[3] ? ` · nasukat: mga ${m[3]} ms` : "")],
  ];

  let lang = "en";
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "tl" || saved === "en") lang = saved;
  } catch (e) { /* storage not available: stay on English */ }

  function lookup(core) {
    if (Object.prototype.hasOwnProperty.call(TL, core)) return TL[core];
    for (const [en, tl] of PREFIXES) {
      if (core.startsWith(en + " ")) return tl + core.slice(en.length);
    }
    for (const [re, fn] of PATTERNS) {
      const m = core.match(re);
      if (m) return fn(m);
    }
    return null;
  }

  function translateText(raw) {
    const m = raw.match(/^(\s*)([\s\S]*?)(\s*)$/);
    const core = m[2].replace(/\s+/g, " ");
    if (!core) return null;
    const out = lookup(core);
    return out === null ? null : m[1] + out + m[3];
  }

  function resolve(src) {
    if (lang !== "tl") return src;
    const out = translateText(src);
    return out === null ? src : out;
  }

  function processTextNode(node) {
    const parent = node.parentNode;
    if (!parent || SKIP_TAGS.has(parent.nodeName)) return;
    const cur = node.nodeValue;
    if (node.__src === undefined || cur !== node.__shown) node.__src = cur;
    const shown = resolve(node.__src);
    node.__shown = shown;
    if (cur !== shown) node.nodeValue = shown;
  }

  function processAttr(el, name) {
    if (ATTRS.indexOf(name) === -1) return;
    const cur = el.getAttribute(name);
    if (cur === null) return;
    const store = el.__i18n || (el.__i18n = {});
    let st = store[name];
    if (!st || cur !== st.shown) st = store[name] = { src: cur, shown: cur };
    const shown = resolve(st.src);
    st.shown = shown;
    if (cur !== shown) el.setAttribute(name, shown);
  }

  function processAttrs(el) {
    if (!el.hasAttribute) return;
    for (const a of ATTRS) if (el.hasAttribute(a)) processAttr(el, a);
  }

  function processTree(root) {
    if (root.nodeType === Node.TEXT_NODE) { processTextNode(root); return; }
    if (root.nodeType !== Node.ELEMENT_NODE) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(processTextNode);
    processAttrs(root);
    root.querySelectorAll(ATTR_SELECTOR).forEach(processAttrs);
  }

  let switchEl = null;

  function injectStyles() {
    const style = document.createElement("style");
    style.textContent = `
      .lang-switch{display:inline-flex;gap:2px;padding:3px;border-radius:10px;background:rgba(7,20,39,.75);border:1px solid var(--border)}
      .lang-switch button{background:none;border:none;color:var(--muted);padding:6px 12px;border-radius:8px;font-size:.78rem;font-weight:600;font-family:inherit;cursor:pointer;transition:all .2s}
      .lang-switch button:hover{color:var(--text)}
      .lang-switch button.active{background:var(--accent-strong);color:#fff}
      .lang-switch.floating{position:fixed;top:16px;right:16px;z-index:60}
      .sidebar-foot .lang-switch{align-self:stretch}
      .sidebar-foot .lang-switch button{flex:1}
    `;
    document.head.appendChild(style);
  }

  function updateSwitch() {
    if (!switchEl) return;
    switchEl.querySelectorAll("button[data-lang]").forEach((b) => {
      const on = b.dataset.lang === lang;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }

  function buildSwitch() {
    const el = document.createElement("div");
    el.className = "lang-switch";
    el.setAttribute("role", "group");
    el.setAttribute("aria-label", "Language");
    el.innerHTML =
      '<button type="button" data-lang="en">English</button>' +
      '<button type="button" data-lang="tl">Tagalog</button>';
    el.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-lang]");
      if (b) setLang(b.dataset.lang);
    });
    return el;
  }

  function mountSwitch() {
    if (switchEl && switchEl.isConnected) return;
    const page = document.body && document.body.dataset.page;
    const floating = FLOATING_PAGES.indexOf(page) !== -1;
    const host = floating ? document.body : document.querySelector(".sidebar-foot");
    if (!host) return;                          
    if (!switchEl) switchEl = buildSwitch();
    switchEl.classList.toggle("floating", floating);
    if (floating) host.appendChild(switchEl);
    else host.insertBefore(switchEl, host.firstChild);
    updateSwitch();
  }

  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type === "childList") m.addedNodes.forEach(processTree);
      else if (m.type === "characterData") processTextNode(m.target);
      else if (m.type === "attributes") processAttr(m.target, m.attributeName);
    }
    mountSwitch();
  });

  function observe() {
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ATTRS
    });
  }

  function applyAll() {
    observer.disconnect();
    document.documentElement.lang = lang;
    processTree(document.documentElement);
    updateSwitch();
    observe();
  }

  function setLang(next) {
    if (next !== "en" && next !== "tl") return;
    lang = next;
    try { localStorage.setItem(STORAGE_KEY, next); } catch (e) { /* ignore */ }
    applyAll();
    window.dispatchEvent(new CustomEvent("langchange", { detail: { lang: lang } }));
  }

  function init() {
    injectStyles();
    document.documentElement.lang = lang;
    processTree(document.documentElement);
    observe();
    mountSwitch();
    updateSwitch();
  }

  window.I18N = {
    t: (englishText) => resolve(englishText),   
    getLang: () => lang,
    setLang: setLang
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();