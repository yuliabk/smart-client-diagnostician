"use strict";
const stages = [
  "פנייה חדשה",
  "בבירור",
  "הצעה נשלחה",
  "אושר",
  "הוזמן",
  "הושלם",
  "לא נסגר",
];
const fields = {
  reservations: [
    "הזמנות בתיק",
    "סוג|לבחירה|טיסה|מלון|רכב|העברה|אטרקציה|רכבת|ביטוח|אחר",
    "ספק",
    "אסמכתה",
    "התחלה@",
    "סיום@",
    "מצב|לבדיקה|המתנה|אושר מול הספק|בוטל|הושלם",
    "פרטים", "מיקום למפה", "הגעה|זיהוי אוטומטי|רכב|טיסה|רכבת|מעבורת",
  ],
  vendors: ["ספקים", "ספק", "יעד", "איש קשר", "טלפון", "הסכם", "בתוקף עד@"],
  offers: [
    "הצעות באותו מטבע",
    "ספק",
    "מחיר#",
    "כולל",
    "תנאי ביטול",
    "בתוקף עד@",
  ],
  guests: ["רשימת נוסעים", "שם", "חדר", "סוג חדר", "שולם#", "הערות"],
  tasks: ["משימות", "משימה", "מועד@", "אחראי", "מצב|פתוח|הושלם"],
  receipts: ["תשלומים שהתקבלו", "סכום#", "תאריך@", "אסמכתה", "אמצעי תשלום"],
  issues: [
    "פניות שירות",
    "נושא",
    "פירוט",
    "טיפול עד@",
    "מצב|פתוח|הושלם",
    "פתרון",
  ],
  days: ["תכנון יומי", "תאריך@", "אזור", "פעילות", "לינה", "הערות ללקוח", "מיקום למפה", "הגעה|זיהוי אוטומטי|רכב|טיסה|רכבת|מעבורת"],
  patterns: ["ספריית תבניות", "שם", "טקסט"],
  posts: ["לוח תוכן", "מועד@", "ערוץ", "כותרת", "טקסט", "מצב|טיוטה|מוכן|פורסם"],
};
const field = (k, title, type = "text", v = "") => {
  const value = c.data[k] ?? v;
  let tag = ' data-field="' + k + '" id="d_' + k + '"';
  if (Array.isArray(type)) {
    const opts = value && !type.includes(String(value)) ? [String(value), ...type] : type;
    return `<label>${e(title)}<select${tag}>${opts.map((s) => `<option value="${e(s)}" ${String(value) === s ? "selected" : ""}>${e(s || "בחירה…")}</option>`).join("")}</select></label>`;
  }
  return `<label>${e(title)}${type === "memo" ? `<textarea rows="5"${tag}>${e(value)}</textarea>` : `<input${tag} type="${type}" value="${e(value)}" ${type === "number" ? 'step="any" min="0"' : ""}>`}</label>`;
};
function tableFor(k) {
  const [title, ...head] = fields[k];
  return box(
    title,
    `<div class="sheet"><table><thead><tr>${head.map((v) => "<th>" + v.split("|")[0].replace(/[#@]/g, "") + "</th>").join("")}<th></th></tr></thead><tbody>${rows(
      k,
    )
      .map(
        (r, i) =>
          "<tr>" +
          head
            .map((h, j) => {
              const data = `data-list="${k}" data-idx="${i}" data-key="${j}" aria-label="${e(h.split("|")[0])} ${i + 1}"`;
              return (
                "<td>" +
                (h.includes("|")
                  ? `<select ${data}>${h
                      .split("|")
                      .slice(1)
                      .map(
                        (o) =>
                          `<option value="${o}" ${o === r[j] ? "selected" : ""}>${o}</option>`,
                      )
                      .join("")}</select>`
                  : h === "טקסט"
                    ? `<textarea rows="3" style="min-width:235px" ${data}>${e(r[j])}</textarea>`
                    : `<input ${data} type="${h.endsWith("@") ? "date" : h.endsWith("#") ? "number" : "text"}" value="${e(r[j])}" step="any" min="0">`) +
                "</td>"
              );
            })
            .join("") +
          "<td>" +
          row(
            ...(k === "patterns" ? [b("העתק", "pattern:" + i)] : []),
            b("×", "del:" + k + ":" + i),
          ) +
          "</td></tr>",
      )
      .join("")}</tbody></table></div>` +
      row(b("＋ הוספה", "add:" + k, "main"), b("ייצוא CSV", "csv:" + k)) +
      '<div id="sum_' +
      k +
      '"></div>',
  );
}
function alerts() {
  return db.cases
    .flatMap((x) =>
      [
        ...docAlerts(x),
        ...rows("tasks", x)
          .filter((r) => r[3] !== "הושלם")
          .map((r) => [r[1], r[0]]),
        ...rows("issues", x)
          .filter((r) => r[3] !== "הושלם")
          .map((r) => [r[2], r[0]]),
        [x.data.follow, "חזרה ללקוח"],
        [x.data.expires, "תוקף הצעה"],
        [balance(x) > 0 && x.v.icsPayDue, "גביית יתרה"],
        [x.v.icsSupplierDue, "דדליין ספק"],
        [x.data.revisit, "שימור לקוח"],
      ]
        .filter((a) => a[0])
        .map(([date, what]) => ({ x, date, what })),
    )
    .sort((a, b) => a.date.localeCompare(b.date));
}
const upcoming = () =>
  alerts()
    .map((a) =>
      line(
        a.what + " · " + caption(a.x),
        `<span class="${a.date <= today() ? "warn" : "tag"}">${e(a.date)}</span>` +
          b("לתיק", "case:" + a.x.id),
      ),
    )
    .join("") ||
  '<p class="sub">אין תזכורות פתוחות. ניתן להוסיף מועד למשימה ביומן.</p>';
const casesList = (all = true) =>
  [...db.cases]
    .sort((a, b) => b.updated - a.updated)
    .slice(0, all ? undefined : 4)
    .map((x) =>
      line(
        caption(x),
        `<small>${e(status(x))} · ${e(money(total(x), x))}</small>` +
          b("פתיחה", "case:" + x.id),
      ),
    )
    .join("");
function metrics() {
  return (
    '<div class="stats">' +
    [
      [
        "cases",
        "תיקי נסיעות",
        db.cases.filter((x) => caption(x) !== "תיק חדש" || total(x)).length,
        "#18b6a2",
      ],
      [
        "leads",
        "הצעות שנשלחו",
        db.cases.filter((x) => status(x) === stages[2]).length,
        "#6589ed",
      ],
      [
        "payments",
        "תיקים עם יתרה",
        db.cases.filter((x) => balance(x) > 0).length,
        "#e09a40",
      ],
      [
        "ics",
        "תזכורות להיום ובאיחור",
        alerts().filter((a) => a.date <= today()).length,
        "#d97583",
      ],
    ]
      .map(
        ([key, title, n, color]) =>
          `<button data-act="go:${key}" style="--marker:${color}"><strong>${n}</strong>${title}</button>`,
      )
      .join("") +
    "</div>"
  );
}
function review() {
  let v = c.v,
    d = c.data,
    checks = [
      [v.q3Client, "שם לקוח"],
      [v.q3Trip, "יעד ותאריכים"],
      [v.fComposition, "הרכב נוסעים"],
      [+v.q3Pax > 0, "מספר נוסעים חיובי"],
      [total(c) > 0, "מחיר כולל חיובי"],
      [d.expires && d.expires >= today(), "תוקף הצעה עתידי או היום"],
      [d.terms, "תנאי ביטול"],
      [
        !v.icsDepart || !v.icsReturn || v.icsReturn >= v.icsDepart,
        "סדר תאריכי נסיעה",
      ],
      [balance(c) >= 0, "גבייה עד גובה ההצעה"],
      [
        !rows("guests").length || rows("guests").length === +v.q3Pax,
        "התאמת רשימת הנוסעים",
      ],
      [!v.clientName || v.q3Client === v.clientName, "התאמת שם הלקוח לתיק"],
    ];
  return checks
    .map(([ok, title]) =>
      line(
        title,
        '<span class="' +
          (ok ? "tag" : "warn") +
          '">' +
          (ok ? "תקין" : "לבדיקה") +
          "</span>",
      ),
    )
    .join("");
}
function documentText() {
  return [
    state.office.name,
    c.v.q3Client,
    c.v.q3Trip,
    c.data.route,
    ...rows("days").map(
      (r, i) =>
        "יום " + (i + 1) + " · " + Object.values(r).filter(Boolean).join(" • "),
    ),
    c.data.vouchers,
    c.data.contacts,
    total(c) > 0 ? "מחיר כולל " + money(total(c)) : null,
    c.data.expires ? "תוקף ההצעה " + c.data.expires : null,
    c.data.terms,
    state.office.disclosureUrl,
    state.agentName,
    "Powered by BRICHKA AI",
  ]
    .filter(Boolean)
    .join("\n\n");
}
function scene(k) {
  const v = c.v,
    d = c.data,
    amt = total(c);
  if (k.startsWith("ext_")) {
    const m = state.miniApps.find((x) => customKey(x) === k);
    return box(
      m.name,
      e(m.desc) +
        row(ext(m.url, "פתיחה בחלון עצמאי"), b("העתקת בריף", "briefcopy")) +
        (m.openMode === "embed"
          ? '<iframe style="width:100%;height:70vh" sandbox="allow-scripts allow-forms allow-popups" src="' +
            e(m.url) +
            '"></iframe>'
          : ""),
    );
  }
  switch (k) {
    case "home":
      return (
        `<section class="hero"><svg viewBox="0 0 280 170" fill="none" stroke="#b6ffec" stroke-width="1.4" aria-hidden="true"><g opacity=".22"><circle cx="99" cy="106" r="98"/><ellipse cx="99" cy="106" rx="53" ry="98"/><path d="M1 103H196M21 46Q94 90 179 46M19 160Q102 128 180 160"/></g><path stroke-dasharray="5 6" d="M9 136C76 131 146 18 99 58S160 116 220 46"/><path fill="#adeedd" d="M199 40L246 20L227 63L219 46Z"/></svg><div><small style="color:#b9f4e5">BRICHKA AI &nbsp; / &nbsp; TRAVEL HUB</small><h2>שלום, ${e(state.agentName || "ברוכים הבאים")}</h2><p>${e(today())} &nbsp; · &nbsp; ${e(state.office.name)} &nbsp; · &nbsp; חיבור למשרד · ${e(remote.email)}</p>${row(b("＋ פנייה חדשה", "new"), nav(prefs.resume || "cases", "המשך עבודה", "plain"), nav("search", "חיפוש נסיעות", "plain"))}</div></section>` +
        metrics() +
        box(
          "המועדפים שלי",
          '<div class="cards">' +
            prefs.fav
              .filter(allowed)
              .map(
                (k) =>
                  `<button class="quick" data-act="go:${k}"><i>${icon(k)}</i>${e(nameOf(k))}</button>`,
              )
              .join("") +
            "</div>",
        ) +
        pair(
          box("תיקים אחרונים", casesList(false) + nav("cases")),
          box("דורש טיפול", upcoming() + nav("ics")),
        )
      );
    case "cases":
      return (
        box(
          "כל התיקים",
          row(
            b("＋ תיק חדש", "new", "main"),
            b("ייבוא תיק", "restore"),
            b("גיבוי", "backup"),
          ) + casesList(),
        ) +
        box(
          "אבחונים במפגש הנוכחי",
          state.history
            .map((h, i) =>
              line(h.clientName || "פנייה", b("פתיחה כתיק", "legacy:" + i)),
            )
            .join("") || "אין אבחונים קודמים",
        )
      );
    case "leads":
      return (
        box(
          caption(c),
          pair(
            field("stage", "סטטוס", stages),
            field("follow", "חזרה ללקוח", "date"),
            field("chance", "סיכוי סגירה משוער באחוזים", ["", "10", "25", "50", "75", "90", "100"]),
            field("leadNote", "הערת מעקב"),
            field("customerEmail", "דוא״ל לקוח", "email"),
          ),
        ) +
        box(
          "מעקב פניות",
          stages
            .map((s) =>
              line(
                s + " · " + db.cases.filter((x) => status(x) === s).length,
                db.cases
                  .filter((x) => status(x) === s)
                  .map((x) => b(caption(x), "case:" + x.id))
                  .join(""),
              ),
            )
            .join(""),
        )
      );
    case "app7":
      return (
        box(
          "מסלול ללקוח",
          row(nav("docs"), nav("offline")) +
            field("route", "סיכום המחקר והמסלול", "memo") +
            row(nav("assistant", "הכנת מחקר"), nav("search", "חיפוש נסיעות")),
        ) + tableFor("days")
      );
    case "compare":
      return (
        box(
          "השוואה ב" + (v.q3Curr || "₪"),
          "הזינו עלויות כוללות לאותו הרכב, באותו מטבע ולתאריכים זהים. המחיר הנמוך מסומן לצד תוקף ההצעה." +
            nav("suppliers"),
        ) + tableFor("offers")
      );
    case "app3":
      return box(
        "תנאי ההצעה",
        pair(
          field("expires", "תוקף עד", "date"),
          field("terms", "תנאי ביטול"),
        ) +
          row(
            b("שמירת גרסה", "version", "main"),
            nav("check"),
            nav("profit"),
            b("תצוגת לקוח", "preview"),
          ) +
          c.versions
            .map((q, i) =>
              line(
                q.time + " · " + q.price,
                b("הצגה", "view:" + i) + b("שחזור", "revert:" + i),
              ),
            )
            .join(""),
      );
    case "profit":
      return box(
        "חישוב רווח לעסקה",
        pair(
          field("cost", "עלות ספק במטבע המקור", "number"),
          field("rate", "שער המרה למטבע ההצעה", "number", 1),
          field("other", "הוצאות נוספות במטבע ההצעה", "number"),
          field("commission", "עמלה נוספת שמתקבלת מהספק", "number"),
        ) +
          '<div id="profitSum"></div><small>מחיר המכירה כולל את דמי התכנון. החישוב לפני מס.</small>' +
          nav("app3"),
      );
    case "check":
      return box(
        "בדיקת פרטים לפני מסירה",
        review() +
          row(
            nav("app3"),
            nav("leads", "עדכון סטטוס"),
            b("תצוגת לקוח", "preview"),
          ) +
          "<small>יש לאמת מחיר, זמינות ותנאים מול הספק.</small>",
      );
    case "docs":
      return (
        vaultPanel() +
        livePanel("mailDocs") +
        box(
          "מסמכי נסיעה ממותגים",
          pair(
            field("vouchers", "אסמכתאות ושוברים", "memo"),
            field("contacts", "אנשי קשר לנסיעה", "memo"),
          ) +
            row(
              b("תצוגת לקוח", "preview", "main"),
              b("הדפסה / PDF", "print"),
              nav("check"),
            ),
        )
      );
    case "offline":
      return offlinePanel();
    case "groups":
      return (
        tableFor("guests") +
        '<p class="sub">הסכומים ברשימה לצורך חלוקה לחדרים בלבד. התקבולים נרשמים בגבייה.</p>'
      );
    case "ics":
      return tableFor("tasks") + box("מרכז התראות לכל התיקים", upcoming());
    case "payments":
      return (
        box(
          "מצב גבייה",
          `<div id="paymentsSum"></div>` +
            row(nav("app3"), nav("ics", "תזכורת תשלום"), nav("messages")),
        ) +
        tableFor("receipts") +
        box(
          "יתרות פתוחות",
          db.cases
            .filter((x) => balance(x) > 0)
            .map((x) =>
              line(
                caption(x) + " · " + money(balance(x), x),
                b("פתיחה", "case:" + x.id),
              ),
            )
            .join("") || "אין יתרות",
        )
      );
    case "suppliers":
      return tableFor("vendors") + nav("compare");
    case "service":
      return tableFor("issues") + nav("messages");
    case "retention":
      return box(
        "שמירה על קשר ושימור לקוחות",
        pair(
          field("occasion", "אירוע או סיבת הפנייה", [
            "",
            "משוב לאחר חזרה מנסיעה",
            "יום הולדת",
            "יום נישואין",
            "לקראת חגים (ראש השנה / פסח)",
            "לקראת חופשת קיץ",
            "חופשת חורף / סקי",
            "תזכורת חידוש דרכון",
            "הטבה ללקוח חוזר",
            "המלצה לחברים ומשפחה",
          ]),
          field("revisit", "מועד הפנייה הבא", "date"),
          field("retentionChannel", "ערוץ פנייה מועדף", [
            "WhatsApp",
            "טלפון",
            "דוא״ל",
            "SMS",
          ]),
          field("retentionStatus", "סטטוס שימור", [
            "ממתין לפנייה",
            "נוצר קשר",
            "מתעניין בנסיעה הבאה",
            "נסגרה הזמנה חוזרת",
            "לא רלוונטי כעת",
          ]),
        ) +
          field("feedback", "משוב לאחר נסיעה", "memo") +
          row(nav("messages", "הכנת הודעת שימור ב־WhatsApp", "main"), nav("docs", "מסמכים והזמנות"), nav("ics", "יומן ותזכורות")),
      );
    case "messages":
    case "deal":
    case "content":
      return (
        box(
          nameOf(k),
          (k === "messages"
            ? field("kind", "שלב", [
                "בירור צרכים",
                "הצעת מחיר",
                "תשלום",
                "טיפול בפנייה",
                "שימור ומשוב",
              ])
            : pair(
                field("topic", "יעד או נושא", "text", v.fDestination),
                field("channel", "ערוץ", [
                  "WhatsApp",
                  "Instagram",
                  "Facebook",
                  "אתר",
                ]),
              ) +
              field("details", "פרטי הדיל או התוכן המאושרים לפרסום", "memo")) +
            row(
              b("צור טיוטה", "draft", "main"),
              nav("templates"),
              nav("assistant"),
            ) +
            field(k + "Text", "טקסט לעריכה", "memo") +
            row(
              b("העתקה", "copytext"),
              b("שמירה כתבנית", "patternsave"),
              ...(k === "messages"
                ? [b("פתיחה ב־WhatsApp", "wa")]
                : [
                    b("הוספה ללוח תוכן", "postsave"),
                    clerkFrame()
                      ? b("פרסום ממומן", "live:ads")
                      : ext(botSite + "/agent/travel-ads", "פרסום ממומן"),
                  ]),
            ),
        ) + (k === "content" ? tableFor("posts") : "")
      );
    case "templates":
      return (
        tableFor("patterns") +
        row(
          b("שמירת ההצעה כתבנית", "quotePattern"),
          nav("messages"),
          nav("content"),
        )
      );
    case "assistant":
      return box(
        "עוזר לתיק הפעיל",
        field("request", "איך אפשר לעזור?", "memo") +
          row(
            b("הכתבה קולית", "voice"),
            b("הכן בקשה", "ask", "main"),
            b("הכנת מחקר יעד", "research"),
          ) +
          field("prompt", "בקשה לבדיקה לפני שיתוף", "memo") +
          row(b("הפעלת עוזר הבריף", "live:assistant", "main")) +
          "<small>לעיבוד בקשת נסיעה בלבד. מחירים וזמינות יש לבדוק בחיפוש.</small>" +
          field("response", "תשובה או תוצאות מחקר", "memo") +
          b("העברה למסלול", "toRoute"),
      );
    case "reports":
      return (
        metrics() +
        box(
          "סיכום לפי מטבע",
          ["₪", "$", "€"]
            .map((cur) => {
              let a = db.cases.filter(
                (x) => x.v.q3Curr === cur && total(x) > 0,
              );
              return line(
                cur + " · " + a.length + " הצעות",
                "הצעות " +
                  a.reduce((n, x) => n + total(x), 0).toFixed(2) +
                  " · התקבל " +
                  a
                    .reduce((n, x) => n + sum(rows("receipts", x), 0), 0)
                    .toFixed(2),
              );
            })
            .join("") +
            stages
              .map((s) =>
                line(s, String(db.cases.filter((x) => status(x) === s).length)),
              )
              .join("") +
            nav("leads"),
        )
      );
    case "miniapps":
      return box(
        "כל הכלים",
        row(
          b("＋ הוספת אפליקציה", "addmini", "main"),
          ...modules.filter(allowed).map((k) => nav(k)),
        ),
      );
    case "diagnostician":
      return row(
        nav("client-form", "שאלון Google לגיליון ולמייל"),
        b("הכתבה קולית", "voice"),
        nav("leads"),
        nav("app7"),
      );
    case "settings":
      return box(
        "העדפות אישיות ומידע",
        row(
          b("סידור תפריט", "order"),
          b("גיבוי", "backup"),
          b("שחזור", "restore"),
          nav("cloud"),
          b("התקנה", "install"),
        ) + "<p>להגדרות של כלי מסוים, פתחו אותו ולחצו על ⚙.</p>",
      );
    case "help":
      return box(
        "מדריכי עבודה",
        row(
          ext(
            "https://brichka-training-studio.yulia-bk.chatgpt.site",
            "סטודיו הדרכה",
          ),
        ) +
          modules
            .map((k) =>
              line(nameOf(k), b("הדרכה", "guide:" + k) + nav(k, "פתיחה")),
            )
            .join(""),
      );
    case "integrations":
    case "search":
      return "";
    case "cloud":
      return cloudUI();
    default:
      return "";
  }
}
function screenFor(k) {
  $("extra").className = "stack";
  if (k !== "home") prefs.resume = k;
  const html = scene(k);
  return html;
}
function liveTotals() {
  const out = (id, t) => {
    if ($(id)) $(id).textContent = t;
  };
  const d = c.data;
  out(
    "paymentsSum",
    "סה״כ " +
      money(total(c)) +
      " · התקבל " +
      money(sum(rows("receipts"), 0)) +
      " · יתרה " +
      money(balance(c)),
  );
  const p =
    total(c) -
    Number(d.cost) * +(d.rate ?? 1) -
    (+d.other || 0) +
    (+d.commission || 0);
  out(
    "profitSum",
    !d.cost || !(+(d.rate ?? 1) > 0) || !total(c)
      ? "נדרשים מחיר מכירה, עלות ושער המרה חיובי"
      : "רווח " + money(p) + " · " + ((p / total(c)) * 100).toFixed(1) + "%",
  );
  const offers = rows("offers")
    .filter((r) => r[1] && +r[1] >= 0 && (!r[4] || r[4] >= today()))
    .sort((a, b) => a[1] - b[1]);
  out(
    "sum_offers",
    offers.length
      ? "המחיר הנמוך · " +
          offers[0][0] +
          " · " +
          money(offers[0][1]) +
          " · " +
          (offers[0][4] || "תוקף לא הוזן")
      : "אין מחירים להשוואה",
  );
  out(
    "sum_guests",
    rows("guests").length +
      " נוסעים · " +
      new Set(
        rows("guests")
          .map((r) => r[1])
          .filter(Boolean),
      ).size +
      " חדרים · " +
      money(sum(rows("guests"), 3)),
  );
}
