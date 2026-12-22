"use strict";
const CUSTOM_OPT = "__custom__";
const CUSTOM_LABEL = "✎ אחר / הקלדה חופשית…";
const popularRegions = [
  "צפון איטליה",
  "היער השחור",
  "יוון — איים",
  "תאילנד",
  "לפלנד",
  "דובאי ואבו דאבי",
  "ארצות הברית — חוף מזרחי",
  "ארצות הברית — חוף מערבי",
  "גיאורגיה",
  "שוויץ",
  "פורטוגל",
  "הולנד",
];
const samples = {
  places: [
    ...new Set([
      ...cities.map((x) => x[0][0]),
      ...popularRegions,
    ]),
  ],
  origins: [
    ...new Set(["תל אביב", "אילת", "לרנקה", "אתונה", "ורשה", "קרקוב", ...cities.map((x) => x[0][0])]),
  ],
  party: [
    "יחיד",
    "זוג",
    "זוג + תינוק",
    "זוג + ילד",
    "זוג + 2 ילדים",
    "זוג + 3 ילדים",
    "זוג + 4 ילדים",
    "3 מבוגרים",
    "4 מבוגרים",
    "משפחה מורחבת",
    "קבוצת חברים",
    "נסיעת עסקים",
  ],
  style: [
    "עיר ותרבות",
    "בטן-גב וריזורט",
    "טבע ונופים",
    "טיול משפחות ואטרקציות",
    "רומנטי / ירח דבש",
    "קולינריה ובוטיק",
    "כשרות ושומרי מסורת",
    "סקי וחורף",
    "קרוז / שייט",
    "טיול כוכב עם רכב",
    "יוקרה",
    "נגיש",
  ],
  flex: [
    "גמישים מאוד",
    "גמישות של 2–3 ימים",
    "תאריכים קבועים בלבד",
    "כפוף לחופשות בי״ס / חגים",
    "פתוחים גם להצעות יעד אחר",
  ],
  special: [
    "ללא דגשים מיוחדים",
    "טיסה ישירה בלבד",
    "כשרות / קרוב לבית חב״ד",
    "מלון מרכזי 4–5 כוכבים",
    "כולל כבודה והושבה",
    "מותאם למשפחות עם ילדים",
    "נגישות",
    "רכב שכור אוטומטי",
    "תנאי ביטול גמישים",
    "ארוחת בוקר",
  ],
  budget: [
    "עד 5,000 ₪",
    "5,000 עד 10,000 ₪",
    "10,000 עד 15,000 ₪",
    "15,000 עד 25,000 ₪",
    "25,000 עד 40,000 ₪",
    "מעל 40,000 ₪",
    "טרם נקבע",
  ],
  terms: [
    "ביטול חינם עד 7 ימים לפני היציאה",
    "ביטול חינם עד 14 ימים לפני היציאה",
    "ללא אפשרות ביטול (Non-Refundable)",
    "דמי ביטול חלקיים לפי תקנון הספק",
    "גמיש בכפוף לביטוח ביטול מכל סיבה",
    "כפוף לתנאי הספק",
  ],
  validity: [
    "כפוף לזמינות ומחירי ספקים בעת האישור",
    "בתוקף ל-24 שעות",
    "בתוקף ל-48 שעות",
    "בתוקף ל-7 ימים",
    "מחיר סופי בכפוף לכרטוס בלבד",
  ],
  deadlines: [
    "בדיקת תוקף דרכון וויזה",
    "מועד תשלום לספק",
    "דדליין ביטול ספק",
    "גביית יתרה מלקוח",
    "הנפקת ביטוח נסיעות",
    "צ׳ק-אין ושליחת שוברים",
    "טיסת יציאה",
    "טיסת חזרה",
    "שיחת משוב ושימור לקוח",
  ],
  subjects: [
    "הצעת מחיר לנסיעה",
    "פרטי הנסיעה והמסלול",
    "תיק נסיעה ושוברים",
    "אישור הזמנה",
    "תזכורת להסדרת תשלום",
    "ברוכים השבים — נשמח למשוב",
  ],
  suppliers: [
    "Innstant",
    "Kiwi",
    "Booking.com",
    "Expedia TAAP",
    "אל על",
    "ישראייר",
    "ארקיע",
    "Wizz Air",
    "Ryanair",
    "MSC Cruises",
  ],
  occasions: [
    "משוב לאחר חזרה מנסיעה",
    "יום הולדת",
    "יום נישואין",
    "לקראת חגים (ראש השנה / פסח)",
    "לקראת חופשת קיץ",
    "חופשת חורף / סקי",
    "תזכורת חידוש דרכון",
    "הטבה ללקוח חוזר",
    "המלצה לחברים ומשפחה",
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
        (!region || cc.toLowerCase() === region || (aliases || []).includes(region)),
    )
  );
};
const nativeSelectValueDesc = Object.getOwnPropertyDescriptor(
  HTMLSelectElement.prototype,
  "value",
);
function ensureSelectOption(sel, rawVal, label) {
  const val = String(rawVal ?? "");
  if (val === CUSTOM_OPT) return;
  const exists = [...sel.options].some((o) => o.value === val);
  if (!exists) {
    const opt = new Option(label || val, val);
    opt.dataset.autoOpt = "1";
    const customOpt = [...sel.options].find((o) => o.value === CUSTOM_OPT);
    if (customOpt) sel.insertBefore(opt, customOpt);
    else sel.append(opt);
  }
}
function attachSelectValueGuard(sel) {
  if (sel.dataset.smartGuard) return;
  sel.dataset.smartGuard = "1";
  Object.defineProperty(sel, "value", {
    configurable: true,
    get() {
      const v = nativeSelectValueDesc.get.call(this);
      return v === CUSTOM_OPT ? this.dataset.customVal || "" : v;
    },
    set(next) {
      const str = String(next ?? "");
      if (str && str !== CUSTOM_OPT) ensureSelectOption(this, str);
      this.dataset.customVal = str;
      nativeSelectValueDesc.set.call(this, str);
      const wrap = this.closest(".smartSelectWrap");
      const customIn = wrap?.querySelector(".customOptInput");
      if (customIn && str !== CUSTOM_OPT) customIn.hidden = true;
    },
  });
}
function normalizeOpts(options) {
  const seen = new Set();
  const out = [];
  for (const item of options || []) {
    if (item == null) continue;
    const val = typeof item === "object" ? String(item.value ?? "") : String(item);
    const label =
      typeof item === "object" ? String(item.label ?? val) : String(item || "בחירה…");
    if (seen.has(val)) continue;
    seen.add(val);
    out.push({ value: val, label });
  }
  return out;
}
function populateSmartSelect(sel, options, cfg = {}) {
  const { allowCustom = true, placeholder = "בחירה…" } = cfg;
  const currentVal = sel.dataset.smartGuard
    ? sel.value
    : nativeSelectValueDesc.get.call(sel) || sel.value || "";
  const norm = normalizeOpts(options);
  if (!norm.some((o) => o.value === "")) {
    norm.unshift({ value: "", label: placeholder });
  }
  sel.replaceChildren();
  for (const o of norm) {
    sel.append(new Option(o.label, o.value));
  }
  if (currentVal && !norm.some((o) => o.value === currentVal)) {
    sel.append(new Option(currentVal, currentVal));
  }
  if (allowCustom) {
    sel.append(new Option(CUSTOM_LABEL, CUSTOM_OPT));
  }
  attachSelectValueGuard(sel);
  nativeSelectValueDesc.set.call(sel, currentVal);
  sel.dataset.customVal = currentVal;
}
function wireCustomInput(sel) {
  if (sel.dataset.customWired) return;
  sel.dataset.customWired = "1";
  let wrap = sel.parentElement?.classList.contains("smartSelectWrap")
    ? sel.parentElement
    : null;
  if (!wrap) {
    wrap = document.createElement("div");
    wrap.className = "smartSelectWrap";
    sel.before(wrap);
    wrap.append(sel);
  }
  const input = document.createElement("input");
  input.type = "text";
  input.className = "customOptInput";
  input.placeholder = "הקלידו ערך מותאם אישית…";
  input.hidden = true;
  wrap.append(input);
  sel.addEventListener("change", () => {
    const raw = nativeSelectValueDesc.get.call(sel);
    if (raw === CUSTOM_OPT) {
      input.hidden = false;
      input.value = sel.dataset.customVal || "";
      input.focus();
    } else {
      sel.dataset.customVal = raw;
      input.hidden = true;
    }
  });
  const applyCustom = () => {
    const val = input.value.trim();
    sel.dataset.customVal = val;
    if (val) {
      ensureSelectOption(sel, val);
      nativeSelectValueDesc.set.call(sel, val);
    } else {
      nativeSelectValueDesc.set.call(sel, "");
    }
    sel.dispatchEvent(new Event("input", { bubbles: true }));
    sel.dispatchEvent(new Event("change", { bubbles: true }));
  };
  input.addEventListener("change", applyCustom);
  input.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") {
      ev.preventDefault();
      applyCustom();
      input.hidden = true;
    }
  });
  input.addEventListener("blur", () => {
    if (input.value.trim()) applyCustom();
  });
}
function upgradeSelect(el, options, cfg = {}) {
  if (!el || !options?.length) return el;
  const { allowCustom = true, placeholder = "בחירה…" } = cfg;
  let sel = el;
  if (el.tagName === "INPUT") {
    if (["date", "file", "checkbox", "radio", "password", "hidden", "search", "email", "tel"].includes(el.type))
      return el;
    sel = document.createElement("select");
    if (el.id) sel.id = el.id;
    if (el.name) sel.name = el.name;
    if (el.className) sel.className = el.className;
    if (el.required) sel.required = true;
    if (el.disabled) sel.disabled = true;
    if (el.dir) sel.dir = el.dir;
    if (el.title) sel.title = el.title;
    if (el.getAttribute("aria-label"))
      sel.setAttribute("aria-label", el.getAttribute("aria-label"));
    for (const [k, v] of Object.entries(el.dataset)) sel.dataset[k] = v;
    const oldVal = el.value;
    const oldOnInput = el.oninput;
    const oldOnChange = el.onchange;
    const oldOnKey = el.onkeydown;
    const oldListId = el.getAttribute("list");
    el.replaceWith(sel);
    if (oldListId && $(oldListId)?.tagName === "DATALIST") $(oldListId).remove();
    sel.dataset.customVal = oldVal || "";
    populateSmartSelect(sel, options, { allowCustom, placeholder });
    sel.value = oldVal || "";
    if (oldOnInput) sel.oninput = oldOnInput;
    if (oldOnChange) sel.onchange = oldOnChange;
    if (oldOnKey) sel.onkeydown = oldOnKey;
  } else if (el.tagName === "SELECT") {
    populateSmartSelect(sel, options, { allowCustom, placeholder });
  } else {
    return el;
  }
  if (allowCustom) wireCustomInput(sel);
  return sel;
}
function airportOptions(match) {
  const seen = new Set();
  const list = [{ value: "", label: "בחירת שדה תעופה…" }];
  const push = (code, city) => {
    if (!code || seen.has(code)) return;
    seen.add(code);
    list.push({ value: code, label: city ? `${code} — ${city}` : code });
  };
  for (const code of match?.[1] || []) push(code, match[0][0]);
  push("TLV", "תל אביב");
  push("ETM", "אילת");
  for (const [names, codes] of cities) {
    for (const code of codes) push(code, names[0]);
  }
  return list;
}
function suggestAir() {
  for (const [key, target] of [
    ["liveDest", "liveTo"],
    ["liveOrigin", "liveFrom"],
  ]) {
    const el = $("d_" + target);
    if (!el) continue;
    const match = findPlace($("d_" + key)?.value);
    const sel = upgradeSelect(el, airportOptions(match), {
      allowCustom: true,
      placeholder: "בחירת שדה תעופה (IATA)…",
    });
    if (sel) sel.dir = "ltr";
  }
}
function calcNights(start, end) {
  if (!start || !end) return 0;
  const diff = Math.round((Date.parse(end) - Date.parse(start)) / 86400000);
  return Number.isFinite(diff) && diff > 0 ? diff : 0;
}
function dateWidgets() {
  for (const id of ["bfDates", "fDates", "a7Dates", "q3Trip"]) {
    const el = $(id),
      host = el?.closest("label");
    if (!host || host.dataset.calendar) continue;
    host.dataset.calendar = "yes";
    const isTrip = id === "q3Trip";
    const wrap = document.createElement("div");
    wrap.className = "calendarBlock";
    host.before(wrap);
    wrap.innerHTML =
      '<div class="dateDuo"><label>יציאה (לוח שנה)<input type="date" data-trip="liveStart"></label><label>חזרה (לוח שנה)<input type="date" data-trip="liveEnd"></label></div><span class="nightsBadge" data-nights-badge></span>';
    wrap.append(host);
    const title = host.querySelector("span");
    if (isTrip) {
      if (title) title.textContent = "יעד ומועד להצעה (מתמלא אוטומטית)";
    } else {
      host.classList.add("sr-only-date");
    }
  }
}
function drawDates() {
  const start = c.data.liveStart ?? $("icsDepart")?.value ?? "",
    end = c.data.liveEnd ?? $("icsReturn")?.value ?? "";
  document.querySelectorAll("[data-trip]").forEach((el) => {
    el.value = el.dataset.trip === "liveStart" ? start : end;
  });
  for (const el of document.querySelectorAll(
    '[data-trip="liveEnd"],#icsReturn,#d_liveEnd',
  ))
    el.min = start || "";
  const nights = calcNights(start, end);
  const badgeText =
    start && end && nights > 0
      ? `📅 ${start.split("-").reverse().join("/")} – ${end.split("-").reverse().join("/")} · ${nights} לילות (${nights + 1} ימים)`
      : start
        ? `📅 יציאה: ${start.split("-").reverse().join("/")} · בחרו תאריך חזרה`
        : "בחרו תאריכי יציאה וחזרה מלוח השנה";
  document.querySelectorAll("[data-nights-badge]").forEach((el) => {
    el.textContent = badgeText;
  });
}
function shiftDate(iso, days) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
  const d = new Date(Date.parse(iso) + days * 86400000);
  return Number.isFinite(d.getTime()) ? d.toISOString().slice(0, 10) : "";
}
function syncTripDates(key, value) {
  const d = c.data,
    first = key === "liveStart",
    oldDates = $("fDates").value;
  d[key] = value;
  const icsEl = $(first ? "icsDepart" : "icsReturn");
  if (icsEl) icsEl.value = value;
  if ($("d_" + key)) $("d_" + key).value = value;
  const start = $("icsDepart").value,
    end = $("icsReturn").value;
  drawDates();
  if (start && end && end <= start) {
    showToast("בחרו תאריך חזרה לאחר תאריך היציאה");
    return;
  }
  const nights = calcNights(start, end);
  const summary =
    [start, end]
      .filter(Boolean)
      .map((t) => t.split("-").reverse().join("/"))
      .join(" - ") + (nights > 0 ? " · " + nights + " לילות" : "");
  for (const id of ["bfDates", "fDates", "a7Dates"]) {
    if ($(id)) $(id).value = summary;
  }
  const dest =
    $("fDestination").value || d.liveDest || $("bfDestination").value;
  if (
    !$("q3Trip").value ||
    ($("q3Trip").value.includes(oldDates) && oldDates) ||
    $("q3Trip").value === dest
  )
    $("q3Trip").value = [dest, summary].filter(Boolean).join(" • ");
  // Auto-fill relative payment, supplier, and retention dates if still blank
  const todayIso = today();
  if (start) {
    const paySuggestion = shiftDate(start, -14);
    const supSuggestion = shiftDate(start, -7);
    if ($("icsPayDue") && !$("icsPayDue").value && paySuggestion >= todayIso)
      $("icsPayDue").value = paySuggestion;
    if ($("icsSupplierDue") && !$("icsSupplierDue").value && supSuggestion >= todayIso)
      $("icsSupplierDue").value = supSuggestion;
  }
  if (end) {
    const revisit = shiftDate(end, 2);
    if (!d.revisit && revisit) {
      d.revisit = revisit;
      if ($("d_revisit")) $("d_revisit").value = revisit;
    }
    if (!d.occasion) {
      d.occasion = "משוב לאחר חזרה מנסיעה";
      if ($("d_occasion")) $("d_occasion").value = d.occasion;
    }
  }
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
  // Convert choice inputs across all screens into real visible <select> dropdowns
  const fixedGroups = {
    places: [
      "bfDestination",
      "fDestination",
      "a7Dest",
      "icsDest",
      "d_liveDest",
      "d_topic",
    ],
    origins: ["d_liveOrigin"],
    party: ["bfComposition", "fComposition", "a7Comp"],
    style: ["a7Style", "fStyle"],
    special: ["bfSpecial", "fSpecial", "d_liveNotes"],
    flex: ["fFlexibility"],
    budget: ["bfBudget", "fBudget", "a7Budget"],
    terms: ["d_terms"],
    validity: ["q3Validity"],
    deadlines: ["d_eventTitle"],
    subjects: ["d_subject"],
    occasions: ["d_occasion"],
  };
  for (const [kind, ids] of Object.entries(fixedGroups)) {
    for (const id of ids) {
      const el = $(id);
      if (el) upgradeSelect(el, samples[kind], { allowCustom: true });
    }
  }
  // Keep bfFlexibility synced with real options + custom
  if ($("bfFlexibility")) {
    upgradeSelect($("bfFlexibility"), samples.flex, { allowCustom: true });
  }
  // Numeric fixed selects
  if ($("q3Pax")) {
    upgradeSelect(
      $("q3Pax"),
      Array.from({ length: 20 }, (_, i) => ({
        value: String(i + 1),
        label: i + 1 === 1 ? "נוסע 1" : `${i + 1} נוסעים`,
      })),
      { allowCustom: false, placeholder: "בחירת כמות נוסעים" },
    );
  }
  if ($("d_liveAdults")) {
    upgradeSelect(
      $("d_liveAdults"),
      Array.from({ length: 9 }, (_, i) => ({
        value: String(i + 1),
        label: i + 1 === 1 ? "מבוגר 1" : `${i + 1} מבוגרים`,
      })),
      { allowCustom: false, placeholder: "בחירת מבוגרים" },
    );
  }
  if ($("d_chance")) {
    upgradeSelect(
      $("d_chance"),
      ["10", "25", "50", "75", "90", "100"].map((v) => ({
        value: v,
        label: `${v}%`,
      })),
      { allowCustom: false, placeholder: "סיכוי סגירה…" },
    );
  }
  if ($("d_liveKids")) {
    upgradeSelect(
      $("d_liveKids"),
      [
        { value: "", label: "ללא ילדים" },
        ...Array.from({ length: 18 }, (_, i) => ({
          value: String(i),
          label: `ילד בגיל ${i}`,
        })),
      ],
      { allowCustom: true, placeholder: "ללא ילדים" },
    );
  }
  // Dynamic table dropdown upgrades
  const people = [
    state.agentName,
    ...(remote?.members || [])
      .filter((a) => a.office === remote.office.id && a.active)
      .map((m) => m.email),
  ].filter(Boolean);
  const hotelNames = (c.lists.reservations || [])
    .filter((r) => r[0] === "מלון" && r[1])
    .map((r) => r[1]);
  const docRefs = [
    $("icsRef")?.value,
    ...Object.values(d.fileNotes || {}).map((x) => x.ref),
  ].filter(Boolean);
  const vendorList = [
    ...samples.suppliers,
    ...(db.team.vendors || []).map((x) => x[0]).filter(Boolean),
  ];
  const tableChoices = {
    "guests:1": {
      opts: Array.from({ length: 30 }, (_, i) => ({
        value: String(i + 1),
        label: `חדר ${i + 1}`,
      })),
      allowCustom: false,
    },
    "guests:2": {
      opts: [
        "יחיד",
        "זוגי",
        "שתי מיטות (Twin)",
        "שלישייה",
        "משפחתי",
        "סוויטה",
        "חדרים מקושרים",
        "נגיש",
      ],
      allowCustom: true,
    },
    "tasks:0": { opts: samples.deadlines, allowCustom: true },
    "tasks:2": { opts: people, allowCustom: true },
    "receipts:3": {
      opts: [
        "כרטיס אשראי",
        "העברה בנקאית",
        "Bit",
        "PayBox",
        "מזומן",
        "המחאה",
        "שובר",
      ],
      allowCustom: true,
    },
    "issues:0": {
      opts: [
        "שינוי טיסה",
        "עיכוב טיסה",
        "ביטול",
        "כבודה",
        "בעיה במלון",
        "העברה",
        "החזר כספי",
        "תלונת שירות",
      ],
      allowCustom: true,
    },
    "vendors:1": { opts: samples.places, allowCustom: true },
    "offers:0": { opts: vendorList, allowCustom: true },
    "offers:2": {
      opts: [
        "טיסה בלבד",
        "לינה בלבד",
        "טיסה ולינה",
        "טיסה + מלון + העברות",
        "טיסה + מלון + רכב",
        "חבילה מלאה",
        "סיורים ואטרקציות",
      ],
      allowCustom: true,
    },
    "offers:3": { opts: samples.terms, allowCustom: true },
    "posts:1": {
      opts: [
        "WhatsApp",
        "Instagram",
        "Facebook",
        "TikTok",
        "LinkedIn",
        "אתר",
        "דוא״ל",
      ],
      allowCustom: true,
    },
    "days:1": {
      opts: [d.liveDest, c.v.fDestination, ...samples.places].filter(Boolean),
      allowCustom: true,
    },
    "days:2": {
      opts: [
        "הגעה וצ׳ק-אין",
        "סיור מודרך",
        "טבע ונופים",
        "אטרקציות ומשפחה",
        "יום חופשי",
        "קניות וקולינריה",
        "מעבר יעד",
        "טיסה חזרה",
      ],
      allowCustom: true,
    },
    "days:3": {
      opts: [...hotelNames, "ללא לינה"],
      allowCustom: true,
    },
    "reservations:1": { opts: vendorList, allowCustom: true },
    ...(docRefs.length
      ? { "reservations:2": { opts: docRefs, allowCustom: true } }
      : {}),
  };
  for (const el of document.querySelectorAll("input[data-list]")) {
    const spec = tableChoices[el.dataset.list + ":" + el.dataset.key];
    if (spec) upgradeSelect(el, spec.opts, { allowCustom: spec.allowCustom });
  }
  // Standard HTML autocomplete hints
  for (const el of document.querySelectorAll(
    '#clientPhone,#bfPhone,[data-list="vendors"][data-key="3"]',
  )) {
    el.type = "tel";
    el.autocomplete = "tel";
  }
  for (const el of document.querySelectorAll("#bfName,#clientName,#q3Client,#icsClient"))
    el.autocomplete = "name";
  for (const el of document.querySelectorAll("#d_customerEmail,#d_recipient,#mail"))
    el.autocomplete = "email";
  for (const el of document.querySelectorAll("#cfgOfficeName"))
    el.autocomplete = "organization";
  for (const el of document.querySelectorAll(
    "#cfgFormUrl,#cfgFormEditUrl,#cfgSheetUrl,#cfgFolderUrl,#cfgDisclosureUrl,#cfgWebAppUrl,#gateway,#maUrl",
  ))
    el.autocomplete = "url";
  // Enforce reservation end date >= start date
  document
    .querySelectorAll('[data-list="reservations"][data-key="3"]')
    .forEach((s) => {
      const end = document.querySelector(
        `[data-list="reservations"][data-idx="${s.dataset.idx}"][data-key="4"]`,
      );
      if (end && s.value) end.min = s.value;
    });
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
    if (next) {
      d["auto" + code] = d[code] = next;
      if (el) el.value = next;
    }
  }
  suggestAir();
}
function parseComposition(party) {
  const s = String(party || "").trim();
  if (!s) return null;
  if (s === "יחיד") return { adults: 1, kids: 0 };
  if (s === "זוג") return { adults: 2, kids: 0 };
  if (s === "זוג + תינוק" || s === "זוג + ילד") return { adults: 2, kids: 1 };
  const zm = s.match(/^זוג\s*\+\s*(\d+)\s*ילדים?/);
  if (zm) return { adults: 2, kids: Number(zm[1]) };
  const am = s.match(/^(\d+)\s*מבוגרים?/);
  if (am) return { adults: Number(am[1]), kids: 0 };
  return null;
}
function autofillTrip() {
  const d = c.data;
  const put = (k, val) => {
    if ((d[k] == null || d[k] === "") && val) d[k] = val;
  };
  if (!d.liveOrigin) {
    d.liveOrigin = "תל אביב";
    d.liveFrom = d.liveFrom || "TLV";
    d.autoliveFrom = d.autoliveFrom || "TLV";
  }
  put(
    "liveDest",
    $("fDestination")?.value || $("bfDestination")?.value || $("a7Dest")?.value,
  );
  put("liveStart", $("icsDepart")?.value);
  put("liveEnd", $("icsReturn")?.value);
  put("recipient", d.customerEmail);
  put("customerEmail", d.recipient);
  const party =
    $("fComposition")?.value || $("bfComposition")?.value || $("a7Comp")?.value;
  const comp = parseComposition(party);
  if (comp) {
    put("liveAdults", String(Math.min(9, comp.adults)));
    if (total(c) === 0 && (!$("q3Pax")?.value || $("q3Pax").value === "1")) {
      $("q3Pax").value = String(Math.min(20, comp.adults + comp.kids));
    }
  }
  if (d.liveDest && !d.liveTo) autoAir("liveDest");
  // Auto-fill retention revisit date & occasion after return date
  if (d.liveEnd) {
    if (!d.revisit) d.revisit = shiftDate(d.liveEnd, 2);
    if (!d.occasion) d.occasion = "משוב לאחר חזרה מנסיעה";
  }
  // Auto-fill relative ICS dates when start date is known
  const todayIso = today();
  if (d.liveStart) {
    const payD = shiftDate(d.liveStart, -14);
    const supD = shiftDate(d.liveStart, -7);
    if ($("icsPayDue") && !$("icsPayDue").value && payD >= todayIso)
      $("icsPayDue").value = payD;
    if ($("icsSupplierDue") && !$("icsSupplierDue").value && supD >= todayIso)
      $("icsSupplierDue").value = supD;
  }
  if ($("icsBalance") && !$("icsBalance").value && total(c) > 0) {
    $("icsBalance").value = money(balance(c));
  }
}
// Open native calendar picker on click anywhere inside date inputs
document.addEventListener("click", (ev) => {
  const el = ev.target;
  if (el?.tagName === "INPUT" && el.type === "date" && typeof el.showPicker === "function") {
    try {
      el.showPicker();
    } catch {}
  }
});
document.addEventListener("change", (ev) => {
  const el = ev.target;
  if (!ready || (mode !== "cloud" && mode !== "offline")) return;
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
    const up = String(el.value || "").toUpperCase();
    if (up) el.value = up;
    c.data[el.dataset.field] = up;
    const matched = cities.filter((x) => x[1].includes(up)),
      k = el.dataset.field === "liveTo" ? "liveDest" : "liveOrigin";
    if (matched.length === 1 && !$("d_" + k)?.value) {
      c.data[k] = matched[0][0][0];
      if ($("d_" + k)) $("d_" + k).value = c.data[k];
    }
  }
  if (["bfDestination", "fDestination", "a7Dest", "icsDest"].includes(el.id)) {
    const val = el.value;
    if (val && (!c.data.liveDest || c.data.liveDest === c.data.autoPlace)) {
      c.data.autoPlace = c.data.liveDest = val;
      autoAir("liveDest");
    }
    if (val && !c.data.topic) c.data.topic = val;
    if (val) {
      if (el.id !== "fDestination" && !$("fDestination").value) $("fDestination").value = val;
      if (el.id !== "a7Dest" && !$("a7Dest").value) $("a7Dest").value = val;
      if (el.id !== "icsDest" && !$("icsDest").value) $("icsDest").value = val;
    }
  }
  if (["bfName", "clientName"].includes(el.id) && el.value) {
    const other = el.id === "bfName" ? $("clientName") : $("bfName");
    if (other && !other.value) other.value = el.value;
    if (!$("q3Client").value) $("q3Client").value = el.value;
    if (!$("icsClient").value) $("icsClient").value = el.value;
  }
  if (["bfPhone", "clientPhone"].includes(el.id) && el.value) {
    const other = el.id === "bfPhone" ? $("clientPhone") : $("bfPhone");
    if (other && !other.value) other.value = el.value;
  }
  if (["bfBudget", "fBudget", "a7Budget"].includes(el.id) && el.value) {
    for (const id of ["bfBudget", "fBudget", "a7Budget"])
      if (id !== el.id && $(id) && !$(id).value) $(id).value = el.value;
  }
  if (["fStyle", "a7Style"].includes(el.id) && el.value) {
    const other = el.id === "fStyle" ? $("a7Style") : $("fStyle");
    if (other && !other.value) other.value = el.value;
  }
  if (["bfComposition", "fComposition", "a7Comp"].includes(el.id)) {
    const comp = parseComposition(el.value);
    if (comp) {
      if (!c.data.liveAdults || c.data.autoAdults === c.data.liveAdults) {
        c.data.autoAdults = c.data.liveAdults = String(Math.min(9, comp.adults));
      }
      if ($("q3Pax") && (!$("q3Pax").value || $("q3Pax").value === "1" || $("q3Pax").value === "2")) {
        $("q3Pax").value = String(Math.min(20, comp.adults + comp.kids));
      }
    }
    for (const id of ["bfComposition", "fComposition", "a7Comp"])
      if (id !== el.id && $(id) && !$(id).value && el.value) $(id).value = el.value;
  }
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
  const first = (...ids) => ids.map((id) => $(id)?.value?.trim()).find(Boolean);
  const fill = (id, value) => {
    const el = $(id);
    if (value && el && !el.value) el.value = value;
  };
  const dest = first("fDestination", "bfDestination", "a7Dest", "icsDest") || d.liveDest;
  const contact = first("clientName", "bfName", "q3Client", "icsClient");
  const range = first("fDates", "bfDates", "a7Dates");
  if (contact) {
    fill("q3Client", contact);
    fill("icsClient", contact);
  }
  if (dest) {
    fill("icsDest", dest);
    fill("a7Dest", dest);
    fill("q3Trip", [dest, range].filter(Boolean).join(" • "));
    if (!d.topic) d.topic = dest;
  }
  fill("a7Comp", first("fComposition", "bfComposition"));
  fill("a7Budget", first("fBudget", "bfBudget"));
  fill("a7Style", first("fStyle"));
  fill("a7Dates", range);
  fill("icsDepart", d.liveStart);
  fill("icsReturn", d.liveEnd);
  if (d.liveEnd && !d.revisit) d.revisit = shiftDate(d.liveEnd, 2);
  if (d.liveEnd && !d.occasion) d.occasion = "משוב לאחר חזרה מנסיעה";
  if (current === "app3") recalcApp3();
  if (current === "ics") buildIcsPaymentMsg();
}
