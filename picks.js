"use strict";
// Work on the answer cards: filter, sort, compare, choose, create a client document.
// Everything here uses results that are already saved in the case. It never starts a search.
const cardKinds = { flights: "טיסות", hotels: "מלונות", places: "אטרקציות ומסעדות", others: "ספק חיצוני", days: "מסלול" };
const emptyView = () => ({ sort: "", max: 0, cur: "", stops: "", bag: false, exact: false, stars: 0, board: false, refund: false, table: false });
let cardView = emptyView(),
  viewCase = "",
  pickQueue = Promise.resolve();
const viewNow = () => {
  if (viewCase !== c?.id) {
    viewCase = c?.id;
    cardView = emptyView();
  }
  return cardView;
};
function cardId(kind, card) {
  let h = 5381;
  const { seen, ...stable } = card;
  for (const ch of kind + JSON.stringify(stable)) h = ((h * 33) ^ ch.codePointAt(0)) >>> 0;
  return kind + "-" + h.toString(36);
}
// The amount for the whole party, or null when the supplier did not say enough.
function cardPrice(kind, card, party) {
  if (!card.amount || !card.currency) return null;
  const each = kind === "flights" && ["per_traveler", "per_person"].includes(card.basis);
  return { n: each ? card.amount * party : card.amount, cur: card.currency };
}
const outbound = (f) => (f.split > 0 ? f.legs.slice(0, f.split) : f.legs);
const stopsOf = (f) => Math.max(outbound(f).length - 1, f.split > 0 ? f.legs.length - f.split - 1 : 0);
const flying = (f) => (f.legs.length && f.legs.every((s) => s[6]) ? f.legs.reduce((n, s) => n + s[6], 0) : Infinity);
function viewCards(kind, cards, party, v = viewNow()) {
  const shown = cards.filter((k) => {
    if (kind === "flights") {
      if (v.stops !== "" && (!k.legs.length || stopsOf(k) > Number(v.stops))) return false;
      if (v.bag && !/^כלול/.test(bagText(k).checked)) return false;
      if (v.exact && !k.exact) return false;
    }
    if (kind === "hotels") {
      if (v.stars && !(k.stars >= v.stars)) return false;
      if (v.board && !["BB", "HB", "FB", "AI"].includes(k.board.toUpperCase())) return false;
      if (v.refund && k.cancel !== "fully-refundable") return false;
    }
    if (v.max && ["flights", "hotels"].includes(kind)) {
      const p = cardPrice(kind, k, party);
      // An unknown price or another currency cannot be compared, so it is hidden and counted.
      if (!p || (v.cur && p.cur !== v.cur) || p.n > v.max) return false;
    }
    return true;
  });
  const rank = {
    price: (k) => cardPrice(kind, k, party)?.n ?? Infinity,
    time: (k) => (kind === "flights" ? flying(k) : 0),
    early: (k) => (kind === "flights" ? Date.parse(k.legs[0]?.[2]) || Infinity : 0),
    stars: (k) => (kind === "hotels" ? -(k.stars || 0) : kind === "places" ? -(k.rating || 0) : 0),
    near: (k) => (kind === "hotels" ? (k.km ?? Infinity) : 0),
  }[v.sort];
  if (!rank || !["flights", "hotels", "places"].includes(kind)) return shown;
  // Amounts in different currencies are grouped, never converted.
  // An unknown price is always last.
  const cur = (k) => (v.sort === "price" ? cardPrice(kind, k, party)?.cur || "zzzz" : "");
  return shown
    .map((k, i) => [k, i, rank(k), cur(k)])
    .sort((a, z) => (a[3] < z[3] ? -1 : a[3] > z[3] ? 1 : 0) || (a[2] === z[2] ? a[1] - z[1] : a[2] < z[2] ? -1 : 1))
    .map((r) => r[0]);
}
const caseCards = () => (c?.data.liveResults || []).filter((r) => r.cards).map((r) => r.cards);
const hasCards = (kind) => caseCards().some((k) => k[kind]?.length);
const picksOf = (x = c) => (x.data.picks ||= []);
const isPicked = (id) => (c.data.picks || []).some((p) => p.id === id);
function pickButton(kind, card) {
  const id = cardId(kind, card),
    on = isPicked(id);
  return `<button type="button" class="pick ${on ? "on" : ""}" aria-pressed="${on}" data-act="pick:toggle:${id}">${on ? "✓ נבחר" : "בחירה לתיק"}</button>`;
}
function viewBar() {
  const v = viewNow(),
    f = hasCards("flights"),
    h = hasCards("hotels"),
    p = hasCards("places");
  if (!f && !h && !p) return pickBar();
  const sel = (key, title, list) =>
    `<label>${title}<select data-view="${key}">${list.map(([a, t]) => `<option value="${a}" ${String(v[key] || "") === a ? "selected" : ""}>${t}</option>`).join("")}</select></label>`;
  const chip = (key, title) =>
    `<button type="button" class="chip ${v[key] ? "on" : ""}" aria-pressed="${!!v[key]}" data-act="view:${key}">${title}</button>`;
  const curs = [...new Set(caseCards().flatMap((k) => [...(k.flights || []), ...(k.hotels || [])]).map((k) => k.currency).filter(Boolean))];
  return (
    '<div class="viewBar" role="group" aria-label="סינון ומיון התוצאות">' +
    sel("sort", "מיון", [["", "סדר הספק"], ["price", "מחיר נמוך"], ...(f ? [["time", "זמן טיסה קצר"], ["early", "המראה מוקדמת"]] : []), ...(h ? [["near", "קרוב למרכז"]] : []), ...(h || p ? [["stars", "דירוג גבוה"]] : [])]) +
    (f ? sel("stops", "עצירות", [["", "הכול"], ["0", "ישיר בלבד"], ["1", "עד עצירה אחת"]]) : "") +
    (h ? sel("stars", "כוכבים", [["", "הכול"], ["3", "3 ומעלה"], ["4", "4 ומעלה"], ["5", "5"]]) : "") +
    (curs.length
      ? `<label>מחיר עד<input type="number" min="0" inputmode="numeric" data-view="max" value="${v.max || ""}"></label>` +
        (curs.length > 1 ? sel("cur", "מטבע", curs.map((s) => [s, s])) : `<span class="tag">${e(curs[0])}</span>`)
      : "") +
    (f ? chip("bag", "כולל מזוודה") + chip("exact", "מתאים לבקשה") : "") +
    (h ? chip("board", "כולל ארוחת בוקר") + chip("refund", "ביטול ללא דמי ביטול") : "") +
    chip("table", v.table ? "תצוגת כרטיסים" : "טבלת השוואה") +
    b("ניקוי מסננים", "view:reset") +
    "</div>" +
    (clerkFrame() ? '<small>אפשר גם לבקש מהעוזר: ״רק ישירות״, ״עד 500 אירו״, ״מיין לפי מחיר״.</small>' : "") +
    pickBar()
  );
}
const pickBar = () => {
  const n = c.data.picks?.length || 0;
  return n
    ? `<div class="pickBar" role="status"><b>${n === 1 ? "פריט אחד נבחר לתיק" : n + " פריטים נבחרו לתיק"}</b>${row(b("יצירת מסמך", "pick:doc", "main"), b("הצגת הבחירות", "pick:show"))}</div>`
    : "";
};
function redrawAnswers() {
  for (const el of document.querySelectorAll("[data-answers]")) {
    const open = [...el.querySelectorAll("details.answer")].map((d) => d.open);
    el.innerHTML = answersHTML();
    el.querySelectorAll("details.answer").forEach((d, i) => (d.open = open[i] ?? d.open));
    translateUI(el);
  }
  const panel = $("picksPanel");
  if (panel) panel.innerHTML = picksBody();
}
function setView(key, value) {
  const v = viewNow();
  if (key === "reset") cardView = emptyView();
  else if (["bag", "exact", "board", "refund", "table"].includes(key)) v[key] = !v[key];
  else if (key === "max" || key === "stars") v[key] = Math.max(0, Number(value) || 0);
  else if (["sort", "stops", "cur"].includes(key)) v[key] = String(value ?? "");
  if (key === "max" && v.max && !v.cur) v.cur = firstCurrency();
  redrawAnswers();
}
const firstCurrency = () => {
  for (const k of caseCards()) for (const x of [...(k.flights || []), ...(k.hotels || [])]) if (x.currency) return x.currency;
  return "";
};
document.addEventListener("change", (ev) => {
  const key = ev.target?.dataset?.view;
  if (ready && key) setView(key, ev.target.value);
});
/** A view change asked for in words. Null means that the assistant should answer instead. */
function viewCommand(raw) {
  const t = String(raw || "").trim().toLowerCase();
  if (!ready || !t || t.length > 90 || /[?]|\d{1,2}[./]\d{1,2}|חפש|מצא|search|find|ищи|найди/.test(t)) return null;
  const open = t.match(/^(?:פתח|פתחי|תפתח|תפתחי|עבור ל|עברי ל|open|открой)\s*(?:את\s+)?(?:ה)?(.{2,40})$/);
  if (open) {
    const hits = modules.filter((k) => allowed(k) && k !== "assistant" && labels[k].toLowerCase().split("|").slice(1).some((s) => s === open[1] || s === "ה" + open[1]));
    const near = hits.length ? hits : modules.filter((k) => allowed(k) && k !== "assistant" && labels[k].toLowerCase().includes(open[1]));
    if (near.length !== 1) return null;
    openTool(near[0]);
    return "פתחתי את " + nameOf(near[0]) + ".";
  }
  if (!/^(רק|הצג|הציגי|תציג|תראה|הראה|הראי|סנן|סנני|תסנן|מיין|מייני|תמיין|עד|עם|ללא|בלי|נקה|נקי|אפס|show|only|sort|filter|clear|покажи|только|сортир)/.test(t)) return null;
  if (!caseCards().length) return null;
  const v = viewNow(),
    before = JSON.stringify(v);
  if (/(נקה|נקי|אפס|ללא|בלי|clear).*(מסננ|סינון|filter)|הצ(ג|יגי) הכו?ל|show all/.test(t)) {
    cardView = emptyView();
    redrawAnswers();
    return "המסננים נוקו. כל התוצאות מוצגות.";
  }
  const f = hasCards("flights"),
    h = hasCards("hotels"),
    stops = t.match(/(\d)\s*עציר/);
  if (f && /ישיר|direct|прям/.test(t)) v.stops = "0";
  else if (f && (stops || /עצירה אחת|one stop/.test(t))) v.stops = stops ? stops[1] : "1";
  if (f && /מזווד|כבודה|bag|багаж/.test(t)) v.bag = true;
  if (f && /מתאים|מדויק|exact/.test(t)) v.exact = true;
  const stars = t.match(/(\d)\s*(?:כוכב|star|зв)/);
  if (h && stars) v.stars = Number(stars[1]);
  if (h && /בוקר|breakfast|завтрак/.test(t)) v.board = true;
  if (h && /ביטול|החזר|refund|отмен/.test(t)) v.refund = true;
  const max = t.match(/(?:עד|מתחת ל-?|under|до)\s*-?\s*([\d,]{2,9})(?!\s*(?:כוכב|עציר|star))\s*(€|אירו|יורו|euro?|\$|דולר|usd|₪|שקל|ש״ח|ils|£|פאונד|gbp)?/);
  if (max && (f || h)) {
    v.max = Number(max[1].replaceAll(",", ""));
    const cur = max[2] || "";
    v.cur = /€|רו|eur/.test(cur) ? "EUR" : /\$|דולר|usd/.test(cur) ? "USD" : /₪|ש|ils/.test(cur) ? "ILS" : /£|פאונד|gbp/.test(cur) ? "GBP" : firstCurrency();
  }
  if (/זול|מחיר|cheap|price|дешев|цен/.test(t) && !max) v.sort = "price";
  if (f && /מהיר|קצר|fast/.test(t)) v.sort = "time";
  if (f && /מוקדם|early/.test(t)) v.sort = "early";
  if (h && /מרכז|קרוב|near|центр/.test(t)) v.sort = "near";
  if (h && !stars && /דירוג|rating/.test(t)) v.sort = "stars";
  if (/טבל|השווא|table|таблиц/.test(t)) v.table = true;
  if (/כרטיס|cards|карточ/.test(t)) v.table = false;
  if (JSON.stringify(v) === before) return null;
  if (!document.querySelector("[data-answers]")) go("search");
  redrawAnswers();
  let all = 0,
    now = 0;
  for (const k of caseCards())
    for (const kind of ["flights", "hotels", "places"]) {
      all += k[kind]?.length || 0;
      now += viewCards(kind, k[kind] || [], k.party || 1).length;
    }
  return "עדכנתי את התצוגה. מוצגות " + now + " מתוך " + all + " תוצאות. לא הופעל חיפוש חדש.";
}
const stopText = (n) => (n === 0 ? "ישיר" : n === 1 ? "עצירה אחת" : n + " עצירות");
function cardTable(kind, cards, party) {
  const price = (k) => {
    const p = cardPrice(kind, k, party);
    return p ? cardMoney(p.n, p.cur) : "אין מחיר";
  };
  const head = { flights: ["חברה", "הלוך", "חזור", "עצירות", "מזוודה", "מחיר"], hotels: ["מלון", "כוכבים", "חדר", "ארוחות", "ביטול", "מחיר"], places: ["שם", "סוג", "אזור", "דירוג"] }[kind];
  const span = (legs) => (legs.length ? cardDay(legs[0][2]) + " " + cardTime(legs[0][2]) + " - " + cardTime(legs.at(-1)[3]) : "");
  const cells = (k) =>
    kind === "flights"
      ? [flightNames(k), span(outbound(k)), k.split > 0 ? span(k.legs.slice(k.split)) : "", stopText(stopsOf(k)), bagText(k).checked, price(k)]
      : kind === "hotels"
        ? [k.name, k.stars || "", k.room, boards[k.board.toUpperCase()] || k.board, cancelText(k.cancel), price(k)]
        : [k.name, k.type, [k.area, k.city].filter(Boolean).join(", "), k.rating || ""];
  return `<div class="viewTable"><table><thead><tr>${head.map((t) => `<th scope="col">${t}</th>`).join("")}<th scope="col">בחירה</th></tr></thead><tbody>${cards
    .map((k) => `<tr>${cells(k).map((t) => `<td><bdi>${e(t || "לא צוין")}</bdi></td>`).join("")}<td>${pickButton(kind, k)}</td></tr>`)
    .join("")}</tbody></table></div>`;
}
// What a saved Trip keeps about a chosen card. The same fields the search pages save.
function pickSnapshot(p) {
  const k = p.card;
  if (p.kind === "flights") {
    const price = cardPrice("flights", k, p.party);
    return {
      carrier: flightNames(k),
      segments: k.legs.map((s) => ({ origin_iata: s[0], destination_iata: s[1], departure_at: s[2], arrival_at: s[3], flight_number: s[4], airline_name: s[5] })),
      ...(price ? { [k.verified ? "amount" : "observed_amount"]: price.n, [k.verified ? "currency" : "observed_currency"]: price.cur } : {}),
      baggage: "כבודת יד: " + bagText(k).carry + " · מזוודה: " + bagText(k).checked,
      source_provider: k.source,
      source_status: k.verified ? "verified" : "observed",
      ...(k.link ? { booking_url: k.link } : {}),
    };
  }
  if (p.kind === "hotels")
    return {
      name: k.name, city: k.city, stars: k.stars, check_in: k.start, check_out: k.end, room_name: k.room, meal_plan: k.board, cancellation_policy: k.cancel,
      ...(k.amount && k.currency ? { observed_amount: k.amount, observed_currency: k.currency } : {}),
      source_provider: "Innstant", source_status: "observed",
    };
  if (p.kind === "places") return { name: k.name, city: k.city, area: k.area, category: k.type, source_provider: k.source };
  return { name: [k.n ? "יום " + k.n : "", k.title].filter(Boolean).join(" · "), city: k.place };
}
const pickService = (p) => (p.kind === "places" ? p.card.service || "attractions" : p.kind === "days" ? "itinerary" : p.kind);
async function sendPick(x, p, on) {
  // A record from the office's own supplier has no known service, so it stays in the case.
  if (!clerkFrame() || !linkable() || p.kind === "others") return;
  const trip = linkOf(x)?.trip || (on ? await ensureTrip(x) : null);
  if (!trip) return;
  const body = on
    ? { type: "select_item", service: pickService(p), selectionId: "hub-" + p.id, providerItemId: "hub-" + p.id, provider: p.card.source || (p.kind === "hotels" ? "Innstant" : ""), itemSnapshot: pickSnapshot(p) }
    : { type: "remove_item", service: pickService(p), selectionId: "hub-" + p.id };
  for (let i = 0; ; i++) {
    const res = await fetch("/api/trips/" + encodeURIComponent(trip) + "/workspace", {
      method: "PATCH", credentials: "same-origin", cache: "no-store",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    if (res.ok) return true;
    // Another save of the same Trip came first. Read again and try once more.
    if (res.status !== 409 || i) throw Error("trip_save_failed");
    await new Promise((r) => setTimeout(r, 400));
  }
}
function togglePick(id) {
  const x = c,
    list = picksOf(x),
    at = list.findIndex((p) => p.id === id);
  let p, on;
  if (at >= 0) {
    p = list.splice(at, 1)[0];
    on = false;
  } else {
    if (list.length >= 20) return showToast("אפשר לבחור עד 20 פריטים בתיק.");
    for (const r of caseCards()) {
      const kind = id.split("-")[0],
        card = (r[kind] || []).find((k) => cardId(kind, k) === id);
      if (card) p = { id, kind, card: structuredClone(card), party: r.party || 1, when: new Date().toISOString() };
      if (p) break;
    }
    if (!p) return;
    list.push(p);
    on = true;
  }
  x.updated = Date.now();
  save();
  redrawAnswers();
  pickQueue = pickQueue
    .then(() => sendPick(x, p, on))
    .then((sent) => showToast(on ? (sent ? "נשמר בתיק ובטיול השמור" : "נשמר בתיק") : "הוסר מהתיק"))
    // The case keeps the choice either way. Say clearly that the Trip does not have it.
    .catch(() => showToast(on ? "נשמר בתיק. עוד לא נשמר בטיול: בדקו שיש יעד ותאריכים." : "הוסר מהתיק, אבל עוד מופיע בטיול. נסו שוב."));
}
function picksHTML(list, client) {
  return Object.keys(cardKinds)
    .map((kind) => {
      const items = list.filter((p) => p.kind === kind);
      return items.length
        ? `<h3>${cardKinds[kind]}</h3><div class="resultGrid">${items.map((p) => (kind === "flights" ? flightCard(p.card, p.party, client) : kind === "hotels" ? hotelCard(p.card, client) : kind === "places" ? placeCard(p.card, client) : kind === "others" ? otherCard(p.card, client) : dayCard(p.card, client))).join("")}</div>`
        : "";
    })
    .join("");
}
const picksBody = () => {
  const list = c.data.picks || [],
    docs = c.data.docs || [];
  return (
    (list.length
      ? row(b("יצירת מסמך מהבחירות", "pick:doc", "main")) + picksHTML(list)
      : "<p>עוד לא נבחרו כרטיסים. בחרו טיסה או מלון במסך החיפוש.</p>" + row(nav("search"))) +
    (docs.length ? "<h3>מסמכים שנוצרו</h3>" + docs.map((d) => line(d.title + " · " + d.when + (d.disclosure ? " · עם גילוי נאות" : " · ללא גילוי נאות"), b("פתיחה", "pick:open:" + d.id) + b("מחיקה", "pick:drop:" + d.id))).join("") : "")
  );
};
const picksPanel = () => box("בחירות ומסמכים ללקוח", '<div id="picksPanel" class="stack">' + picksBody() + "</div>");
const docStyle =
  "@page{size:A4;margin:14mm}body{font:15px/1.6 Arial,sans-serif;color:#16243a;direction:rtl;margin:0;padding:18px}h1{font-size:25px;margin:6px 0}h2{font-size:19px}h3{color:#0a5a6c;margin:18px 0 8px}.docHead{border-bottom:3px solid #0a5a6c;margin-bottom:14px;padding-bottom:10px}.resultCard{border:1px solid #cbd6e2;border-radius:12px;padding:14px;margin:0 0 12px;break-inside:avoid;page-break-inside:avoid}.resultCard h3{margin:0;color:#16243a;font-size:17px}.cardPrice strong{font-size:20px;color:#0a5a6c}.cardPrice small,small{color:#52647a}.cardPrice small,.between span{margin-inline-start:9px}.cardPhoto{max-width:100%;height:150px;object-fit:cover;border-radius:8px}.cardLeg{background:#f1f6f9;border-radius:8px;padding:10px;margin:8px 0}.cardLeg ul{margin:4px 0;padding:0;list-style:none;font-size:13px}.cardRoute{display:flex;gap:18px;align-items:center;justify-content:flex-end}.cardRoute strong{display:block;font-size:19px}.cardRoute i{flex:1;border-top:2px solid #a9bccd}.cardFacts{margin:8px 0}.cardFacts div{display:inline-block;min-width:135px;margin:0 0 7px 18px;vertical-align:top}.cardFacts dt{font-size:12px;color:#52647a}.cardFacts dd{margin:0;font-weight:bold}.tag{border:1px solid #cbd6e2;border-radius:20px;padding:1px 9px;margin-left:5px;font-size:13px}.commercial-disclosure{break-before:page;page-break-before:always}.commercial-disclosure p{line-height:1.5;overflow-wrap:anywhere}@media print{body{padding:0}}";
function docHTML(d, disclosure = "") {
  const dates = [c.data.liveStart, c.data.liveEnd].filter(Boolean).map(cardDay).join(" - ");
  return (
    '<!doctype html><html dir="rtl" lang="he"><head><meta charset="utf-8"><title>' + e(d.title) + "</title><style>" + docStyle + '</style></head><body><header class="docHead"><b>' +
    e(state.office.name) + "</b><h1>" + e(d.title) + "</h1><div>" +
    e([c.v.q3Client || c.v.clientName, c.data.liveDest || c.v.fDestination, dates].filter(Boolean).join(" · ")) +
    "</div></header>" + picksHTML(d.picks, { price: d.price }) +
    (d.price ? "" : total(c) > 0 ? "<h3>מחיר כולל</h3><p><strong>" + e(money(total(c))) + "</strong></p>" : "") +
    "<p><small>הפרטים, המחירים והזמינות אינם הזמנה. הם יאומתו מול הספק לפני ההזמנה.</small></p><p>" + e(state.agentName || "") + "</p>" +
    (disclosure ? '<section class="commercial-disclosure"><h2>גילוי נאות</h2>' + disclosure + "</section>" : "") +
    "</body></html>"
  );
}
const pickLabel = (p) =>
  p.kind === "flights"
    ? [flightNames(p.card), p.card.legs.map((s) => s[0]).concat(p.card.legs.at(-1)?.[1] || []).join(" - "), p.card.legs.map((s) => s[4]).filter(Boolean).join(", "), p.card.legs[0]?.[2]?.replace("T", " ")].filter(Boolean).join(" · ")
    : p.kind === "hotels"
      ? [p.card.name, p.card.city, p.card.room, [p.card.start, p.card.end].filter(Boolean).join(" עד ")].filter(Boolean).join(" · ")
      : p.card.name || p.card.title || "";
async function disclosureFor(list) {
  const pick = (test) => list.filter(test).map(pickLabel).join(" · ").slice(0, 3000);
  const res = await fetch("/api/agent/travel-hub/disclosure", {
    method: "POST", credentials: "same-origin", cache: "no-store",
    headers: { "Content-Type": "application/json", "X-Brichka-Hub": "1" },
    body: JSON.stringify({
      flights: pick((p) => p.kind === "flights"), hotels: pick((p) => p.kind === "hotels"), itinerary: pick((p) => p.kind === "days"),
      attractions: pick((p) => p.kind === "places" && pickService(p) === "attractions"), restaurants: pick((p) => p.kind === "places" && pickService(p) === "restaurants"),
    }),
  });
  const out = await res.json().catch(() => null);
  if (!res.ok || !out?.html) throw Error("הגילוי הנאות לא נטען. המסמך לא נוצר. נסו שוב.");
  return out.html;
}
let openDoc = null;
const docRules = () => ({ title: $("docTitle").value.trim().slice(0, 120) || "הצעת נסיעה", price: $("docPrice").checked, disclosure: $("docDisc").checked });
async function drawDoc() {
  const d = openDoc;
  if (!d) return;
  Object.assign(d, docRules());
  $("notice").textContent = "מכינים את המסמך…";
  d.html = "";
  const mine = (d.turn = (d.turn || 0) + 1);
  try {
    const text = d.disclosure ? (d.legal ||= await disclosureFor(d.picks)) : "";
    if (openDoc !== d || mine !== d.turn) return;
    d.html = docHTML(d, text);
    $("docView").srcdoc = d.html;
    $("notice").textContent = "";
  } catch (err) {
    if (openDoc === d && mine === d.turn) $("notice").textContent = err.message;
  }
}
function docDialog(saved) {
  const list = saved?.picks || c.data.picks || [];
  if (!list.length) return showToast("בחרו קודם כרטיס אחד לפחות.");
  const dest = c.data.liveDest || c.v.fDestination || "";
  openDoc = { id: saved?.id, picks: structuredClone(list) };
  modal(
    "מסמך ללקוח",
    `<label>כותרת<input id="docTitle" maxlength="120" value="${e(saved?.title || "הצעת נסיעה" + (dest ? " ל" + dest : ""))}"></label>
<label class="check"><input type="checkbox" id="docDisc" ${saved && !saved.disclosure ? "" : "checked"}> לצרף גילוי נאות</label>
<label class="check"><input type="checkbox" id="docPrice" ${(saved ? saved.price : !(total(c) > 0)) ? "checked" : ""}> להציג את מחירי הספק</label>
<small>בלי גילוי נאות המסמך מיועד לשימוש פנימי. בלי מחירי ספק יופיע המחיר מהצעת המחיר, אם יש.</small>` +
      row(b("PDF / הדפסה", "pick:pdf", "main"), b("הורדת Word", "pick:word"), b("שמירה בתיק", "pick:keep")) +
      '<iframe id="docView" class="docView" title="תצוגת המסמך" sandbox="allow-same-origin allow-modals"></iframe>',
  );
  for (const id of ["docTitle", "docDisc", "docPrice"]) $(id).onchange = drawDoc;
  return drawDoc();
}
async function pickAction(k, id) {
  if (k === "toggle") return togglePick(id);
  if (k === "show") return go("docs");
  if (k === "doc") return docDialog();
  if (k === "open") return docDialog((c.data.docs || []).find((d) => d.id === id));
  if (k === "drop") {
    if (!confirm("למחוק את המסמך מהתיק?")) return;
    c.data.docs = (c.data.docs || []).filter((d) => d.id !== id);
    c.updated = Date.now();
    save();
    return redrawAnswers();
  }
  const d = openDoc;
  if (!d) return;
  // The title may still be focused, so the last edit is read here too.
  const now = docRules();
  if (!d.html || now.title !== d.title || now.price !== d.price || now.disclosure !== d.disclosure) await drawDoc();
  if (!d.html) return;
  if (k === "pdf") {
    const w = $("docView").contentWindow;
    if (w.document.readyState !== "complete" || !w.document.querySelector(".docHead")) await new Promise((r) => { $("docView").onload = r; setTimeout(r, 3000); });
    w.focus();
    return w.print();
  }
  if (k === "word")
    return download(d.title.replace(/[^\p{L}\p{N}_ -]+/gu, "").trim().replace(/\s+/g, "-") + (d.disclosure ? "" : "-פנימי") + ".doc", "\uFEFF" + d.html, "application/msword");
  if (k === "keep") {
    const entry = { id: d.id || uid(), title: d.title, price: d.price, disclosure: d.disclosure, picks: d.picks, when: new Date().toLocaleString("he-IL") };
    d.id = entry.id;
    c.data.docs = [entry, ...(c.data.docs || []).filter((x) => x.id !== entry.id)].slice(0, 6);
    c.updated = Date.now();
    save();
    await flushCloud();
    redrawAnswers();
    $("notice").textContent = "המסמך נשמר בתיק.";
  }
}
