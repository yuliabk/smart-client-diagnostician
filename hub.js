"use strict";
const labels = {
  home: "⌂|ראשי|Home|Главная",
  cases: "▤|תיקי נסיעות|Trip files|Поездки",
  diagnostician: "◎|מאבחן לקוח חכם|Client intake|Анкета",
  leads: "◴|לידים ומעקב|Leads|Заявки",
  app7: "✈|מחקר יעד ומסלול|Itinerary|Маршрут",
  compare: "⇄|השוואת ספקים|Compare offers|Сравнение",
  app3: "◇|הצעת מחיר|Quote|Предложение",
  profit: "%|רווחיות|Profit|Прибыль",
  check: "✓|בדיקת הצעה|Quote review|Проверка",
  docs: "▧|תיק ללקוח|Travel documents|Документы",
  groups: "♧|קבוצות וחדרים|Groups|Группы",
  ics: "◫|יומן ומשימות|Calendar|Календарь",
  payments: "₪|גבייה|Payments|Платежи",
  suppliers: "▦|ספקים|Suppliers|Поставщики",
  service: "☏|שירות ותלונות|Service|Обращения",
  retention: "♡|שימור לקוחות|Follow-up|Поддержка",
  messages: "◌|הודעות WhatsApp|Messages|Сообщения",
  deal: "◈|מחולל דילים|Deals|Акции",
  content: "✎|סטודיו לתוכן|Content studio|Контент",
  templates: "▥|תבניות|Templates|Шаблоны",
  assistant: "✧|עוזר אישי|Assistant|Помощник",
  reports: "▥|דוחות|Reports|Отчёты",
  miniapps: "⊞|ספריית אפליקציות|Apps|Приложения",
  "client-form": "☑|שאלון Google|Google Form|Google Анкета",
  hub: "↗|קבצי משרד|Workspace|Файлы",
  settings: "⚙|הגדרות|Settings|Настройки",
  cloud: "☁|חשבון ומשרדים|Account & offices|Офисы и вход",
  help: "?|מרכז הדרכה|Guide|Обучение",
};
const sections = {
  home: "סביבת עבודה",
  app7: "תכנון ומכירה",
  ics: "ניהול המשרד",
  messages: "תקשורת ושיווק",
  reports: "כלים והגדרות",
};
const modules = Object.keys(labels),
  flows = [
    "diagnostician",
    "app7",
    "compare",
    "app3",
    "profit",
    "check",
    "docs",
    "ics",
    "payments",
    "retention",
  ];
