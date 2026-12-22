"use strict";
// Search answers as cards. Only facts the supplier sent are kept. A missing fact is said to be
// missing, and a price whose basis is unknown is never multiplied or presented as a total.
const cut = (v, n = 160) =>
  typeof v === "string" || typeof v === "number" ? String(v).trim().slice(0, n) : "";
const listOf = (v) => (Array.isArray(v) ? v : []);
const safeLink = (v) => {
  try {
    const u = new URL(String(v || ""));
    return u.protocol === "https:" && !u.username ? u.href.slice(0, 900) : "";
  } catch {
    return "";
  }
};
const amountOf = (v) => {
  const n = v === null || v === undefined || v === "" ? NaN : Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
};
function compactFlight(o) {
  const segs = listOf(o?.segments).slice(0, 10),
    code = (v) => cut(v, 3).toUpperCase(),
    verified =
      o?.price_status === "verified" ||
      (o?.booking_ready === true && o?.source_status === "verified");
  // The return starts where a flight reaches the destination and the next one leaves it.
  const dest = code(o?.leg_destination_iata || o?.arrival_iata);
  let split = 0;
  if (!o?.journey_leg && dest)
    split = segs.findIndex(
      (s, i) =>
        i > 0 && code(segs[i - 1]?.destination_iata) === dest && code(s?.origin_iata) === dest,
    );
  if (split < 0) {
    const first = segs.findIndex((s) => code(s?.destination_iata) === dest);
    split = first >= 0 && first < segs.length - 1 ? first + 1 : 0;
  }
  return {
    carrier: cut(o?.carrier, 80),
    amount: amountOf(verified ? o?.amount : (o?.amount ?? o?.observed_amount)),
    currency: code(verified ? o?.currency : (o?.currency ?? o?.observed_currency)),
    basis: cut(o?.price_basis, 40),
    verified,
    split,
    leg: cut(o?.journey_leg, 20),
    legs: segs.map((s) => [
      code(s?.origin_iata),
      code(s?.destination_iata),
      cut(s?.departure_at, 25),
      cut(s?.arrival_at, 25),
      cut(s?.flight_number, 12),
      cut(s?.airline_name || s?.airline_code, 60),
      amountOf(s?.duration_minutes),
    ]),
    cabin: cut(o?.cabin, 40),
    fare: cut(o?.fare_brand, 60),
    bag: cut(o?.baggage, 160),
    carry: cut(o?.carry_on_baggage, 80),
    checked: cut(o?.checked_baggage, 80),
    exact: o?.match_class === "EXACT_MATCH" && !o?.alternative,
    note: cut(o?.alternative_note || o?.manual_verification_reason, 240),
    transfer: o?.ground_transfer_required === true,
    source: cut(o?.source_provider || o?.evidence_mesh_source || o?.provider, 60),
    seen: cut(o?.observed_at || o?.searched_at, 40),
    link: safeLink(o?.booking_url),
  };
}
function compactHotel(o, stay = {}) {
  return {
    name: cut(o?.hotelName, 160),
    photo: safeLink(o?.photo),
    stars: amountOf(o?.stars),
    km: amountOf(o?.centerKm),
    special: o?.special === true,
    room: cut(o?.room, 160),
    rooms: amountOf(o?.roomCount),
    bed: cut(o?.bedding, 80),
    board: cut(o?.board, 40),
    amount: amountOf(o?.grossAmount),
    currency: cut(o?.currency, 3).toUpperCase(),
    cancel: cut(o?.cancellation, 250),
    city: [cut(stay.name, 80), cut(stay.country, 40)].filter(Boolean).join(", "),
    start: cut(stay.start, 10),
    end: cut(stay.end, 10),
    party: cut(stay.party, 80),
  };
}
const compactDay = (d) => ({
  n: amountOf(d?.day_number),
  title: cut(d?.title, 200),
  place: cut(d?.location, 120),
  text: cut(d?.summary, 1200),
  move: cut(d?.transport_notes, 500),
  spots: [...new Set([...listOf(d?.attractions), ...listOf(d?.suggested_places)].map((s) => cut(s, 80)))]
    .filter(Boolean)
    .slice(0, 14),
});
function resultCards(raw, party = 1) {
  const cards = {
    flights: listOf(raw?.flights).slice(0, 24).map(compactFlight),
    hotels: listOf(raw?.hotels).slice(0, 24).map((o) => compactHotel(o, raw?.stay)),
    days: listOf(raw?.days).slice(0, 40).map(compactDay),
    flightTotal: listOf(raw?.flights).length,
    hotelTotal: amountOf(raw?.hotelTotal) || listOf(raw?.hotels).length,
    party,
  };
  return cards.flights.length || cards.hotels.length || cards.days.length ? cards : undefined;
}
const cardMoney = (n, cur) =>
  n.toLocaleString("he-IL", { maximumFractionDigits: 2 }) +
  " " +
  ({ EUR: "€", ILS: "₪", USD: "$", GBP: "£" }[cur] || cur);
