"use strict";
const endpoint = "https://bhlfqxzwbcojrzzxlhxl.supabase.co",
  publicKey = "sb_publishable_PNY88uwfJsypKF-nccw-lg_g2xLIdSK";
const cached = new Map(),
  rev = new Map();
let syncTimer,
  activeWrite,
  blocked = false;
async function request(path, body, token) {
  const r = await fetch(endpoint + path, {
    method: "POST",
    headers: {
      apikey: publicKey,
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(body),
  });
  const out = await r.json().catch(() => ({}));
  if (!r.ok)
    throw Error(
      {
        not_enrolled: "כתובת זו טרם אומתה או לא הוגדרה כחברה במשרד.",
        membership_conflict: "אין אפשרות לשנות חברות זו.",
        version_conflict: "התיק עודכן בחלון אחר. ייצאו עותק לפני רענון.",
      }[out.message] ||
        out.msg ||
        out.message ||
        "לא ניתן להתחבר לשירות",
    );
  return out;
}
async function rpc(op, data = {}) {
  if (clerkFrame()) return officeRpc(op, data);
  if (!session) throw Error("נדרשת כניסה");
  if (session.expires_at * 1000 < Date.now() + 60000)
    session = await request("/auth/v1/token?grant_type=refresh_token", {
      refresh_token: session.refresh_token,
    });
  return request(
    "/rest/v1/rpc/brichka_travel_hub",
    { op, data },
    session.access_token,
  );
}
function entries() {
  const all = db.cases.map((x) => ["case:" + x.id, x]);
  all.push(["team", db.team]);
  if (remote?.role !== "agent")
    all.push([
      "config",
      { cfg: db.config, office: state.office, apps: state.miniApps },
    ]);
  return all;
}
function dirtyCloud() {
  return (
    mode === "cloud" &&
    entries().some(([k, v]) => cached.get(k) !== JSON.stringify(v))
  );
}
function queueCloud() {
  if (blocked || !dirtyCloud()) return;
  setSync("ממתין לשמירה בענן");
  clearTimeout(syncTimer);
  syncTimer = setTimeout(
    () =>
      flushCloud().catch((err) => {
        showToast(err.message);
        $("saved").textContent = err.message;
      }),
    900,
  );
}
async function flushCloud() {
  clearTimeout(syncTimer);
  if (activeWrite) {
    await activeWrite;
    return flushCloud();
  }
  if (blocked) throw Error("הסנכרון מושהה עקב התנגשות. ייצאו גיבוי ורעננו.");
  if (!dirtyCloud()) return;
  setSync("שומר במשרד…");
  activeWrite = (async () => {
    for (const [key, value] of entries()) {
      const s = JSON.stringify(value);
      if (cached.get(key) === s) continue;
      const result = await rpc("save", {
        key,
        rev: rev.get(key) || 0,
        payload: JSON.parse(s),
      });
      if (!Number.isInteger(result?.revision))
        throw Error("לא התקבל אישור שמירה מהשרת");
      rev.set(key, result.revision);
      cached.set(key, s);
    }
  })();
  try {
    await activeWrite;
    if (!dirtyCloud()) {
      setSync("נשמר במשרד · " + new Date().toLocaleTimeString("he-IL"));
      if (typeof syncAllCasesOffline === "function")
        syncAllCasesOffline().catch(() => {});
    } else queueCloud();
    linkSaved();
  } catch (err) {
    if (err.message.includes("בחלון אחר")) blocked = true;
    setSync("לא נשמר · " + err.message);
    throw err;
  } finally {
    activeWrite = null;
  }
}
async function openRemote() {
  const data = await rpc("read");
  if (!data.office) throw Error("המשרד לא פעיל");
  ready = false;
  isolated = true;
  mode = "cloud";
  remote = data;
  db = fresh();
  db.cases = [];
  cached.clear();
  rev.clear();
  blocked = false;
  state.agentName =
    data.role === "admin"
      ? DEFAULT_OFFICE.advisorName
      : data.email.split("@")[0];
  state.history = [];
  renderHistory();
  $("agentNameInput").value = "";
  renderAgentHeader();
  state.office =
    data.role === "admin"
      ? { ...DEFAULT_OFFICE }
      : {
          name: data.office.title,
          advisorName: "",
          logoData: "",
          formUrl: "",
          disclosureUrl: "",
          sheetUrl: "",
          folderUrl: "",
          formEditUrl: "",
          webAppUrl: "",
        };
  state.miniApps = DEFAULT_MINIAPPS.map((m) => ({
    ...m,
    url: data.role === "admin" ? m.url : "",
  }));
  for (const r of data.records) {
    cached.set(r.key, JSON.stringify(r.payload));
    rev.set(r.key, r.revision);
    if (r.key === "config") {
      db.config = r.payload.cfg;
      state.office = r.payload.office;
      state.miniApps = r.payload.apps;
    } else if (r.key === "team") db.team = r.payload;
    else if (r.key.startsWith("case:"))
      db.cases.push({ ...r.payload, id: r.key.slice(5) });
  }
  if (!db.cases.length) db.cases = [empty()];
  syncCustom();
  $("googleFormIframe").src = "about:blank";
  $("maEmbedFrame").src = "about:blank";
  $("maEmbedContainer").classList.add("hidden");
  applyOfficeUI();
  renderMiniApps();
  c = db.cases.sort((a, b) => b.updated - a.updated)[0];
  hydrate();
  // The database returns jsonb keys in its own order. Model initialization
  // also sets defaults for older cases. Rendering these isn't a user edit.
  const updated = c.updated;
  snapshot();
  c.updated = updated;
  for (const [key, value] of entries())
    if (rev.has(key)) cached.set(key, JSON.stringify(value));
  setSync("הנתונים נטענו מהמשרד");
  document.body.classList.remove("locked");
  $("authGate").replaceChildren();
  go(initialTool());
  linkOpened().catch((err) => showToast(err.message));
  // Copies of another agent leave the device before this agent's cases are saved on it.
  if (typeof offlineVault !== "undefined")
    offlineVault
      .claim(data.email, data.records.filter((r) => r.key.startsWith("case:")).map((r) => r.key.slice(5)))
      .then(() => {
        sealedCases.clear();
        installTripReader().catch(() => {});
        return syncAllCasesOffline();
      })
      .catch(() => {});
  if (db.config.gateway && typeof gatewayCall === "function") {
    const gwUrl = db.config.gateway;
    gatewayCall({ url: gwUrl }, { id: uid(), kind: "health", data: {} })
      .then((res) => {
        if (
          db.config.gateway === gwUrl &&
          res?.ok &&
          Array.isArray(res.services)
        ) {
          partner = { url: gwUrl, token: "", services: res.services };
          if (current === "integrations" || current === "search") go(current);
        }
      })
      .catch(() => {});
  }
}
async function openLocalOffline() {
  if (typeof offlineVaultCases !== "function")
    throw Error("המאגר המקומי אינו זמין");
  const list = await offlineVaultCases();
  if (!list.length) {
    showToast("אין עדיין תיקים שמורים במכשיר. התחברו פעם אחת לסנכרון אוטומטי.");
    return;
  }
  ready = false;
  isolated = true;
  mode = "offline";
  remote = {
    office: { id: "offline", title: "תיקים ללא אינטרנט", disabled: [], plan: "Offline" },
    email: "offline@local",
    role: "agent",
  };
  db = fresh();
  db.cases = list
    .map((s) => ({
      id: s.id,
      v: s.v || {},
      data: s.data || {},
      lists: s.lists || {},
      versions: s.versions || [],
      styles: s.styles || [],
      questions: s.questions || [],
      updated: s.updated || Date.now(),
    }))
    .sort((a, b) => (b.updated || 0) - (a.updated || 0));
  c = db.cases[0];
  hydrate();
  setSync("מצב ללא אינטרנט · קריאה מהמכשיר");
  document.body.classList.remove("locked");
  $("authGate").replaceChildren();
  go(location.hash.slice(1) && allowed(location.hash.slice(1)) ? location.hash.slice(1) : "offline");
}
const plans = ["Academy", "Basic", "Pro", "Agency", "Enterprise"];
const presets = {
  Academy: ["payments", "suppliers", "service", "retention", "reports"],
  Basic: ["groups", "profit", "compare", "retention", "assistant", "service"],
  Pro: [],
  Agency: [],
  Enterprise: [],
};
function cloudUI() {
  if (mode === "offline")
    return box(
      "מצב ללא אינטרנט",
      "<p>התיקים והמסמכים נטענו מהמאגר המקומי במכשיר. בעת חזרת החיבור, רעננו את העמוד לכניסה למשרד.</p>" +
        row(b("ניסיון חיבור למשרד", "reload", "main"), nav("offline", "ניהול עותקים ללא אינטרנט")),
    );
  const admin = remote.role === "admin";
  return (
    box(
      remote.office.title,
      row(
        e(remote.email),
        e(remote.office.plan),
        e(remote.role),
        b("סנכרון ורענון", "reloadCloud"),
        ...(clerkFrame() ? [] : [b("יציאה", "logout")]),
      ),
    ) +
    (admin
      ? box(
          "משרדים וחבילות גישה",
          remote.offices
            .map((o) =>
              line(
                o.title + " · " + o.plan + (o.active ? "" : " · מושהה"),
                b("ניהול", "editoffice:" + o.id),
              ),
            )
            .join("") +
            b("הוספת משרד", "editoffice") +
            "<small>החבילות קובעות תצוגת כלים. אין חיוב אוטומטי.</small>",
        )
      : "") +
    (remote.members
      ? box(
          "חברי משרד",
          remote.members
            .map((m, i) =>
              line(
                m.email +
                  " · " +
                  m.access +
                  " · " +
                  (m.active ? "פעיל" : "מושהה"),
                m.access === "admin" || (!admin && m.access === "manager")
                  ? ""
                  : b(m.active ? "השהיה" : "הפעלה", "toggleMember:" + i),
              ),
            )
            .join("") +
            '<label>דוא״ל<input id="newEmail" type="email"></label>' +
            (admin
              ? '<select id="newOffice">' +
                remote.offices
                  .map((o) => `<option value="${o.id}">${e(o.title)}</option>`)
                  .join("") +
                '</select><select id="newRole"><option value="agent">סוכן</option><option value="manager">מנהל משרד</option></select>'
              : "") +
            b("אישור חברות", "enroll") +
            "<p>הוספה לרשימת מורשים בלבד. לא יישלח מייל.</p>",
        ) +
        box(
          "יומן פעילות",
          remote.log
            .map((l) =>
              line(
                l.actor + " · " + l.activity,
                e(new Date(l.logged).toLocaleString()),
              ),
            )
            .join("") || "אין פעולות",
        )
      : "")
  );
}
async function cloudAction(a, k) {
  switch (a) {
    case "openOffline":
      return openLocalOffline();
    case "login":
    case "signup": {
      const email = $("mail").value.trim(),
        password = $("pwd").value,
        output = $("authMsg");
      if (!email || !password || !$("mail").checkValidity())
        throw Error("הזינו כתובת תקינה וסיסמה");
      output.textContent = "מתחבר…";
      try {
        const user = await request(
          "/auth/v1/" +
            (a === "login" ? "token?grant_type=password" : "signup"),
          { email, password },
        );
        $("pwd").value = "";
        if (!user.access_token) {
          output.textContent = "בדקו את הודעת האימות בדוא״ל וחזרו לכאן לכניסה.";
          return;
        }
        session = user;
        await openRemote();
      } catch (err) {
        output.textContent = err.message;
        if (mode !== "cloud") session = null;
      }
      return;
    }
    case "reloadCloud":
      await flushCloud();
      await openRemote();
      return go("cloud");
    case "logout":
      await flushCloud();
      await request("/auth/v1/logout?scope=local", {}, session.access_token);
      session = null;
      await offlineVault.wipe().catch(() => {});
      location.reload();
      return;
    case "editoffice": {
      let o = remote.offices.find((o) => o.id === k) || {
        title: "",
        disabled: [],
        active: true,
        plan: "Agency",
      };
      modal(
        "ניהול משרד",
        `<label>שם<input id="officeName" value="${e(o.title)}"></label><select id="plan">${plans.map((p) => "<option " + (p === o.plan ? "selected" : "") + ">" + p + "</option>").join("")}</select><label><input type="checkbox" id="enabled" ${o.active ? "checked" : ""}> משרד פעיל</label><p>כלים פעילים בממשק</p><div class="pair">${modules
          .filter(
            (id) =>
              !["home", "cloud", "settings", "help", "cases"].includes(id),
          )
          .map(
            (id) =>
              `<label><input data-enable="${id}" type="checkbox" ${o.disabled.includes(id) ? "" : "checked"}> ${nameOf(id)}</label>`,
          )
          .join("")}</div>` + b("שמירה", "saveoffice:" + (k || ""), "main"),
      );
      $("plan").onchange = () =>
        document
          .querySelectorAll("[data-enable]")
          .forEach(
            (t) =>
              (t.checked = !presets[$("plan").value].includes(
                t.dataset.enable,
              )),
          );
      return;
    }
    case "saveoffice":
      await rpc("office", {
        id: k || null,
        title: $("officeName").value.trim(),
        plan: $("plan").value,
        active: $("enabled").checked,
        disabled: [
          ...document.querySelectorAll("[data-enable]:not(:checked)"),
        ].map((el) => el.dataset.enable),
      });
      break;
    case "enroll":
      await rpc("member", {
        email: $("newEmail").value,
        office: $("newOffice")?.value,
        role: $("newRole")?.value || "agent",
        active: true,
      });
      break;
    case "toggleMember": {
      let m = remote.members[k];
      await rpc("member", {
        email: m.email,
        office: m.office,
        role: m.access,
        active: !m.active,
      });
      break;
    }
    default:
      return;
  }
  await cloudAction("reloadCloud");
}
