"use strict";
const tripMime = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  txt: "text/plain",
  csv: "text/csv",
  ics: "text/calendar",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  gpx: "application/gpx+xml",
  geojson: "application/geo+json",
};
// Extra accepted formats normalized to Postgres-approved extensions (.txt / .geojson)
const extraUploadExts = ["eml", "md", "json", "rtf", "html", "htm", "kml"];
const allAcceptedExts = [...Object.keys(tripMime), ...extraUploadExts];
const tripExt = (name) => String(name || "").split(".").pop().toLowerCase();
const tripKinds = [
  "אחר",
  "טיסה",
  "מלון",
  "רכב",
  "ביטוח",
  "שובר",
  "מסלול",
  "מפה",
  "קבלה",
  "חשבונית",
  "העברה",
  "אירוע",
  "דרכון/ויזה",
];
const phases = ["לפני הנסיעה", "במהלך הנסיעה", "אחרי הנסיעה"],
  statuses = ["לבדיקה", "חסר מידע", "נבדק", "הושלם", "ארכיון"];
const partSize = 786432;
const tripBytes = (buf) => {
  let x = "";
  for (let i = 0; i < buf.length; i += 24576)
    x += btoa(String.fromCharCode(...buf.subarray(i, i + 24576)));
  return x;
};
const tripDecode = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const hashFile = async (bytes) =>
  Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
const tripAssets = (n) => new URL("assets/" + n, document.baseURI).href;
const docKey = (x) => "case:" + x.id;
const tripMeta = (x, id) => x.data.fileNotes?.[id] || {};
const tripStart = (x) => x.data.liveStart || x.v.icsDepart;
const tripEnd = (x) => x.data.liveEnd || x.v.icsReturn;
const phaseNow = (x) =>
  tripEnd(x) && today() > tripEnd(x)
    ? 2
    : tripStart(x) && today() >= tripStart(x)
      ? 1
      : 0;
