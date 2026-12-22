"use strict";
const botSite = "https://www.yb-designs.com",
  clerkFrame = () =>
    Boolean(document.querySelector("#brichka-entry")) &&
    location.href.startsWith("about:srcdoc");
const initialTool = () => {
  let k = clerkFrame()
    ? new URLSearchParams(parent.location.search).get("tool")
    : location.hash.slice(1);
  return k && k !== "cloud" && !(clerkFrame() && k === "assistant") && allowed(k) ? k : "home";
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
      "<h1>כניסה למשרד</h1><p>בודקים את הרשאת המשרד…</p>",
    );
    try {
      await openRemote();
    } catch (err) {
      $("authGate").innerHTML = wrap(
        '<h1>הכניסה למשרד לא הושלמה</h1><p class="warn">' +
          e(err.message) +
          "</p>" +
          row(
            b("ניסיון חוזר", "again", "main"),
            b("פתיחת תיקים שמורים ללא אינטרנט", "openOffline"),
            '<a class="btn" target="_top" href="/agent">לחיפוש נסיעות</a>',
          ),
      );
    }
    return;
  }
  const tool = initialTool();
  if (!navigator.onLine) {
    try {
      const savedCases = typeof offlineVaultCases === "function" ? await offlineVaultCases() : [];
      if (savedCases.length) {
        await openLocalOffline();
        return;
      }
    } catch {}
    $("authGate").innerHTML = wrap(
      `<h1>מצב ללא אינטרנט</h1><p>אין חיבור רשת כרגע. ניתן לפתוח תיקים, מסלולים, הזמנות, מפות ומסמכים שסונכרנו למכשיר.</p>${row(b("ניסיון טעינה מהמכשיר", "openOffline", "main"), `<a class="btn" href="./offline.html">פתיחת קורא אופליין</a>`, b("רענון", "again"))}`,
    );
    return;
  }
  if (
    self === top &&
    location.hostname === "yuliabk.github.io" &&
    navigator.onLine &&
    // The old address stays open on request, or while old cases wait to be taken as a file.
    !/[?&]stay=1/.test(location.search) &&
    !window.oldCasesWaiting &&
    !["#cloud", "#offline"].includes(location.hash) &&
    !get("bth-independent", false)
  ) {
    location.replace(
      botSite + "/agent/travel-office?tool=" + encodeURIComponent(tool),
    );
    return;
  }
  $("authGate").innerHTML =
    wrap(`<h1>כניסה למשרד הנסיעות</h1><p>תיקי לקוחות, חיפוש נסיעות, הצעות, מסמכים ומעקב עם חיבור אוטומטי ל־Travel Agent Bot.</p><a class="btn main" href="${botSite}/agent/travel-office?tool=${encodeURIComponent(tool)}" target="_blank" rel="noopener noreferrer">כניסה אוטומטית עם Travel Agent Bot ↗</a><small>הכניסה נפתחת בחלון מאובטח עם חשבון Clerk.</small>
 <div class="row">${b("פתיחת תיקים שמורים (ללא אינטרנט)", "openOffline")}<a class="btn" href="./offline.html" target="_blank" rel="noopener">קורא אופליין במכשיר</a></div><details ${location.hash === "#cloud" ? "open" : ""}><summary>כניסה עצמאית למשרד</summary><div class="stack"><p>לבעלי חשבון משרד עצמאי מאושר. בהרשמה ראשונה נדרש אימות דוא״ל.</p><label>דוא״ל<input id="mail" type="email" autocomplete="username" dir="ltr"></label><label>סיסמה<input id="pwd" type="password" autocomplete="current-password" dir="ltr"></label>${row(b("כניסה", "login", "main"), b("הרשמה", "signup"))}<div role="status" id="authMsg"></div></div></details><small>כניסה למורשים בלבד · תיקים ומסמכים נשמרים בדאטה-בייס ומסונכרנים לאופליין</small>`);
  $("pwd").onkeydown = (ev) => {
    if (ev.key === "Enter")
      $("authGate").querySelector("[data-act=login]").click();
  };
}
function sourceLine() {
  return row(
    '<span class="tag">' +
      (mode === "offline"
        ? "מצב ללא אינטרנט · קריאה מהמאגר המקומי"
        : db.config.gateway
          ? "שירות עצמאי · " +
            (partner?.url === db.config.gateway
              ? "מחובר ומאומת אוטומטית"
              : "טרם אומת")
          : clerkFrame()
            ? "החיפוש מחובר"
            : "דרך Travel Agent Bot · חיבור אוטומטי בדפדפן") +
      "</span>",
    nav("integrations", "הגדרת חיבורים"),
  );
}
function livePanel(k) {
  if (k === "docs") return picksPanel();
  if (k === "integrations")
    return (
      box(
        "מקור השירותים",
        sourceLine() +
          line(
            "חיבור אוטומטי בכניסה ל־Travel Agent Bot",
            b(
              get("bth-independent", false) ? "כבוי · הפעלה אוטומטית" : "פעיל · לכיבוי",
              "live:autoconnect",
            ),
          ) +
          `<div id="connectSettings" class="stack"><p>בחרו את שירותי מערכת הנסיעות או כתובת שירות עצמאית של המשרד. בחיבור מתוך Travel Agent Bot פעולות חיפוש, אבחון ועוזר רצות אוטומטית ללא חלונות קופצים.</p><label>כתובת HTTPS של שירות עצמאי<input type="url" dir="ltr" id="gateway" autocomplete="off" value="${e(db.config.gateway || "")}"></label><small>הזינו כתובת ללא מפתח או פרמטרים. אסימון קצר מועד נדרש רק אם השרת שלכם דורש זאת. הוא נשמר בזיכרון החלון בלבד.</small><label>אסימון זמני לשרת המשרד<input autocomplete="off" type="password" id="partnerToken"></label>${row(b("בדיקת שירות עצמאי", "live:verify"), ...(remote?.role === "agent" ? [] : [b("הפעלת השירות שנבדק", "live:custom"), b("שימוש ב־Travel Agent Bot", "live:managed")]))}<details><summary>ממשק לשירות עצמאי</summary><p dir="ltr" class="pre">POST JSON {kind, data, id} · Bearer token optional. Health check {kind:"health"} → {ok:true, services:["search","assistant","brief","mail","calendar"]}. Search accepts destination, origin, from, to, start, end, adults, ages, modules, currency and notes. Return {text,status,ref}. Mail and calendar require a provider confirmation status. Allow only this site origin.</p></details></div>`,
      ) +
      box(
        "שירותי המשרד",
        line(
          "Supabase · " + (remote?.office?.title || "מאגר אופליין מקומי"),
          b("רענון מהשרת", "reloadCloud"),
        ) +
          line(
            "עותקים ומסמכים ללא אינטרנט (IndexedDB)",
            nav("offline", "ניהול וסנכרון אופליין"),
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
      mcpPanel() +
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
            field(
              "liveAdults",
              "מבוגרים",
              Array.from({ length: 9 }, (_, i) => String(i + 1)),
              "2",
            ),
            '<div id="kidsBox">' + kidsFields() + "</div>",
            field(
              "liveCurrency",
              "מטבע",
              ["EUR", "USD", "ILS", "GBP"],
              "EUR",
            ),
            field("liveNotes", "העדפות מאושרות לשיתוף ללא פרטי קשר"),
          ) +
          "<p>וודאו את ההרכב לפני החיפוש. תוצאות החיפוש אינן הזמנה. התשובות נשמרות בתיק ולא מעדכנות אוטומטית את מחיר המכירה.</p>" +
          row(
            b("טיסות", "live:search:flights", "main"),
            b("מלונות", "live:search:hotels", "main"),
            b("בניית מסלול", "live:search:itinerary", "main"),
            b("טיסות ומלונות", "live:search:both"),
            b("אטרקציות", "live:search:attractions"),
            b("מסעדות", "live:search:restaurants"),
          ),
      ) + linkPanel(k) + box("תשובות שהתקבלו", serviceResults())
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
        field("costCurrency", "מטבע עלות הספק", ["USD", "EUR", "ILS", "GBP"]),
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
      nav("retention", "שימור לקוחות"),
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
      ages: Array.from({ length: kidsState(d).count }, (_, i) =>
        /^\d+$/.test(kidsState(d).ages[i] ?? "") ? Number(kidsState(d).ages[i]) : NaN,
      ),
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
    if (data.ages.some(Number.isNaN)) throw Error("בחרו גיל לכל ילד.");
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
    cards:
      job.kind === "search"
        ? resultCards(out.raw, job.data.adults + job.data.ages.length)
        : undefined,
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
  // Cards of the four latest searches are kept. Older ones stay as text, so the case stays small.
  target.data.liveResults = [entry, ...(target.data.liveResults || [])]
    .slice(0, 10)
    .map((r, i) => (i < 4 ? r : { ...r, cards: undefined }));
  if (job.kind === "assistant") target.data.response = entry.text;
  target.updated = Date.now();
  save();
  if (c === target) go(current);
  showToast("תשובה התקבלה · " + caption(target));
}
async function directBotPost(path, data, id) {
  const res = await fetch(path, {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      "x-travel-metering-id": id,
    },
    body: JSON.stringify(data),
    cache: "no-store",
  });
  const raw = await res.text();
  if (res.headers.get("content-type")?.includes("text/event-stream")) {
    const lines = raw
      .split(/\r?\n/)
      .filter((l) => l.startsWith("data:") && l.slice(5).trim().startsWith("{"));
    for (const line of lines.reverse()) {
      const evt = JSON.parse(line.slice(5));
      if (evt.status === "error")
        throw Error(String(evt.message || "החיפוש נכשל").slice(0, 500));
      if (
        evt.status === "completed" &&
        typeof evt.result === "string" &&
        evt.result.trim()
      )
        return {
          text: evt.result.slice(0, 60000),
          status: String(evt.proposalStatus || "completed").slice(0, 100),
          ref: String(evt.requestId || "").slice(0, 150),
          raw: {
            flights: evt.proposal?.flight_options,
            days: evt.proposal?.daily_itinerary,
            attractions: evt.proposal?.attraction_options,
            restaurants: evt.proposal?.restaurant_options,
          },
        };
    }
    throw Error("לא התקבלו תוצאות מהספקים");
  }
  let out = null;
  try {
    out = JSON.parse(raw);
  } catch {}
  if (!res.ok || !out)
    throw Error(
      String(out?.error || "הבקשה לא אושרה. יש לבדוק את החיבור וההרשאות.").slice(0, 500),
    );
  return out;
}
async function runDirectClerkJob(job) {
  const d = job.data;
  if (job.kind === "brief" || job.kind === "assistant") {
    showToast("מעבד את הבקשה…");
    const extracted = await directBotPost(
      "/api/agent/brief/extract",
      { message: d.message, sources: [] },
      job.id,
    );
    const h = extracted.handoff;
    if (!h?.brief) throw Error("לא התקבל בריף תקין.");
    if (job.kind === "assistant") {
      const chat = await directBotPost(
        "/api/agent/brief/chat",
        {
          message: String(d.question || "מה עדיין חסר בבריף?").slice(0, 2000),
          source_bundle: String(d.message || "").slice(0, 6000),
          clarifications: [],
          history: [],
          brief: h.brief,
          issues: (h.issues || []).map((v) => ({
            kind: v.kind,
            field: v.field,
            message: v.message,
            origin: v.origin,
          })),
        },
        job.id,
      );
      if (!chat.reply) throw Error("לא התקבלה תשובה מהעוזר.");
      return { text: chat.reply, status: "reply" };
    }
    const f = h.brief;
    return {
      status: h.status || "ready",
      text:
        [
          f.origin,
          f.destination,
          f.departure_date,
          f.return_date,
          ...(h.follow_up_questions || []),
        ]
          .filter(Boolean)
          .join("\n") || "הבריף התקבל",
      brief: {
        origin: String(f.origin || ""),
        destination: String(f.destination || ""),
        start: String(f.departure_date || ""),
        end: String(f.return_date || ""),
        from: String(f.origin_iata || ""),
        to: String(f.destination_iata || ""),
      },
    };
  }
  if (job.kind === "search") {
    const modules = d.modules || [];
    const wantsHotels = modules.includes("hotels");
    const other = modules.filter((m) => m !== "hotels");
    const tasks = [];
    if (
      wantsHotels &&
      /^.+,[^,]+$/.test(String(d.hotelCity || "")) &&
      d.adults >= 1 &&
      d.adults <= 4 &&
      d.ages.length <= 3
    ) {
      tasks.push(
        (async () => {
          const body = {
            requestedModules: ["hotels"],
            destination: String(d.hotelCity).trim(),
            dateFrom: d.start,
            dateTo: d.end,
            currency: d.currency || "EUR",
            adults: d.adults,
            childAges: d.ages,
            hotelRooms: [{ adults: d.adults, children: d.ages }],
            hotelGuestNationality: "IL",
          };
          const prepared = await directBotPost(
            "/api/innstant/hotels/prepare",
            body,
            job.id,
          );
          const s = prepared.stays?.[0];
          if (
            prepared.stays?.length !== 1 ||
            !s?.destination?.id ||
            s.checkIn !== body.dateFrom ||
            s.checkOut !== body.dateTo
          )
            throw Error("NEEDS_CITY");
          const label = [
            "Innstant",
            s.destination.name,
            s.destination.country,
            s.checkIn,
            s.checkOut,
          ].join(" · ");
          let resData = await directBotPost(
            "/api/innstant/hotels/search",
            {
              operation: "search",
              destinationId: s.destination.id,
              destinationName: s.destination.name,
              destinationCountry: s.destination.country,
              checkIn: s.checkIn,
              checkOut: s.checkOut,
              currency: s.currency,
              customerCountry: s.customerCountry,
              rooms: s.rooms,
              dedupeApprovedSearch: true,
              ...s.limits,
            },
            job.id,
          );
          const ref = String(resData.sessionId || "");
          if (!ref) throw Error("לא התקבל מזהה חיפוש מ־Innstant");
          for (let i = 0; i < 10 && resData.pending === true; i++) {
            await new Promise((r) => setTimeout(r, 2000));
            const pr = await fetch(
              "/api/innstant/hotels/search?sessionId=" + encodeURIComponent(ref),
              { cache: "no-store", credentials: "same-origin" },
            );
            if (!pr.ok) break;
            resData = await pr.json();
          }
          // The supplier answers in stages. Read the same search again; never start a second one.
          for (let i = 0; i < 4 && resData.canPoll === true; i++) {
            showToast("Innstant עוד מחפש. ממתינים לשאר המלונות…");
            await new Promise((r) => setTimeout(r, 15000 * (i + 1)));
            const next = await directBotPost(
              "/api/innstant/hotels/search",
              { operation: "poll", sessionId: ref, ...s.limits },
              job.id,
            ).catch(() => null);
            if (!next || next.sessionId !== ref) break;
            resData = next;
          }
          const offers = Array.isArray(resData.offers) ? resData.offers : [];
          const lines = offers
            .slice(0, 20)
            .map((o, i) =>
              [
                `${i + 1}. ${String(o.hotelName || "מלון " + (o.hotelId || ""))}`,
                String(o.room || ""),
                String(o.board || ""),
                typeof o.grossAmount === "number" && o.grossAmount > 0 && o.currency
                  ? `${o.grossAmount} ${o.currency}`
                  : "אין מחיר מאומת",
                String(o.cancellation || "").slice(0, 250),
              ]
                .filter(Boolean)
                .join(" · "),
            );
          return {
            ref,
            raw: {
              hotels: offers,
              hotelTotal: resData.eligibleOfferCount,
              stay: {
                name: s.destination.name,
                country: s.destination.country,
                start: s.checkIn,
                end: s.checkOut,
                party:
                  d.adults +
                  " מבוגרים" +
                  (d.ages.length ? " · ילדים בגיל " + d.ages.join(", ") : ""),
              },
            },
            status:
              lines.length && resData.completion === "complete"
                ? "completed"
                : "partial",
            text: [
              label,
              resData.completion === "complete"
                ? "הספק סיים את החיפוש"
                : "תוצאות חלקיות",
              lines.length
                ? `מוצגות ${lines.length} הצעות חדרים`
                : "לא התקבלו הצעות חדרים להצגה.",
              ...lines,
              "יש לאמת מחיר, זמינות ותנאי ביטול לפני הזמנה.",
            ].join("\n"),
          };
        })(),
      );
    } else if (wantsHotels) {
      tasks.push(Promise.reject(Error("NEEDS_CITY")));
    }
    if (other.length) {
      tasks.push(
        directBotPost(
          "/api/submit",
          {
            destination: d.destination,
            origin: d.origin,
            originAirport: d.from,
            destinationAirport: d.to,
            landingAirportManual: !!d.to,
            dateFrom: d.start,
            dateTo: d.end,
            adults: d.adults,
            children: d.ages.length,
            childAges: d.ages,
            currency: ["ILS", "EUR", "USD", "GBP"].includes(d.currency)
              ? d.currency
              : "EUR",
            requestedModules: other,
            specialRequests: String(d.notes || "").slice(0, 600),
            internalResearch: true,
            // Results are saved in the Trip of this case, not in a separate one.
            ...(job.trip && other.length === 1
              ? { continuationTripId: job.trip, continuationService: other[0] }
              : {}),
            consent: true,
          },
          job.id,
        ),
      );
    }
    const outcomes = await Promise.allSettled(tasks);
    // The hotel search needs an exact city. Results of the other searches are kept either way.
    if (outcomes.every((o) => o.reason?.message === "NEEDS_CITY"))
      throw Error("NEEDS_CITY");
    const results = outcomes.map((o, i) =>
      o.status === "fulfilled"
        ? o.value
        : {
            text:
              (wantsHotels && i === 0 ? "Innstant" : "מערכת הנסיעות") +
              " · " +
              (o.reason?.message === "NEEDS_CITY"
                ? "צריך לבחור עיר מדויקת. לחצו על חיפוש מלונות."
                : o.reason?.message || "החיפוש נכשל"),
            status: "error",
            ref: "",
          },
    );
    return {
      raw: Object.assign({}, ...results.map((r) => r.raw), {
        notes: results.filter((r) => r.status === "error").map((r) => r.text),
      }),
      text: results.map((r) => r.text).join("\n\n"),
      ref: results.map((r) => r.ref).filter(Boolean).join(" / "),
      status: results.some((r) => r.status === "error" || r.status === "partial")
        ? "partial"
        : results[0].status,
    };
  }
  throw Error("הפעולה אינה נתמכת.");
}
// The case gets its Trip before the search, and the link waits until the results are saved.
async function runLinkedJob(job, x) {
  if (job.kind !== "search") return runDirectClerkJob(job);
  save();
  job.trip = await ensureTrip(x).catch(() => null);
  linkHold.add(x.id);
  try {
    return await runDirectClerkJob(job);
  } finally {
    linkHold.delete(x.id);
    if (linkOf(x)) syncLink(x);
  }
}
function openJobPopup(job) {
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
function submitJob(kind, sub) {
  if (mode === "offline" || !navigator.onLine)
    throw Error("שירות זה דורש חיבור אינטרנט. המסמכים והמסלולים זמינים באופליין.");
  const data = jobData(kind, sub);
  if (pendingJob && !pendingJob.win?.closed)
    throw Error("סיימו או סגרו את חלון הבקשה הקודמת.");
  const job = {
    kind,
    id: uid(),
    target: c.id,
    office: remote.office.id,
    source: "TRAVEL HUB",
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
  if (clerkFrame() && ["brief", "assistant", "search"].includes(kind)) {
    showToast("מחפשים…");
    return runLinkedJob(job, c)
      .then((out) => {
        keepAnswer(job, out);
        return flushCloud();
      })
      .catch((err) => {
        if (err?.message === "NEEDS_CITY" && c.id === job.target)
          return openInBot("hotels");
        // No second window: opening one could run and charge the same search again.
        showToast(err?.message === "NEEDS_CITY" ? "צריך לבחור עיר מדויקת לחיפוש מלונות." : err.message);
      });
  }
  openJobPopup(job);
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
  if (k === "autoconnect") {
    const next = !get("bth-independent", false);
    write("bth-independent", next);
    showToast(
      next
        ? "חיבור אוטומטי בכניסה כובה — מוצג מסך כניסה ידני"
        : "חיבור אוטומטי ל־Travel Agent Bot הופעל",
    );
    return go(current);
  }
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
  if (k === "ads") {
    // Only trip facts go along: destination and dates. Never client details.
    const facts = new URLSearchParams({
      destination: c.v.fDestination || "",
      dates: [tripStart(c), tripEnd(c)].filter(Boolean).join(" - "),
    });
    return leaveOffice("/agent/travel-ads?" + facts);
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
