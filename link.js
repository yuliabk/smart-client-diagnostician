"use strict";
// Two-way link between the open case and a saved Trip in Travel Agent Bot.
// The server compares three versions: last agreed, this case, and the Trip.
const linkFields = {
  destination: "יעד",
  origin: "עיר יציאה",
  from: "שדה יציאה",
  to: "שדה נחיתה",
  start: "יציאה",
  end: "חזרה",
  adults: "מבוגרים",
  ages: "גילאי ילדים",
  currency: "מטבע",
  name: "שם הלקוח",
  phone: "טלפון",
  email: "דוא״ל",
};
const linkErrors = {
  trip_unavailable: "הטיול שייך לסוכן אחר או שאינו זמין.",
  trip_archived: "הטיול בארכיון. החזירו אותו לפעיל כדי לסנכרן.",
  trip_busy: "הטיול התעדכן עכשיו. ננסה שוב בעוד רגע.",
  invalid_dates: "תאריך החזרה מוקדם מתאריך היציאה.",
  missing_facts: "כדי להמשיך חסרים יעד, יציאה או חזרה.",
  link_disabled: "החיבור לטיולים מושהה כרגע.",
};
const linkNotes = new Map(),
  linkSent = new Map();
// Cases with a supplier search under way. The Trip must not change until its results are saved.
const linkHold = new Set();
let linkBusy = false,
  linkTimer,
  linkAsked = "";
const linkable = () => clerkFrame() && mode === "cloud" && ready && !blocked;
const linkOf = (x) => x.data.link || null;
const linkReady = (f) =>
  Boolean(f.destination && f.start && f.end && f.end >= f.start);
async function linkCall(body) {
  const r = await fetch("/api/agent/travel-hub/link", {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
    headers: { "Content-Type": "application/json", "X-Brichka-Hub": "1" },
    body: JSON.stringify(body),
  });
  const out = await r.json().catch(() => null);
  if (!r.ok || !out)
    throw Error(linkErrors[out?.error] || "החיבור לטיול לא זמין כרגע.");
  return out;
}
function linkFacts(x) {
  const d = x.data,
    v = x.v,
    party = String(v.fComposition || v.bfComposition || "").trim(),
    simple = party.match(/^(?:זוג|יחיד|([1-9]) מבוגרים)$/);
  return Object.fromEntries(
    Object.entries({
      destination: d.liveDest || v.fDestination || v.bfDestination,
      origin: d.liveOrigin,
      from: d.liveFrom,
      to: d.liveTo,
      start: tripStart(x),
      end: tripEnd(x),
      adults:
        d.liveAdults ||
        (simple ? simple[1] || (party === "זוג" ? "2" : "1") : ""),
      // "none" is a choice of no children. An empty value only means that nobody said yet.
      ages: d.liveKids || (d.kidCount === "0" ? "none" : ""),
      currency: d.liveCurrency,
      name: v.clientName || v.bfName,
      phone: v.clientPhone || v.bfPhone,
      email: d.customerEmail,
    })
      .map(([k, val]) => [k, String(val ?? "").trim()])
      .filter(([, val]) => val),
  );
}
const linkDates = (a, z) =>
  [a, z]
    .filter(Boolean)
    .map((t) => t.split("-").reverse().join("/"))
    .join(" - ") +
  (a && z && z > a
    ? " · " + (Date.parse(z) - Date.parse(a)) / 86400000 + " לילות"
    : "");
