"use strict";
const botSite = "https://www.yb-designs.com",
  clerkFrame = () =>
    Boolean(document.querySelector("#brichka-entry")) &&
    location.href.startsWith("about:srcdoc");
const initialTool = () => {
  let k = clerkFrame()
    ? new URLSearchParams(parent.location.search).get("tool")
    : location.hash.slice(1);
  return k && k !== "cloud" && allowed(k) ? k : "home";
};
let syncLabel = "הנתונים נטענו מהמשרד",
  partner = null,
  pendingJob = null;
function liveStatus() {
  return syncLabel;
}
function setSync(t) {
  syncLabel = t;
  if ($("saved")) $("saved").textContent = t + " · " + caption(c);
}
async function officeRpc(op, data) {
  const res = await fetch("/api/agent/travel-hub", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", "X-Brichka-Hub": "1" },
    body: JSON.stringify({ op, data }),
    cache: "no-store",
  });
  const out = await res.json().catch(() => null);
  if (!res.ok || !out)
    throw Error(
      {
        not_enrolled: "הכתובת המאומתת אינה ברשימת מורשי המשרד.",
        case_limit: "תקרת האחסון לתיק היא 100 MB",
        bad_file: "אימות שלמות הקובץ נכשל",
        clerk_required: "נדרשת כניסה מחדש דרך Clerk.",
        verified_email_required: "אמתו את כתובת המייל הראשית בחשבון Clerk.",
        membership_conflict: "לא ניתן לשנות חברות זו.",
        version_conflict: "התיק השתנה בחלון אחר. ייצאו עותק לפני רענון.",
      }[out?.error] || "לא התקבל אישור מהמשרד. בדקו את החיבור וההרשאות.",
    );
  return out;
}
async function startGate() {
  ready = false;
  setPage("none");
  const wrap = (content) =>
    `<div class="auth-card"><div class="auth-logo"><img src="brand.png" alt="Brichka AI"><b dir="ltr">BRICHKA AI <span>TRAVEL HUB</span></b></div>${content}</div>`;
  if (clerkFrame()) {
    $("authGate").innerHTML = wrap(
      "<h1>כניסה דרך Clerk</h1><p>בודקים את הרשאת המשרד וטוענים את התיקים מהענן…</p>",
    );
    try {
      await openRemote();
    } catch (err) {
      $("authGate").innerHTML = wrap(
        '<h1>הכניסה למשרד לא הושלמה</h1><p class="warn">' +
          e(err.message) +
          "</p>" +
          b("ניסיון חוזר", "again"),
      );
    }
    return;
  }
  const tool = initialTool();
  if (
    self === top &&
    location.hostname === "yuliabk.github.io" &&
    navigator.onLine &&
    location.hash !== "#cloud" &&
    !get("bth-independent", false)
  ) {
    location.replace(
      botSite + "/agent/travel-office?tool=" + encodeURIComponent(tool),
    );
    return;
  }
  $("authGate").innerHTML =
    wrap(`<h1>כניסה למשרד הנסיעות</h1><p>תיקי לקוחות, חיפוש נסיעות, הצעות ומעקב במקום אחד.</p><a class="btn main" href="${botSite}/agent/travel-office?tool=${encodeURIComponent(tool)}" target="_blank" rel="noopener noreferrer">כניסה עם Clerk דרך הדפדפן ↗</a><small>הכניסה נפתחת בחלון מאובטח עם חשבון Travel Agent Bot.</small>
 <a class="btn" href="./offline.html" target="_blank" rel="noopener">עותקים שנשמרו בדפדפן זה</a><details ${location.hash === "#cloud" ? "open" : ""}><summary>כניסה עצמאית למשרד</summary><div class="stack"><p>לבעלי חשבון משרד עצמאי מאושר. בהרשמה ראשונה נדרש אימות דוא״ל.</p><label>דוא״ל<input id="mail" type="email" autocomplete="username" dir="ltr"></label><label>סיסמה<input id="pwd" type="password" autocomplete="current-password" dir="ltr"></label>${row(b("כניסה", "login", "main"), b("הרשמה", "signup"))}<div role="status" id="authMsg"></div></div></details><small>כניסה למורשים בלבד · תיקים נשמרים במשרד לאחר אישור השרת</small>`);
  $("pwd").onkeydown = (ev) => {
    if (ev.key === "Enter")
      $("authGate").querySelector("[data-act=login]").click();
  };
}
function sourceLine() {
  return row(
    '<span class="tag">' +
      (db.config.gateway
        ? "שירות עצמאי · " +
          (partner?.url === db.config.gateway
            ? "נבדק בחיבור הנוכחי"
            : "טרם אומת")
        : clerkFrame()
          ? "Travel Agent Bot · מחובר דרך Clerk"
          : "דרך Travel Agent Bot · כניסה בדפדפן") +
      "</span>",
    nav("integrations", "הגדרת חיבורים"),
  );
}
function serviceResults() {
  return (
    (c.data.liveResults || [])
      .slice(0, 10)
      .map(
        (r, i) =>
          `<details class="line"><summary>${e(r.label)} · ${e(r.when)} · ${e(r.source)}</summary><p class="sub">${e(r.status)} · ${e(r.ref)}</p><p class="pre">${e(r.text)}</p>${row(b("העתקה", "live:copy:" + i), ...(r.kind === "search" ? [b("העברה לסיכום המסלול", "live:route:" + i)] : r.kind === "brief" && r.brief ? [b("מילוי פרטי החיפוש", "live:fill:" + i)] : []))}</details>`,
      )
      .join("") || '<p class="sub">אין תשובות שמורות בתיק זה.</p>'
  );
}
function livePanel(k) {
  if (k === "docs") return "";
  if (k === "integrations")
    return (
      box(
        "מקור השירותים",
        sourceLine() +
          `<div id="connectSettings" class="stack"><p>בחרו את שירותי מערכת הנסיעות או כתובת שירות עצמאית של המשרד. הבחירה נשמרת למשרד. לא מתבצע מעבר אוטומטי בין המקורות.</p><label>כתובת HTTPS של שירות עצמאי<input type="url" dir="ltr" id="gateway" autocomplete="off" value="${e(db.config.gateway || "")}"></label><small>הזינו כתובת ללא מפתח או פרמטרים. אסימון קצר מועד נדרש רק אם השרת שלכם דורש זאת. הוא נשמר בזיכרון החלון בלבד.</small><label>אסימון זמני לשרת המשרד<input autocomplete="off" type="password" id="partnerToken"></label>${row(b("בדיקת שירות עצמאי", "live:verify"), ...(remote.role === "agent" ? [] : [b("הפעלת השירות שנבדק", "live:custom"), b("שימוש ב־Travel Agent Bot", "live:managed")]))}<details><summary>ממשק לשירות עצמאי</summary><p dir="ltr" class="pre">POST JSON {kind, data, id} · Bearer token optional. Health check {kind:"health"} → {ok:true, services:["search","assistant","brief","mail","calendar"]}. Search accepts destination, origin, from, to, start, end, adults, ages, modules, currency and notes. Return {text,status,ref}. Mail and calendar require a provider confirmation status. Allow only this site origin.</p></details></div>`,
      ) +
      box(
        "שירותי המשרד",
        line(
          "Supabase · " + remote.office.title,
          b("רענון מהשרת", "reloadCloud"),
        ) +
          line(
            "Google / Microsoft · דואר ויומן",
            ext(botSite + "/agent/connections#personal", "ניהול חיבור אישי"),
          ) +
          line("WhatsApp · פתיחת שיחה עם טקסט מוכן", "שליחה ידנית באפליקציה") +
          line(
            "Google Forms · קליטה לגיליון לפי הגדרות הטופס",
            nav("client-form"),
          ) +
          line("גבייה · רישום תקבולים בלבד", "אין סליקה"),
      ) +
      box("היסטוריית שירותים בתיק", serviceResults())
    );
  if (k === "search")
    return (
      box(
        "חיפוש על פי פרטי הנסיעה",
        sourceLine() +
          pair(
            field(
              "liveDest",
              "עיר יעד",
              "text",
              c.v.fDestination || c.v.a7Dest || "",
            ),
            field("liveOrigin", "עיר יציאה"),
            field("liveFrom", "קוד שדה יציאה לטיסה (IATA)"),
            field("liveTo", "קוד שדה נחיתה לטיסה (IATA)"),
            field("liveStart", "יציאה", "date", c.v.icsDepart),
            field("liveEnd", "חזרה", "date", c.v.icsReturn),
            field("liveAdults", "מבוגרים", "number"),
            field("liveKids", "גיל כל ילד, מופרד בפסיק"),
            field(
              "liveCurrency",
              "מטבע",
              ["USD", "EUR", "ILS"],
              { "₪": "ILS", "€": "EUR", $: "USD" }[c.v.q3Curr],
            ),
            field("liveNotes", "העדפות מאושרות לשיתוף ללא פרטי קשר"),
          ) +
          "<p>וודאו את ההרכב לפני החיפוש. תוצאות החיפוש אינן הזמנה. התשובות נשמרות בתיק ולא מעדכנות אוטומטית את מחיר המכירה.</p>" +
          row(
            b("טיסות", "live:search:flights", "main"),
            b("מלונות", "live:search:hotels", "main"),
            b("בניית מסלול", "live:search:itinerary", "main"),
            b("טיסות ומלונות", "live:search:both"),
          ),
      ) + box("תשובות שהתקבלו", serviceResults())
    );
  if (k === "app7" || k === "compare" || k === "assistant")
    return box(
      "מחקר ושירותי נסיעות",
      row(
        nav("search", "חיפוש טיסות, מלונות ומסלול", "main"),
        nav("integrations"),
      ) + serviceResults(),
    );
  if (k === "diagnostician")
    return box(
      "הכנת בריף עם AI",
      sourceLine() +
        field("intakeText", "פנייה ללא פרטי זיהוי לעיבוד", "memo") +
        row(b("ניתוח הפנייה", "live:brief", "main"), nav("search")) +
        serviceResults(),
    );
  if (k === "messages" || k === "mailDocs")
    return box(
      "מייל מחשבון הסוכן",
      sourceLine() +
        pair(
          field("recipient", "כתובת נמען", "email"),
          field("subject", "נושא המייל"),
        ) +
        b("בדיקת מייל לפני שליחה", "live:mail", "main") +
        serviceResults(),
    );
  if (k === "ics")
    return box(
      "יצירת אירוע אישי ביומן",
      sourceLine() +
        pair(
          field("eventTitle", "כותרת האירוע"),
          field("eventDay", "יום האירוע", "date", c.v.icsPayDue),
        ) +
        b("בדיקה לפני הוספה ליומן", "live:calendar", "main") +
        serviceResults(),
    );
  if (k === "profit")
    return box(
      "שערי ייחוס · Frankfurter",
      row(
        field("costCurrency", "מטבע עלות הספק", ["USD", "EUR", "ILS"]),
        b("משיכת שער עדכני", "live:fx"),
      ) +
        `<p class="sub">${e(c.data.rateInfo || "בדקו את שער העסקה של הספק לפני הפקת הצעה.")}</p>`,
    );
  if (k === "cases" && !clerkFrame())
    return box(
      "תיקים מהגרסה הקודמת",
      "ייבוא מתבצע רק לאחר אישור. אם התיקים נשמרו באתר אחר, פתחו את הכתובת המקורית." +
        row(b("איתור תיקים בדפדפן", "live:migrate")),
    );
  if (k === "home")
    return row(
      nav("docs", "מסמכים והזמנות"),
      nav("offline"),
      nav("integrations"),
      nav("search"),
      nav("messages", "מייל ו־WhatsApp"),
      nav("ics", "יומן"),
    );
  return "";
}
const jobNames = {
  search: "חיפוש נסיעות",
  brief: "אבחון פנייה",
  assistant: "עוזר בריף",
  mail: "שליחת מייל",
  calendar: "אירוע יומן",
};
function jobData(kind, sub) {
  const d = c.data,
    read = (k) => $("d_" + k)?.value.trim() || "";
  if (kind === "search") {
    const modules = sub === "both" ? ["flights", "hotels"] : [sub];
    const data = {
      modules,
      destination: read("liveDest"),
      hotelCity: hotelSuggestion(read("liveDest")),
      origin: read("liveOrigin"),
      from: read("liveFrom").toUpperCase(),
      to: read("liveTo").toUpperCase(),
      start: read("liveStart"),
      end: read("liveEnd"),
      adults: Number(read("liveAdults")),
      ages: read("liveKids")
        ? read("liveKids")
            .split(",")
            .map((x) => (x.trim() ? Number(x) : NaN))
        : [],
      currency: read("liveCurrency"),
      notes: read("liveNotes"),
    };
    if (
      !data.destination ||
      !data.start ||
      data.start < today() ||
      data.end <= data.start
    )
      throw Error("בדקו את היעד ותאריכי הנסיעה.");
    if (
      !Number.isInteger(data.adults) ||
      data.adults < 1 ||
      data.adults > 9 ||
      data.ages.some((n) => !Number.isInteger(n) || n < 0 || n > 17)
    )
      throw Error("בדקו את מספר המבוגרים וגילאי הילדים.");
    if (
      modules.includes("flights") &&
      (!data.origin ||
        ![data.from, data.to].every((s) => /^[A-Z]{3}$/.test(s)) ||
        data.from === data.to)
    )
      throw Error("הזינו עיר יציאה ושני קודי שדה שונים בני שלוש אותיות.");
    return data;
  }
  if (kind === "mail") {
    const body = current === "docs" ? documentText() : d.messagesText;
    if (
      !$("d_recipient").checkValidity() ||
      !read("recipient") ||
      !read("subject") ||
      !body
    )
      throw Error("נדרשים נמען, נושא ותוכן.");
    return { to: read("recipient"), title: read("subject"), body };
  }
  if (kind === "calendar") {
    if (!read("eventTitle") || !read("eventDay"))
      throw Error("נדרשים כותרת ותאריך");
    return { date: read("eventDay"), title: read("eventTitle") };
  }
  const message =
    kind === "brief"
      ? read("intakeText")
      : read("prompt") ||
        [read("request"), c.v.fDestination, c.v.fDates, c.v.fComposition]
          .filter(Boolean)
          .join("\n");
  if (message.length < 10) throw Error("הוסיפו לפחות עשרה תווים לבקשה");
  return { message, question: kind === "assistant" ? read("request") : "" };
}
function keepAnswer(job, out) {
  if (!out || typeof out.text !== "string" || !out.text.trim())
    throw Error("לא התקבלה תשובה תקינה.");
  const target = db.cases.find((x) => x.id === job.target);
  if (!target || remote.office.id !== job.office)
    throw Error("התיק המקורי אינו זמין.");
  const entry = {
    label: jobNames[job.kind],
    kind: job.kind,
    when: new Date().toLocaleString("he-IL"),
    source: job.source,
    text: out.text.slice(0, 60000),
    ref: String(out.ref || "").slice(0, 150),
    status: String(out.status || "").slice(0, 100),
    brief: job.kind === "brief" ? out.brief : undefined,
  };
  if (job.kind === "brief" && out.brief) {
    for (const [src, dst] of Object.entries({
      origin: "liveOrigin",
      destination: "liveDest",
      start: "liveStart",
      end: "liveEnd",
      from: "liveFrom",
      to: "liveTo",
    })) {
      const value = out.brief[src];
      if (typeof value === "string" && value && !target.data[dst])
        target.data[dst] = value;
    }
  }
  if (
    job.kind === "search" &&
    job.data.modules?.length === 1 &&
    job.data.modules[0] === "itinerary" &&
    !target.data.route &&
    out.status !== "error" &&
    out.status !== "partial"
  )
    target.data.route = entry.text;
  target.data.liveResults = [entry, ...(target.data.liveResults || [])].slice(
    0,
    10,
  );
  if (job.kind === "assistant") target.data.response = entry.text;
  target.updated = Date.now();
  save();
  if (c === target) go(current);
  showToast("תשובה התקבלה · " + caption(target));
}
function submitJob(kind, sub) {
  const data = jobData(kind, sub);
  if (pendingJob && !pendingJob.win?.closed)
    throw Error("סיימו או סגרו את חלון הבקשה הקודמת.");
  const job = {
    kind,
    id: uid(),
    target: c.id,
    office: remote.office.id,
    source: "Travel Agent Bot",
    data,
  };
  if (db.config.gateway) {
    if (partner?.url !== db.config.gateway || !partner.services.includes(kind))
      throw Error("השירות העצמאי לא אומת לפעולה זו. פתחו את מסך החיבורים.");
    if (
      !confirm(
        partner.url +
          "\n" +
          jobNames[kind] +
          "\n" +
          JSON.stringify(data, null, 2) +
          "\nלבצע כעת?",
      )
    )
      return;
    job.source = new URL(partner.url).hostname;
    return gatewayCall(partner, job).then((out) => keepAnswer(job, out));
  }
  const win = window.open(
    botSite + "/agent/travel-hub" + (clerkFrame() ? "?source=office" : ""),
    "_blank",
    "popup,width=940,height=840",
  );
  if (!win)
    throw Error(
      "הדפדפן חסם את החלון. פתחו את הפורטל בחלון עצמאי ואפשרו חלונות קופצים.",
    );
  pendingJob = { ...job, win };
  showToast("עברו לחלון מערכת הנסיעות לבדיקת הבקשה ולאישור.");
}
addEventListener("message", (ev) => {
  const job = pendingJob;
  if (!job || ev.origin !== botSite || ev.source !== job.win) return;
  if (ev.data?.type === "brichka-ready-v1") {
    job.win.postMessage(
      {
        type: "brichka-request-v1",
        id: job.id,
        kind: job.kind,
        data: job.data,
      },
      botSite,
    );
    return;
  }
  if (ev.data?.type !== "brichka-result-v1" || ev.data.id !== job.id) return;
  pendingJob = null;
  try {
    keepAnswer(job, ev.data.result);
    flushCloud()
      .then(() =>
        job.win.postMessage({ type: "brichka-saved-v1", id: job.id }, botSite),
      )
      .catch((err) => showToast(err.message));
  } catch (err) {
    showToast(err.message);
  }
});
async function gatewayCall(p, job) {
  const r = await fetch(p.url, {
    method: "POST",
    redirect: "error",
    credentials: "omit",
    referrerPolicy: "no-referrer",
    headers: {
      "Content-Type": "application/json",
      ...(p.token ? { Authorization: "Bearer " + p.token } : {}),
    },
    body: JSON.stringify({ id: job.id, kind: job.kind, data: job.data }),
    signal: AbortSignal.timeout(225000),
  });
  if (!r.ok) throw Error("שירות המשרד החזיר שגיאה " + r.status);
  return r.json();
}
async function liveAction(k, i) {
  if (jobNames[k]) return submitJob(k, i);
  if (k === "verify") {
    partner = null;
    const url = new URL($("gateway").value);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    )
      throw Error("נדרשת כתובת HTTPS ללא מפתחות, משתמש או פרמטרים.");
    if (remote.role === "agent" && url.href !== db.config.gateway)
      throw Error("כתובת שירות השונה מהגדרות המשרד.");
    const p = { url: url.href, token: $("partnerToken").value };
    $("partnerToken").value = "";
    const r = await gatewayCall(p, { id: uid(), kind: "health", data: {} });
    if (
      !r.ok ||
      !Array.isArray(r.services) ||
      !r.services.some((s) => jobNames[s])
    )
      throw Error("השרת אינו תואם או שאינו מציע שירותים פעילים.");
    partner = { ...p, services: r.services };
    $("gateway").value = p.url;
    return showToast("זמינים לפי השרת · " + r.services.join(", "));
  }
  if (["custom", "managed"].includes(k)) {
    if (remote.role === "agent") throw Error("נדרשת הרשאת ניהול");
    if (k === "custom" && (!partner || partner.url !== $("gateway").value))
      throw Error("בדקו את השירות תחילה.");
    db.config.gateway = k === "custom" ? partner.url : "";
    save();
    await flushCloud();
    return go(current);
  }
  if (k === "fx") {
    const from = $("d_costCurrency").value,
      to = { "₪": "ILS", "€": "EUR", $: "USD" }[c.v.q3Curr],
      target = c;
    if (from === to) {
      setText("rate", "1");
      return liveTotals();
    }
    const res = await fetch(
      "https://api.frankfurter.dev/v2/rates?base=" + from + "&quotes=" + to,
      { credentials: "omit", signal: AbortSignal.timeout(12000) },
    );
    if (!res.ok) throw Error("שירות השערים אינו זמין.");
    const rate = (await res.json()).find(
      (r) => r.base === from && r.quote === to && Number(r.rate) > 0,
    );
    if (
      c !== target ||
      current !== "profit" ||
      !rate ||
      $("d_costCurrency").value !== from
    )
      throw Error("לא התקבל שער מתאים.");
    setText(
      "rateInfo",
      from + " / " + to + " · " + rate.date + " · Frankfurter",
    );
    setText("rate", String(rate.rate));
    return go("profit");
  }
  if (k === "migrate") {
    const prev =
      get("bth-desk", null)?.cases?.filter(
        (x) => x.v && (x.v.clientName || x.v.bfName || x.v.fDestination),
      ) || [];
    if (!prev.length) return showToast("אין תיקים מזוהים באחסון של כתובת זו.");
    if (
      !confirm(
        "לייבא " +
          prev.length +
          " תיקים למשרד " +
          remote.office.title +
          "? חברי המשרד יקבלו גישה.",
      )
    )
      return;
    for (const x of prev)
      if (
        !db.cases.some((old) => old.id === x.id) &&
        /^[a-f0-9-]{36}$/.test(x.id)
      )
        db.cases.push(x);
    save();
    await flushCloud();
    return go("cases");
  }
  const result = c.data.liveResults?.[i];
  if (!result) return;
  if (k === "copy") return copyText(result.text, "הועתק");
  if (k === "route") {
    if (c.data.route && !confirm("להחליף את סיכום המסלול הקיים?")) return;
    setText("route", result.text);
    go("app7");
  }
  if (k === "fill") {
    for (const [key, val] of Object.entries(result.brief || {})) {
      let t = {
        origin: "liveOrigin",
        destination: "liveDest",
        start: "liveStart",
        end: "liveEnd",
        from: "liveFrom",
        to: "liveTo",
      }[key];
      if (t && typeof val === "string" && val) c.data[t] = val;
    }
    go("search");
  }
}
