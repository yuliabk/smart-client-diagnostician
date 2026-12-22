"use strict";
const samples = {
  places: cities
    .flatMap((x) => [
      x[0][0],
      x[0]
        .find((n) => /^[a-z]/.test(n))
        ?.replace(/\b[a-z]/g, (m) => m.toUpperCase()),
    ])
    .filter(Boolean),
  party: [
    "יחיד",
    "זוג",
    "זוג + ילד",
    "זוג + 2 ילדים",
    "זוג + 3 ילדים",
    "3 מבוגרים",
    "4 מבוגרים",
    "משפחה",
    "קבוצה",
  ],
  style: [
    "עירוני",
    "משפחתי",
    "בטן גב",
    "טבע ונופים",
    "טיול כוכב",
    "קולינריה",
    "יוקרה",
    "שיט",
    "סקי",
    "ירח דבש",
    "נגיש",
  ],
  flex: [
    "תאריכים קבועים",
    "גמיש ביום",
    "גמיש ביומיים",
    "גמיש בשבוע",
    "גמיש לחלוטין",
  ],
  special: [
    "טיסה ישירה",
    "כולל מזוודה",
    "ארוחת בוקר",
    "חדר משפחתי",
    "קרוב למרכז",
    "כשרות",
    "נגישות",
    "רכב שכור",
  ],
  terms: [
    "ללא החזר",
    "ביטול בתשלום",
    "ביטול ללא עלות עד המועד שצוין",
    "בכפוף לתנאי הספק",
  ],
  months: [
    "ינואר",
    "פברואר",
    "מרץ",
    "אפריל",
    "מאי",
    "יוני",
    "יולי",
    "אוגוסט",
    "ספטמבר",
    "אוקטובר",
    "נובמבר",
    "דצמבר",
    "טרם נקבע",
  ],
};
const findPlace = (v) => {
  const [name, region, ...rest] = String(v || "")
    .toLowerCase()
    .split(",")
    .map((t) => t.trim());
  return (
    !rest.length &&
    cities.find(
      ([names, codes, cc, aliases]) =>
        names.includes(name) &&
        (!region || cc.toLowerCase() === region || aliases.includes(region)),
    )
  );
};
function suggest(el, opts) {
  if (!el || !opts?.length || el.tagName !== "INPUT") return;
  const id = el.dataset.opts || "opt-" + uid();
  el.dataset.opts = id;
  let list = $(id);
  if (!list) {
    list = document.createElement("datalist");
    list.id = id;
    el.after(list);
  }
  list.replaceChildren(
    ...[...new Set(opts.filter(Boolean))]
      .slice(0, 350)
      .map((s) => new Option(s, s)),
  );
  el.setAttribute("list", id);
  el.autocomplete = "off";
}
function suggestAir() {
  for (const [key, target] of [
    ["liveDest", "liveTo"],
    ["liveOrigin", "liveFrom"],
  ]) {
    const el = $("d_" + target),
      match = findPlace($("d_" + key)?.value);
    if (el) {
      el.maxLength = 3;
      el.dir = "ltr";
      suggest(el, [...(match?.[1] || []), ...cities.flatMap((q) => q[1])]);
    }
  }
}
function dateWidgets() {
  for (const id of ["bfDates", "fDates", "a7Dates", "q3Trip"]) {
    const el = $(id),
      host = el.closest("label");
    if (!host || host.dataset.calendar) continue;
    host.dataset.calendar = "yes";
    const wrap = document.createElement("div");
    wrap.className = "calendarBlock";
    host.before(wrap);
    wrap.innerHTML =
      '<div class="dateDuo"><label>יציאה<input type="date" data-trip="liveStart"></label><label>חזרה<input type="date" data-trip="liveEnd"></label></div>';
    wrap.append(host);
    const title = host.querySelector("span");
    if (title)
      title.textContent =
        id === "q3Trip" ? "יעד ומועד להצעה" : "סיכום התאריכים או תקופה גמישה";
  }
}
function drawDates() {
  const start = c.data.liveStart ?? $("icsDepart").value,
    end = c.data.liveEnd ?? $("icsReturn").value;
  document
    .querySelectorAll("[data-trip]")
    .forEach(
      (el) => (el.value = el.dataset.trip === "liveStart" ? start : end),
    );
  for (const el of document.querySelectorAll(
    '[data-trip="liveEnd"],#icsReturn,#d_liveEnd',
  ))
    el.min = start || "";
}
function syncTripDates(key, value) {
  const d = c.data,
    first = key === "liveStart",
    oldDates = $("fDates").value;
  d[key] = value;
  $(first ? "icsDepart" : "icsReturn").value = value;
  if ($("d_" + key)) $("d_" + key).value = value;
  const start = $("icsDepart").value,
    end = $("icsReturn").value;
  drawDates();
  if (start && end && end <= start) {
    showToast("בחרו חזרה לאחר היציאה");
    return;
  }
  const summary =
    [start, end]
      .filter(Boolean)
      .map((t) => t.split("-").reverse().join("/"))
      .join(" - ") +
    (start && end
      ? " · " + (Date.parse(end) - Date.parse(start)) / 86400000 + " לילות"
      : "");
  for (const id of ["bfDates", "fDates", "a7Dates"]) $(id).value = summary;
  const dest =
    $("fDestination").value || d.liveDest || $("bfDestination").value;
  if (
    !$("q3Trip").value ||
    ($("q3Trip").value.includes(oldDates) && oldDates) ||
    $("q3Trip").value === dest
  )
    $("q3Trip").value = [dest, summary].filter(Boolean).join(" • ");
  syncFieldsFromInputs();
  renderReadiness();
  recalcApp3();
  buildIcsPaymentMsg();
  save();
}
const closedCells = new Set([
  "guests:1",
  "guests:2",
  "tasks:0",
  "tasks:2",
  "receipts:3",
  "issues:0",
  "offers:2",
  "offers:3",
  "posts:1",
  "days:2",
]);
function smartFields() {
  dateWidgets();
  drawDates();
  const d = c.data;
  const opts = {
    places: [
      "bfDestination",
      "fDestination",
      "a7Dest",
      "icsDest",
      "d_liveDest",
      "d_liveOrigin",
      "d_topic",
    ],
    party: ["bfComposition", "fComposition", "a7Comp"],
    style: ["a7Style", "fStyle"],
    special: ["bfSpecial", "fSpecial", "d_liveNotes"],
    flex: ["fFlexibility"],
    months: ["bfDates", "fDates", "a7Dates"],
    terms: ["q3Validity", "d_terms"],
  };
  const closed = ["party", "flex", "terms"],
    many = ["style", "special"];
  for (const [kind, ids] of Object.entries(opts))
    for (const id of ids)
      if (closed.includes(kind)) choiceFor($(id), samples[kind]);
      else if (many.includes(kind)) choiceFor($(id), samples[kind], true);
      else suggest($(id), samples[kind]);
  const deadlines = [
    "אישור הזמנה",
    "שליחת שוברים",
    "בדיקת תוקף מסמכים",
    "גביית יתרה",
    "צ׳ק אין",
    "מעקב אחרי נסיעה",
    "תזכורת ביטול",
  ];
  const people = [
    state.agentName,
    ...(remote.members || [])
      .filter((a) => a.office === remote.office.id && a.active)
      .map((m) => m.email),
  ];
  for (const [id, options] of Object.entries({
    d_occasion: [
      "לפני יציאה",
      "במהלך הנסיעה",
      "חזרה מחופשה",
      "יום הולדת",
      "יום נישואים",
      "הצעה חוזרת",
    ],
    d_liveKids: Array.from({ length: 18 }, (_, i) => String(i)),
    d_eventTitle: deadlines,
    d_subject: [
      "פרטי הנסיעה",
      "הצעת מחיר",
      "תיק נסיעה",
      "אישור הזמנה",
      "תזכורת תשלום",
    ],
    d_chance: ["10", "25", "50", "75", "90", "100"],
    d_recipient: [d.customerEmail],
    d_customerEmail: [d.recipient],
    d_liveAdults: Array.from({ length: 9 }, (_, i) => String(i + 1)),
    q3Pax: Array.from({ length: 20 }, (_, i) => String(i + 1)),
    bfName: [c.v.clientName, ...(c.lists.guests || []).map((g) => g[0])],
    clientName: [c.v.bfName],
    q3Client: [c.v.clientName, c.v.bfName],
    icsClient: [c.v.clientName, c.v.bfName],
    ...Object.fromEntries(
      ["bfBudget", "fBudget", "a7Budget"].map((id) => [
        id,
        [
          "עד 5,000 ₪",
          "5,000 עד 10,000 ₪",
          "10,000 עד 15,000 ₪",
          "15,000 עד 25,000 ₪",
          "מעל 25,000 ₪",
          "טרם נקבע",
        ],
      ]),
    ),
  }))
    if (
      [
        "d_occasion",
        "d_eventTitle",
        "d_subject",
        "d_chance",
        "d_liveAdults",
        "q3Pax",
        "bfBudget",
        "fBudget",
        "a7Budget",
      ].includes(id)
    )
      choiceFor($(id), options);
    else if (id === "d_liveKids") choiceFor($(id), options, "repeat");
    else suggest($(id), options);
  const tableChoices = {
    "guests:2": [
      "יחיד",
      "זוגי",
      "שתי מיטות",
      "שלישייה",
      "משפחתי",
      "סוויטה",
      "נגיש",
    ],
    "guests:1": Array.from({ length: 30 }, (_, i) => String(i + 1)),
    "tasks:0": deadlines,
    "tasks:2": people,
    "receipts:3": [
      "כרטיס אשראי",
      "העברה בנקאית",
      "מזומן",
      "Bit",
      "PayBox",
      "המחאה",
      "שובר",
    ],
    "issues:0": [
      "שינוי טיסה",
      "ביטול",
      "עיכוב",
      "כבודה",
      "בעיה במלון",
      "העברה",
      "החזר",
      "תלונה",
    ],
    "vendors:1": samples.places,
    "offers:0": [
      "Innstant",
      "Kiwi",
      ...(db.team.vendors || []).map((x) => x[0]),
    ],
    "offers:2": [
      "טיסה",
      "לינה",
      "טיסה ולינה",
      "חבילה",
      "העברות",
      "רכב",
      "סיורים",
    ],
    "offers:3": samples.terms,
    "posts:1": [
      "Instagram",
      "Facebook",
      "WhatsApp",
      "TikTok",
      "LinkedIn",
      "אתר",
      "דוא״ל",
    ],
    "days:1": [d.liveDest, c.v.fDestination, ...samples.places],
    "days:2": ["הגעה", "סיור מודרך", "יום חופשי", "העברה", "טיסה", "יציאה"],
    "days:3": (c.lists.reservations || [])
      .filter((r) => r[0] === "מלון")
      .map((r) => r[1]),
    "reservations:1": [
      "Innstant",
      "Kiwi",
      ...(db.team.vendors || []).map((x) => x[0]),
    ],
    "reservations:2": [
      $("icsRef").value,
      ...Object.values(d.fileNotes || {}).map((x) => x.ref),
    ],
  };
  for (let el of document.querySelectorAll("input[data-list]"))
    if (closedCells.has(el.dataset.list + ":" + el.dataset.key))
      choiceFor(el, tableChoices[el.dataset.list + ":" + el.dataset.key]);
    else suggest(el, tableChoices[el.dataset.list + ":" + el.dataset.key]);
  for (let el of document.querySelectorAll(
    '#clientPhone,#bfPhone,[data-list="vendors"][data-key="3"]',
  )) {
    el.type = "tel";
    el.autocomplete = "tel";
  }
  for (let el of document.querySelectorAll("#bfName,#clientName"))
    el.autocomplete = "name";
  for (let el of document.querySelectorAll("#d_customerEmail,#d_recipient"))
    el.autocomplete = "email";
  suggestAir();
}
function autoAir(key) {
  const dest = key === "liveDest",
    code = dest ? "liveTo" : "liveFrom",
    val = c.data[key] ?? $("d_" + key)?.value,
    match = findPlace(val),
    el = $("d_" + code);
  const d = c.data;
  if (!d[code] || d[code] === d["auto" + code]) {
    const next = match && match[1].length === 1 ? match[1][0] : "";
    d["auto" + code] = d[code] = next;
    if (el) el.value = next;
  }
  suggestAir();
}
function autofillTrip() {
  const d = c.data;
  const put = (k, val) => {
    if (d[k] == null && val) d[k] = val;
  };
  put(
    "liveDest",
    $("fDestination").value || $("bfDestination").value || $("a7Dest").value,
  );
  put("liveStart", $("icsDepart").value);
  put("liveEnd", $("icsReturn").value);
  put("recipient", d.customerEmail);
  const party =
    $("fComposition").value || $("bfComposition").value || $("a7Comp").value;
  const match = party.trim().match(/^(?:זוג|יחיד|([1-9]) מבוגרים?)$/);
  if (match)
    put("liveAdults", match[1] || (party.trim() === "זוג" ? "2" : "1"));
  if (d.liveDest && !d.liveTo && d.liveTo == null) autoAir("liveDest");
}
document.addEventListener("change", (ev) => {
  const el = ev.target;
  if (!ready || mode !== "cloud") return;
  const key =
    el.dataset.trip ||
    {
      icsDepart: "liveStart",
      icsReturn: "liveEnd",
      d_liveStart: "liveStart",
      d_liveEnd: "liveEnd",
    }[el.id];
  if (key) return syncTripDates(key, el.value);
  if (
    el.dataset.field === "customerEmail" &&
    (!c.data.recipient || c.data.recipient === c.data.autoMail)
  )
    c.data.autoMail = c.data.recipient = el.value;
  if (["liveDest", "liveOrigin"].includes(el.dataset.field))
    autoAir(el.dataset.field);
  if (["liveFrom", "liveTo"].includes(el.dataset.field)) {
    el.value = el.value.toUpperCase();
    c.data[el.dataset.field] = el.value;
    const matched = cities.filter((x) => x[1].includes(el.value)),
      k = el.dataset.field === "liveTo" ? "liveDest" : "liveOrigin";
    if (matched.length === 1 && !$("d_" + k).value)
      $("d_" + k).value = c.data[k] = matched[0][0][0];
  }
  if (["bfDestination", "fDestination", "a7Dest"].includes(el.id)) {
    if (!c.data.liveDest || c.data.liveDest === c.data.autoPlace) {
      c.data.autoPlace = c.data.liveDest = el.value;
      autoAir("liveDest");
    }
  }
  if (
    ["bfComposition", "fComposition", "a7Comp"].includes(el.id) &&
    /^(יחיד|זוג|[1-9] מבוגרים)$/.test(el.value) &&
    (!c.data.liveAdults || c.data.autoAdults === c.data.liveAdults)
  )
    c.data.autoAdults = c.data.liveAdults =
      el.value === "יחיד" ? "1" : el.value === "זוג" ? "2" : el.value[0];
  if (
    el.id === "d_liveAdults" &&
    !(c.data.liveKids || "").trim() &&
    (!$("q3Pax").value || $("q3Pax").value === "1")
  )
    $("q3Pax").value = el.value;
  if (el.dataset.list === "reservations" && el.dataset.key === "3") {
    const end = document.querySelector(
      '[data-list="reservations"][data-idx="' +
        el.dataset.idx +
        '"][data-key="4"]',
    );
    if (end) end.min = el.value;
  }
  if (el.closest("#desk")) save();
  paintChoices();
});
function fillNewRow(k, x) {
  if (k === "tasks") x[2] = state.agentName || "";
  if (k === "receipts") x[1] = today();
  if (k === "offers") x[4] = c.data.expires || "";
  if (k === "reservations") {
    x[2] = $("icsRef").value;
    x[3] = c.data.liveStart || $("icsDepart").value;
    x[4] = c.data.liveEnd || $("icsReturn").value;
  }
  if (k === "days") {
    const all = rows(k),
      start = c.data.liveStart || $("icsDepart").value,
      prev = all.at(-2)?.[0];
    const day = prev
      ? new Date(Date.parse(prev) + 86400000).toISOString().slice(0, 10)
      : start;
    if (day && (!c.data.liveEnd || day <= c.data.liveEnd)) x[0] = day;
    x[1] = c.data.liveDest || $("fDestination").value;
  }
}
function hotelSuggestion(val) {
  const city = findPlace(val);
  return city && !val.includes(",") ? val + ", " + city[2] : val;
}
// Keep normalized names and trip dates across forms without replacing an edited field.
function carryKnown() {
  const d = c.data;
  const first = (...ids) => ids.map((id) => $(id).value.trim()).find(Boolean);
  const fill = (id, value) => {
    const el = $(id);
    if (value && !el.value) el.value = value;
  };
  const dest = first("fDestination", "bfDestination", "a7Dest") || d.liveDest;
  const contact = first("clientName", "bfName");
  const range = first("fDates", "bfDates", "a7Dates");
  if (contact) {
    fill("q3Client", contact);
    fill("icsClient", contact);
  }
  if (dest) {
    fill("icsDest", dest);
    fill("a7Dest", dest);
    fill("q3Trip", [dest, range].filter(Boolean).join(" • "));
  }
  fill("a7Comp", first("fComposition", "bfComposition"));
  fill("a7Budget", first("fBudget", "bfBudget"));
  fill("a7Dates", range);
  fill("icsDepart", d.liveStart);
  fill("icsReturn", d.liveEnd);
  if (current === "app3") recalcApp3();
  if (current === "ics") buildIcsPaymentMsg();
}
