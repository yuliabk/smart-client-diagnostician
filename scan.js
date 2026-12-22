"use strict";
const ocrRoot = () => new URL("ocr/", document.baseURI).href;
async function recognizePage(canvas, ctx) {
  if (!ctx.worker) {
    vaultStatus(
      "טוענים זיהוי טקסט מקומי · בפעם הראשונה ההורדה עשויה להימשך דקה",
    );
    const root = ocrRoot();
    const { default: T } = await import(root + "tesseract.esm.min.js");
    ctx.worker = await T.createWorker(ctx.lang || "eng+heb+rus", 1, {
      workerPath: root + "worker.min.js",
      workerBlobURL: false,
      corePath: root + "core.js",
      langPath: root.slice(0, -1),
      cachePath: "brichka-ocr1",
      logger: (m) => {
        if (m.status === "recognizing text")
          vaultStatus(
            "זיהוי טקסט במכשיר · עמוד " +
              (ctx.page || 1) +
              " · " +
              Math.round(100 * m.progress) +
              "%",
          );
      },
      errorHandler: () => {},
    });
    await ctx.worker.setParameters({
      tessedit_pageseg_mode: "3",
      user_defined_dpi: "220",
      preserve_interword_spaces: "1",
    });
  }
  let { data } = await ctx.worker.recognize(canvas, { rotateAuto: true });
  if (!data.text.trim()) {
    await ctx.worker.setParameters({ tessedit_pageseg_mode: "6" });
    try {
      data = (await ctx.worker.recognize(canvas)).data;
    } finally {
      await ctx.worker.setParameters({ tessedit_pageseg_mode: "3" });
    }
  }
  ctx.scores.push(Math.round(data.confidence));
  return data.text.trim();
}
async function analyzeAttachment(file, buf, x, force = false) {
  const ext = tripExt(file.name);
  const scan = {
    scores: [],
    force,
    lang: $("ocrLang")?.value || "eng+heb+rus",
    page: 1,
  };
  let text = "",
    issue = "";
  try {
    if (["png", "webp", "jpg", "jpeg"].includes(ext)) {
      const img = await createImageBitmap(
        new Blob([buf], { type: tripMime[ext] }),
      );
      try {
        const scale = Math.min(2.5, 2450 / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const g = canvas.getContext("2d", { alpha: false });
        g.fillStyle = "#fff";
        g.fillRect(0, 0, canvas.width, canvas.height);
        g.filter = "grayscale(1) contrast(115%)";
        g.drawImage(img, 0, 0, canvas.width, canvas.height);
        text = await recognizePage(canvas, scan);
      } finally {
        img.close();
      }
    } else text = await fileText(ext, buf, scan);
  } catch {
    issue = "הקריאה לא הושלמה. נסו סריקה מחדש או הזנה ידנית.";
  } finally {
    await scan.worker?.terminate().catch(() => {});
  }
  const m = scanFile(file.name, text, x);
  m.ocr = scan.scores.length ? Math.min(...scan.scores) : null;
  m.issue =
    issue ||
    scan.issue ||
    (scan.scores.length && !text.trim() ? "לא זוהה טקסט קריא." : "");
  m.summary = text
    .replace(/[ \t]+/g, " ")
    .trim()
    .slice(0, 2500);
  m.booking = reservationFrom(text, m);
  if (m.booking) {
    m.ref = m.booking[2];
    if (m.booking[0] !== "אחר") m.kind = m.booking[0];
    m.dates = [
      ...new Set([...m.dates, ...m.booking.slice(3, 5).filter(Boolean)]),
    ].sort();
  }
  return m;
}
function parseTripDay(str) {
  if (!str) return "";
  str = str.replace(/\b(20\d)\s+(\d)(?=[-./]\d{1,2}[-./]\d{1,2}\b)/g, "$1$2");
  const date = str.match(/\b(20\d\d)[-./](\d{1,2})[-./](\d{1,2})\b/),
    rev = str.match(/\b(\d{1,2})[-./](\d{1,2})[-./](20\d\d)\b/);
  let parts = date ? date.slice(1) : rev ? [rev[3], rev[2], rev[1]] : null;
  if (!parts) {
    const mon = str.match(/\b(\d{1,2})\s*([A-Za-z]{3})[a-z]*[, ]*?(20\d\d)\b/i);
    if (mon)
      parts = [
        mon[3],
        String(
          1 +
            [
              "jan",
              "feb",
              "mar",
              "apr",
              "may",
              "jun",
              "jul",
              "aug",
              "sep",
              "oct",
              "nov",
              "dec",
            ].indexOf(mon[2].toLowerCase()),
        ),
        mon[1],
      ];
  }
  if (!parts) return "";
  const iso = parts.map((p) => p.padStart(2, "0")).join("-");
  return Number.isFinite(Date.parse(iso)) &&
    new Date(iso).toISOString().startsWith(iso)
    ? iso
    : "";
}
function reservationFrom(raw, m) {
  const text = raw
    .normalize("NFKC")
    .replace(/[\u200e\u200f\u202a-\u202e]/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\r/g, "\n")
    .slice(0, 80000);
  const lines = text
    .split(/\n/)
    .map((x) => x.trim())
    .filter(Boolean);
  const refRx =
    /(?:\bPNR\b|record locator|booking (?:ref(?:erence)?|id|no\.?|number|code)|reservation (?:id|reference|number|code)|confirmation (?:no\.?|code|number|id)|מספר (?:הזמנה|אישור)|קוד הזמנה|אסמכתה|номер брони(?:рования)?|код бронирования)\s*[:#№.-]?\s*([a-z0-9][a-z0-9-]{3,23})\b/gi;
  const refs = [
    ...new Set(
      [...text.matchAll(refRx)]
        .map((a) => a[1].toUpperCase())
        .filter(
          (s) =>
            ![
              "DATE",
              "NAME",
              "NUMBER",
              "HOTEL",
              "CODE",
              "BOOKING",
              "FLIGHT",
              "CONFIRMED",
              "CHECK",
              "REFERENCE",
            ].includes(s) && !/^20\d\d-\d\d/.test(s),
        ),
    ),
  ];
  if (refs.length > 1) {
    m.issue =
      "נמצאו כמה אסמכתאות שונות. יש לפצל את המסמך או להוסיף את ההזמנות ידנית.";
    return null;
  }
  const ref = refs[0] || "";
  if (/cancell?ed|בוטל|отменено|отменена/i.test(text)) {
    m.issue = "נמצאה הודעת ביטול. נדרשת בדיקה ידנית.";
    return null;
  }
  const type =
    /hotel|מלון|отель|заезд/i.test(text) &&
    !/boarding pass|כרטיס עלייה/i.test(text)
      ? "מלון"
      : /PNR|flight|טיסה|рейс|airline/i.test(text)
        ? "טיסה"
        : /check[ -]?in/i.test(text)
          ? "מלון"
          : m.kind;
  if (
    ![
      "טיסה",
      "מלון",
      "רכב",
      "העברה",
      "ביטוח",
      "אטרקציה",
      "רכבת",
      "שובר",
    ].includes(type)
  )
    return null;
  const get = (re) => {
    for (const line of lines) {
      const v = line.match(re)?.[1]?.trim();
      if (v)
        return v
          .replace(
            /\s+(?:PNR|booking|check[ -]|departure|arrival|confirmation)\b.*/i,
            "",
          )
          .slice(0, 105);
    }
    return "";
  };
  const vendor = get(
    /^(?:hotel(?: name)?|supplier|property(?: name)?|airline|carrier|שם המלון|מלון|ספק|חברת תעופה|отель|авиакомпания)\s*[:#-]\s*(.+)$/i,
  );
  const from = parseTripDay(
    get(
      /(?:check[ -]?in(?: date)?|departure(?: date)?|pick[ -]?up|start date|תאריך כניסה|כניסה|יציאה|המראה|заезд|вылет)\s*[:.-]?\s*(.+)/i,
    ),
  );
  const to = parseTripDay(
    get(
      /(?:check[ -]?out(?: date)?|return(?: date)?|drop[ -]?off|end date|תאריך עזיבה|עזיבה|חזרה|выезд|возвращение)\s*[:.-]?\s*(.+)/i,
    ),
  );
  const number = get(
    /^(?:flight(?: no| number)?|מספר טיסה|рейс)\s*[:#.-]?\s*([A-Z\d]{2,3}\s?\d{1,4})\b/i,
  );
  const route = text.match(/\b[A-Z]{3}\s*(?:→|->|[-–])\s*[A-Z]{3}\b/)?.[0];
  const room = get(
    /^(?:room(?: type)?|סוג חדר|חדר|номер комнаты)\s*[:#-]\s*(.+)$/i,
  );
  const guests = get(/^(?:guests|נוסעים|אורחים|гости)\s*[:#-]\s*([1-9]\d?)\b/i);
  if (!ref && !(vendor && from)) return null;
  if (!ref) m.issue = "לא נמצאה אסמכתה. יש להשלים ידנית.";
  if (from && to && to < from)
    m.issue = "תאריכים סותרים. יש לבדוק את מועד הסיום.";
  return [
    type === "שובר" ? "אחר" : type,
    vendor,
    ref,
    from,
    from && to < from ? "" : to,
    "לבדיקה",
    [number, route, room, guests && "אורחים " + guests]
      .filter(Boolean)
      .join(" · "),
  ];
}
function fillReservation(x, m, id) {
  const rec = m.booking;
  if (!rec) return "";
  if (m.ocr != null && m.ocr < 48) {
    m.issue = "איכות הזיהוי נמוכה. בדקו את המקור והזינו פרטים ידנית.";
    return "";
  }
  const list = (x.lists.reservations ??= []);
  if (m.applied || list.some((r) => r.sourceDoc === id))
    return "המסמך כבר נקלט";
  if (
    rec[2] &&
    list.some(
      (r) =>
        String(r[2] || "")
          .trim()
          .toUpperCase() === rec[2] && [rec[0], "לבחירה", "אחר"].includes(r[0]),
    )
  ) {
    m.issue = "האסמכתה כבר מופיעה בתיק. ההזמנה המקורית נשמרה ללא שינוי.";
    return m.issue;
  }
  if (!rec[2] && list.some((r) => r[1] === rec[1] && r[3] === rec[3]))
    return "כבר קיימת הזמנה דומה בתיק";
  const newRow = Object.fromEntries(rec.map((v, i) => [i, v]));
  newRow.sourceDoc = id;
  list.push(newRow);
  m.applied = true;
  return "התווספה הזמנה לבדיקה";
}
async function deviceCheck() {
  const out = $("scanResult"),
    button = $("testScan");
  if (uploading || !button) return;
  uploading = true;
  button.disabled = true;
  try {
    const x = { v: {}, data: {}, lists: {} };
    const report = [];
    for (const [name, ref] of [
      ["check.png", "BR7285"],
      ["check.pdf", "BR6148"],
    ]) {
      out.textContent = "בדיקת " + name;
      const res = await fetch(tripAssets(name), { cache: "no-store" });
      if (!res.ok) throw Error("קובץ הבדיקה אינו זמין");
      const m = await analyzeAttachment(
        { name },
        new Uint8Array(await res.arrayBuffer()),
        x,
      );
      fillReservation(x, m, name);
      fillReservation(x, m, name);
      const r = x.lists.reservations?.at(-1);
      const good =
        r &&
        r[2] === ref &&
        r[1] === "Travel House" &&
        r[3] === "2027-05-10" &&
        r[4] === "2027-05-15" &&
        r[5] === "לבדיקה" &&
        m.ocr != null;
      report.push(
        name +
          " · " +
          (good ? "עבר" : "לא עבר") +
          " · " +
          (m.ocr ?? "ללא זיהוי") +
          " · " +
          (r
            ? Object.values(r).slice(0, 6).join(" | ")
            : m.issue || "אין הזמנה"),
      );
    }
    report.push(
      "מספר רשומות לאחר קריאה כפולה · " + (x.lists.reservations?.length || 0),
    );
    out.textContent = report.join("\n");
  } catch (err) {
    out.textContent = err.message;
  } finally {
    uploading = false;
    button.disabled = false;
    vaultStatus("הבדיקה מקומית. תיק הלקוח לא השתנה.");
  }
}
function refreshReservations() {
  const host = $("bookingRows");
  if (!host) return;
  host.innerHTML = tableFor("reservations");
  smartFields();
}