const cardDay = (t) => t.slice(0, 10).split("-").reverse().join("/");
const cardTime = (t) => t.match(/[T ](\d{2}:\d{2})/)?.[1] || "";
const cardSpan = (m) =>
  [m >= 60 ? Math.floor(m / 60) + " שע׳" : "", m % 60 ? (m % 60) + " דק׳" : ""].filter(Boolean).join(" ");
const fact = (name, value) =>
  value ? "<div><dt>" + e(name) + "</dt><dd>" + e(value) + "</dd></div>" : "";
const facts = (...rows) => '<dl class="cardFacts">' + rows.join("") + "</dl>";
function bagText(f) {
  const read = (t) => {
    if (!t) return "";
    const n = t.match(/\d+/)?.[0];
    if (/additional fee|not included/i.test(t)) return "לא כלול";
    if (n === "0" || /\bno (checked|cabin)|without/i.test(t)) return "לא כלול";
    return n && /^\s*\d+\s*(checked|cabin|carry)/i.test(t) ? "כלול · " + n : t;
  };
  const parts = Object.fromEntries(
    [...f.bag.matchAll(/(cabinBag|checkedBag)\s*:\s*(\d+)/g)].map((m) => [m[1], m[2] + " " + (m[1] === "cabinBag" ? "cabin" : "checked")]),
  );
  return {
    carry: read(f.carry || parts.cabinBag) || "לא צוין",
    checked: read(f.checked || parts.checkedBag) || (f.bag && !parts.cabinBag ? f.bag : "לא צוין"),
  };
}
function legHTML(title, legs) {
  if (!legs.length) return "";
  const a = legs[0],
    z = legs[legs.length - 1];
  let wait = 0,
    known = legs.every((s) => s[6]);
  const stops = legs.slice(1).map((s, i) => {
    const min = Math.round((Date.parse(s[2]) - Date.parse(legs[i][3])) / 60000);
    if (min >= 0) wait += min;
    else known = false;
    return s[0] + (min >= 0 ? " · המתנה " + cardSpan(min) : "");
  });
  const all = known ? legs.reduce((n, s) => n + s[6], 0) + wait : 0;
  return (
    '<section class="cardLeg"><div class="between"><b>' + e(title) + " · " + e(cardDay(a[2])) + "</b><span>" +
    (stops.length ? (stops.length === 1 ? "עצירה אחת" : stops.length + " עצירות") : "טיסה ישירה") +
    (all ? " · " + cardSpan(all) : "") +
    '</span></div><div class="cardRoute" dir="ltr"><div><strong>' + e(cardTime(a[2]) || "--:--") + "</strong><span>" + e(a[0]) +
    '</span></div><i aria-hidden="true"></i><div><strong>' + e(cardTime(z[3]) || "--:--") + "</strong><span>" + e(z[1]) + "</span></div></div>" +
    (z[3] && z[3].slice(0, 10) !== a[2].slice(0, 10) ? "<small>נחיתה ב־" + e(cardDay(z[3])) + "</small>" : "") +
    (stops.length ? "<small>דרך " + e(stops.join(", ")) + "</small>" : "") +
    "<ul>" +
    legs
      .map(
        (s) =>
          "<li><bdi>" + e([s[5], s[4]].filter(Boolean).join(" ")) + "</bdi> · <bdi>" + e(s[0] + " " + cardTime(s[2]) + " - " + s[1] + " " + cardTime(s[3])) + "</bdi></li>",
      )
      .join("") +
    "</ul></section>"
  );
}
function flightCard(f, party) {
  const group = ["total_for_requested_travelers", "party_total", "group_total", "trip_total"].includes(f.basis),
    each = ["per_traveler", "per_person"].includes(f.basis),
    price = f.amount && f.currency ? cardMoney(each ? f.amount * party : f.amount, f.currency) : "",
    names = [...new Set(f.legs.map((s) => s[5]).filter(Boolean))].join(", ") || f.carrier || "חברה לא צוינה",
    bags = bagText(f);
  return (
    '<article class="resultCard"><header><div><h3>' + e(names) + '</h3><span class="tag ' + (f.exact ? "" : "alt") + '">' +
    (f.exact ? "מתאים לבקשה" : "חלופה או דורש בדיקה") +
    '</span></div><div class="cardPrice"><strong>' + e(price || "אין מחיר") + "</strong><small>" +
    (!price ? "" : group || each ? "לכל הנוסעים · " + party : "לא ברור אם לכל הנוסעים") +
    "</small></div></header>" +
    (f.split > 0
      ? legHTML("הלוך", f.legs.slice(0, f.split)) + legHTML("חזור", f.legs.slice(f.split))
      : legHTML(/return|inbound/i.test(f.leg) ? "חזור" : "הלוך", f.legs)) +
    facts(
      fact("כבודת יד", bags.carry),
      fact("מזוודה", bags.checked),
      fact("מחלקה", [f.cabin, f.fare].filter(Boolean).join(" · ")),
      fact("מקור", f.source),
      fact("נבדק", f.seen && !Number.isNaN(Date.parse(f.seen)) ? new Date(f.seen).toLocaleString("he-IL") : ""),
      fact("מצב המחיר", price ? (f.verified ? "אומת מול הספק" : "נצפה, עוד לא אומת") : ""),
    ) +
    (f.transfer ? '<p class="warn">צריך מעבר בין שדות תעופה.</p>' : "") +
    (f.note ? "<p>" + e(f.note) + "</p>" : "") +
    (f.link ? "<footer>" + ext(f.link, "בדיקה באתר הספק") + "</footer>" : "") +
    "</article>"
  );
}
const boards = { RO: "לינה בלבד", BB: "לינה וארוחת בוקר", HB: "חצי פנסיון", FB: "פנסיון מלא", AI: "הכול כלול" };
function hotelCard(h) {
  const nights = h.start && h.end ? Math.round((Date.parse(h.end) - Date.parse(h.start)) / 86400000) : 0;
  return (
    '<article class="resultCard">' +
    (h.photo ? '<img class="cardPhoto" loading="lazy" referrerpolicy="no-referrer" alt="' + e(h.name || "מלון") + '" src="' + e(h.photo) + '">' : "") +
    "<header><div><h3>" + e(h.name || "שם המלון לא התקבל") + "</h3>" +
    (h.stars ? '<span aria-label="' + h.stars + ' כוכבים">' + "★".repeat(Math.min(5, Math.round(h.stars))) + "</span>" : "") +
    (h.special ? ' <span class="tag">מבצע של הספק</span>' : "") +
    '</div><div class="cardPrice"><strong>' + e(h.amount && h.currency ? cardMoney(h.amount, h.currency) : "אין מחיר") + "</strong><small>" +
    (h.amount ? "לכל השהות" + (nights > 0 ? " · " + (nights === 1 ? "לילה אחד" : nights + " לילות") : "") : "") +
    "</small></div></header>" +
    facts(
      fact("עיר", h.city),
      fact("כניסה", h.start ? cardDay(h.start) : ""),
      fact("יציאה", h.end ? cardDay(h.end) : ""),
      fact("אורחים", h.party),
      fact("חדר", [h.rooms > 1 ? h.rooms + " חדרים" : "", h.room].filter(Boolean).join(" · ") || "לא צוין"),
      fact("מיטות", h.bed),
      fact("ארוחות", boards[h.board.toUpperCase()] || h.board || "לא צוין"),
      fact("ביטול", { "fully-refundable": "אפשרי לפי הספק", "non-refundable": "ללא החזר לפי הספק" }[h.cancel] || h.cancel || "לא צוין"),
      fact("מרחק מהמרכז", h.km ? h.km.toFixed(1) + " ק״מ בקו אווירי" : ""),
      fact("מקור", "Innstant"),
    ) +
    "</article>"
  );
}
const dayCard = (d) =>
  '<article class="resultCard"><header><div><h3>' + e([d.n ? "יום " + d.n : "", d.title].filter(Boolean).join(" · ")) + "</h3></div></header>" +
  (d.text ? "<p>" + e(d.text) + "</p>" : "") +
  facts(fact("אזור", d.place), fact("תחבורה", d.move)) +
  (d.spots.length ? '<div class="row">' + d.spots.map((s) => '<span class="tag">' + e(s) + "</span>").join("") + "</div>" : "") +
  "</article>";