// Puts agreed values into a case. Returns true only when something really changed.
function applyLinkFacts(x, facts) {
  const before = linkFacts(x),
    d = x.data,
    v = x.v,
    old = linkDates(before.start, before.end);
  let changed = false;
  const both = (val, prev, ...keys) => {
    for (const k of keys) if (!v[k] || v[k] === prev) v[k] = val;
  };
  for (const [k, val] of Object.entries(facts)) {
    if (!val || val === before[k]) continue;
    changed = true;
    if (k === "destination") {
      d.liveDest = val;
      both(val, before[k], "fDestination", "bfDestination", "a7Dest", "icsDest");
    } else if (k === "start") d.liveStart = v.icsDepart = val;
    else if (k === "end") d.liveEnd = v.icsReturn = val;
    else if (k === "name")
      both(val, before[k], "clientName", "bfName", "q3Client", "icsClient");
    else if (k === "phone") both(val, before[k], "clientPhone", "bfPhone");
    else if (k === "email") {
      if (!d.recipient || d.recipient === before[k]) d.recipient = val;
      d.customerEmail = val;
    } else if (k === "ages") {
      d.liveKids = val === "none" ? "" : val;
      d.kidAges = val === "none" ? [] : val.split(",");
      d.kidCount = String(d.kidAges.length);
    } else
      d[
        {
          origin: "liveOrigin",
          from: "liveFrom",
          to: "liveTo",
          adults: "liveAdults",
          currency: "liveCurrency",
        }[k]
      ] = val;
  }
  if (facts.start !== before.start || facts.end !== before.end)
    both(linkDates(tripStart(x), tripEnd(x)), old, "bfDates", "fDates", "a7Dates");
  return changed;
}
const typing = () =>
  /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || "") ||
  $("pop").open;
