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
const tripExt = (name) => name.split(".").pop().toLowerCase();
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
async function fileText(ext, bytes, scan) {
  const decode = (t) => new TextDecoder().decode(t);
  if (["csv", "txt", "ics"].includes(ext))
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
  const ext = tripExt(name),
    s = (name + " " + text.slice(0, 15000)).toLowerCase(),
    kind =
      [
        [/\.(geojson|gpx)\b|מפה|\bmap\b/, "מפה"],
        [/טיסה|כרטיס עלייה|flight|boarding|e-ticket/, "טיסה"],
        [/מלון|hotel|accommodation/, "מלון"],
        [/ביטוח|insurance/, "ביטוח"],
        [/חשבונית|invoice/, "חשבונית"],
        [/קבלה|receipt/, "קבלה"],
        [/שובר|voucher/, "שובר"],
        [/מסלול|itinerary/, "מסלול"],
        [/רכב|car rental/, "רכב"],
        [/העברה|transfer/, "העברה"],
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
  const buf = new Uint8Array(f.bytes);
  for (let part = 0; part * partSize < f.bytes; part++) {
    const result = await rpc("file_get", { key: docKey(x), id: f.id, part });
    buf.set(tripDecode(result.body), part * partSize);
  }
  if ((await hashFile(buf)) !== f.hash) throw Error("בדיקת שלמות הקובץ נכשלה");
  checkBytes(buf, tripExt(f.name));
  return buf;
}
const vaultStatus = (t) => {
  if ($("vaultStatus")) $("vaultStatus").textContent = t;
  else showToast(t);
};
async function tripFiles(x) {
  return (await rpc("files", { key: docKey(x) })).items;
}
async function addFiles(files, forced) {
  if (uploading || !files.length) return;
  const x = c,
    office = remote.office.id;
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
        const ext = tripExt(f.name);
        if (
          !f.size ||
          f.size > 10485760 ||
          f.name.length > 180 ||
          !Object.hasOwn(tripMime, ext)
        )
          throw Error("קובץ לא נתמך, ריק או מעל 10 MB");
        vaultStatus("בודקים ומעלים למשרד · " + f.name);
        const buf = new Uint8Array(await f.arrayBuffer());
        checkBytes(buf, ext);
        const hash = await hashFile(buf);
        if (known.some((z) => z.hash === hash))
          throw Error("הקובץ כבר קיים בתיק");
        const info = await analyzeAttachment(f, buf, x);
        if (x !== c || remote?.office.id !== office)
          throw Error("התיק השתנה במהלך הקריאה. לא בוצעה העלאה.");
        if (forced) {
          info.kind = forced;
          info.phase = phases[1];
        }
        const id = uid(),
          base = { key: docKey(x), id };
        await rpc("file_start", { ...base, name: f.name, bytes: f.size, hash });
        pending = base;
        for (let part = 0; part * partSize < buf.length; part++) {
          vaultStatus(
            f.name +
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
        const added = fillReservation(x, info, id);
        (x.data.fileNotes ??= {})[id] = info;
        x.updated = Date.now();
        save();
        await flushCloud();
        outcome.push(
          f.name +
            " · נשמר" +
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
      refreshReservations();
      bar();
      await renderFiles(x);
    }
    vaultStatus(outcome.join(" | "));
  }
}
function vaultPanel() {
  const phase = phaseNow(c);
  return (
    '<section class="vaultIntro"><div><small>BRICHKA AI · TRAVEL HUB</small><h2>מסמכים והזמנות</h2><p>' +
    e([caption(c), tripStart(c), tripEnd(c)].filter(Boolean).join(" · ")) +
    "</p></div>" +
    nav("offline", "שמירה ללא אינטרנט", "plain") +
    "</section>" +
    box(
      "קבצים בתיק",
      '<div class="row"><label>שפות זיהוי התמונה<select id="ocrLang"><option value="eng+heb+rus">אנגלית, עברית ורוסית</option><option value="eng+heb">עברית ואנגלית</option><option value="eng+rus">רוסית ואנגלית</option><option value="eng">אנגלית</option></select></label><small>הסריקה מתבצעת במכשיר. פרטים שזוהו ימלאו הזמנה במצב ״לבדיקה״. יש לאמת אותם מול המקור.</small></div>' +
        '<label class="dropArea" id="dropArea"><strong>＋ בחירת קבצים או גרירה לכאן</strong><span>PDF · Word · Excel · PowerPoint · JPG · PNG · WebP · TXT · CSV · ICS · GPX · GeoJSON</span><small>עד 10 MB לקובץ ו־100 MB לתיק. הקבצים זמינים לחברי המשרד המורשים. אין להעלות פרטי תשלום או מסמכי זיהוי.</small><input type="file" multiple id="tripUpload" accept="' +
        Object.keys(tripMime)
          .map((t) => "." + t)
          .join(",") +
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
          '<input type="search" id="docSearch" placeholder="חיפוש בשם, בתוכן שחולץ או באסמכתה" aria-label="חיפוש במסמכים">',
          '<select id="docPhase" aria-label="שלב נסיעה"><option value="">כל השלבים</option>' +
            phases.map((s) => "<option>" + s + "</option>").join("") +
            "</select>",
          '<select id="docStatus" aria-label="מצב מסמך"><option value="">מסמכים פעילים</option>' +
            statuses.map((s) => "<option>" + s + "</option>").join("") +
            "</select>",
        ) +
        '<small>PDF עד 15 עמודים ותמונות JPG, PNG, WebP. קובץ נעול או לא קריא דורש הזנה ידנית.</small><div class="stack" id="docRows">טוענים מסמכים…</div><details><summary>בדיקת תקינות הסריקה במכשיר</summary><p>בדיקת תמונה ו־PDF סרוק עם נתונים פיקטיביים. אינה שומרת קבצים בתיק.</p><button type="button" id="testScan">בדיקת OCR במכשיר</button><p id="scanResult" role="status" class="pre"></p></details>',
    ) +
    '<div id="bookingRows">' +
    tableFor("reservations") +
    "</div>" +
    row(nav("app7"), nav("ics"), nav("offline"))
  );
}
function mountVault() {
  const drop = $("dropArea"),
    input = $("tripUpload");
  if (!drop) return;
  $("testScan").onclick = deviceCheck;
  input.onchange = () => {
    addFiles([...input.files]);
    input.value = "";
  };
  drop.ondragover = (ev) => {
    ev.preventDefault();
    drop.classList.add("over");
  };
  drop.ondragleave = () => drop.classList.remove("over");
  drop.ondrop = (ev) => {
    ev.preventDefault();
    drop.classList.remove("over");
    addFiles([...ev.dataTransfer.files]);
  };
  for (const el of document.querySelectorAll("[data-phase]"))
    el.onclick = () => {
      $("docPhase").value = phases[+el.dataset.phase];
      filterFiles();
    };
  for (const key of ["docPhase", "docSearch", "docStatus"])
    $(key).oninput = filterFiles;
  renderFiles(c);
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
    if (!rev.has(docKey(x))) await flushCloud();
    const files = await tripFiles(x);
    if (host !== $("docRows") || c !== x) return;
    host.innerHTML =
      files
        .map((f) => {
          const m = tripMeta(x, f.id);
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
            e(f.name) +
            "</bdi> · " +
            Math.ceil(f.bytes / 1024) +
            ' KB <span class="tag">' +
            e(m.kind || "אחר") +
            " · " +
            e(m.status || statuses[0]) +
            '</span></summary><div class="stack">' +
            row(
              b("עיון בקובץ", "file:view:" + f.id, "main"),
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
  } catch (err) {
    host.textContent = err.message;
  }
}
let activeFileURL;
async function fileAction(k, id) {
  const x = c,
    f = (await tripFiles(x)).find((f) => f.id === id);
  if (!f) return;
  const buf = await readFileBytes(x, f),
    ext = tripExt(f.name);
  if (c !== x) return;
  if (k === "scan") {
    if (uploading) return;
    uploading = true;
    try {
      const info = await analyzeAttachment(f, buf, x, true);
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
        summary: info.summary || prev.summary,
        ref: prev.ref || info.ref,
      };
      const outcome = fillReservation(x, m, id);
      (x.data.fileNotes ??= {})[id] = m;
      x.updated = Date.now();
      save();
      await flushCloud();
      refreshReservations();
      await renderFiles(x);
      vaultStatus(info.issue || outcome || "הסריקה הושלמה. בדקו את הפרטים.");
    } finally {
      uploading = false;
    }
    return;
  }
  if (k === "download") return download(f.name, buf, tripMime[ext]);
  const url = URL.createObjectURL(new Blob([buf], { type: tripMime[ext] }));
  activeFileURL = url;
  modal(
    f.name,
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
      e(f.name) +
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