const group = (title, shown, all, html) =>
  html ? "<h3>" + e(title) + " · " + (all > shown ? shown + " מתוך " + all : shown) + '</h3><div class="resultGrid">' + html + "</div>" : "";
function answerCards(r) {
  const k = r.cards;
  if (k)
    return (
      group("טיסות", k.flights.length, k.flightTotal, k.flights.map((f) => flightCard(f, k.party || 1)).join("")) +
      group("מלונות", k.hotels.length, k.hotelTotal, k.hotels.map(hotelCard).join("")) +
      group("מסלול", k.days.length, k.days.length, k.days.map(dayCard).join("")) +
      "<p>לפני הזמנה צריך לאמת מחיר, זמינות ותנאי ביטול.</p>" +
      (r.text ? '<details><summary>התשובה המלאה כטקסט</summary><p class="pre">' + e(r.text) + "</p></details>" : "")
    );
  if (r.kind === "brief" && r.brief)
    return '<div class="resultGrid"><article class="resultCard">' +
      facts(
        fact("יעד", r.brief.destination),
        fact("יציאה מ", r.brief.origin),
        fact("יציאה", r.brief.start && cardDay(r.brief.start)),
        fact("חזרה", r.brief.end && cardDay(r.brief.end)),
        fact("שדות תעופה", [r.brief.from, r.brief.to].filter(Boolean).join(" - ")),
      ) + '<p class="pre">' + e(r.text) + "</p></article></div>";
  return '<article class="resultCard"><p class="pre">' + e(r.text) + "</p></article>";
}
const answerState = (s) =>
  ({ completed: "הושלם", AI_DRAFT: "הושלם", reply: "התקבלה תשובה", ready: "מוכן", partial: "תוצאות חלקיות", PARTIAL_DRAFT: "תוצאות חלקיות", error: "החיפוש נכשל" })[s] || s;