async function syncLink(x, { create = false, choice, trip } = {}) {
  if (!linkable() || linkBusy || (!linkOf(x) && !create && !trip)) return;
  if (linkHold.has(x.id)) return;
  linkBusy = true;
  const office = remote.office.id;
  try {
    const link = trip ? { trip, base: {} } : linkOf(x) || { trip: x.id, base: {} };
    const facts = linkFacts(x);
    const out = await linkCall({
      op: "sync",
      tripId: link.trip,
      caseId: x.id,
      base: link.base,
      facts,
      create: create && !linkOf(x) && !trip,
      choice,
    });
    if (remote?.office.id !== office || !db.cases.includes(x)) return;
    linkSent.set(x.id, JSON.stringify(facts));
    const newer = JSON.stringify(linkFacts(x)) !== JSON.stringify(facts);
    linkNotes.set(x.id, { conflicts: out.conflicts, search: out.needsSearch,
      text: out.clientSaved ? "" : "כרטיס הלקוח לא עודכן. ייתכן שהטלפון או המייל שמורים אצל לקוח אחר." });
    // Someone kept typing while the answer was on its way. The next round handles it.
    if (newer || (x === c && typing() && !choice && !trip && Object.keys(out.facts).some((k) => out.facts[k] !== facts[k]))) {
      if (!linkOf(x)) {
        x.data.link = { trip: link.trip, base: {} };
        save();
      }
      return queueLink(newer ? 2000 : 15000);
    }
    const changed = applyLinkFacts(x, out.facts);
    const next = { trip: link.trip, base: out.base };
    const linked = JSON.stringify(linkOf(x)) !== JSON.stringify(next);
    x.data.link = next;
    if (changed || linked) {
      x.updated = Date.now();
      linkSent.set(x.id, JSON.stringify(linkFacts(x)));
      if (x === c && changed) {
        hydrate();
        go(current, false);
      } else save();
    }
    if (x === c && out.conflicts.length) {
      const sign = x.id + JSON.stringify(out.conflicts);
      if (sign !== linkAsked && !typing()) {
        linkAsked = sign;
        askLink(x);
      }
    }
  } catch (err) {
    linkNotes.set(x.id, { conflicts: [], error: err.message });
    if (choice || trip) throw err;
  } finally {
    linkBusy = false;
    paintLink();
  }
}
// Makes sure the case has its Trip, without asking the agent for anything. Returns the Trip id or null.
async function ensureTrip(x) {
  if (!linkable() || x.data.linkOff) return null;
  for (let i = 0; linkBusy && i < 40; i++) await new Promise((r) => setTimeout(r, 200));
  if (!linkOf(x) && !linkReady(linkFacts(x))) return null;
  await syncLink(x, { create: true });
  const err = linkNotes.get(x.id)?.error;
  if (err) throw Error(err);
  return linkOf(x)?.trip || null;
}
// One way to the bot, always in the same window: to this case's Trip, or to the workspace when there is no Trip yet.
let leaving = false;
async function openInBot(service, path) {
  if (!clerkFrame()) return window.open(botSite + "/agent", "_blank", "noopener");
  if (leaving) return;
  leaving = true;
  try {
    save();
    await flushCloud();
    showToast("שומרים ועוברים לחיפוש…");
    const trip = await ensureTrip(c);
    // The new link itself is part of the case, so it is saved before leaving.
    await flushCloud();
    parent.location.assign(
      parent.location.origin +
        (!trip
          ? path || "/agent"
          : service
            ? "/book?continue=" + encodeURIComponent(trip) + "&add=" + encodeURIComponent(service)
            : "/dashboard/trips/" + encodeURIComponent(trip)),
    );
  } catch (err) {
    showToast(err.message);
  } finally {
    leaving = false;
  }
}
// The site around the office shows the menu and the AI assistant. It gets the list of tools and the trip facts
// of the open case. The client's name, phone and mail stay in the office.
let toldTrip;
function tellSite() {
  if (!clerkFrame() || !c || !["cloud", "offline"].includes(mode)) return;
  const f = linkFacts(c),
    trip = linkOf(c)?.trip || null;
  const state = {
    current,
    dark: !!prefs.dark,
    tools: modules.filter(allowed).map((k) => ({ key: k, label: nameOf(k), icon: icon(k) })),
    context: {
      source: "TRAVEL HUB",
      officeTool: nameOf(current),
      tripId: trip,
      trip: {
        title: f.destination || "תיק חדש",
        origin: f.origin || null,
        destination: f.destination || null,
        dateFrom: f.start || null,
        dateTo: f.end || null,
        adults: Number(f.adults) || null,
        children: f.ages && f.ages !== "none" ? f.ages.split(",").length : 0,
      },
      requestedModules: [],
      officeResults: (c.data.liveResults || []).slice(0, 2).map((r) => ({
        kind: r.kind,
        when: r.when,
        status: r.status,
        text: String(r.text || "").slice(0, 1200),
      })),
    },
  };
  try {
    // The request bar keeps the last trip. A different case must not continue the previous client's trip.
    if (trip !== toldTrip) parent.sessionStorage.removeItem("travel-agent:active-request:v1");
    toldTrip = trip;
  } catch {}
  parent.dispatchEvent(
    new parent.CustomEvent("hub:state", { detail: parent.JSON.parse(JSON.stringify(state)) }),
  );
}
function openTool(k) {
  if (k === "assistant") return askAssistant();
  go(k);
}
function askAssistant() {
  parent.dispatchEvent(new parent.Event("travel:open-assistant"));
}
async function currentTrip() {
  save();
  await flushCloud();
  const trip = await ensureTrip(c);
  await flushCloud();
  return trip;
}
// Every way out of the office saves the open case first. If saving fails, the agent stays and sees why.
async function leaveOffice(path) {
  if (leaving || !/^\/(?!\/)/.test(path)) return;
  leaving = true;
  try {
    save();
    await flushCloud();
    parent.location.assign(parent.location.origin + path);
  } catch (err) {
    showToast(err.message);
  } finally {
    leaving = false;
  }
}
function queueLink(ms = 1500) {
  clearTimeout(linkTimer);
  linkTimer = setTimeout(() => {
    const x = c;
    if (!linkable() || document.visibilityState !== "visible") return;
    const f = linkFacts(x);
    // A new Trip is opened only after this user edited the case and the basics are filled.
    const create =
      !linkOf(x) &&
      !x.data.linkOff &&
      linkSent.has(x.id) &&
      linkSent.get(x.id) !== JSON.stringify(f) &&
      linkReady(f);
    if (!linkOf(x) && !create) return;
    syncLink(x, { create });
  }, ms);
}
// Called after each confirmed save to the office.
function linkSaved() {
  if (!linkable() || !c) return;
  if (linkSent.get(c.id) !== JSON.stringify(linkFacts(c))) queueLink();
}
async function linkOpened() {
  if (!clerkFrame()) return;
  for (const x of db.cases) linkSent.set(x.id, JSON.stringify(linkFacts(x)));
  const trip = new URLSearchParams(parent.location.search).get("trip");
  if (trip && /^[0-9a-f-]{36}$/i.test(trip)) {
    let x = db.cases.find((t) => linkOf(t)?.trip === trip || t.id === trip);
    const fresh = !x;
    if (fresh) x = { ...empty(), id: trip };
    if (fresh) db.cases.unshift(x);
    changeCase(x, new URLSearchParams(parent.location.search).get("tool") ? initialTool() : "docs");
    try {
      await syncLink(x, linkOf(x) ? {} : { trip });
      if (fresh) await flushCloud();
    } catch (err) {
      if (fresh) {
        db.cases = db.cases.filter((t) => t !== x);
        if (!db.cases.length) db.cases = [empty()];
        changeCase(db.cases[0], "home");
      }
      showToast(err.message);
    }
    return;
  }
  const list = db.cases
    .filter(linkOf)
    .sort((a, z) => z.updated - a.updated)
    .slice(0, 20);
  for (const x of list) await syncLink(x);
}
function linkBody() {
  if (!clerkFrame())
    return "<p>החיבור לטיולים פועל בכניסה דרך yb-designs.com.</p>";
  const link = linkOf(c),
    note = linkNotes.get(c.id) || {};
  const go = b("המשך לחיפוש", "link:go", "main"),
    warn = (t) => (t ? '<p class="warn">' + e(t) + "</p>" : ""),
    more = (...items) =>
      "<details><summary>אפשרויות נוספות</summary>" + row(...items) + "</details>";
  if (!link)
    return (
      "<p>" +
      (c.data.linkOff
        ? "החיבור כבוי בתיק הזה."
        : linkReady(linkFacts(c))
          ? "פרטי התיק עוברים לבד. לא צריך לחבר כלום."
          : "אחרי שממלאים יעד, יציאה וחזרה, הפרטים עוברים לבד.") +
      "</p>" +
      warn(note.error) +
      row(go) +
      more(
        ...(c.data.linkOff ? [b("הפעלת החיבור", "link:create")] : []),
        b("חיבור לטיול קיים", "link:list"),
      )
    );
  return (
    '<p><span class="tag">' +
    (note.conflicts?.length
      ? "צריך להחליט"
      : note.error
        ? "לא מסונכרן"
        : "מחובר · שינוי כאן מתעדכן שם, ולהפך") +
    "</span></p>" +
    warn(note.error || note.text) +
    (note.search
      ? "<p>הפרטים השתנו אחרי החיפוש. צריך חיפוש חדש. המחירים הישנים שייכים לפרטים הישנים.</p>"
      : "") +
    row(
      go,
      ...(note.conflicts?.length ? [b("בחירה מה לשמור", "link:ask")] : []),
    ) +
    more(b("סנכרון עכשיו", "link:now"), b("ניתוק", "link:off"))
  );
}
function linkPanel(k) {
  return ["home", "cases", "search", "docs", "integrations", "diagnostician"].includes(k)
    ? box("הטיול השמור של התיק", '<div class="stack" id="linkBody">' + linkBody() + "</div>")
    : "";
}
function paintLink() {
  if ($("linkBody")) $("linkBody").innerHTML = linkBody();
}
function askLink(x) {
  const list = linkNotes.get(x.id)?.conflicts || [];
  if (!list.length) return;
  modal(
    "הפרטים שונים בשתי המערכות",
    "<p>" + e(caption(x)) + ". בחרו מה לשמור בכל שורה.</p>" +
      list
        .map(
          (f) =>
            "<label>" +
            e(linkFields[f.field]) +
            '<select data-link-choice="' +
            f.field +
            '"><option value="">לא החלטתי</option><option value="hub">' +
            e(f.hub === "none" ? "ללא ילדים" : f.hub) +
            ' · התיק במשרד</option><option value="bot">' +
            e(f.bot === "none" ? "ללא ילדים" : f.bot) +
            " · הטיול השמור</option></select></label>",
        )
        .join("") +
      b("שמירת הבחירה", "link:save", "main"),
  );
}
async function linkAction(k, i) {
  const x = c;
  if (k === "go") return openInBot(i);
  if (k === "ask") return askLink(x);
  if (k === "save") {
    const choice = {};
    for (const el of document.querySelectorAll("[data-link-choice]"))
      if (el.value) choice[el.dataset.linkChoice] = el.value;
    if (!Object.keys(choice).length) throw Error("בחרו לפחות שורה אחת");
    closePop();
    await syncLink(x, { choice });
    return showToast("הבחירה נשמרה בשתי המערכות");
  }
  if (k === "create") {
    const f = linkFacts(x);
    if (!linkReady(f))
      throw Error(linkErrors.missing_facts);
    delete x.data.linkOff;
    await syncLink(x, { create: true });
    const err = linkNotes.get(x.id)?.error;
    if (err) throw Error(err);
    return showToast("הטיול נפתח ומחובר לתיק");
  }
  if (k === "now") {
    await syncLink(x);
    const err = linkNotes.get(x.id)?.error;
    return showToast(err || "שתי המערכות מסונכרנות");
  }
  if (k === "off") {
    if (!confirm("לנתק את התיק מהטיול? שום דבר לא יימחק.")) return;
    delete x.data.link;
    x.data.linkOff = true;
    linkNotes.delete(x.id);
    x.updated = Date.now();
    save();
    return paintLink();
  }
  if (k === "list") {
    const { trips } = await linkCall({ op: "list" });
    const used = new Set(db.cases.map((t) => linkOf(t)?.trip).filter(Boolean));
    return modal(
      "חיבור לטיול קיים",
      trips
        .filter((t) => !used.has(t.id))
        .map((t) =>
          line([t.title, t.start].filter(Boolean).join(" · "), b("חיבור", "link:to:" + t.id)),
        )
        .join("") || "<p>אין טיולים פנויים לחיבור.</p>",
    );
  }
  if (k === "to") {
    closePop();
    delete x.data.linkOff;
    await syncLink(x, { trip: i });
    return showToast("התיק חובר לטיול");
  }
}
// Files that were attached to the Trip in the bot appear beside the case files.
async function renderTripDocs(x) {
  const host = $("tripDocs"),
    link = linkOf(x);
  if (!host || !link || !clerkFrame()) return;
  try {
    const { documents } = await linkCall({ op: "documents", tripId: link.trip });
    if (host !== $("tripDocs") || c !== x) return;
    host.innerHTML = documents
      .map((f) =>
        line(
          [f.title, f.reference, f.shared ? "משותף עם הנוסע" : ""].filter(Boolean).join(" · "),
          ext(
            botSite + "/api/trips/" + encodeURIComponent(link.trip) + "/documents/" + encodeURIComponent(f.id) + "/download",
            "פתיחה",
          ),
        ),
      )
      .join("");
  } catch (err) {
    host.textContent = err.message;
  }
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && c && linkable() && linkOf(c))
    syncLink(c);
});
setInterval(() => {
  if (document.visibilityState === "visible" && c && linkable() && linkOf(c) && !typing())
    syncLink(c);
}, 60000);
