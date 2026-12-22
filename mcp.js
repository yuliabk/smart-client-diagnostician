"use strict";
// The office's own supplier over MCP. The browser calls the supplier directly, one confirmed call at a time.
// Only tools that the supplier marks as read-only are offered. The key stays in this window and is never saved.
let mcpNow = null;
const mcpList = () => (Array.isArray(db.config.mcp) ? db.config.mcp : []);
const mcpUrl = (value) => {
  const u = new URL(String(value || "").trim());
  if (u.protocol !== "https:" || u.username || u.password || u.search || u.hash) throw Error("צריך כתובת HTTPS בלי מפתח ובלי פרמטרים.");
  return u.href;
};
const mcpSafe = (t) =>
  t?.annotations?.readOnlyHint === true &&
  /^[\w./-]{1,120}$/.test(String(t.name)) &&
  !/(^|[^a-z])(book|pay|cancel|purchase|order|reserve|issue|ticket|refund|create|update|delete|send)/i.test(String(t.name).replace(/([a-z])([A-Z])/g, "$1_$2"));
async function mcpSend(s, method, params, note) {
  let res;
  try {
    res = await fetch(s.url, {
      method: "POST", redirect: "error", credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store",
      headers: {
        "Content-Type": "application/json", Accept: "application/json, text/event-stream",
        ...(s.version ? { "MCP-Protocol-Version": s.version } : {}),
        ...(s.session ? { "Mcp-Session-Id": s.session } : {}),
        ...(s.token ? { Authorization: "Bearer " + s.token } : {}),
      },
      body: JSON.stringify({ jsonrpc: "2.0", method, ...(params ? { params } : {}), ...(note ? {} : { id: (s.n = (s.n || 0) + 1) }) }),
      signal: AbortSignal.timeout(90000),
    });
  } catch {
    throw Error("אין תשובה מהספק. ייתכן שהוא לא מאפשר חיבור מאתר אחר. בקשו ממנו לאשר את yb-designs.com.");
  }
  if (res.status === 401 || res.status === 403) throw Error("הספק דחה את המפתח.");
  if (!res.ok) throw Error("הספק החזיר שגיאה " + res.status + ".");
  if (note) return null;
  s.session ||= res.headers.get("mcp-session-id") || "";
  const raw = await res.text();
  const found = (res.headers.get("content-type")?.includes("event-stream") ? raw.split(/\r?\n/).filter((l) => l.startsWith("data:")).map((l) => l.slice(5)) : [raw])
    .map((t) => { try { return JSON.parse(t); } catch { return null; } })
    .find((m) => m && m.id === s.n && ("result" in m || "error" in m));
  if (!found) throw Error("התשובה של הספק לא תקינה.");
  if (found.error) throw Error("הספק החזיר שגיאה: " + cut(found.error.message, 200));
  return found.result;
}
async function mcpConnect(name, url, token) {
  const s = { name, url: mcpUrl(url), token };
  const hello = await mcpSend(s, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "travel-hub", version: "1" } });
  s.version = cut(hello?.protocolVersion, 20) || "2025-06-18";
  await mcpSend(s, "notifications/initialized", null, true);
  const all = listOf((await mcpSend(s, "tools/list", {}))?.tools).slice(0, 200);
  s.tools = all.filter(mcpSafe).slice(0, 40);
  s.hidden = all.length - s.tools.length;
  return s;
}
// Trip facts that match a field by its name. Everything is shown and can be changed before sending.
function mcpGuess(key) {
  const k = key.toLowerCase(), d = c.data;
  if (/(check.?in|depart|start|from.?date|date.?from|outbound.*date)/.test(k) && !/airport|city/.test(k)) return d.liveStart || "";
  if (/(check.?out|return|end|to.?date|date.?to|inbound.*date)/.test(k)) return d.liveEnd || "";
  if (/adult/.test(k)) return d.liveAdults || "";
  if (/currency/.test(k)) return d.liveCurrency || "";
  if (/(origin|^from)/.test(k)) return /iata|code|airport/.test(k) ? d.liveFrom || "" : d.liveOrigin || "";
  if (/(destination|^to$|city|location|query)/.test(k)) return /iata|code|airport/.test(k) ? d.liveTo || "" : d.liveDest || "";
  return "";
}
const mcpProps = (t) => Object.entries(t.inputSchema?.properties || {}).slice(0, 25);
function mcpForm(i) {
  const t = mcpNow.tools[i], need = listOf(t.inputSchema?.required);
  mcpNow.at = i;
  return (
    `<h3>${e(cut(t.title || t.name, 120))}</h3><p>${e(cut(t.description, 400))}</p><div class="pair">` +
    mcpProps(t).map(([k, p]) => {
      const name = e(cut(k, 60)) + (need.includes(k) ? " *" : ""), tip = `title="${e(cut(p?.description, 200))}"`;
      if (Array.isArray(p?.enum)) return `<label>${name}<select data-mcp="${e(k)}" ${tip}><option value=""></option>${p.enum.slice(0, 60).map((v) => `<option>${e(v)}</option>`).join("")}</select></label>`;
      if (p?.type === "boolean") return `<label>${name}<select data-mcp="${e(k)}" ${tip}><option value=""></option><option value="true">כן</option><option value="false">לא</option></select></label>`;
      return `<label>${name}<input dir="auto" data-mcp="${e(k)}" ${tip} value="${e(mcpGuess(k))}"></label>`;
    }).join("") + "</div>" + row(b("חיפוש אצל הספק", "mcp:run", "main"))
  );
}
function mcpArgs(t, read) {
  const args = {}, need = listOf(t.inputSchema?.required);
  for (const [k, p] of mcpProps(t)) {
    const v = String(read(k) ?? "").trim();
    if (!v) {
      if (need.includes(k)) throw Error("חסר שדה חובה: " + k);
      continue;
    }
    const type = listOf(p?.type).find((x) => x !== "null") || p?.type;
    if (type === "integer" || type === "number") {
      if (!Number.isFinite(Number(v))) throw Error("צריך מספר בשדה " + k);
      args[k] = Number(v);
    } else if (type === "boolean") args[k] = v === "true";
    else if (type === "array" || type === "object") {
      if (/^[[{]/.test(v)) args[k] = JSON.parse(v);
      else if (type === "array") args[k] = v.split(",").map((x) => x.trim()).filter(Boolean).map((x) => (["integer", "number"].includes(p?.items?.type) ? Number(x) : x));
      else throw Error("השדה " + k + " צריך מבנה JSON.");
    } else args[k] = v;
  }
  return args;
}
// The first list of records in the answer becomes cards. Only plain values are shown, as the supplier sent them.
function mcpCards(result, source) {
  const roots = [result?.structuredContent, ...listOf(result?.content).filter((x) => x?.type === "text").map((x) => { try { return JSON.parse(x.text); } catch { return null; } })];
  const find = (v, depth = 0) => {
    if (depth > 4 || !v || typeof v !== "object") return null;
    if (Array.isArray(v)) return v.length && v.every((x) => x && typeof x === "object" && !Array.isArray(x)) ? v : null;
    for (const x of Object.values(v)) { const hit = find(x, depth + 1); if (hit) return hit; }
    return null;
  };
  const list = roots.map((r) => find(r)).find(Boolean) || [];
  return list.slice(0, 24).map((o, i) => {
    const flat = [];
    const walk = (v, name, depth) => {
      for (const [k, x] of Object.entries(v)) {
        if (flat.length >= 14) return;
        if (x && typeof x === "object" && !Array.isArray(x) && depth < 2) walk(x, k + " ", depth + 1);
        else if (["string", "number", "boolean"].includes(typeof x) && String(x).trim() && !/^[a-z]+:/i.test(String(x)) && !/url|link|token|session/i.test(k)) flat.push([cut(name + k, 60), typeof x === "boolean" ? (x ? "כן" : "לא") : cut(x, 200)]);
      }
    };
    walk(o, "", 0);
    const title = cut(o.name || o.title || o.hotelName || o.hotel_name || o.carrier || o.airline, 140) || "תוצאה " + (i + 1);
    return { title, facts: flat.filter(([, v]) => v !== title).slice(0, 12), source, link: safeLink(o.url || o.booking_url || o.deep_link || o.link) };
  });
}
const mcpPanel = () =>
  box("חיבור ספק ב־MCP", `<p>לספק שנתן לכם כתובת MCP. החיפוש יוצא מהדפדפן ישירות לספק, רק אחרי אישור. המפתח נשאר בחלון הזה ולא נשמר.</p>
${mcpList().map((m, i) => line(m.name, b("מילוי הכתובת", "mcp:fill:" + i) + (remote?.role === "agent" ? "" : b("הסרה", "mcp:drop:" + i)))).join("")}
<div class="pair"><label>שם הספק<input id="mcpName" maxlength="60"></label><label>כתובת MCP<input id="mcpUrl" type="url" dir="ltr" autocomplete="off"></label><label>מפתח זמני<input id="mcpToken" type="password" autocomplete="off"></label></div>
${row(b("התחברות", "mcp:connect", "main"), ...(remote?.role === "agent" ? [] : [b("שמירת הכתובת למשרד", "mcp:save")]))}<div id="mcpTools" class="stack" role="status"></div>`);
async function mcpAction(k, i) {
  const say = (html) => { const el = $("mcpTools"); if (el) el.innerHTML = html; };
  const named = () => $("mcpName").value.trim().slice(0, 60) || new URL(mcpUrl($("mcpUrl").value)).hostname;
  if (k === "fill") {
    const m = mcpList()[i];
    if (m) { $("mcpName").value = m.name; $("mcpUrl").value = m.url; $("mcpToken").focus(); }
    return;
  }
  if (k === "save" || k === "drop") {
    if (remote?.role === "agent") throw Error("נדרשת הרשאת ניהול");
    db.config.mcp = k === "drop" ? mcpList().filter((_, n) => n !== +i) : [...mcpList().filter((m) => m.url !== mcpUrl($("mcpUrl").value)), { name: named(), url: mcpUrl($("mcpUrl").value) }].slice(-10);
    save();
    await flushCloud();
    return go(current);
  }
  if (k === "connect") {
    const name = named(), url = $("mcpUrl").value, token = $("mcpToken").value.trim();
    $("mcpToken").value = "";
    say("<p>מתחברים…</p>");
    try { mcpNow = await mcpConnect(name, url, token); } catch (err) { return say('<p class="warn">' + e(err.message) + "</p>"); }
    return say(`<b>מחובר ל־${e(name)}</b>${mcpNow.tools.length ? "<p>בחרו חיפוש:</p>" + row(...mcpNow.tools.map((t, n) => b(cut(t.title || t.name, 60), "mcp:tool:" + n))) : "<p>הספק לא סימן אף פעולה כחיפוש בלבד, ולכן אין מה להפעיל.</p>"}${mcpNow.hidden ? "<small>" + mcpNow.hidden + " פעולות שאינן חיפוש בלבד הוסתרו.</small>" : ""}<div id="mcpForm"></div>`);
  }
  if (!mcpNow) throw Error("התחברו קודם לספק.");
  if (k === "tool") { $("mcpForm").innerHTML = mcpForm(+i); return; }
  if (k !== "run") return;
  const s = mcpNow, t = s.tools[s.at], x = c, office = remote.office.id;
  const args = mcpArgs(t, (key) => [...document.querySelectorAll("[data-mcp]")].find((el) => el.dataset.mcp === key)?.value);
  if (!confirm("לשלוח ל־" + new URL(s.url).hostname + "?\n" + Object.entries(args).map(([a, v]) => a + ": " + (typeof v === "object" ? JSON.stringify(v) : v)).join("\n"))) return;
  showToast("מחפשים אצל " + s.name + "…");
  const out = await mcpSend(s, "tools/call", { name: t.name, arguments: args });
  const text = listOf(out?.content).filter((p) => p?.type === "text").map((p) => p.text).join("\n");
  if (out?.isError) throw Error("הספק החזיר שגיאה: " + cut(text, 200));
  if (remote?.office.id !== office || !db.cases.includes(x)) throw Error("התיק המקורי אינו זמין.");
  const others = mcpCards(out, s.name);
  x.data.liveResults = [
    { label: "חיפוש אצל " + s.name, kind: "search", when: new Date().toLocaleString("he-IL"), source: s.name, text: (text || "הספק לא החזיר תוצאות.").slice(0, 20000), ref: "", status: "completed",
      cards: others.length ? { flights: [], hotels: [], places: [], days: [], others, notes: [], flightTotal: 0, hotelTotal: 0, party: 1 } : undefined },
    ...(x.data.liveResults || []),
  ].slice(0, 10).map((r, n) => (n < 4 ? r : { ...r, cards: undefined }));
  x.updated = Date.now();
  save();
  await flushCloud();
  if (c === x) go("search");
}