function serviceResults() {
  return (
    (c.data.liveResults || [])
      .slice(0, 10)
      .map(
        (r, i) =>
          `<details class="answer" ${i === 0 ? "open" : ""}><summary><b>${e(r.label)}</b> · ${e(r.when)} <span class="tag">${e(answerState(r.status))}</span></summary>${answerCards(r)}${row(b("העתקה", "live:copy:" + i), ...(r.kind === "search" ? [b("העברה לסיכום המסלול", "live:route:" + i)] : r.kind === "brief" && r.brief ? [b("מילוי פרטי החיפוש", "live:fill:" + i)] : []))}<small>${e([r.source, r.ref].filter(Boolean).join(" · "))}</small></details>`,
      )
      .join("") || '<p class="sub">אין תשובות שמורות בתיק זה.</p>'
  );
}
// Number of children and the age of each child, the way Innstant takes them.
function kidsState(d) {
  const known = String(d.liveKids || "").split(",").map((s) => s.trim()).filter((s) => /^\d{1,2}$/.test(s) && +s <= 17);
  if (known.length) return { count: known.length, ages: known };
  const count = Math.max(0, Math.min(8, Number(d.kidCount) || 0));
  return { count, ages: listOf(d.kidAges).slice(0, count) };
}
function kidsFields() {
  const { count, ages } = kidsState(c.data),
    pick = (value, options) =>
      options.map(([v, t]) => '<option value="' + v + '" ' + (String(value ?? "") === String(v) ? "selected" : "") + ">" + t + "</option>").join("");
  return (
    '<label>מספר ילדים<select id="kidCount">' +
    pick(count, Array.from({ length: 9 }, (_, i) => [i, i === 0 ? "ללא ילדים" : i === 1 ? "ילד אחד" : i + " ילדים"])) +
    "</select></label>" +
    Array.from({ length: count }, (_, i) =>
      "<label>גיל ילד " + (i + 1) + '<select data-kid="' + i + '">' +
      pick(ages[i], [["", "בחירת גיל"], ...Array.from({ length: 18 }, (_, n) => [n, n === 0 ? "עד שנה" : n])]) +
      "</select></label>",
    ).join("")
  );
}
function saveKids(count, ages) {
  const d = c.data;
  d.kidCount = String(count);
  d.kidAges = Array.from({ length: count }, (_, i) => String(ages[i] ?? ""));
  // A search or a synced Trip only ever sees a full list of ages.
  d.liveKids = count && d.kidAges.every((a) => a !== "") ? d.kidAges.join(",") : "";
  c.updated = Date.now();
  save();
}
document.addEventListener("change", (ev) => {
  const el = ev.target;
  if (!ready || (el.id !== "kidCount" && el.dataset?.kid === undefined)) return;
  const now = kidsState(c.data);
  if (el.id === "kidCount") {
    saveKids(Number(el.value), now.ages);
    const box = $("kidsBox");
    if (box) box.innerHTML = kidsFields();
    (document.querySelector("[data-kid]") || $("kidCount"))?.focus();
  } else {
    const ages = Array.from({ length: now.count }, (_, i) => now.ages[i] ?? "");
    ages[Number(el.dataset.kid)] = el.value;
    saveKids(now.count, ages);
  }
});