const e = (x) =>
  String(x ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const get = (k, d) => {
  try {
    return JSON.parse(localStorage.getItem(k)) ?? d;
  } catch {
    return d;
  }
};
const write = (k, d) => {
  try {
    localStorage.setItem(k, JSON.stringify(d));
    return true;
  } catch {
    showToast("האחסון המקומי אינו זמין. יש לייצא גיבוי.");
    return false;
  }
};
const uid = () => crypto.randomUUID(),
  today = () => new Date().toLocaleDateString("sv-SE"),
  sum = (a, k) => a.reduce((n, r) => n + (Number(r[k]) || 0), 0);
const empty = () => ({
  id: uid(),
  v: {},
  data: {},
  lists: {},
  versions: [],
  styles: [],
  questions: [],
  updated: Date.now(),
});
const fresh = () => ({ cases: [empty()], team: {}, config: {}, active: "" });
let prefs = get("bth-prefs", {
    lang: "he",
    fav: ["diagnostician", "app7", "app3", "ics"],
    tabs: ["home"],
    last: "home",
  }),
  mode = "local",
  db = get("bth-desk", fresh()),
  current = "home",
  c,
  ready = false,
  session = null,
  remote = null;
const nameOf = (k) =>
    (labels[k] || labels.home).split("|")[
      { he: 1, en: 2, ru: 3 }[prefs.lang] || 1
    ],
  icon = (k) => labels[k].split("|")[0];
const caption = (x) =>
  [
    x.v.clientName || x.v.bfName || "תיק חדש",
    x.v.fDestination || x.v.bfDestination || x.v.a7Dest,
  ]
    .filter(Boolean)
    .join(" · ");
const money = (n, x = c) =>
  Number(n).toLocaleString("he-IL", { maximumFractionDigits: 2 }) +
  " " +
  (x.v.q3Curr || "₪");
const total = (x) =>
  ["Flights", "Hotel", "Transport", "Tours", "Fee"].reduce(
    (n, k) => n + (+x.v["q3" + k] || 0),
    0,
  );
const rows = (k, x = c) =>
  ((["vendors", "patterns", "posts"].includes(k) ? db.team : x.lists)[k] ||=
    []);
const balance = (x) => total(x) - sum(rows("receipts", x), 0);
const status = (x) => x.data.stage || "פנייה חדשה";
const b = (txt, act, cls = "") =>
  `<button type="button" class="${cls}" data-act="${e(act)}">${e(txt)}</button>`;
const nav = (k, txt, cls) =>
  !allowed(k) ? "" : b(txt || nameOf(k), "go:" + k, cls);
const ext = (url, txt) =>
  `<a class="btn" target="_blank" rel="noopener noreferrer" href="${e(url)}">${e(txt)} ↗</a>`;
const box = (title, html) =>
  `<section class="box stack"><h2>${e(title)}</h2>${html}</section>`;
const line = (a, z = "") =>
  `<div class="between line"><b>${e(a)}</b><div class="row">${z}</div></div>`;
const pair = (...a) => '<div class="pair">' + a.join("") + "</div>",
  row = (...a) => '<div class="row">' + a.join("") + "</div>";
const inputs = () =>
  [
    ...document.querySelectorAll(
      "#page-diagnostician :is(input,textarea,select),#ma-panel-app7 :is(input,textarea,select),#ma-panel-app3 :is(input,textarea,select),#ma-panel-ics :is(input,textarea,select)",
    ),
  ].filter((el) => el.id && el.type !== "file");
function snapshot() {
  if (!ready) return;
  const prev = JSON.stringify([c.v, c.styles, c.questions, c.opts]);
  inputs().forEach(
    (el) => (c.v[el.id] = el.type === "checkbox" ? el.checked : el.value),
  );
  c.styles = [...state.bfStyles];
  c.questions = structuredClone(state.questions);
  c.opts = [...document.querySelectorAll(".a7-opt")].map((a) => a.checked);
  c.inputMode = state.inputMode;
  if (prev !== JSON.stringify([c.v, c.styles, c.questions, c.opts]))
    c.updated = Date.now();
}
function hydrate() {
  ready = false;
  inputs().forEach((el) => {
    let val = c.v[el.id];
    if (el.type === "checkbox") el.checked = val === true;
    else
      el.value =
        val ??
        (el.tagName === "SELECT" ? el.options[0]?.value : el.defaultValue) ??
        "";
  });
  document
    .querySelectorAll(".a7-opt")
    .forEach((a, i) => (a.checked = c.opts?.[i] ?? a.defaultChecked));
  state.bfStyles = new Set(c.styles);
  state.questions = structuredClone(c.questions || []);
  syncFieldsFromInputs();
  renderStyleChips();
  setInputMode(c.inputMode || "form");
  renderQuestions();
  renderReadiness();
  renderOutputs();
  recalcApp3();
  buildIcsPaymentMsg();
  genApp7Prompt();
  for (let k of [
    "whatsappOutput",
    "briefOutput",
    "q3Output",
    "icsMsgOut",
    "a7Output",
  ])
    if (c.v[k] != null) $(k).value = c.v[k];
  updateWaLink();
  syncMiniWa("btnWaApp3", "q3Output", "q3Client");
  syncMiniWa("btnWaIcsMsg", "icsMsgOut", "icsClient");
  $("charCount").textContent = $("rawInquiry").value.length + " תווים";
  ready = true;
}
function save() {
  if (!ready) return;
  snapshot();
  db.active = c.id;
  if (mode === "cloud") queueCloud();
  else if (!write(mode === "demo" ? "bth-training" : "bth-desk", db))
    return false;
  return true;
}
function changeCase(x, page = "diagnostician") {
  save();
  c = x;
  hydrate();
  go(page);
}
function createCase(x = empty()) {
  save();
  db.cases.unshift(x);
  changeCase(x);
}
function carry(force = false) {
  const info = JSON.stringify([$("clientName").value, state.fields]);
  if (!force && c.brief === info) return;
  if (
    !force &&
    c.brief &&
    c.v.a7Dest &&
    c.v.a7Dest !== JSON.parse(c.brief)[1].destination
  ) {
    showToast("הבריף השתנה. אפשר לרענן דרך ״משוך מהמאבחן״");
    return;
  }
  if (
    !force &&
    !Object.values(state.fields).some(Boolean) &&
    !$("clientName").value
  )
    return;
  c.brief = info;
  pullBriefToApp7(false);
  pullBriefToApp3(false);
  pullBriefToIcs(false);
}
function modal(title, html) {
  const p = $("pop");
  p.innerHTML = `<div class="stack"><div class="between"><h2>${e(title)}</h2>${b("✕", "close")}</div>${html}<div role="status" id="notice"></div></div>`;
  if (!p.open) p.showModal();
  translateUI(p);
}
function closePop() {
  $("pop").close();
  $("pop").replaceChildren();
}
function download(name, body, type = "application/json") {
  let a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([body], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const allowed = (k) =>
  modules.includes(k) && !remote?.office.disabled.includes(k);
function customKey(app) {
  return !app.builtinTab &&
    validMiniUrl(app.url) &&
    !["ma_app6", "ma_content"].includes(app.id) &&
    /^[a-z0-9_-]+$/i.test(app.id)
    ? "ext_" + app.id
    : "";
}
function syncCustom() {
  for (const k of modules.filter((x) => x.startsWith("ext_"))) {
    modules.splice(modules.indexOf(k), 1);
    delete labels[k];
  }
  for (const m of state.miniApps) {
    let key = customKey(m);
    if (key && !labels[key]) {
      modules.push(key);
      const title = m.name.replaceAll("|", " ");
      labels[key] = ["↗", title, title, title].join("|");
    }
  }
}
function bar() {
  syncCustom();
  document.body.classList.toggle("dark", !!prefs.dark);
  document.body.classList.toggle("mini", !!prefs.mini && innerWidth > 960);
  const order = [...new Set([...(prefs.order || []), ...modules])].filter(
    allowed,
  );
  $("rail").innerHTML =
    `<div class="brand"><img src="brand.png" alt=""><div dir="ltr"><strong>BRICHKA AI</strong><b>TRAVEL HUB</b></div></div>` +
    order
      .map(
        (k) =>
          (sections[k] ? `<small>${sections[k]}</small>` : "") +
          `<button title="${e(nameOf(k))}" data-act="go:${k}" class="${k === current ? "current" : ""}"><i>${icon(k)}</i><span>${e(nameOf(k))}</span></button>`,
      )
      .join("");
  $("top").innerHTML =
    b("☰", "menu") +
    `<select id="pick" aria-label="תיק פעיל">${db.cases.map((x) => `<option value="${e(x.id)}" ${c === x ? "selected" : ""}>${e(caption(x))}</option>`).join("")}</select>` +
    b("＋ תיק", "new", "main") +
    `<div class="spacer"></div><input type="search" placeholder="חיפוש בכל המערכת" id="find" aria-label="חיפוש בכל המערכת">` +
    nav("ics", "◷ " + alerts().length) +
    nav(
      "cloud",
      mode === "demo"
        ? "תרגול"
        : mode === "local"
          ? "מקומי · כניסה"
          : remote.office.title,
    ) +
    b(prefs.dark ? "☀" : "☾", "dark") +
    `<select id="locale" aria-label="שפה">${["he", "en", "ru"].map((l) => `<option ${prefs.lang === l ? "selected" : ""} value="${l}">${l === "he" ? "עברית" : l.toUpperCase()}</option>`).join("")}</select>`;
  $("tabs").innerHTML = prefs.tabs
    .filter(allowed)
    .map(
      (k) =>
        `<button data-act="go:${k}" class="${k === current ? "current" : ""}">${e(nameOf(k))}${k === "home" ? "" : '<span data-act="remove:' + k + '">×</span>'}</button>`,
    )
    .join("");
  $("tabs")
    .querySelector(".current")
    ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  $("titlebar").innerHTML =
    `<div class="heading"><div><h1>${e(nameOf(current))}</h1><div class="sub" id="saved">${mode === "local" ? "שמירה בדפדפן זה בלבד" : mode === "demo" ? "תרגול בלבד · אין להזין פרטים אמיתיים" : "משרד משותף · " + e(session?.user.email)} · ${e(caption(c))}</div></div>${row(b(prefs.fav.includes(current) ? "★" : "☆", "favorite"), b("⚙", "configure"), b("↗", "window"), b("מדריך", "how"), b("שמירה", "save", "main"))}</div>`;
  $("pick").onchange = (ev) =>
    changeCase(
      db.cases.find((x) => x.id === ev.target.value),
      current,
    );
  $("locale").onchange = (ev) => {
    prefs.lang = ev.target.value;
    write("bth-prefs", prefs);
    resetLanguage();
    go(current);
  };
  $("find").onkeydown = (ev) => {
    if (ev.key === "Enter") searchAll(ev.target.value);
  };
  $("find").onsearch = (ev) => {
    if (ev.target.value) searchAll(ev.target.value);
  };
}
function searchAll(q) {
  const has = (s) => s.toLowerCase().includes(q.trim().toLowerCase());
  modal(
    "תוצאות חיפוש",
    row(
      ...modules.filter((k) => allowed(k) && has(labels[k])).map((k) => nav(k)),
    ) +
      db.cases
        .filter((x) => has(JSON.stringify([x.v, x.data, x.lists])))
        .map((x) => line(caption(x), b("פתיחה", "case:" + x.id)))
        .join("") +
      Object.keys(db.team)
        .flatMap((k) =>
          db.team[k]
            .filter((r) => has(JSON.stringify(r)))
            .map((r) =>
              line(
                Object.values(r).join(" · "),
                nav(
                  {
                    vendors: "suppliers",
                    patterns: "templates",
                    posts: "content",
                  }[k],
                ),
              ),
            ),
        )
        .join("") +
      "<small>חיפוש לפי לקוח, טלפון, יעד, הצעה או כלי</small>",
  );
}
function go(k, record = true) {
  if (mode === "demo" && ["hub", "client-form"].includes(k)) {
    showToast("קישורי משרד חיים חסומים בתרגול");
    return;
  }
  if (!allowed(k)) {
    showToast("הכלי אינו זמין למשרד");
    k = "home";
  }
  closePop();
  document.body.classList.remove("open");
  save();
  if (!ready) return;
  if (["app7", "app3", "ics"].includes(k)) carry();
  current = k;
  prefs.last = k;
  if (!prefs.tabs.includes(k)) prefs.tabs.push(k);
  write("bth-prefs", prefs);
  if (record && location.hash !== "#" + k) history.pushState(null, "", "#" + k);
  const built = ["app7", "app3", "ics", "miniapps"].includes(k);
  setPage(built ? "miniapps" : k);
  if (built) setMaTab(k === "miniapps" ? "directory" : k);
  $("page-miniapps").classList.toggle("library", k === "miniapps");
  $("addMiniAppForm").classList.add("hidden");
  document.querySelector("header").classList.toggle("on", k === "settings");
  if (k === "client-form") applyOfficeUI();
  if (k === "miniapps")
    document
      .querySelectorAll("#maCardsGrid button, #btnToggleAddMiniApp")
      .forEach((el) => {
        if (
          ["ערוך", "מחק"].includes(el.textContent) ||
          el.id === "btnToggleAddMiniApp"
        )
          el.disabled = remote?.role === "agent";
      });
  if (k === "settings")
    document
      .querySelectorAll("#page-settings :is(input,button)")
      .forEach((el) => (el.disabled = remote?.role === "agent"));
  if (["ics", "messages"].includes(k) && total(c) > 0) {
    $("icsBalance").value = money(balance(c));
    buildIcsPaymentMsg();
  }
  save();
  bar();
  $("extra").innerHTML = screenFor(k);
  const next = flows.slice(flows.indexOf(k) + 1).find(allowed);
  $("tail").innerHTML =
    (db.config[k]?.note ? box("הנחיות המשרד", e(db.config[k].note)) : "") +
    row(
      b("מעבר לכלי אחר", "transfer"),
      b("שכפול תיק", "copycase"),
      b("ייצוא תיק", "export"),
      nav("templates"),
      nav("assistant"),
      ...(flows.includes(k) && next
        ? [nav(next, "המשך · " + nameOf(next), "main")]
        : []),
    ) +
    "<small>Powered by BRICHKA AI · Travel Hub 2.0</small>";
  if (mode === "demo") {
    document
      .querySelectorAll("#btnOpenWa,#btnWaApp3,#btnWaIcsMsg")
      .forEach((a) => a.classList.add("hidden"));
  }
  document.title = "Brichka AI | TRAVEL HUB";
  translateUI(document.body);
  window.scrollTo(0, 0);
}
function startHub() {
  syncCustom();
  renderMiniApps();
  $("desk").append($("tail"));
  $("shade").onclick = () => document.body.classList.remove("open");
  c = db.cases.find((x) => x.id === db.active) || db.cases[0];
  hydrate();
  const oldToast = showToast;
  showToast = (msg) => {
    if ($("pop").open && $("notice")) $("notice").textContent = msg;
    else oldToast(msg);
  };
  document.addEventListener("input", (ev) => {
    const t = ev.target;
    if (
      !ready ||
      t.closest(
        "#pop,#top,header,#page-settings,#ma-panel-directory,#addMiniAppForm",
      )
    )
      return;
    if (t.closest("#extra") && !t.dataset.field && !t.dataset.list) return;
    if (t.dataset.field) c.data[t.dataset.field] = t.value;
    if (["expires", "terms"].includes(t.dataset.field)) recalcApp3();
    if (t.dataset.list)
      rows(t.dataset.list)[Number(t.dataset.idx)][t.dataset.key] = t.value;
    if (
      t.id === "q3Curr" &&
      rows("receipts").length &&
      t.value !== c.v.q3Curr
    ) {
      t.value = c.v.q3Curr;
      recalcApp3();
      showToast("יש תקבולים בתיק. החלפת מטבע חסומה כדי למנוע ערבוב מטבעות.");
    }
    c.updated = Date.now();
    save();
    liveTotals();
  });
  document.addEventListener(
    "click",
    (ev) => {
      if (mode === "demo" && ev.target.closest('a[href^="https://wa.me"]')) {
        ev.preventDefault();
        ev.stopPropagation();
        showToast("שליחה חסומה בתרגול");
      }
    },
    true,
  );
  document.addEventListener("click", (ev) => {
    let el = ev.target.closest("[data-act]");
    if (el) {
      action(el.dataset.act).catch((err) => showToast(err.message));
      return;
    }
    if (
      ev.target.closest(
        "#page-diagnostician,#page-miniapps,#page-settings,header",
      )
    )
      queueMicrotask(() => {
        if (ev.target.closest("#btnAnalyze,#btnSaveLead")) carry(true);
        save();
      });
  });
  $("panel-inmode-form").addEventListener("submit", () => {
    carry(true);
    save();
    bar();
  });
  document
    .querySelectorAll(".sample-btn")
    .forEach((el) => el.addEventListener("click", () => createCase(), true));
  addEventListener("popstate", () =>
    go(location.hash.slice(1) || "home", false),
  );
  addEventListener("resize", () =>
    document.body.classList.toggle("mini", !!prefs.mini && innerWidth > 960),
  );
  addEventListener("beforeunload", (ev) => {
    if (mode === "cloud" && dirtyCloud()) {
      ev.preventDefault();
      ev.returnValue = "";
    }
  });
  window.addEventListener("storage", (ev) => {
    if (mode === "local" && ev.key === "bth-desk" && ev.newValue) {
      let other = JSON.parse(ev.newValue);
      if (JSON.stringify(other) !== JSON.stringify(db)) {
        ready = false;
        modal(
          "התיק השתנה בחלון אחר",
          "כדי למנוע דריסה, השמירה בחלון זה נעצרה." +
            row(b("טעינה מחדש", "reload"), b("ייצוא עותק", "backup")),
        );
      }
    }
  });
  try {
    if (self === top && navigator.serviceWorker)
      navigator.serviceWorker.register("./sw.js").catch(() => {});
  } catch {}
  go(location.hash.slice(1) || "home", false);
}
