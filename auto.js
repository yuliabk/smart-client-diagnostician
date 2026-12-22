"use strict";
// Automatic encrypted copies for work without internet. The password is asked once per
// device and is never stored. The device keeps a key that the browser will not export,
// and signing out removes it. Opening a copy always needs the password.
function autoDB(op, ...args) {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open("brichka-auto-v1", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("keys", { keyPath: "id" });
    r.onerror = () => reject(r.error);
    r.onsuccess = () => {
      const base = r.result,
        t = base.transaction("keys", op === "get" ? "readonly" : "readwrite"),
        q = t.objectStore("keys")[op](...args);
      t.oncomplete = () => {
        base.close();
        resolve(q.result);
      };
      t.onabort = () => reject(t.error);
    };
  });
}
let autoBusy = false,
  autoTimer,
  autoNote = "";
const autoOwner = () => "hub:" + remote.office.id + ":" + remote.email;
const autoCases = () =>
  db.cases
    .filter((x) => tripStart(x) && (tripEnd(x) || tripStart(x)) >= today())
    .sort((a, z) => (tripStart(a) < tripStart(z) ? -1 : 1))
    .slice(0, 5);
function queueAuto(ms = 45000) {
  clearTimeout(autoTimer);
  autoTimer = setTimeout(() => runAuto().catch(() => {}), ms);
}
async function runAuto(force) {
  if (autoBusy || uploading || mode !== "cloud" || !ready || !navigator.onLine) return;
  const owner = autoOwner(),
    saved = await autoDB("get", owner);
  if (!saved) return;
  autoBusy = true;
  try {
    await flushCloud();
    await ensureReader();
    const copies = await packDB("getAll"),
      cases = autoCases();
    let made = 0;
    for (const x of cases) {
      if (autoOwner() !== owner) return;
      const slot = owner + ":" + x.id,
        files = await tripFiles(x),
        sig = await hashFile(
          new TextEncoder().encode(
            JSON.stringify([x.v, x.data, x.lists, files.map((f) => f.hash)]),
          ),
        ),
        old = copies.filter((p) => p.slot === slot);
      if (!force && old.some((p) => p.sig === sig && p.salt === saved.salt)) continue;
      const pack = await sealPack(await packContent(x, files), saved.key, tripDecode(saved.salt));
      // Two copies made in the same millisecond must not replace each other.
      await packDB("put", { ...pack, id: pack.id + made, slot, sig });
      for (const p of old) await packDB("delete", p.id);
      made++;
    }
    const keep = new Set(cases.map((x) => owner + ":" + x.id));
    for (const p of copies)
      if (p.slot?.startsWith(owner + ":") && !keep.has(p.slot)) await packDB("delete", p.id);
    autoNote =
      "עודכן " + new Date().toLocaleString("he-IL") + " · " + cases.length + " נסיעות קרובות";
  } catch (err) {
    autoNote = "העדכון לא הושלם · " + err.message;
    if (force) throw err;
  } finally {
    autoBusy = false;
    paintAuto();
  }
}
function autoPanel() {
  return box(
    "שמירה אוטומטית במכשיר הזה",
    '<div class="stack" id="autoBody">בודקים…</div>',
  );
}
async function paintAuto() {
  const host = $("autoBody");
  if (!host) return;
  try {
    const saved = await autoDB("get", autoOwner());
    if (host !== $("autoBody")) return;
    if (document.activeElement?.closest?.("#autoBody") && !saved) return;
    host.innerHTML = saved
      ? '<p><span class="tag">פועל</span> ' +
        e(autoNote || "העותקים מתעדכנים לבד כשיש אינטרנט.") +
        "</p><p>נשמרות עד 5 הנסיעות הקרובות: מסלול, הזמנות, מפות ומסמכים. לפתיחה צריך את הסיסמה.</p>" +
        row(
          b("עדכון עכשיו", "auto:now", "main"),
          '<a class="btn" target="_blank" rel="noopener" href="./offline.html">פתיחת העותקים</a>',
          b("כיבוי ומחיקה מהמכשיר", "auto:off"),
        )
      : "<p>בוחרים סיסמה פעם אחת במכשיר הזה. אחרי זה התיקים נשמרים לבד, מוצפנים. אי אפשר לשחזר את הסיסמה. לא להפעיל במכשיר משותף.</p>" +
        pair(
          '<label>סיסמה · 12 תווים לפחות<input id="auto1" type="password" minlength="12" autocomplete="new-password"></label>',
          '<label>שוב אותה סיסמה<input id="auto2" type="password" autocomplete="new-password"></label>',
        ) +
        b("הפעלה", "auto:on", "main");
    translateUI(host);
  } catch {
    host.textContent = "הדפדפן הזה לא מאפשר שמירה מקומית.";
  }
}
async function autoAction(k) {
  if (k === "on") {
    const pw = $("auto1").value;
    if (pw.length < 12 || pw !== $("auto2").value)
      throw Error("נדרשות שתי סיסמאות זהות של 12 תווים לפחות");
    const salt = crypto.getRandomValues(new Uint8Array(16));
    await autoDB("put", { id: autoOwner(), salt: tripBytes(salt), key: await packKey(pw, salt) });
    $("auto1").value = $("auto2").value = "";
    $("auto1").blur();
    autoNote = "מכינים את העותקים…";
    await paintAuto();
    await runAuto(true);
    return showToast(autoNote);
  }
  if (k === "now") {
    await runAuto(true);
    return showToast(autoNote);
  }
  if (k === "off") {
    if (!confirm("למחוק מהמכשיר הזה את העותקים האוטומטיים?")) return;
    const owner = autoOwner();
    await autoDB("delete", owner);
    for (const p of await packDB("getAll"))
      if (p.slot?.startsWith(owner + ":")) await packDB("delete", p.id);
    autoNote = "";
    return paintAuto();
  }
}
addEventListener("online", () => queueAuto(3000));
