"use strict";
// The city and airport index stays in this tab. Only integer grid strips go to the map endpoint.
let gazetteerPromise;
function journeyIndex([cities, air]) {
  const fold = (s) =>
    s
      .normalize("NFKD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  const byName = new Map();
  function add(name, p) {
    const key = fold(name);
    if (key.length < 2) return;
    const set = byName.get(key) || [];
    if (!set.some((a) => a.lat === p.lat && a.lon === p.lon)) set.push(p);
    byName.set(key, set);
  }
  for (const [name, country, lat, lon, pop, ...aliases] of cities) {
    const p = { name: name + " · " + country, country, lat, lon, pop };
    for (const s of [name, ...aliases]) add(s, p);
  }
  for (const [k, v] of Object.entries({
    ירושלים: "Jerusalem",
    "ניו יורק": "New York City",
    "New York": "New York City",
    ברטיסלבה: "Bratislava",
    וינה: "Vienna",
    Wien: "Vienna",
    Roma: "Rome",
    Frankfurt: "Frankfurt am Main",
    Milano: "Milan",
    Praha: "Prague",
    München: "Munich",
    Lisboa: "Lisbon",
    "תל אביב יפו": "Tel Aviv",
    דובאי: "Dubai",
    קופנהגן: "Copenhagen",
    טוקיו: "Tokyo",
    קיוטו: "Kyoto",
    סיאול: "Seoul",
    מדריד: "Madrid",
    סידני: "Sydney",
    "לוס אנג׳לס": "Los Angeles",
    יריחו: "Jericho",
  })) {
    const first = byName.get(fold(v))?.[0];
    if (first) add(k, first);
  }
  for (const [name, , lat, lon] of regionCenters)
    if (!byName.has(fold(name)) && !["באלי", "מלדיבים"].includes(name))
      add(name, { name, lat, lon, pop: 1 });
  const airport = (code) =>
    Object.hasOwn(air, code)
      ? { name: code, airport: true, lat: air[code][0], lon: air[code][1] }
      : null;
  function resolve(value, codes = false) {
    const raw = String(value || "")
      .trim()
      .slice(0, 8000);
    const coords = raw.match(
      /^\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/,
    );
    if (coords)
      return Math.abs(+coords[1]) < 85 && Math.abs(+coords[2]) < 180
        ? [{ name: raw, lat: +coords[1], lon: +coords[2] }]
        : [];
    if (codes && /^[A-Z]{3}$/.test(raw) && airport(raw)) return [airport(raw)];
    const words = fold(raw).split(" "),
      found = [];
    for (let i = 0; i < words.length;) {
      let step = 1;
      for (let n = Math.min(5, words.length - i); n > 0; n--) {
        const k = words.slice(i, i + n).join(" ");
        if (
          !k ||
          /^(hotel|park|center|city|airport|new|san|the|and|from|day|inn|resort|אזור|יום|ים|מלון|דרך|בית|נמל|שדה|אל|גן|טיסה|רכב|טיול|רכבת|מרכז|לינה|מאי|עם|על|או|עד|מול|שם)$/.test(
            k,
          )
        )
          continue;
        let options = byName.get(k);
        if (!options && /^[בלמ][א-ת]{3,}/.test(k))
          options = byName.get(k.slice(1));
        if (!options) continue;
        const explicit = options.find(
          (p) => p.country?.toLowerCase() === words[i + n],
        );
        if (!explicit && options[1] && options[1].pop * 5 > options[0].pop) {
          found.push(null);
          step = n;
          break;
        }
        const p = explicit || options[0];
        if (words.length > n + 1 && p.pop < 35000 && !explicit) continue;
        if (found.at(-1) !== p) found.push(p);
        step = n + (explicit ? 1 : 0);
        break;
      }
      i += step;
    }
    return found;
  }
  return { resolve, airport };
}
async function journeyLocations() {
  if (!gazetteerPromise)
    gazetteerPromise = (async () => {
      const r = await fetch(tripAssets("world-cities.bin"));
      if (!r.ok) throw Error("מפתח הערים אינו זמין");
      return journeyIndex(
        await new Response(
          r.body.pipeThrough(new DecompressionStream("gzip")),
        ).json(),
      );
    })().catch((err) => {
      gazetteerPromise = null;
      throw err;
    });
  return gazetteerPromise;
}
function journeyPlan(x, index) {
  const d = x.data || {},
    v = x.v || {},
    items = [],
    issues = [],
    segments = [];
  const skip = /טיס[הת]|רכבת|מעבורת|שייט|שיט|flight|ferry|train|rail|cruise|✈/i;
  const split = /\s*(?:→|←|->|=>|[;|>\n]|\s[-–]\s|\s+to\s+)\s*/i;
  function record(date, label, text, nonroad = false, explicit = false) {
    const locations = [];
    for (const part of String(text || "")
      .split(split)
      .filter((s) => s.trim())) {
      const codes = nonroad
        ? [...part.matchAll(/\b[A-Z]{3}\b/g)]
            .map((m) => index.airport(m[0]))
            .filter(Boolean)
        : [];
      const list = codes.length ? codes : index.resolve(part, true);
      locations.push(...(list.length ? list : [null]));
    }
    if (!locations.length) locations.push(null);
    if (locations.includes(null))
      issues.push(
        label + " · חסר מיקום חד־משמעי. הוסיפו עיר וקוד מדינה או קואורדינטות",
      );
    items.push({ date: date || "9999", locations, nonroad, label, explicit });
  }
  if (d.mapStops?.trim()) {
    d.mapStops
      .trim()
      .split("\n")
      .filter(Boolean)
      .forEach((s, i) =>
        record(
          "",
          "תחנה " + (i + 1),
          s.replace(/^(טיסה|רכבת|מעבורת|flight|train|ferry)\s*[: ]\s*/i, ""),
          skip.test(s),
          true,
        ),
      );
  } else {
    for (const [i, r] of (x.lists?.days || []).entries()) {
      if (!Object.values(r).some(Boolean)) continue;
      record(
        r[0],
        "יום " + (i + 1),
        r[5] || r[1] || r[3] || r[2],
        skip.test(
          r[6] && r[6] !== "זיהוי אוטומטי" ? r[6] : [r[1], r[2]].join(" "),
        ),
      );
    }
    for (const [i, r] of (x.lists?.reservations || []).entries()) {
      if (
        !Object.values(r).some(Boolean) ||
        /בוטל|cancel/i.test(r[5]) ||
        r[0] === "ביטוח"
      )
        continue;
      const transit =
        skip.test(r[0]) ||
        skip.test(r[8] && r[8] !== "זיהוי אוטומטי" ? r[8] : r[6]);
      const details = r[7] || r[6] || "";
      const text =
        details &&
        (index.resolve(details, true).length ||
          transit ||
          r[7] ||
          details.includes(","))
          ? details
          : r[1];
      record(r[3], "הזמנה " + (i + 1), text, transit);
    }
    if (!x.lists?.days?.some((r) => r[1] || r[5]) && d.route?.trim()) {
      const lines = d.route.trim().split("\n");
      const declared = items.flatMap((item) => item.locations).filter(Boolean);
      for (const [i, line] of lines.entries()) {
        if (
          !line.trim() ||
          (lines.length > 1 &&
            !/יום |day |→|←|->|טיסה|רכבת|flight|train/i.test(line))
        )
          continue;
        if (
          declared.length &&
          index
            .resolve(line)
            .filter(Boolean)
            .every((p) =>
              declared.some((q) => q.lat === p.lat && q.lon === p.lon),
            )
        )
          continue;
        record("", "מסלול " + (i + 1), line, skip.test(line));
      }
    }
    const dest = d.liveDest || v.fDestination || v.bfDestination;
    if (!items.some((i) => i.locations.some(Boolean) && !i.nonroad) && dest)
      record("", "יעד", dest, skip.test(dest));
    if (d.liveTo && !items.some((i) => i.nonroad) && index.airport(d.liveTo)) {
      const locs = [d.liveFrom, d.liveTo]
        .map((k) => index.airport(k))
        .filter(Boolean);
      items.unshift({
        date: "0000",
        locations: locs,
        nonroad: true,
        label: "טיסה",
      });
    }
  }
  const stops = new Map(),
    covered = new Set(),
    seen = new Set();
  let last = null;
  const key = (p) => p.lat + "," + p.lon;
  function insert(a, b, label) {
    const id = key(a) + "|" + key(b);
    if (seen.has(id)) return;
    seen.add(id);
    segments.push({
      a,
      b,
      id,
      label,
      title: a === b ? a.name : a.name + " ← " + b.name,
    });
    covered.add(key(a));
    covered.add(key(b));
  }
  for (const { locations, nonroad, label } of items.sort((a, b) =>
    a.date.localeCompare(b.date),
  )) {
    for (const [position, p] of locations.entries()) {
      if (p) {
        stops.set(key(p), p);
        if (
          last &&
          (!nonroad || (position === 0 && locations.length >= 2)) &&
          key(last) !== key(p)
        )
          insert(last, p, label);
      }
      last = p;
    }
  }
  for (const [k, p] of stops) if (!covered.has(k)) insert(p, p, "מפת אזור");
  if (segments.length > 24)
    issues.push("רק 24 המקטעים הראשונים נכללו. חלקו מסלול ארוך לכמה תיקים");
  return { segments: segments.slice(0, 24), issues };
}
function journeyWorker(a, b, progress, owner) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(
      new URL("roads-worker.js?v=561", document.baseURI),
    );
    const timer = setTimeout(
      () => finish(null, "תם זמן ההורדה, נסו מקטע קצר יותר"),
      300000,
    );
    function finish(data, error) {
      clearTimeout(timer);
      worker.terminate();
      if (owner) owner.abort = null;
      if (error) reject(Error(error));
      else resolve(data);
    }
    if (owner) owner.abort = () => finish(null, "המסלול השתנה");
    worker.onerror = () => finish(null, "טעינת מנוע המפות נכשלה");
    worker.onmessage = ({ data }) => {
      if (data.progress) return progress(data.progress);
      finish(data, data.error);
    };
    worker.postMessage({ a, b });
  });
}
async function loadJourneyArea(item, audio) {
  const z = new Blob([tripDecode(item.data)])
    .stream()
    .pipeThrough(new DecompressionStream("gzip"));
  const area = await new Response(z).json();
  area.audio = audio;
  return area;
}
function journeyViewer(root, journey, manual) {
  let close,
    revision = 0;
  const maps = (journey?.maps || []).filter((i) => i.data);
  if (manual) maps.push({ title: manual.name, manual });
  const select = document.createElement("select"),
    view = document.createElement("div");
  select.style.cssText =
    "font:inherit;max-width:100%;padding:12px;border-radius:12px";
  select.setAttribute("aria-label", "מקטע לניווט");
  for (const [i, item] of maps.entries())
    select.add(
      new Option(
        item.title +
          (item.meters ? " · " + (item.meters / 1000).toFixed(1) + " ק״מ" : ""),
        i,
      ),
    );
  root.replaceChildren(select, view);
  async function open() {
    const version = ++revision;
    close?.();
    close = null;
    view.textContent = "פותחים מפה מהמכשיר…";
    const item = maps[select.selectedIndex];
    try {
      const area = item.manual || (await loadJourneyArea(item, journey.audio));
      if (revision !== version) return;
      view.replaceChildren();
      close = showNavigation(view, area);
    } catch {
      if (revision === version)
        view.textContent = "לא ניתן לפתוח את המפה. נדרשת הורדה חוזרת";
    }
  }
  select.onchange = open;
  open();
  const stop = () => {
    revision++;
    close?.();
  };
  stop.driving = () => !!close?.driving?.();
  return stop;
}
function journeyPanel() {
  return box(
    "מפות לפי מסלול והזמנות",
    "<p>עם חיבור לרשת נוריד אוטומטית מפות כבישים לתיק הפתוח, כולל הדרך בין היעדים. כשההורדה מסתיימת, שמרו עותק מעודכן ללקוח. ההורדה עשויה לצרוך עשרות מ״ב למקטע.</p>" +
      '<div id="mapProgress" role="status" aria-live="polite"></div><div id="mapList" class="stack"></div><div id="mapView"></div>' +
      "<details><summary>דיוק התחנות וסדר הנסיעה</summary><p>אפשר להוסיף מיקום בתכנון היומי ובכל הזמנה. שמות ערים מובילים למרכז העיר. לכתובת מדויקת הזינו קווי רוחב ואורך כמו 48.20849, 16.37208. ביעד לא מזוהה או במעבר ימי יש לבדוק את הרשימה לפני הנסיעה.</p>" +
      field(
        "mapStops",
        "סדר ידני במקום הזיהוי האוטומטי. תחנה אחת בשורה. למעבר ללא נהיגה התחילו בשורה עם טיסה, רכבת או מעבורת ואחריה היעד.",
        "memo",
      ) +
      "</details>" +
      field("mapAuto", "הורדת מפות לתיק", ["אוטומטית", "רק לפי בקשה"]) +
      '<div class="row"><button type="button" class="btn" id="mapRefresh">עדכון מפות עכשיו</button><button type="button" class="btn" id="mapCheck">בדיקת מסלול בין מדינות</button></div><div id="mapResult" role="status"></div><div id="mapExample"></div>' +
      '<small>זיהוי המקומות וחישוב הדרך מתבצעים במכשיר. רק אזורי מפה נשלחים לשרת ול־BRouter. מפות הכבישים כוללות כבישים נבחרים ליד המסלול. אין בדיקה של פתיחת גבולות, אישורי מעבר או מגבלות רכב שכור. עד 24 מקטעים בתיק ועד 1,100 ק״מ בקו אווירי למקטע בהתאם לצפיפות הכבישים. לא ניתן לחצות את קו התאריך במקטע אחד. © OpenStreetMap contributors · ODbL · GeoNames CC BY 4.0 · <a href="assets/world-sources.txt" target="_blank" rel="noopener">מקורות</a></small>',
  );
}
let activeJourney, closeJourney, closeExample, journeyTimer;
function journeySignature(x) {
  const d = x.data || {},
    v = x.v || {};
  return JSON.stringify([
    x.id,
    d.mapAuto,
    d.mapStops,
    d.liveFrom,
    d.liveTo,
    d.liveDest,
    v.fDestination,
    v.bfDestination,
    d.route,
    x.lists?.days,
    x.lists?.reservations,
  ]);
}
function reportJourney(job, message) {
  job.message = message;
  if (job.x === c && job === activeJourney && $("mapProgress"))
    $("mapProgress").textContent = message;
}
function drawJourney(job) {
  const list = $("mapList"),
    view = $("mapView");
  if (!list || job.x !== c || job !== activeJourney) return;
  const j = job.value;
  list.replaceChildren();
  if (!j) return;
  const add = (s, open) => {
    const el = document.createElement(open ? "button" : "p");
    if (open) {
      el.type = "button";
      el.className = "btn";
      el.onclick = open;
    }
    el.textContent = s;
    list.append(el);
  };
  for (const issue of j.issues) add(issue);
  for (const item of j.maps) {
    const caption =
      item.label +
      " · " +
      item.title +
      (item.meters && (item.a.airport || item.b.airport)
        ? " · נקודת גישה משוערת לשדה"
        : "");
    if (!item.data) {
      add(caption + " · " + (item.error || "בהמתנה"));
      continue;
    }
    const detail = item.meters
      ? " · " + (item.meters / 1000).toFixed(1) + " ק״מ"
      : "";
    add("פתיחת מפה · " + caption + detail + " · " + item.date, () => {
      closeJourney?.();
      closeExample?.();
      $("mapExample").replaceChildren();
      closeJourney = journeyViewer(view, { maps: [item], audio: j.audio });
      view.scrollIntoView({ block: "start", behavior: "smooth" });
    });
  }
}
function journeySummary(j) {
  if (!j) return "";
  const ready = j.maps.filter((i) => i.data).length;
  if (!j.maps.length && !j.issues.length)
    return "הוסיפו עיר בתכנון היומי או מיקום להזמנה כדי להכין מפה.";
  return (
    (ready === j.maps.length && !j.issues.length
      ? "המפות מוכנות ללא אינטרנט"
      : "כיסוי חלקי - נדרשת בדיקה") +
    " · " +
    ready +
    " מתוך " +
    j.maps.length +
    " מפות" +
    (ready
      ? " · " +
        (
          (j.maps.reduce((n, i) => n + (i.data?.length || 0), 0) * 0.75) /
          1e6
        ).toFixed(1) +
        " מ״ב"
      : "")
  );
}
async function cachedJourney(x) {
  const sc = await offlineVaultDB("cases", "get", x.id);
  if (
    sc?.officeId &&
    (mode === "offline" || sc.officeId === remote?.office?.id) &&
    sc.journey
  )
    return sc.journey;
  return null;
}
function currentJourney(j) {
  return (
    j.x === c &&
    j === activeJourney &&
    j.signature === journeySignature(j.x) &&
    j.office === remote?.office?.id
  );
}
async function prepareJourney(job, manual) {
  const x = job.x,
    old = await cachedJourney(x);
  if (!currentJourney(job)) return;
  const offline = !navigator.onLine || mode === "offline";
  if (
    offline ||
    (!manual && x.data.mapAuto === "רק לפי בקשה") ||
    !clerkFrame()
  ) {
    job.value = old
      ? {
          ...old,
          issues: [
            ...old.issues,
            "מפות מהעותק הקודם. ודאו שהתחנות תואמות לתיק.",
          ],
        }
      : null;
    reportJourney(
      job,
      (old
        ? "עותק קודם, יש לבדוק התאמה למסלול · " + journeySummary(old)
        : "אין מפות שמורות לתיק זה") +
        (offline
          ? " · ללא רשת"
          : !clerkFrame()
            ? " · להורדה יש להיכנס דרך Travel Agent Bot"
            : " · עדכון ידני"),
    );
    drawJourney(job);
    return job.value;
  }
  reportJourney(job, "מזהים תחנות בתיק…");
  const { segments, issues } = journeyPlan(x, await journeyLocations());
  if (!currentJourney(job)) return;
  const j = (job.value = { maps: segments, issues, audio: null });
  drawJourney(job);
  if (segments.length) j.audio = old?.audio || (await roadVoice());
  if (!currentJourney(job)) return;
  const saveProgress = async () => {
    if (!currentJourney(job)) return;
    const snapshot = await buildCaseSnapshot(x);
    if (!currentJourney(job)) return;
    await offlineVaultDB("cases", "put", snapshot);
  };
  for (const [i, item] of segments.entries()) {
    if (!currentJourney(job)) return;
    const prev = old?.maps.find((v) => v.id === item.id && v.data);
    if (prev && !manual && Date.now() - prev.saved < 7 * 86400000) {
      Object.assign(item, {
        data: prev.data,
        date: prev.date,
        saved: prev.saved,
        meters: prev.meters,
      });
    } else {
      const progress = (msg) =>
        reportJourney(
          job,
          i + 1 + " / " + segments.length + " · " + item.title + " · " + msg,
        );
      try {
        const r = await journeyWorker(item.a, item.b, progress, job);
        item.data = tripBytes(new Uint8Array(r.buffer));
        item.date = r.date;
        item.meters = r.meters;
        item.saved = Date.now();
      } catch (err) {
        if (prev) {
          Object.assign(item, prev);
          issues.push(item.title + " · העדכון נכשל, המפה הקודמת נשמרה");
        } else {
          item.error = err.message;
          if (item.a !== item.b && !/401|403|502|התחברות/.test(err.message)) {
            for (const p of [item.a, item.b]) {
              if (
                segments.length >= 24 ||
                segments.some(
                  (t) => t.a === t.b && t.a.lat === p.lat && t.a.lon === p.lon,
                )
              )
                continue;
              const key = p.lat + "," + p.lon;
              segments.push({
                id: key + "|" + key,
                a: p,
                b: p,
                title: p.name,
                label: "מפת אזור בלבד",
              });
            }
          }
        }
      }
    }
    if (!currentJourney(job)) return;
    drawJourney(job);
    if (item.data && i + 1 < segments.length) await saveProgress();
  }
  await saveProgress();
  if (j.maps.some((m) => m.data)) {
    try {
      await installTripReader();
    } catch {
      job.warning =
        " · הדפדפן לא התקין את הקורא. שמרו קובץ אופליין לפני הנסיעה.";
    }
  }
  reportJourney(job, journeySummary(j) + (job.warning || ""));
  return j;
}
function startJourney(x, manual = false) {
  if (!x || typeof indexedDB === "undefined") return Promise.resolve(null);
  const signature = journeySignature(x);
  if (
    activeJourney?.x === x &&
    currentJourney(activeJourney) &&
    (!manual || activeJourney.busy)
  ) {
    reportJourney(activeJourney, activeJourney.message);
    drawJourney(activeJourney);
    return activeJourney.promise;
  }
  activeJourney?.abort?.();
  closeJourney?.();
  $("mapView")?.replaceChildren();
  $("mapList")?.replaceChildren();
  const job = (activeJourney = {
    signature,
    x,
    office: remote?.office?.id,
    busy: true,
  });
  job.promise = prepareJourney(job, manual)
    .catch((err) => {
      job.failed = true;
      if (!job.value) job.value = { maps: [], issues: [] };
      job.value.issues.push(
        "לא ניתן היה להשלים את הסנכרון. בדקו את המפות לפני היציאה.",
      );
      reportJourney(
        job,
        "המפות לא נשמרו במלואן · " +
          err.message +
          " · בדקו חיבור ושטח פנוי ונסו שוב",
      );
      return job.value || null;
    })
    .finally(() => {
      job.busy = false;
    });
  return job.promise;
}
function scheduleJourney() {
  clearTimeout(journeyTimer);
  journeyTimer = setTimeout(() => {
    if (c && ready && mode === "cloud") startJourney(c);
  }, 2400);
}
function setupJourney() {
  closeJourney?.();
  closeExample?.();
  const update = $("mapRefresh"),
    check = $("mapCheck");
  if (!update) return;
  update.onclick = () => startJourney(c, true);
  check.onclick = async () => {
    const msg = $("mapResult"),
      root = $("mapExample");
    check.disabled = true;
    closeExample?.();
    root.replaceChildren();
    try {
      const index = await journeyLocations();
      const plan = journeyPlan(
        {
          lists: {
            days: [{ 0: "2027-05-10", 1: "וינה" }],
            reservations: [{ 0: "מלון", 3: "2027-05-11", 6: "ברטיסלבה" }],
          },
        },
        index,
      );
      const item = plan.segments[0];
      if (!item || item.a.lon === item.b.lon) throw Error("זיהוי היעדים נכשל");
      const r = await journeyWorker(
        item.a,
        item.b,
        (t) => (msg.textContent = t),
      );
      item.data = tripBytes(new Uint8Array(r.buffer));
      item.meters = r.meters;
      const audio = await roadVoice(),
        area = await loadJourneyArea(item, audio);
      const result = drivingGraph(
        area.roads,
        (40075016 * Math.cos((area.a * Math.PI) / 180)) / 2 ** 26,
      ).route(area.leg.from, area.leg.to);
      if (
        Math.abs(result.meters - r.meters) > 1 ||
        result.meters < 50000 ||
        result.meters > 140000
      )
        throw Error("לא נמצא מסלול תקין בעותק");
      if (!root.isConnected) return;
      msg.textContent =
        "בדיקה עברה · וינה, אוסטריה ← ברטיסלבה, סלובקיה · " +
        (result.meters / 1000).toFixed(1) +
        " ק״מ · חושב מחדש מהעותק הדחוס במכשיר, ללא שמירה בתיק";
      closeJourney?.();
      $("mapView").replaceChildren();
      closeExample = journeyViewer(root, { maps: [item], audio });
    } catch (err) {
      msg.textContent = "בדיקת מפות נכשלה · " + err.message;
    } finally {
      check.disabled = false;
    }
  };
  startJourney(c);
}
if (typeof window !== "undefined")
  window.addEventListener("online", () => {
    if (typeof ready !== "undefined" && ready && mode === "cloud") {
      activeJourney = null;
      scheduleJourney();
    }
  });
