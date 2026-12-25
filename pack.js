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
  } else if (ext === "kml") {
    const doc = new DOMParser().parseFromString(txt, "application/xml");
    for (const coord of doc.querySelectorAll("coordinates")) {
      const pts = coord.textContent
        .trim()
        .split(/\s+/)
        .map((pair) => pair.split(",").map(Number))
        .filter(([lon, lat]) => Number.isFinite(lon) && Number.isFinite(lat))
        .map(([lon, lat]) => [lon, lat]);
      if (pts.length) paths.push(pts);
    }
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
// Cases and files kept on this device, sealed with AES-GCM. The key belongs to one agent, cannot be exported,
// and is deleted with the copies on sign-out (components/offline-vault-guard.tsx). Without a key nothing is written.
// This function is also copied into the offline reader, so it must not use anything outside it.
function caseVault() {
  const paths = { cases: "id", files: "key", keys: "id" };
  const open = (name, create) =>
    new Promise((resolve, reject) => {
      const r = indexedDB.open(name, 1);
      r.onupgradeneeded = () => {
        if (!create) return r.transaction.abort();
        for (const [store, keyPath] of Object.entries(paths))
          r.result.createObjectStore(store, { keyPath });
      };
      r.onsuccess = () => resolve(r.result);
      r.onerror = (ev) => {
        ev.preventDefault?.();
        if (create) reject(r.error);
        else resolve(null);
      };
    });
  const run = (d, names, mode, work) =>
    new Promise((resolve, reject) => {
      const t = d.transaction(names, mode);
      let out;
      t.oncomplete = () => {
        d.close();
        resolve(out);
      };
      t.onabort = () => {
        d.close();
        reject(t.error || Error("אין מפתח פעיל לעותקים במכשיר זה"));
      };
      work(t, (value) => (out = value));
    });
  const use = async (names, mode, work) =>
    run(await open("brichka-offline-vault-v2", true), names, mode, work);
  const ask = (names, op, arg) =>
    use([names], "readonly", (t, done) => {
      const r = t.objectStore(names)[op](arg);
      r.onsuccess = () => done(r.result);
    });
  const newKey = async (owner) => ({
    id: "device",
    tag: crypto.randomUUID(),
    owner,
    key: await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]),
  });
  // A sealed record opens only in its own place.
  const place = (store, id) => new TextEncoder().encode(store + "/" + id);
  async function seal(k, store, value) {
    const { blob, ...rest } = value,
      id = value[paths[store]],
      head = new TextEncoder().encode(JSON.stringify(rest)),
      body = blob ? new Uint8Array(blob) : new Uint8Array(0),
      plain = new Uint8Array(4 + head.length + body.length),
      iv = crypto.getRandomValues(new Uint8Array(12));
    new DataView(plain.buffer).setUint32(0, head.length);
    plain.set(head, 4);
    plain.set(body, 4 + head.length);
    const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: place(store, id) }, k.key, plain);
    return { [paths[store]]: id, ...(store === "files" ? { caseId: value.caseId } : {}), iv, data };
  }
  async function unseal(k, store, record) {
    if (!k || !record) return undefined;
    try {
      const plain = new Uint8Array(
          await crypto.subtle.decrypt(
            { name: "AES-GCM", iv: record.iv, additionalData: place(store, record[paths[store]]) },
            k.key,
            record.data,
          ),
        ),
        size = new DataView(plain.buffer).getUint32(0),
        value = JSON.parse(new TextDecoder().decode(plain.subarray(4, 4 + size)));
      if (plain.length > 4 + size) value.blob = plain.slice(4 + size);
      return value;
    } catch {
      return undefined;
    }
  }
  // Written only if the key is still the one it was sealed with, so a late save cannot return after sign-out.
  async function write(k, store, records) {
    if (!k) throw Error("אין מפתח פעיל לעותקים במכשיר זה");
    await use(["keys", store], "readwrite", (t) => {
      const r = t.objectStore("keys").get("device");
      r.onsuccess = () => {
        if (r.result?.tag !== k.tag) return t.abort();
        for (const record of records) t.objectStore(store).put(record);
      };
    });
  }
  const deviceKey = () => ask("keys", "get", "device");
  // Copies from before encryption are sealed once, and the open store is deleted.
  async function sealOldCopies() {
    const old = await open("brichka-offline-vault-v1", false);
    if (!old) return;
    const found = { cases: [], files: [] };
    await run(old, ["cases", "files"], "readonly", (t) => {
      for (const store of Object.keys(found)) {
        const r = t.objectStore(store).getAll();
        r.onsuccess = () => (found[store] = r.result);
      }
    });
    if (found.cases.length || found.files.length) {
      const fresh = await newKey("");
      await use(["keys"], "readwrite", (t) => {
        const r = t.objectStore("keys").get("device");
        r.onsuccess = () => r.result || t.objectStore("keys").put(fresh);
      });
      const k = await deviceKey();
      for (const store of Object.keys(found))
        for (const value of found[store]) await write(k, store, [await seal(k, store, value)]);
    }
    await new Promise((resolve, reject) => {
      const r = indexedDB.deleteDatabase("brichka-offline-vault-v1");
      r.onsuccess = resolve;
      r.onerror = () => reject(r.error);
    });
  }
  let started;
  const start = () =>
    (started ||= sealOldCopies().catch((err) => {
      started = null;
      throw err;
    }));
  return {
    // The signed-in agent takes the store. Copies of another agent are deleted. Copies with no known owner
    // stay only for cases this agent can open now.
    async claim(email, caseIds) {
      await start();
      const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(email).trim().toLowerCase())),
        owner = Array.from(new Uint8Array(hash), (x) => x.toString(16).padStart(2, "0")).join(""),
        fresh = await newKey(owner);
      await use(["keys", "cases", "files"], "readwrite", (t) => {
        const keys = t.objectStore("keys"),
          r = keys.get("device");
        r.onsuccess = () => {
          const have = r.result;
          if (have?.owner === owner) return;
          if (have?.owner !== "") {
            t.objectStore("cases").clear();
            t.objectStore("files").clear();
            keys.put(fresh);
            return;
          }
          keys.put({ ...have, owner });
          for (const store of ["cases", "files"]) {
            const all = t.objectStore(store).getAll();
            all.onsuccess = () => {
              for (const x of all.result)
                if (!caseIds.includes(store === "cases" ? x.id : x.caseId)) t.objectStore(store).delete(x[paths[store]]);
            };
          }
        };
      });
    },
    async get(store, id) {
      await start();
      return unseal(await deviceKey(), store, await ask(store, "get", id));
    },
    async getAll(store, caseId) {
      await start();
      const k = await deviceKey(),
        out = [];
      for (const record of await ask(store, "getAll")) {
        const value = caseId && record.caseId !== caseId ? undefined : await unseal(k, store, record);
        if (value) out.push(value);
      }
      return out;
    },
    async put(store, value) {
      await start();
      const k = await deviceKey();
      if (!k) throw Error("אין מפתח פעיל לעותקים במכשיר זה");
      await write(k, store, [await seal(k, store, value)]);
    },
    // How many files each case has, without opening them.
    async fileCounts() {
      await start();
      const out = {};
      for (const f of await ask("files", "getAll")) out[f.caseId] = (out[f.caseId] || 0) + 1;
      return out;
    },
    async wipe() {
      await use(["keys", "cases", "files"], "readwrite", (t) => {
        for (const store of Object.keys(paths)) t.objectStore(store).clear();
      });
      indexedDB.deleteDatabase("brichka-offline-vault-v1");
    },
  };
}
const offlineVault = caseVault();
const offlineVaultDB = (store, op, arg) => offlineVault[op](store, arg);
async function offlineVaultCases() {
  const all = (await offlineVaultDB("cases", "getAll")) || [];
  return all.sort((a, b) => (b.updated || 0) - (a.updated || 0));
}
async function offlineVaultFiles(caseId) {
  return offlineVaultDB("files", "getAll", caseId);
}
async function offlineVaultGetFile(caseId, fileId) {
  return offlineVaultDB("files", "get", `${caseId}:${fileId}`);
}
async function offlineVaultPutFile(entry) {
  return offlineVaultDB("files", "put", entry);
}
function formatCaseGroups(x) {
  const d = x.data || {};
  const fmtList = (k) =>
    (x.lists?.[k] || [])
      .map((r) =>
        Object.entries(r)
          .filter(
            ([i]) =>
              /^\d+$/.test(i) &&
              (typeof fields === "undefined" || fields[k]?.[+i + 1]),
          )
          .filter(([, val]) => val)
          .map(
            ([idx, val]) =>
              (typeof fields !== "undefined" && fields[k]?.[+idx + 1]
                ? fields[k][+idx + 1].split("|")[0].replace(/[@#]/g, "") + " · "
                : "") + val,
          )
          .join(" | "),
      )
      .join("\n");
  return [
    ["מועדי נסיעה", [tripStart(x), tripEnd(x)].filter(Boolean).join(" - ")],
    ["יעד ומסלול", d.route],
    ["תכנון יומי", fmtList("days")],
    [
      "הזמנות ושוברים",
      [x.v?.icsRef, d.vouchers, fmtList("reservations")]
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
  ];
}
async function selectedMap(x) {
  if (typeof mapFor !== "function") return null;
  if (activeStreetMap?.owner === x) return mapFor(x);
  try {
    const cached = await offlineVaultDB("cases", "get", x.id);
    if (
      cached?.officeId &&
      (mode === "offline" || cached.officeId === remote?.office?.id)
    )
      return cached.streets || null;
  } catch {}
  return null;
}
async function buildCaseSnapshot(x) {
  let mapImg = "";
  try {
    mapImg = await routePicture(x);
  } catch {}
  return {
    id: x.id,
    title: caption(x),
    updated: x.updated || Date.now(),
    v: structuredClone(x.v || {}),
    data: structuredClone(x.data || {}),
    lists: structuredClone(x.lists || {}),
    versions: structuredClone(x.versions || []),
    styles: structuredClone(x.styles || []),
    questions: structuredClone(x.questions || []),
    officeId:
      mode === "offline"
        ? (await offlineVaultDB("cases", "get", x.id))?.officeId
        : remote?.office?.id,
    streets: await selectedMap(x),
    journey:
      typeof cachedJourney === "function"
        ? activeJourney?.x === x &&
          currentJourney(activeJourney) &&
          activeJourney.value
          ? activeJourney.value
          : await cachedJourney(x)
        : null,
    map: mapImg,
    groups: formatCaseGroups(x),
  };
}
let offlineSyncTimer;
function queueOfflineSync() {
  if (typeof scheduleJourney === "function") scheduleJourney();
  if (typeof indexedDB === "undefined") return;
  clearTimeout(offlineSyncTimer);
  offlineSyncTimer = setTimeout(() => {
    if (c)
      buildCaseSnapshot(c)
        .then((snap) => offlineVaultDB("cases", "put", snap))
        .catch(() => {});
  }, 1200);
}
// Cases already sealed in this window, so a save seals only the cases that changed.
const sealedCases = new Map();
async function syncAllCasesOffline() {
  if (typeof indexedDB === "undefined" || typeof db === "undefined") return;
  for (const x of db.cases || []) {
    try {
      const text = JSON.stringify(x);
      if (sealedCases.get(x.id) === text) continue;
      await offlineVaultDB("cases", "put", await buildCaseSnapshot(x));
      sealedCases.set(x.id, text);
    } catch {}
  }
}
async function syncCaseOffline(x) {
  const snap = await buildCaseSnapshot(x);
  await offlineVaultDB("cases", "put", snap);
  let fileCount = 0;
  if (mode === "cloud" && navigator.onLine) {
    const files = (await tripFiles(x)).filter(
      (f) => tripMeta(x, f.id).status !== "ארכיון",
    );
    for (const f of files) {
      await readFileBytes(x, f);
      fileCount++;
    }
  } else {
    fileCount = (await offlineVaultFiles(x.id)).length;
  }
  try {
    const sw = clerkFrame()
      ? parent.navigator.serviceWorker
      : navigator.serviceWorker;
    if (sw) {
      await sw.register(
        new URL(clerkFrame() ? "offline-sw.js" : "sw.js", document.baseURI)
          .href,
      );
    }
  } catch {}
  return fileCount;
}
function offlinePanel() {
  return (
    '<section class="vaultIntro"><div><small>BRICHKA AI · OFFLINE</small><h2>הנסיעה שלי ללא אינטרנט</h2><p>' +
    e(caption(c)) +
    '</p></div><div class="row">' +
    b("סנכרון מלא למכשיר", "pack:sync", "plain") +
    nav("docs", "מסמכים והזמנות", "plain") +
    "</div></section>" +
    (typeof journeyPanel === "function" ? journeyPanel() : "") +
    (typeof streetPanel === "function" ? streetPanel() : "") +
    box(
      "גישה אוטומטית ללא אינטרנט (מסלולים, הזמנות, מפות ומסמכים)",
      "<p>התיקים נשמרים אוטומטית במכשיר בצורה מוצפנת ונפתחים ללא אינטרנט. ביציאה מהחשבון, או בכניסה של סוכן אחר, הם נמחקים מהמכשיר. כל עוד לא יצאתם מהחשבון, מי שמשתמש בדפדפן הזה יכול לפתוח אותם.</p>" +
        row(
          b("סנכרון התיק ומסמכיו עכשיו", "pack:sync", "main"),
          b("הורדת תיק אופליין מוכן ללקוח (.html)", "pack:client"),
          '<a class="btn" target="_blank" rel="noopener" href="./offline.html">פתיחת קורא אופליין במכשיר ↗</a>',
        ) +
        '<p role="status" id="packStatus"></p>',
    ) +
    box(
      "הכנת עותק מוצפן בסיסמה (אופציונלי לשיתוף מאובטח)",
      "<p>ניתן גם לייצא או לשמור עותק מוצפן בסיסמה (AES-GCM, 12 תווים לפחות).</p>" +
        pair(
          '<label>סיסמה לעותק · 12 תווים לפחות<input id="lock1" type="password" minlength="12" autocomplete="new-password"></label>',
          '<label>אימות סיסמה<input id="lock2" type="password" autocomplete="new-password"></label>',
        ) +
        row(
          b("הורדת תיק מוצפן", "pack:create"),
          b("שמירה מוצפנת בדפדפן", "pack:local"),
        ),
    ) +
    box(
      "מפות לדרך",
      '<p>מפת התמצאות לפי שדות התעופה בתיק. לצפייה ברחובות ללא רשת, הוסיפו מראש מפה כתמונה או PDF. ניתן להציג גם תוואי GPX, GeoJSON או KML.</p><div id="worldMap"></div>' +
        row(nav("search", "בחירת שדות תעופה"), nav("docs", "העלאת מפה")),
    ) +
    tableFor("days") +
    tableFor("reservations")
  );
}
function mountOffline() {
  if (typeof setupJourney === "function") setupJourney();
  if (typeof setupArea === "function") setupArea();
  const p = $("worldMap");
  if (!p) return;
  routePicture(c)
    .then((img) => {
      p.innerHTML = img
        ? '<img class="mapImage" alt="מפת התמצאות" src="' + img + '">'
        : "הוסיפו קודי שדה תעופה בחיפוש או צרפו קובץ מפה.";
    })
    .catch(async () => {
      try {
        const snap = await offlineVaultDB("cases", "get", c.id);
        p.innerHTML = snap?.map
          ? '<img class="mapImage" alt="מפת התמצאות" src="' + snap.map + '">'
          : "מפה תופיע לאחר סנכרון מקוון או העלאת קובץ מפה.";
      } catch {
        p.textContent = "לא ניתן לטעון מפה כרגע.";
      }
    });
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
    if (el("password")) el("password").value = "";
    el("msg").textContent = "";
    for (const link of links) URL.revokeObjectURL(link);
    links = [];
  }
  function renderPack(pack, timestamp, isEncrypted) {
    lock();
    el("auth").hidden = true;
    const root = el("reader");
    tag(root, "button", isEncrypted ? "נעילה" : "חזרה לרשימת התיקים").onclick =
      lock;
    tag(root, "h1", pack.title || "תיק נסיעה");
    tag(
      root,
      "small",
      (timestamp
        ? "מעודכן ל־" + new Date(timestamp).toLocaleString("he-IL") + " · "
        : "") + "קריאה מלאה ללא אינטרנט",
    );
    if (pack.journey?.maps?.length || pack.journey?.issues?.length) {
      tag(root, "p", journeySummary(pack.journey));
      for (const message of pack.journey.issues) tag(root, "p", message);
      for (const m of pack.journey.maps)
        if (!m.data) tag(root, "p", m.title + " · " + (m.error || "מפה חסרה"));
    }
    if (pack.journey?.maps?.some((i) => i.data))
      stopNav = journeyViewer(tag(root, "div", ""), pack.journey, pack.streets);
    else if (pack.streets && typeof showNavigation === "function")
      stopNav = showNavigation(tag(root, "div", ""), pack.streets);
    for (const [name, body] of pack.groups || []) {
      if (!body) continue;
      tag(root, "h2", name);
      tag(root, "p", body);
    }
    if (pack.map) {
      tag(root, "h2", "מפת התמצאות בין שדות תעופה");
      tag(root, "img", "").src = pack.map;
    }
    const files = pack.files || [];
    tag(root, "h2", "מסמכים ומפות · " + files.length);
    if (!files.length) {
      tag(
        root,
        "p",
        "אין מסמכים שמורים בתיק זה. היכנסו לתיק במצב מקוון וסנכרנו מסמכים.",
      );
    }
    for (const f of files) {
      const node = tag(root, "details", "");
      tag(node, "summary", f.name);
      if (f.info) tag(node, "p", f.info);
      node.ontoggle = () => {
        if (!node.open || node.dataset.built) return;
        node.dataset.built = "1";
        const data = f.blob
          ? f.blob instanceof Uint8Array
            ? f.blob
            : new Uint8Array(f.blob)
          : tripDecode(f.content);
        const type = f.type || "application/octet-stream";
        const url = URL.createObjectURL(new Blob([data], { type }));
        links.push(url);
        const a = tag(node, "a", "שמירת הקובץ במכשיר");
        a.download = f.name;
        a.href = url;
        if (type.startsWith("image/")) tag(node, "img", "").src = url;
        else if (type === "application/pdf") {
          const frame = tag(node, "iframe", "");
          frame.src = url;
          frame.title = f.name;
        } else if (["gpx", "geojson", "kml"].includes(f.ext)) {
          const cv = tag(node, "canvas", "");
          cv.width = 1100;
          cv.height = 750;
          try {
            paintTrack(cv, f.ext, data);
          } catch {
            tag(node, "p", "אין תוואי קריא. פתחו את הקובץ במכשיר.");
          }
        } else if (type.startsWith("text/"))
          tag(node, "p", new TextDecoder().decode(data).slice(0, 120000));
      };
    }
    if (isEncrypted)
      timer = setTimeout(
        () => {
          if (!stopNav?.driving?.()) return lock();
          const map = root.querySelector(":scope > div");
          if (!map) return lock();
          root.replaceChildren(map);
          for (const link of links) URL.revokeObjectURL(link);
          links = [];
          tag(root, "button", "נעילה וסיום הניווט").onclick = lock;
          tag(root, "p", "המסמכים ננעלו. המפה נשארת פתוחה בזמן הנהיגה.");
          function check() {
            if (!stopNav?.driving?.()) lock();
            else timer = setTimeout(check, 15000);
          }
          check();
        },
        15 * 60 * 1000,
      );
  }
  const embedded = el("sealed").textContent.trim();
  function choose(pack) {
    active = pack;
    el("msg").textContent = "העותק המוצפן מוכן לפתיחה";
    el("password")?.focus();
  }
  async function listSynced() {
    const host = el("syncedCases"),
      vault = caseVault();
    if (!host) return;
    host.replaceChildren();
    try {
      const cases = (await vault.getAll("cases")).sort(
        (a, b) => (b.updated || 0) - (a.updated || 0),
      );
      if (!cases.length) {
        tag(
          host,
          "p",
          "טרם סונכרנו תיקים אוטומטיים בדפדפן זה. פתחו את TRAVEL HUB במצב מקוון כדי לסנכרן.",
        );
        return;
      }
      const counts = await vault.fileCounts();
      for (const sc of cases) {
        const div = tag(host, "div", "");
        tag(
          div,
          "button",
          `${sc.title || "תיק נסיעה"} · ${counts[sc.id] || 0} קבצים · פתיחה מיידית`,
        ).onclick = async () =>
          renderPack(
            {
              title: sc.title,
              streets: sc.streets,
              journey: sc.journey,
              map: sc.map,
              groups: sc.groups,
              files: await vault.getAll("files", sc.id),
            },
            sc.updated,
            false,
          );
      }
    } catch {
      tag(host, "p", "אין גישה לזיכרון המקומי בדפדפן זה.");
    }
  }
  async function listEncrypted() {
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
          listEncrypted();
        }
      };
    }
    if (!parent.childElementCount)
      tag(parent, "p", "טרם נשמרו עותקים מוצפנים בדפדפן זה.");
  }
  if (embedded) {
    const parsed = JSON.parse(embedded);
    if (parsed.open === true) {
      if (el("syncedBlock")) el("syncedBlock").hidden = true;
      if (el("encryptedBlock")) el("encryptedBlock").hidden = true;
      renderPack(parsed, parsed.id, false);
    } else {
      active = parsed;
      el("encryptedBlock").open = true;
      if (el("syncedBlock")) el("syncedBlock").hidden = true;
    }
  } else {
    listSynced();
    listEncrypted().catch(
      () => (el("msg").textContent = "אין גישה לאחסון בדפדפן זה."),
    );
  }
  el("unlock").onsubmit = async (ev) => {
    ev.preventDefault();
    if (!active) {
      el("msg").textContent = "בחרו עותק מוצפן לפתיחה";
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
      renderPack(pack, active.id, true);
    } catch {
      el("msg").textContent = "סיסמה שגויה או עותק פגום";
    }
  };
  window.addEventListener("pagehide", lock);
}
function readerHTML(pack) {
  return (
    '<!doctype html><html dir="rtl" lang="he"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data: blob:; frame-src blob:; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; form-action \'none\'"><title>BRICHKA AI | תיק נסיעה ללא אינטרנט</title><style>body{font:17px/1.55 system-ui;background:#eff4f7;color:#152e49;margin:0 auto;max-width:860px;padding:1em;overflow-wrap:anywhere}header{background:#103347;color:white;letter-spacing:.1em;padding:22px;border-radius:18px}main,section,details{border-radius:16px;padding:20px;background:white;margin:15px 0}main:empty{display:none}h1,h2{font-size:1.3em;margin:.2em 0 .6em}p{white-space:pre-wrap}button,a,input,summary{padding:12px;font:inherit;max-width:100%;box-sizing:border-box;border-radius:10px;cursor:pointer}button,a{display:inline-block;background:#076570;color:white;border:0;margin:5px;text-decoration:none}input,details{border:1px solid #b8d1d7}iframe,img,canvas{display:block;width:100%;border:0;border-radius:12px}iframe{height:72vh}#syncedCases div,#choices div{margin:8px 0}</style><header dir="ltr">BRICHKA AI &nbsp; / &nbsp; TRAVEL HUB</header><section id="auth"><h1>תיקי נסיעה ללא אינטרנט</h1><div id="syncedBlock"><h2>תיקים שמורים במכשיר (נמחקים ביציאה מהחשבון)</h2><div id="syncedCases"></div></div><details id="encryptedBlock"><summary>עותקים מוצפנים בסיסמה</summary><div id="choices"></div><form id="unlock"><label>סיסמת העותק <input required type="password" autocomplete="off" id="password"></label><button>פתיחת תיק מוצפן</button></form></details><p id="msg" role="status"></p><small>מסלולים, הזמנות, מפות ומסמכים זמינים גם במצב טיסה. המסמכים המוצפנים ננעלים אחרי 15 דקות. בזמן נהיגה עם GPS המפה בלבד תישאר פתוחה.</small></section><main id="reader"></main><script id="sealed" type="application/json">' +
    (pack ? JSON.stringify(pack).replace(/</g, "\\u003c") : "") +
    "</script><script>const tripDecode=" +
    tripDecode.toString() +
    ";\n" +
    [
      roadLocation,
      drivingGraph,
      drivingProgress,
      tripAudio,
      roadTest,
      walkingGraph,
      showNavigation,
      journeySummary,
      journeyViewer,
      loadJourneyArea,
      paintTrack,
      packKey,
      packDB,
      caseVault,
      packReader,
    ]
      .map((f) => f.toString())
      .join("\n") +
    "\npackReader();</script></html>"
  );
}
async function installTripReader() {
  const sw = clerkFrame()
    ? parent.navigator.serviceWorker
    : navigator.serviceWorker;
  if (!sw) throw Error("שמירה בדפדפן אינה זמינה. הורידו קובץ מוצפן.");
  const registration = await sw.register(
    new URL(clerkFrame() ? "offline-sw.js" : "sw.js", document.baseURI).href,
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
}
async function makePack(modeOrLocal) {
  const x = c,
    info = $("packStatus") || $("vaultStatus");
  const actionMode =
    modeOrLocal === true
      ? "local"
      : modeOrLocal === false
        ? "create"
        : modeOrLocal || "create";
  if (uploading) return;
  uploading = true;
  try {
    if (actionMode === "sync") {
      if (info)
        info.textContent =
          "מסנכרנים תיק, מסלולים, הזמנות, מפות ומסמכים למכשיר…";
      const sig = journeySignature(x);
      const bundle = await startJourney(x);
      if (x !== c || journeySignature(x) !== sig) throw Error("התיק השתנה");
      const count = await syncCaseOffline(x);
      if (info)
        info.textContent = `התיק סונכרן בהצלחה ללא אינטרנט (${count} קבצים מוכנים במכשיר). ${journeySummary(bundle)}`;
      if (current === "docs") renderFiles(x);
      return;
    }
    const isEncrypted = actionMode === "create" || actionMode === "local";
    const pw = $("lock1")?.value || "";
    if (isEncrypted && (pw.length < 12 || pw !== $("lock2")?.value)) {
      if (info) info.textContent = "נדרשות שתי סיסמאות זהות של 12 תווים לפחות";
      return;
    }
    if (info) info.textContent = "מאמתים שמירה וטוענים מסמכים…";
    save();
    if (mode === "cloud") await flushCloud();
    if (x !== c) throw Error("התיק השתנה");
    const documents = (await tripFiles(x)).filter(
      (f) => tripMeta(x, f.id).status !== "ארכיון",
    );
    const sig = journeySignature(x);
    const bundle = await startJourney(x);
    if (x !== c || journeySignature(x) !== sig) throw Error("התיק השתנה");
    if (
      bundle &&
      (bundle.issues.length || bundle.maps.some((i) => !i.data)) &&
      !confirm(
        journeySummary(bundle) + " · לשמור את העותק עם המפות הזמינות בלבד?",
      )
    )
      return;
    const payload = {
      journey: bundle,
      id: Date.now(),
      open: !isEncrypted,
      title: caption(x),
      streets: await selectedMap(x),
      map: await routePicture(x).catch(() => ""),
      groups: formatCaseGroups(x),
      files: [],
    };
    for (const [i, f] of documents.entries()) {
      if (x !== c) throw Error("התיק השתנה");
      if (info)
        info.textContent =
          "קובץ " + (i + 1) + " מתוך " + documents.length + " · " + f.name;
      const m = tripMeta(x, f.id),
        ext = tripExt(f.name);
      payload.files.push({
        name: m.origName || f.origName || f.name,
        ext,
        type: tripMime[ext],
        info: [m.kind, m.phase, m.ref, m.status, m.due, m.note]
          .filter(Boolean)
          .join(" · "),
        content: tripBytes(await readFileBytes(x, f)),
      });
    }
    if (actionMode === "client") {
      download(
        "BRICHKA-Offline-" + today() + ".html",
        readerHTML(payload),
        "text/html;charset=utf-8",
      );
      if (info)
        info.textContent = `הוכן תיק אופליין מוכן ללקוח עם ${documents.length} קבצים ללא צורך בסיסמה.`;
      return;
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
    if (c !== x) throw Error("המסך הוחלף");
    if (actionMode === "local") {
      await installTripReader();
      await packDB("put", pack);
      if (info)
        info.textContent =
          "העותק המוצפן נשמר בדפדפן. פתחו את דף העותקים ושמרו אותו בסימניות.";
    } else {
      download(
        "BRICHKA-Travel-" + today() + ".html",
        readerHTML(pack),
        "text/html;charset=utf-8",
      );
      if (info)
        info.textContent =
          "הוכן עותק מוצפן עם " +
          documents.length +
          " קבצים. פתחו אותו מההורדות לפני היציאה.";
    }
    if ($("lock1")) $("lock1").value = "";
    if ($("lock2")) $("lock2").value = "";
  } catch (err) {
    if (info) info.textContent = "לא הושלמה הפעולה · " + err.message;
  } finally {
    uploading = false;
  }
}
