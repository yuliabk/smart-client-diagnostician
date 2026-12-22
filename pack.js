"use strict";
function paintTrack(canvas, ext, bytes) {
  const txt = new TextDecoder().decode(bytes),
    paths = [];
  function walk(v, depth = 0) {
    if (!v || depth > 12 || paths.length > 12000) return;
    if (Array.isArray(v)) {
      if (typeof v[0] === "number") paths.push([v]);
      else if (typeof v[0]?.[0] === "number") paths.push(v);
      else v.forEach((x) => walk(x, depth + 1));
    } else
      walk(
        v.geometry || v.features || v.coordinates || v.geometries,
        depth + 1,
      );
  }
  if (ext === "gpx") {
    const doc = new DOMParser().parseFromString(txt, "application/xml");
    for (const s of doc.querySelectorAll("trkseg,rte"))
      paths.push(
        [...s.querySelectorAll("trkpt,rtept")].map((t) => [
          Number(t.getAttribute("lon")),
          Number(t.getAttribute("lat")),
        ]),
      );
    for (const t of doc.querySelectorAll("wpt"))
      paths.push([
        [Number(t.getAttribute("lon")), Number(t.getAttribute("lat"))],
      ]);
  } else walk(JSON.parse(txt));
  let l = 180,
    r = -180,
    t = -90,
    z = 90,
    n = 0;
  for (const a of paths)
    for (const p of a) {
      if (
        !Array.isArray(p) ||
        !Number.isFinite(p[0]) ||
        !Number.isFinite(p[1]) ||
        Math.abs(p[0]) > 180 ||
        Math.abs(p[1]) > 90 ||
        ++n > 300000
      )
        throw Error("קואורדינטות לא נתמכות");
      l = Math.min(l, p[0]);
      r = Math.max(r, p[0]);
      t = Math.max(t, p[1]);
      z = Math.min(z, p[1]);
    }
  if (!n) throw Error("אין נקודות במסלול");
  const ctx = canvas.getContext("2d"),
    w = canvas.width,
    h = canvas.height;
  const aspect = Math.max(0.02, Math.cos(((t + z) * Math.PI) / 360)),
    scale = Math.min(
      (w - 110) / Math.max(0.0001, aspect * (r - l)),
      (h - 150) / Math.max(0.0001, t - z),
    );
  ctx.fillStyle = "#edf5f5";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#cadfdf";
  ctx.lineWidth = 1;
  for (let j = 0; j < w; j += 50) {
    ctx.beginPath();
    ctx.moveTo(j, 0);
    ctx.lineTo(j, h);
    ctx.moveTo(0, j);
    ctx.lineTo(w, j);
    ctx.stroke();
  }
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#117681";
  ctx.lineWidth = 4;
  for (const a of paths) {
    ctx.beginPath();
    for (let i = 0; i < a.length; i++) {
      let [x, y] = a[i],
        u = w / 2 + (x - (l + r) / 2) * scale * aspect,
        v = h / 2 - (y - (t + z) / 2) * scale;
      if (i === 0) ctx.moveTo(u, v);
      else ctx.lineTo(u, v);
      if (i === 0 || i === a.length - 1) {
        ctx.fillStyle = i ? "#db6a3d" : "#144764";
        ctx.fillRect(u - 6, v - 6, 12, 12);
      }
    }
    ctx.stroke();
  }
  ctx.fillStyle = "#0c263f";
  ctx.font = "21px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(
    "N ↑    " +
      ext.toUpperCase() +
      "   ·   " +
      n +
      " pts    |    " +
      z.toFixed(5) +
      " … " +
      t.toFixed(5) +
      "  /  " +
      l.toFixed(5) +
      " … " +
      r.toFixed(5),
    w / 2,
    36,
  );
  ctx.fillText(
    "תוואי מתוך הקובץ · התחלה בכחול וסיום בכתום · ללא שכבת רחובות",
    w / 2,
    h - 22,
  );
}
async function routePicture(x) {
  const start = x.data.liveFrom,
    end = x.data.liveTo;
  if (!start && !end) return "";
  const r = await fetch(tripAssets("geo.json"));
  if (!r.ok) throw Error("טעינת נתוני המפה נכשלה");
  const { land, air } = await r.json();
  const pins = [start, end].filter((k) => k && Object.hasOwn(air, k));
  if (!pins.length) return "";
  const cv = document.createElement("canvas");
  cv.width = 1440;
  cv.height = 820;
  const ctx = cv.getContext("2d");
  const [a, b] = pins.map((k) => air[k]),
    to = b || a;
  const center = [(a[0] + to[0]) / 2, (a[1] + to[1]) / 2],
    span = Math.max(
      16,
      Math.abs(a[1] - to[1]) * 1.5,
      Math.abs(a[0] - to[0]) * 2.6,
    ),
    scale = 1340 / span;
  const px = (lng) => 720 + (lng - center[1]) * scale,
    py = (lat) => 410 - (lat - center[0]) * scale;
  ctx.fillStyle = "#d5eafa";
  ctx.fillRect(0, 0, 1440, 820);
  ctx.fillStyle = "#faf8ed";
  ctx.strokeStyle = "#adc4bc";
  ctx.lineWidth = 1.6;
  for (const shape of land) {
    ctx.beginPath();
    for (const [lng, lat] of shape) ctx.lineTo(px(lng), py(lat));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.strokeStyle = "#0e7886";
  ctx.lineWidth = 5;
  ctx.setLineDash([10, 9]);
  ctx.beginPath();
  ctx.moveTo(px(a[1]), py(a[0]));
  ctx.lineTo(px(to[1]), py(to[0]));
  ctx.stroke();
  pins.forEach((k, i) => {
    let [lat, lng] = air[k],
      u = px(lng),
      v = py(lat);
    ctx.fillStyle = i ? "#d65732" : "#134e61";
    ctx.beginPath();
    ctx.arc(u, v, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#10213c";
    ctx.font = "bold 26px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(k, u, v + (i ? 44 : -19));
  });
  ctx.fillStyle = "#10213c";
  ctx.textAlign = "center";
  ctx.font = "23px sans-serif";
  ctx.fillText(
    "BRICHKA AI    /    " +
      pins.join("  →  ") +
      "     ·     OurAirports   ·   Natural Earth",
    720,
    790,
  );
  return cv.toDataURL("image/png");
}
function offlinePanel() {
  return (
    '<section class="vaultIntro"><div><small>BRICHKA AI · OFFLINE</small><h2>הנסיעה שלי ללא אינטרנט</h2><p>' +
    e(caption(c)) +
    "</p></div>" +
    nav("docs", "מסמכים והזמנות", "plain") +
    "</section>" +
    streetPanel() +
    box(
      "הכנת עותק לקריאה בלבד",
      "<p>העותק כולל את המסלול היומי, סיכום הנסיעה, אנשי הקשר, ההזמנות, השוברים, תוצאות חיפוש ואת הקבצים הפעילים בתיק. אין צורך בחיבור או בכניסה לחשבון לפתיחת קובץ שהורד.</p><p>בחרו סיסמה ייחודית ושמרו אותה בנפרד. אי אפשר לאפס אותה בעותק. הורידו שוב אחרי כל שינוי. אל תשמרו במכשיר משותף.</p>" +
        pair(
          '<label>סיסמה לעותק · 12 תווים לפחות<input id="lock1" type="password" minlength="12" autocomplete="new-password"></label>',
          '<label>אימות סיסמה<input id="lock2" type="password" autocomplete="new-password"></label>',
        ) +
        row(
          b("הורדת תיק מוצפן", "pack:create", "main"),
          b("שמירה בדפדפן הזה", "pack:local"),
          '<a class="btn" target="_blank" rel="noopener" href="./offline.html">פתיחת עותקים במכשיר</a>',
        ) +
        '<p class="sub">לקובץ שהורד פתחו את קובץ ה־HTML בדפדפן. לעותק בדפדפן שמרו את דף העותקים בסימניות לפני היציאה. מחיקת נתוני האתר מוחקת עותקים בדפדפן. קבצים שחולצו מהעותק נשמרים במכשיר ללא סיסמת התיק.</p><p role="status" id="packStatus"></p>',
    ) +
    box(
      "מפות לדרך",
      '<p>מפת התמצאות לפי שדות התעופה בתיק. לצפייה ברחובות ללא רשת, הוסיפו מראש מפה כתמונה או PDF. ניתן להציג גם תוואי GPX או GeoJSON.</p><div id="worldMap"></div>' +
        row(nav("search", "בחירת שדות תעופה"), nav("docs", "העלאת מפה")),
    ) +
    tableFor("days") +
    tableFor("reservations")
  );
}
function mountOffline() {
  setupArea();
  const p = $("worldMap");
  if (!p) return;
  routePicture(c)
    .then((img) => {
      p.innerHTML = img
        ? '<img class="mapImage" alt="מפת התמצאות" src="' + img + '">'
        : "הוסיפו קודי שדה תעופה בחיפוש או צרפו קובץ מפה.";
    })
    .catch((err) => (p.textContent = err.message));
}
async function packKey(password, salt) {
  const base = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", iterations: 600000, salt, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
function packDB(op, arg) {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open("brichka-travel-packs-v1", 1);
    r.onupgradeneeded = () =>
      r.result.createObjectStore("copies", { keyPath: "id" });
    r.onerror = () => reject(r.error);
    r.onsuccess = () => {
      const db = r.result,
        t = db.transaction(
          "copies",
          op === "getAllKeys" || op === "get" ? "readonly" : "readwrite",
        ),
        store = t.objectStore("copies");
      const request = op === "getAllKeys" ? store.getAllKeys() : store[op](arg);
      t.oncomplete = () => {
        db.close();
        resolve(request.result);
      };
      t.onabort = () => reject(t.error);
    };
  });
}
function packReader() {
  let stopNav,
    active,
    links = [],
    timer;
  const el = (id) => document.getElementById(id);
  function tag(parent, kind, text) {
    const n = document.createElement(kind);
    n.textContent = text;
    parent.append(n);
    return n;
  }
  function lock() {
    stopNav?.();
    stopNav = null;
    clearTimeout(timer);
    el("reader").replaceChildren();
    el("auth").hidden = false;
    el("password").value = "";
    el("msg").textContent = "";
    for (const link of links) URL.revokeObjectURL(link);
    links = [];
  }
  const embedded = el("sealed").textContent.trim();
  function choose(pack) {
    active = pack;
    el("msg").textContent = "העותק מוכן לפתיחה";
    el("password").focus();
  }
  async function list() {
    const parent = el("choices");
    parent.replaceChildren();
    for (const id of (await packDB("getAllKeys")).reverse()) {
      const div = tag(parent, "div", "");
      tag(div, "button", new Date(id).toLocaleString("he-IL")).onclick =
        async () => choose(await packDB("get", id));
      tag(div, "button", "מחיקה מהמכשיר").onclick = async () => {
        if (confirm("למחוק עותק זה מהמכשיר בלבד?")) {
          await packDB("delete", id);
          active = null;
          lock();
          list();
        }
      };
    }
    if (!parent.childElementCount)
      tag(parent, "p", "טרם נשמרו עותקים בדפדפן זה.");
  }
  if (embedded) active = JSON.parse(embedded);
  else
    list().catch(() => (el("msg").textContent = "אין גישה לאחסון בדפדפן זה."));
  el("unlock").onsubmit = async (ev) => {
    ev.preventDefault();
    if (!active) {
      el("msg").textContent = "בחרו עותק לפתיחה";
      return;
    }
    try {
      const key = await packKey(el("password").value, tripDecode(active.salt));
      const bytes = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: tripDecode(active.iv) },
        key,
        tripDecode(active.data),
      );
      const pack = JSON.parse(new TextDecoder().decode(bytes));
      lock();
      el("auth").hidden = true;
      const root = el("reader");
      tag(root, "button", "נעילה").onclick = lock;
      tag(root, "h1", pack.title);
      tag(
        root,
        "small",
        "עותק מיום " +
          new Date(active.id).toLocaleString("he-IL") +
          " · לקריאה בלבד",
      );
      if (pack.streets)
        stopNav = showNavigation(tag(root, "div", ""), pack.streets);
      for (const [name, body] of pack.groups) {
        if (!body) continue;
        tag(root, "h2", name);
        tag(root, "p", body);
      }
      if (pack.map) {
        tag(root, "h2", "מפת התמצאות בין שדות תעופה");
        tag(root, "img", "").src = pack.map;
      }
      tag(root, "h2", "מסמכים ומפות · " + pack.files.length);
      for (const f of pack.files) {
        const node = tag(root, "details", "");
        tag(node, "summary", f.name);
        tag(node, "p", f.info);
        node.ontoggle = () => {
          if (!node.open || node.dataset.built) return;
          node.dataset.built = "1";
          const data = tripDecode(f.content),
            url = URL.createObjectURL(new Blob([data], { type: f.type }));
          links.push(url);
          const a = tag(node, "a", "שמירת הקובץ במכשיר");
          a.download = f.name;
          a.href = url;
          if (f.type.startsWith("image/")) tag(node, "img", "").src = url;
          else if (f.type === "application/pdf") {
            const frame = tag(node, "iframe", "");
            frame.src = url;
            frame.title = f.name;
          } else if (["gpx", "geojson"].includes(f.ext)) {
            const cv = tag(node, "canvas", "");
            cv.width = 1100;
            cv.height = 750;
            try {
              paintTrack(cv, f.ext, data);
            } catch {
              tag(node, "p", "אין תוואי קריא. פתחו את הקובץ במכשיר.");
            }
          } else if (f.type.startsWith("text/"))
            tag(node, "p", new TextDecoder().decode(data).slice(0, 120000));
        };
      }
      timer = setTimeout(lock, 15 * 60 * 1000);
    } catch {
      el("msg").textContent = "סיסמה שגויה או עותק פגום";
    }
  };
  window.addEventListener("pagehide", lock);
}
function readerHTML(pack) {
  return (
    '<!doctype html><html dir="rtl" lang="he"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data: blob:; frame-src blob:; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; form-action \'none\'"><title>BRICHKA AI | תיק נסיעה</title><style>body{font:17px/1.55 system-ui;background:#eff4f7;color:#152e49;margin:0 auto;max-width:840px;padding:1em;overflow-wrap:anywhere}header{background:#103347;color:white;letter-spacing:.1em;padding:22px;border-radius:18px}main,section,details{border-radius:16px;padding:20px;background:white;margin:15px 0}main:empty{display:none}h1,h2{font-size:1.3em}p{white-space:pre-wrap}button,a,input,summary{padding:12px;font:inherit;max-width:100%;box-sizing:border-box;border-radius:10px;cursor:pointer}button,a{display:inline-block;background:#076570;color:white;border:0;margin:5px;text-decoration:none}input,details{border:1px solid #b8d1d7}iframe,img,canvas{display:block;width:100%;border:0}iframe{height:72vh}</style><header dir="ltr">BRICHKA AI &nbsp; / &nbsp; TRAVEL HUB</header><section id="auth"><h1>תיק נסיעה ללא אינטרנט</h1><div id="choices"></div><form id="unlock"><label>סיסמת העותק <input required type="password" autocomplete="off" id="password"></label><button>פתיחת תיק</button></form><p id="msg" role="status"></p><small>התיק ננעל אחרי 15 דקות. קבצים שיורדו מהתיק אינם מוגנים בסיסמה זו.</small></section><main id="reader"></main><script id="sealed" type="application/json">' +
    (pack ? JSON.stringify(pack) : "") +
    "</script><script>const tripDecode=" +
    tripDecode.toString() +
    ";\n" +
    [walkingGraph, showNavigation, paintTrack, packKey, packDB, packReader]
      .map((f) => f.toString())
      .join("\n") +
    "\npackReader();</script></html>"
  );
}
async function makePack(local) {
  const x = c,
    pw = $("lock1").value,
    info = $("packStatus");
  if (pw.length < 12 || pw !== $("lock2").value) {
    info.textContent = "נדרשות שתי סיסמאות זהות של 12 תווים לפחות";
    return;
  }
  if (uploading) return;
  uploading = true;
  try {
    info.textContent = "מאמתים שמירה וטוענים מסמכים…";
    save();
    await flushCloud();
    if (x !== c) throw Error("התיק השתנה");
    const documents = (await tripFiles(x)).filter(
      (f) => tripMeta(x, f.id).status !== "ארכיון",
    );
    const d = x.data;
    const format = (k) =>
      (x.lists[k] || [])
        .map((r) =>
          Object.entries(r)
            .filter(([i]) => /^\d+$/.test(i) && fields[k][+i + 1])
            .filter(([i, v]) => v)
            .map(
              ([i, v]) =>
                fields[k][+i + 1].split("|")[0].replace(/[@#]/g, "") +
                " · " +
                v,
            )
            .join(" | "),
        )
        .join("\n");
    const payload = {
      title: caption(x),
      streets: mapFor(x),
      map: await routePicture(x),
      groups: [
        ["מועדי נסיעה", [tripStart(x), tripEnd(x)].filter(Boolean).join(" - ")],
        ["מסלול", d.route],
        ["תכנון יומי", format("days")],
        [
          "הזמנות ושוברים",
          [x.v.icsRef, d.vouchers, format("reservations")]
            .filter(Boolean)
            .join("\n"),
        ],
        ["אנשי קשר", d.contacts],
        [
          "חיפושים קודמים · נדרש אימות מול הספק",
          (d.liveResults || [])
            .filter((r) => r.kind === "search")
            .map((r) => r.when + "\n" + r.text)
            .join("\n\n"),
        ],
      ],
      files: [],
    };
    for (const [i, f] of documents.entries()) {
      if (x !== c) throw Error("התיק השתנה");
      info.textContent =
        "קובץ " + (i + 1) + " מתוך " + documents.length + " · " + f.name;
      const m = tripMeta(x, f.id),
        ext = tripExt(f.name);
      payload.files.push({
        name: f.name,
        ext,
        type: tripMime[ext],
        info: [m.kind, m.phase, m.ref, m.status, m.due, m.note]
          .filter(Boolean)
          .join(" · "),
        content: tripBytes(await readFileBytes(x, f)),
      });
    }
    const salt = crypto.getRandomValues(new Uint8Array(16)),
      iv = crypto.getRandomValues(new Uint8Array(12)),
      key = await packKey(pw, salt);
    const encrypted = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      key,
      new TextEncoder().encode(JSON.stringify(payload)),
    );
    const pack = {
      id: Date.now(),
      salt: tripBytes(salt),
      iv: tripBytes(iv),
      data: tripBytes(new Uint8Array(encrypted)),
    };
    if (c !== x || !info.isConnected) throw Error("המסך הוחלף");
    if (local) {
      const sw = clerkFrame()
        ? parent.navigator.serviceWorker
        : navigator.serviceWorker;
      if (!sw) throw Error("שמירה בדפדפן אינה זמינה. הורידו קובץ מוצפן.");
      const registration = await sw.register(
        new URL(clerkFrame() ? "offline-sw.js" : "sw.js", document.baseURI)
          .href,
      );
      const worker = registration.installing || registration.waiting;
      if (worker && worker.state !== "activated")
        await new Promise((ok, bad) => {
          const t = setTimeout(
            () => bad(Error("ההתקנה לא הושלמה. נסו שוב")),
            16000,
          );
          worker.addEventListener("statechange", () => {
            if (worker.state === "activated") {
              clearTimeout(t);
              ok();
            } else if (worker.state === "redundant") {
              clearTimeout(t);
              bad(Error("הדפדפן לא התקין את הדף"));
            }
          });
        });
      if (!(await caches.match(new URL("offline.html", document.baseURI).href)))
        throw Error("דף העותקים לא נשמר. הורידו קובץ מוצפן.");
      await packDB("put", pack);
      info.textContent =
        "העותק נשמר בדפדפן. פתחו את דף העותקים ושמרו אותו בסימניות.";
    } else {
      download(
        "BRICHKA-Travel-" + today() + ".html",
        readerHTML(pack),
        "text/html;charset=utf-8",
      );
      info.textContent =
        "הוכן עותק מוצפן עם " +
        documents.length +
        " קבצים. פתחו אותו מההורדות לפני היציאה.";
    }
    $("lock1").value = $("lock2").value = "";
  } catch (err) {
    info.textContent = "לא הושלמה השמירה · " + err.message;
  } finally {
    uploading = false;
  }
}