let uploading = false;
function kmlToGeoJson(txt) {
  const features = [];
  const doc = new DOMParser().parseFromString(txt, "application/xml");
  for (const pm of doc.querySelectorAll("Placemark")) {
    const title = pm.querySelector("name")?.textContent?.trim() || "";
    for (const coordEl of pm.querySelectorAll("coordinates")) {
      const pts = coordEl.textContent
        .trim()
        .split(/\s+/)
        .map((tuple) => {
          const [lon, lat] = tuple.split(",").map(Number);
          return Number.isFinite(lon) && Number.isFinite(lat) ? [lon, lat] : null;
        })
        .filter(Boolean);
      if (!pts.length) continue;
      features.push({
        type: "Feature",
        properties: { name: title },
        geometry:
          pts.length === 1
            ? { type: "Point", coordinates: pts[0] }
            : { type: "LineString", coordinates: pts },
      });
    }
  }
  if (!features.length) throw Error("לא נמצאו קואורדינטות בקובץ KML");
  return JSON.stringify({ type: "FeatureCollection", features });
}
function stripMarkupToText(raw, ext) {
  let s = raw;
  if (ext === "html" || ext === "htm") {
    try {
      const doc = new DOMParser().parseFromString(raw, "text/html");
      doc.querySelectorAll("script,style,noscript").forEach((n) => n.remove());
      s = doc.body?.innerText || doc.body?.textContent || raw;
    } catch {
      s = raw.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<[^>]+>/g, " ");
    }
  } else if (ext === "rtf") {
    s = raw
      .replace(/\\par[d]?/g, "\n")
      .replace(/\{\\[^{}]*\}/g, " ")
      .replace(/\\[a-z]+-?\d* ?/g, "")
      .replace(/[{}]/g, "");
  } else if (ext === "eml") {
    const parts = [];
    for (const h of ["From", "To", "Subject", "Date"]) {
      const m = raw.match(new RegExp(`^${h}:\\s*(.+)$`, "im"));
      if (m) parts.push(`${h}: ${m[1].trim()}`);
    }
    const splitIdx = raw.search(/\r?\n\r?\n/);
    const body = splitIdx >= 0 ? raw.slice(splitIdx + 2) : raw;
    const cleanBody = body
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/=[0-9A-F]{2}/gi, " ")
      .replace(/\s+/g, " ")
      .trim();
    s = [...parts, "", cleanBody].join("\n");
  } else if (ext === "json") {
    try {
      s = JSON.stringify(JSON.parse(raw), null, 2);
    } catch {}
  }
  return s.replace(/\r\n/g, "\n").trim().slice(0, 200000);
}
async function normalizeUploadFile(file) {
  const origName = file.name;
  const ext = tripExt(origName);
  const rawBytes = new Uint8Array(await file.arrayBuffer());
  if (Object.hasOwn(tripMime, ext)) {
    checkBytes(rawBytes, ext);
    return {
      origName,
      storeName: origName,
      ext,
      bytes: rawBytes,
    };
  }
  if (!extraUploadExts.includes(ext)) {
    throw Error("סוג הקובץ אינו נתמך");
  }
  const head = new TextDecoder("latin1").decode(rawBytes.subarray(0, 64));
  if (/^(MZ|\x7fELF)/i.test(head)) {
    throw Error("סוג הקובץ או התוכן אינו נתמך");
  }
  const txt = new TextDecoder().decode(rawBytes);
  const safeBase =
    origName
      .replace(/\.[^.]+$/, "")
      .replace(/[^\w\u0590-\u05ff ._-]+/g, "_")
      .slice(0, 140) || "document";
  if (ext === "kml") {
    const geo = kmlToGeoJson(txt);
    return {
      origName,
      storeName: safeBase + ".geojson",
      ext: "geojson",
      bytes: new TextEncoder().encode(geo),
    };
  }
  const cleanText = stripMarkupToText(txt, ext);
  if (!cleanText) throw Error("הקובץ ריק מתוכן קריא");
  return {
    origName,
    storeName: safeBase + ".txt",
    ext: "txt",
    bytes: new TextEncoder().encode(cleanText),
  };
}
async function fileText(ext, bytes, scan) {
  const decode = (t) => new TextDecoder().decode(t);
  if (["csv", "txt", "ics", "geojson", "gpx"].includes(ext))
    return decode(bytes.subarray(0, 150000));
  if (ext === "pdf") {
    const pdf = await import(tripAssets("pdf.min.mjs"));
    pdf.GlobalWorkerOptions.workerSrc = tripAssets("pdf.worker.min.mjs");
    const job = pdf.getDocument({
      data: bytes.slice(),
      isEvalSupported: false,
      disableFontFace: true,
      useSystemFonts: false,
      stopAtErrors: true,
    });
    try {
      const doc = await job.promise;
      let text = "";
      if (scan && doc.numPages > 15)
        scan.issue = "נבדקו רק 15 העמודים הראשונים.";
      for (
        let i = 1;
        i <= Math.min(doc.numPages, 15) && text.length < 80000;
        i++
      ) {
        const page = await doc.getPage(i),
          items = (await page.getTextContent()).items;
        const plain = items
          .map((t) => (t.str || "") + (t.hasEOL ? "\n" : " "))
          .join("");
        if (scan && (scan.force || plain.replace(/\s/g, "").length < 60)) {
          const view = page.getViewport({ scale: 1 }),
            scale = Math.min(3, 2400 / Math.max(view.width, view.height)),
            viewport = page.getViewport({ scale });
          const canvas = document.createElement("canvas");
          canvas.width = Math.ceil(viewport.width);
          canvas.height = Math.ceil(viewport.height);
          scan.page = i;
          try {
            await page.render({
              canvasContext: canvas.getContext("2d"),
              viewport,
            }).promise;
            text += ((await recognizePage(canvas, scan)) || plain) + "\n";
          } catch {
            scan.issue = "זיהוי תמונה במסמך נכשל. יש לבדוק את תוכן המסמך.";
            text += plain + "\n";
          }
          canvas.width = canvas.height = 0;
        } else text += plain + "\n";
        page.cleanup();
      }
      return text;
    } finally {
      await job.destroy();
    }
  }
  if (["docx", "xlsx", "pptx"].includes(ext)) {
    const { unzipSync } = await import(tripAssets("zip.mjs"));
    let left = 4000000;
    const data = unzipSync(bytes, {
      filter: (f) =>
        /^(word\/document|xl\/(sharedStrings|worksheets\/sheet[1-3])|ppt\/slides\/slide\d{1,2})\.xml$/.test(
          f.name,
        ) && (left -= f.originalSize) >= 0,
    });
    return Object.values(data)
      .map((buf) => decode(buf).replace(/<[^>]*>/g, " "))
      .join(" ");
  }
  return "";
}
function scanFile(name, text, x) {
  const s = (name + " " + text.slice(0, 15000)).toLowerCase(),
    kind =
      [
        [/\.(geojson|gpx|kml)\b|מפה|\bmap\b/, "מפה"],
        [/דרכון|passport|ויזה|visa|\beta\b|esta/, "דרכון/ויזה"],
        [/טיסה|כרטיס עלייה|flight|boarding|e-ticket/, "טיסה"],
        [/מלון|hotel|accommodation|booking\.com|innstant/, "מלון"],
        [/ביטוח|insurance|policy/, "ביטוח"],
        [/חשבונית|invoice/, "חשבונית"],
        [/קבלה|receipt/, "קבלה"],
        [/שובר|voucher/, "שובר"],
        [/מסלול|itinerary/, "מסלול"],
        [/רכב|car rental|sixt|hertz|avis|europcar/, "רכב"],
        [/העברה|transfer|shuttle/, "העברה"],
        [/\.ics|event/, "אירוע"],
      ].find(([r]) => r.test(s))?.[1] || "אחר";
  const dates = [
    ...text.matchAll(
      /\b(?:(20\d\d)[./-](\d{1,2})[./-](\d{1,2})|(\d{1,2})[./-](\d{1,2})[./-](20\d\d))\b/g,
    ),
  ]
    .map((m) =>
      [
        m[1] || m[6],
        (m[2] || m[5]).padStart(2, "0"),
        (m[3] || m[4]).padStart(2, "0"),
      ].join("-"),
    )
    .filter(
      (t) =>
        Number.isFinite(Date.parse(t)) &&
        new Date(t).toISOString().startsWith(t),
    );
  const ref =
    text.match(
      /(?:PNR|Booking (?:ref(?:erence)?|ID|number)|Confirmation (?:no|code|number)|מספר הזמנה|אסמכתה)\s*[:#.-]?\s*([\w-]{4,28})\b/i,
    )?.[1] || "";
  const flights = [
    ...new Set(
      [
        ...text.matchAll(
          /\b(?:LY|IZ|6H|W6|W4|FR|LH|AF|KL|BA|AZ|U2|EK|TK|LX|OS|LO|A3)\s?(\d{2,4})\b/gi,
        ),
      ].map((m) => m[0].replace(/\s+/g, "").toUpperCase()),
    ),
  ].slice(0, 6);
  const phase = ["קבלה", "חשבונית"].includes(kind)
    ? 2
    : ["מפה", "מסלול", "שובר", "אירוע"].includes(kind)
      ? 1
      : 0;
  return {
    kind,
    phase: phases[phase],
    status: statuses[0],
    name,
    ref,
    flights,
    dates: [...new Set(dates)].slice(0, 12),
    summary: text.replace(/\s+/g, " ").trim().slice(0, 600),
    due: phase === 2 ? tripEnd(x) || "" : tripStart(x) || "",
    note: "",
  };
}
function checkBytes(bytes, ext) {
  const prefix = new TextDecoder("latin1").decode(bytes.subarray(0, 64));
  const test = {
    pdf: /^%PDF-/,
    png: /^[\x89‰]PNG/,
    jpg: /^\xff\xd8\xff/,
    jpeg: /^\xff\xd8\xff/,
    webp: /^RIFF....WEBP/s,
    docx: /^PK/,
    pptx: /^PK/,
    xlsx: /^PK/,
  };
  if (
    !Object.hasOwn(tripMime, ext) ||
    (test[ext] && !test[ext].test(prefix)) ||
    /^(MZ|\x7fELF|<script|<!doctype html)/i.test(prefix.trim())
  )
    throw Error("סוג הקובץ או התוכן אינו נתמך");
}
async function readFileBytes(x, f) {
  // Check local offline cache first for instant zero-latency & offline reading
  if (typeof offlineVaultGetFile === "function") {
    try {
      const hit = await offlineVaultGetFile(x.id, f.id);
      if (hit?.blob && hit.hash === f.hash) {
        return hit.blob instanceof Uint8Array
          ? hit.blob
          : new Uint8Array(hit.blob);
      }
    } catch {}
  }
  if (
    mode === "offline" ||
    (typeof navigator !== "undefined" && !navigator.onLine)
  ) {
    throw Error("הקובץ טרם סונכרן לקריאה ללא אינטרנט במכשיר זה");
  }
  const buf = new Uint8Array(f.bytes);
  for (let part = 0; part * partSize < f.bytes; part++) {
    const result = await rpc("file_get", { key: docKey(x), id: f.id, part });
    buf.set(tripDecode(result.body), part * partSize);
  }
  if ((await hashFile(buf)) !== f.hash) throw Error("בדיקת שלמות הקובץ נכשלה");
  checkBytes(buf, tripExt(f.name));
  if (typeof offlineVaultPutFile === "function") {
    const m = tripMeta(x, f.id);
    const ext = tripExt(f.name);
    offlineVaultPutFile({
      key: `${x.id}:${f.id}`,
      caseId: x.id,
      id: f.id,
      name: m.origName || f.name,
      storeName: f.name,
      ext,
      type: tripMime[ext],
      bytes: buf.length,
      hash: f.hash,
      info: [m.kind, m.phase, m.ref, m.status, m.due, m.note]
        .filter(Boolean)
        .join(" · "),
      meta: m,
      blob: buf,
    }).catch(() => {});
  }
  return buf;
}
const vaultStatus = (t) => {
  if ($("vaultStatus")) $("vaultStatus").textContent = t;
  else showToast(t);
};
async function tripFiles(x) {
  if (
    mode === "offline" ||
    (typeof navigator !== "undefined" && !navigator.onLine)
  ) {
    if (typeof offlineVaultFiles === "function") {
      const cached = await offlineVaultFiles(x.id);
      return cached.map((f) => ({
        id: f.id,
        name: f.storeName || f.name,
        origName: f.name,
        bytes: f.bytes,
        hash: f.hash,
        offlineReady: true,
      }));
    }
    return [];
  }
  return (await rpc("files", { key: docKey(x) })).items;
}
async function addFiles(files, forced) {
  if (uploading || !files.length) return;
  const x = c,
    office = remote.office.id;
  if (mode === "offline" || !navigator.onLine) {
    vaultStatus(
      "העלאת קבצים לענן דורשת חיבור אינטרנט. ניתן לעיין במסמכים השמורים במכשיר.",
    );
    return;
  }
  uploading = true;
  const outcome = [];
  try {
    save();
    await flushCloud();
    const known = await tripFiles(x);
    for (const f of files) {
      if (x !== c || remote?.office.id !== office) break;
      let pending = null;
      try {
        if (!f.size || f.size > 10485760 || f.name.length > 180)
          throw Error("קובץ ריק או מעל 10 MB");
        vaultStatus("בודקים ומעלים למשרד · " + f.name);
        const norm = await normalizeUploadFile(f);
        const buf = norm.bytes;
        const hash = await hashFile(buf);
        if (known.some((z) => z.hash === hash))
          throw Error("הקובץ כבר קיים בתיק");
        const info =
          typeof analyzeAttachment === "function"
            ? await analyzeAttachment({ name: norm.storeName }, buf, x)
            : scanFile(
                norm.origName,
                await fileText(norm.ext, buf).catch(() => ""),
                x,
              );
        info.origName = norm.origName;
        info.name = norm.origName;
        if (x !== c || remote?.office.id !== office)
          throw Error("התיק השתנה במהלך הקריאה. לא בוצעה העלאה.");
        if (forced) {
          info.kind = forced;
          info.phase = phases[1];
        }
        const id = uid(),
          base = { key: docKey(x), id };
        await rpc("file_start", {
          ...base,
          name: norm.storeName,
          bytes: buf.length,
          hash,
        });
        pending = base;
        for (let part = 0; part * partSize < buf.length; part++) {
          vaultStatus(
            norm.origName +
              " · " +
              Math.round(((part * partSize) / buf.length) * 100) +
              "%",
          );
          await rpc("file_put", {
            ...base,
            part,
            body: tripBytes(
              buf.subarray(part * partSize, (part + 1) * partSize),
            ),
          });
        }
        await rpc("file_finish", base);
        pending = null;
        known.push({ id, hash });
        const added =
          typeof fillReservation === "function"
            ? fillReservation(x, info, id)
            : "";
        (x.data.fileNotes ??= {})[id] = info;
        x.updated = Date.now();
        if (typeof offlineVaultPutFile === "function") {
          offlineVaultPutFile({
            key: `${x.id}:${id}`,
            caseId: x.id,
            id,
            name: norm.origName,
            storeName: norm.storeName,
            ext: norm.ext,
            type: tripMime[norm.ext],
            bytes: buf.length,
            hash,
            info: [
              info.kind,
              info.phase,
              info.ref,
              info.status,
              info.due,
              info.note,
            ]
              .filter(Boolean)
              .join(" · "),
            meta: info,
            blob: buf,
          }).catch(() => {});
        }
        save();
        await flushCloud();
        outcome.push(
          norm.origName +
            " · נשמר בדאטה-בייס ובאופליין" +
            (added ? " · " + added : "") +
            (info.issue ? " · " + info.issue : ""),
        );
      } catch (err) {
        if (pending) await rpc("file_abort", pending).catch(() => {});
        outcome.push(f.name + " · " + err.message);
      }
    }
  } catch (err) {
    outcome.push(err.message);
  } finally {
    uploading = false;
    if (c === x && current === "docs") {
      if (typeof refreshReservations === "function") refreshReservations();
      bar();
      await renderFiles(x);
    }
    vaultStatus(outcome.join(" | "));
  }
}
function renderPhaseTracker(x, files) {
  const host = $("phaseTracker");
  if (!host) return;
  const nowIdx = phaseNow(x);
  const notes = files.map((f) => tripMeta(x, f.id));
  const checkPill = (label, kinds) => {
    const matched = notes.filter(
      (m) => kinds.includes(m.kind) && m.status !== "ארכיון",
    );
    if (!matched.length)
      return `<span class="pill miss">✗ ${e(label)} · חסר</span>`;
    const ok = matched.some((m) => ["נבדק", "הושלם"].includes(m.status));
    return `<span class="pill ${ok ? "ok" : "pending"}">${ok ? "✓" : "◷"} ${e(label)} · ${matched.length}</span>`;
  };
  const activeRefs = notes
    .filter((m) => m.ref && m.status !== "ארכיון")
    .map((m) => m.ref);
  const openIssues = (x.lists.issues || []).filter(
    (r) => r[3] !== "הושלם",
  ).length;
  const mapFiles = notes.filter(
    (m) => m.kind === "מפה" && m.status !== "ארכיון",
  ).length;
  const daysCount = (x.lists.days || []).length;
  const resCount = (x.lists.reservations || []).length;
  host.innerHTML = `<div class="phaseCard ${nowIdx === 0 ? "here" : ""}">
    <strong>1 · לפני הנסיעה ${nowIdx === 0 ? "(שלב נוכחי)" : ""}</strong>
    <div class="checkPills">
      ${checkPill("טיסה", ["טיסה"])}
      ${checkPill("מלון", ["מלון"])}
      ${checkPill("ביטוח", ["ביטוח"])}
      ${checkPill("דרכון/ויזה", ["דרכון/ויזה"])}
    </div>
    <small>${tripStart(x) ? "יציאה: " + e(tripStart(x)) : "טרם נקבע תאריך יציאה"}</small>
  </div>
  <div class="phaseCard ${nowIdx === 1 ? "here" : ""}">
    <strong>2 · במהלך הנסיעה ${nowIdx === 1 ? "(שלב נוכחי)" : ""}</strong>
    <div class="checkPills">
      ${checkPill("שוברים ומסלול", ["שובר", "מסלול", "העברה", "רכב", "אירוע"])}
      <span class="pill ${mapFiles || (x.data.liveFrom && x.data.liveTo) ? "ok" : "pending"}">🗺 מפות: ${mapFiles + (x.data.liveFrom && x.data.liveTo ? 1 : 0)}</span>
      <span class="pill ${daysCount ? "ok" : "pending"}">📅 ימים: ${daysCount}</span>
      <span class="pill ${resCount ? "ok" : "pending"}">✓ הזמנות: ${resCount}</span>
    </div>
    <small>${activeRefs.length ? "אסמכתאות: " + e(activeRefs.slice(0, 3).join(", ")) : "הוסיפו שוברים לאיתור PNR אוטומטי"}</small>
  </div>
  <div class="phaseCard ${nowIdx === 2 ? "here" : ""}">
    <strong>3 · אחרי הנסיעה ${nowIdx === 2 ? "(שלב נוכחי)" : ""}</strong>
    <div class="checkPills">
      ${checkPill("קבלות / חשבוניות", ["קבלה", "חשבונית"])}
      <span class="pill ${openIssues ? "miss" : "ok"}">${openIssues ? "פניות פתוחות: " + openIssues : "אין פניות פתוחות"}</span>
    </div>
    <div class="row">${nav("retention", "מעבר לשימור ומשוב לקוח")}</div>
  </div>`;
}
function vaultPanel() {
  const phase = phaseNow(c);
  return (
    '<section class="vaultIntro"><div><small>BRICHKA AI · TRAVEL HUB</small><h2>מסמכים והזמנות</h2><p>' +
    e([caption(c), tripStart(c), tripEnd(c)].filter(Boolean).join(" · ")) +
    '</p></div><div class="row">' +
    b("סנכרון לאופליין במכשיר", "pack:sync", "plain") +
    nav("offline", "שמירה ללא אינטרנט", "plain") +
    "</div></section>" +
    box(
      "מעקב תוכן מסמכים · לפני, בזמן ואחרי הנסיעה",
      '<div class="phaseTracker" id="phaseTracker"></div>',
    ) +
    box(
      "קבצים בתיק",
      '<div class="row"><label>שפות זיהוי התמונה (OCR)<select id="ocrLang"><option value="eng+heb+rus">אנגלית, עברית ורוסית</option><option value="eng+heb">עברית ואנגלית</option><option value="eng+rus">רוסית ואנגלית</option><option value="eng">אנגלית</option></select></label><small>הסריקה מתבצעת במכשיר. פרטים שזוהו ימלאו הזמנה במצב ״לבדיקה״. יש לאמת אותם מול המקור.</small></div>' +
        '<label class="dropArea" id="dropArea"><strong>＋ בחירת קבצים או גרירה מכל מקום במסך</strong><span>PDF · Word · Excel · PowerPoint · JPG · PNG · WebP · TXT · CSV · ICS · EML · HTML · MD · JSON · RTF · GPX · GeoJSON · KML</span><small>עד 10 MB לקובץ ו־100 MB לתיק. הקבצים נשמרים בדאטה-בייס ומסונכרנים אוטומטית לגישה ללא אינטרנט במכשיר זה. אין להעלות פרטי תשלום או מסמכי זיהוי.</small><input type="file" multiple id="tripUpload" accept="' +
        allAcceptedExts.map((t) => "." + t).join(",") +
        '"></label><p id="vaultStatus" role="status"></p>' +
        '<div class="phaseStrip">' +
        phases
          .map(
            (s, i) =>
              '<button class="' +
              (i === phase ? "here" : "") +
              '" data-phase="' +
              i +
              '">' +
              s +
              '<strong id="phaseCount' +
              i +
              '"></strong></button>',
          )
          .join("") +
        "</div>" +
        row(
          '<input type="search" id="docSearch" placeholder="חיפוש בשם, בתוכן שחולץ, טיסה או אסמכתה" aria-label="חיפוש במסמכים">',
          '<select id="docPhase" aria-label="שלב נסיעה"><option value="">כל השלבים</option>' +
            phases.map((s) => "<option>" + s + "</option>").join("") +
            "</select>",
          '<select id="docStatus" aria-label="מצב מסמך"><option value="">מסמכים פעילים</option>' +
            statuses.map((s) => "<option>" + s + "</option>").join("") +
            "</select>",
        ) +
        '<small>PDF עד 15 עמודים ותמונות JPG, PNG, WebP (כולל OCR מקומי במכשיר). קבצי KML, EML, MD, JSON, RTF ו־HTML מומרים אוטומטית לקריאה ושמירה מאובטחת.</small><div class="stack" id="docRows">טוענים מסמכים…</div><div class="stack" id="tripDocs"></div><details><summary>בדיקת תקינות הסריקה במכשיר</summary><p>בדיקת תמונה ו־PDF סרוק עם נתונים פיקטיביים. אינה שומרת קבצים בתיק.</p><button type="button" id="testScan">בדיקת OCR במכשיר</button><p id="scanResult" role="status" class="pre"></p></details>',
    ) +
    '<div id="bookingRows">' +
    tableFor("reservations") +
    "</div>" +
    row(nav("app7"), nav("ics"), nav("retention"), nav("offline"))
  );
}
let vaultWindowWired = false;
function mountVault() {
  const drop = $("dropArea"),
    input = $("tripUpload");
  if (!drop) return;
  if ($("testScan") && typeof deviceCheck === "function")
    $("testScan").onclick = deviceCheck;
  input.onchange = () => {
    addFiles([...input.files]);
    input.value = "";
  };
  const onOver = (ev) => {
    if (current !== "docs") return;
    if (![...(ev.dataTransfer?.types || [])].includes("Files")) return;
    ev.preventDefault();
    $("dropArea")?.classList.add("over");
  };
  const onLeave = (ev) => {
    if (ev.target === drop || ev.clientX <= 0 || ev.clientY <= 0)
      $("dropArea")?.classList.remove("over");
  };
  const onDrop = (ev) => {
    if (current !== "docs") return;
    if (!ev.dataTransfer?.files?.length) return;
    ev.preventDefault();
    $("dropArea")?.classList.remove("over");
    addFiles([...ev.dataTransfer.files]);
  };
  drop.ondragover = onOver;
  drop.ondragleave = onLeave;
  drop.ondrop = onDrop;
  if (!vaultWindowWired && typeof window !== "undefined") {
    vaultWindowWired = true;
    window.addEventListener("dragover", onOver);
    window.addEventListener("drop", onDrop);
  }
  for (const el of document.querySelectorAll("[data-phase]"))
    el.onclick = () => {
      $("docPhase").value =
        $("docPhase").value === phases[+el.dataset.phase]
          ? ""
          : phases[+el.dataset.phase];
      filterFiles();
    };
  for (const key of ["docPhase", "docSearch", "docStatus"])
    $(key).oninput = filterFiles;
  renderFiles(c);
  renderTripDocs(c);
}
function filterFiles() {
  const nodes = document.querySelectorAll("#docRows details");
  for (const el of nodes) {
    const m = tripMeta(c, el.dataset.doc),
      state = m.status || statuses[0];
    el.hidden = !!(
      ($("docPhase").value && $("docPhase").value !== (m.phase || phases[0])) ||
      ($("docStatus").value
        ? state !== $("docStatus").value
        : state === "ארכיון") ||
      !(el.querySelector("summary").textContent + JSON.stringify(m))
        .toLowerCase()
        .includes($("docSearch").value.trim().toLowerCase())
    );
  }
  phases.forEach((p, i) => {
    const a = [...nodes]
      .map((el) => tripMeta(c, el.dataset.doc))
      .filter((m) => (m.phase || phases[0]) === p && m.status !== "ארכיון");
    if ($("phaseCount" + i))
      $("phaseCount" + i).textContent =
        a.length +
        " קבצים · " +
        a.filter((m) => !["נבדק", "הושלם"].includes(m.status)).length +
        " לטיפול";
  });
  if ($("noDocs")) $("noDocs").hidden = [...nodes].some((n) => !n.hidden);
}
async function renderFiles(x) {
  const host = $("docRows");
  if (!host) return;
  try {
    if (mode === "cloud" && !rev.has(docKey(x))) await flushCloud();
    const files = await tripFiles(x);
    if (host !== $("docRows") || c !== x) return;
    renderPhaseTracker(x, files);
    const cachedSet = new Set();
    if (typeof offlineVaultFiles === "function") {
      try {
        (await offlineVaultFiles(x.id)).forEach((f) => cachedSet.add(f.id));
      } catch {}
    }
    host.innerHTML =
      files
        .map((f) => {
          const m = tripMeta(x, f.id);
          const displayName = m.origName || f.origName || f.name;
          const offTag =
            cachedSet.has(f.id) || f.offlineReady
              ? ' · <span class="pill ok">זמין ללא אינטרנט</span>'
              : "";
          const ctrl = (key, title, type) =>
            "<label>" +
            title +
            (Array.isArray(type)
              ? '<select data-note="' +
                key +
                '">' +
                type
                  .map(
                    (v) =>
                      "<option " +
                      (m[key] === v ? "selected" : "") +
                      ">" +
                      v +
                      "</option>",
                  )
                  .join("") +
                "</select>"
              : type === "memo"
                ? '<textarea rows="3" data-note="' +
                  key +
                  '">' +
                  e(m[key]) +
                  "</textarea>"
                : '<input data-note="' +
                  key +
                  '" type="' +
                  type +
                  '" value="' +
                  e(m[key]) +
                  '">') +
            "</label>";
          return (
            '<details class="docCard" data-doc="' +
            f.id +
            '"><summary><bdi>' +
            e(displayName) +
            "</bdi> · " +
            Math.ceil(f.bytes / 1024) +
            ' KB <span class="tag">' +
            e(m.kind || "אחר") +
            " · " +
            e(m.status || statuses[0]) +
            "</span>" +
            offTag +
            '</summary><div class="stack">' +
            row(
              b("עיון בקובץ", "file:view:" + f.id, "main"),
              b("＋ הוספה להזמנות", "file:reserve:" + f.id),
              b("הורדה", "file:download:" + f.id),
              b("בדיקת תוכן מחדש", "file:scan:" + f.id),
            ) +
            '<p class="sub">' +
            e(
              [
                m.ocr != null ? "OCR · " + m.ocr + "/100" : "",
                m.applied ? "הוזנה טיוטת הזמנה לבדיקה" : "",
                m.issue,
              ]
                .filter(Boolean)
                .join(" · "),
            ) +
            "</p>" +
            pair(
              ctrl("kind", "סוג", tripKinds),
              ctrl("phase", "שלב", phases),
              ctrl("status", "מצב", statuses),
              ctrl("ref", "אסמכתה", "text"),
              ctrl("due", "מועד מעקב", "date"),
              ctrl("expiry", "בתוקף עד", "date"),
            ) +
            ((m.flights || []).length
              ? '<p class="sub">מספרי טיסה שזוהו: ' +
                e(m.flights.join(", ")) +
                "</p>"
              : "") +
            '<p class="pre">' +
            e(
              m.summary ||
                "אין טקסט קריא. ניתן לעיין בקובץ ולהוסיף סיכום ידני.",
            ) +
            "</p>" +
            ((m.dates || []).length
              ? "<div>בחירת מועד מעקב מהתוכן " +
                m.dates
                  .map(
                    (d) =>
                      '<button data-suggest="' +
                      e(d) +
                      '">' +
                      e(d) +
                      "</button>",
                  )
                  .join(" ") +
                "</div>"
              : "") +
            ctrl("note", "סיכום, שינויים ופעולה הבאה", "memo") +
            b("שמירה בתיק", "save") +
            "</div></details>"
          );
        })
        .join("") + '<p id="noDocs">אין קבצים להצגה בסינון הנבחר.</p>';
    host.oninput = (ev) => {
      const field = ev.target,
        card = field.closest("details");
      if (!card || !field.dataset.note || x !== c) return;
      const m = ((x.data.fileNotes ??= {})[card.dataset.doc] ??= {
        name: card.querySelector("bdi").textContent,
      });
      m[field.dataset.note] = field.value;
      m.checkedAt = today();
      card.querySelector(".tag").textContent =
        (m.kind || "אחר") + " · " + (m.status || statuses[0]);
      x.updated = Date.now();
      save();
      filterFiles();
      renderPhaseTracker(x, files);
    };
    host.onclick = (ev) => {
      if (ev.target.dataset.suggest) {
        const field = ev.target
          .closest("details")
          .querySelector("[data-note=due]");
        field.value = ev.target.dataset.suggest;
        field.dispatchEvent(new Event("input", { bubbles: true }));
      }
    };
    filterFiles();
    // Auto-cache uncached files in the background for offline access when online
    if (
      mode === "cloud" &&
      navigator.onLine &&
      typeof offlineVaultPutFile === "function"
    ) {
      const missing = files.filter(
        (f) => !cachedSet.has(f.id) && f.bytes <= 10485760,
      );
      if (missing.length && missing.length <= 15) {
        (async () => {
          for (const f of missing) {
            if (c !== x || current !== "docs") break;
            try {
              await readFileBytes(x, f);
            } catch {}
          }
        })();
      }
    }
  } catch (err) {
    host.textContent = err.message;
  }
}
let activeFileURL;
async function fileAction(k, id) {
  const x = c,
    f = (await tripFiles(x)).find((f) => f.id === id);
  if (!f) return;
  if (k === "reserve") {
    const m = tripMeta(x, id);
    const allowedTypes = [
      "טיסה",
      "מלון",
      "רכב",
      "העברה",
      "אטרקציה",
      "רכבת",
      "ביטוח",
      "אחר",
    ];
    const rType = allowedTypes.includes(m.kind) ? m.kind : "אחר";
    const dates = [...(m.dates || [])].sort();
    const startD = dates[0] || tripStart(x) || "";
    const endD = dates[1] || (dates[0] ? dates[0] : tripEnd(x) || "");
    rows("reservations", x).push({
      0: rType,
      1: "",
      2: m.ref || "",
      3: startD,
      4: endD,
      5: m.status === "אושר" ? "אושר מול הספק" : "לבדיקה",
      6: [m.origName || f.name, (m.flights || []).join(", "), m.note || ""]
        .filter(Boolean)
        .join(" · "),
    });
    if (m.ref && $("icsRef") && !$("icsRef").value) $("icsRef").value = m.ref;
    x.updated = Date.now();
    save();
    showToast("נוספה שורה להזמנות בתיק מתוך " + (m.origName || f.name));
    go("docs");
    return;
  }
  const buf = await readFileBytes(x, f),
    ext = tripExt(f.name);
  if (c !== x) return;
  if (k === "scan") {
    if (uploading) return;
    uploading = true;
    try {
      const info =
        typeof analyzeAttachment === "function"
          ? await analyzeAttachment({ name: f.name }, buf, x, true)
          : scanFile(
              tripMeta(x, id).origName || f.name,
              await fileText(ext, buf).catch(() => ""),
              x,
            );
      if (c !== x || !$("docRows")) return;
      const prev = tripMeta(x, id);
      const m = {
        ...info,
        ...prev,
        status: "לבדיקה",
        issue: info.issue,
        ocr: info.ocr,
        booking: info.booking,
        dates: info.dates,
        flights: info.flights,
        summary: info.summary || prev.summary,
        ref: prev.ref || info.ref,
      };
      const outcome =
        typeof fillReservation === "function"
          ? fillReservation(x, m, id)
          : "";
      (x.data.fileNotes ??= {})[id] = m;
      x.updated = Date.now();
      save();
      if (mode === "cloud") await flushCloud();
      if (typeof refreshReservations === "function") refreshReservations();
      await renderFiles(x);
      vaultStatus(info.issue || outcome || "הסריקה הושלמה. בדקו את הפרטים.");
    } finally {
      uploading = false;
    }
    return;
  }
  const displayName = tripMeta(x, id).origName || f.name;
  if (k === "download") return download(displayName, buf, tripMime[ext]);
  const url = URL.createObjectURL(new Blob([buf], { type: tripMime[ext] }));
  activeFileURL = url;
  modal(
    displayName,
    (tripMime[ext].startsWith("image/")
      ? '<img class="mapImage" src="' + url + '">'
      : ext === "pdf"
        ? '<iframe class="filePreview" title="PDF" src="' + url + '"></iframe>'
        : ["geojson", "gpx"].includes(ext)
          ? '<canvas class="mapImage" id="trackCanvas" width="1100" height="750"></canvas>'
          : '<p class="pre">' +
            e(
              (await fileText(ext, buf).catch(() => "")).slice(0, 18000) ||
                "פתחו את הקובץ לאחר הורדה במכשיר.",
            ) +
            "</p>") +
      '<a class="btn" download="' +
      e(displayName) +
      '" href="' +
      url +
      '">הורדה</a>',
  );
  if ($("trackCanvas")) paintTrack($("trackCanvas"), ext, buf);
}
function docAlerts(x) {
  return Object.values(x.data.fileNotes || {})
    .filter((m) => !["הושלם", "ארכיון"].includes(m.status))
    .flatMap((m) => [
      ...(m.status === "נבדק" ? [] : [[m.due, "בדיקת מסמך · " + m.name]]),
      [m.expiry, "תוקף מסמך · " + m.name],
    ]);
}
