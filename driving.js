"use strict";
// Shared OpenStreetMap node ids define junctions. Crossings of geometry do not.
function prepareRoads(data, area) {
  if (!Array.isArray(data?.elements) || data.remark)
    throw Error("מפת כבישים חסרה");
  const nodes = new Map(),
    points = [],
    ways = [],
    rules = [],
    ids = new Set();
  const allowed = (t) => {
    const mode = t.motorcar ?? t.motor_vehicle ?? t.vehicle ?? t.access;
    return (
      (!mode ||
        ["yes", "permissive", "designated", "official"].includes(mode)) &&
      !Object.keys(t).some((k) =>
        /^(motorcar|motor_vehicle|vehicle|access|oneway)(:.*)?:conditional$/.test(
          k,
        ),
      ) &&
      !t.opening_hours &&
      !t.construction &&
      t.impassable !== "yes" &&
      t.area !== "yes" &&
      t.ford !== "yes" &&
      t.seasonal !== "yes" &&
      t.hov !== "designated" &&
      (!t.barrier ||
        [
          "no",
          "entrance",
          "cattle_grid",
          "toll_booth",
          "border_control",
        ].includes(t.barrier)) &&
      ![
        "driveway",
        "emergency_access",
        "drive-through",
        "parking_aisle",
      ].includes(t.service)
    );
  };
  const size = area.width / 2;
  for (const e of data.elements)
    if (e.type === "node" && allowed(e.tags || {})) {
      const p = [
        ((e.lon + 180) / 360) * 2 ** 26,
        (1 - Math.asinh(Math.tan((e.lat * Math.PI) / 180)) / Math.PI) * 2 ** 25,
      ].map((v) => Math.round(v * 10) / 10);
      if (Math.abs(p[0] - area.cx) <= size && Math.abs(p[1] - area.cy) <= size)
        nodes.set(e.id, points.push(p) - 1);
    }
  const speeds = {
    motorway: 95,
    trunk: 75,
    primary: 48,
    secondary: 40,
    tertiary: 35,
    unclassified: 30,
    residential: 24,
    service: 12,
    living_street: 8,
  };
  for (const { type, tags: t = {}, nodes: seq, id } of data.elements) {
    if (type !== "way" || !allowed(t) || !seq?.length) continue;
    const kind = t.highway?.replace(/_link$/, "");
    if (!Object.hasOwn(speeds, kind)) continue;
    const round = t.junction === "roundabout";
    const dir =
      t["oneway:motorcar"] ??
      t["oneway:motor_vehicle"] ??
      t.oneway ??
      (round || t.highway === "motorway" ? "yes" : "no");
    if (!["1", "yes", "true", "-1", "no", "false", "0"].includes(dir)) continue;
    const direction =
      dir === "-1" ? -1 : ["yes", "true", "1"].includes(dir) ? 1 : 0;
    const speed = Math.min(
      speeds[kind],
      (parseFloat(t.maxspeed) || 120) * (/mph/.test(t.maxspeed) ? 1.609 : 1),
      t.highway.endsWith("_link") ? 32 : 120,
    );
    if (!(speed > 0)) continue;
    const indices = seq.map((n) => nodes.get(n) ?? -1);
    if (!indices.some((n, i) => n >= 0 && indices[i + 1] >= 0)) continue;
    ids.add(id);
    ways.push([
      id,
      indices,
      direction,
      (t["name:he"] || t.name || t.ref || "").slice(0, 85),
      speed,
      +round,
    ]);
  }
  for (const { type, tags: t = {}, members } of data.elements) {
    if (
      type !== "relation" ||
      !t.type?.startsWith("restriction") ||
      /(^|[;, ]+)(motorcar|motor_vehicle|vehicle)([;, ]|$)/.test(t.except)
    )
      continue;
    const kind =
      t["restriction:motorcar"] ||
      t["restriction:motor_vehicle"] ||
      t.restriction ||
      t["restriction:conditional"] ||
      t["restriction:motor_vehicle:conditional"] ||
      t["restriction:motorcar:conditional"];
    if (!kind) continue;
    const from = members.filter((m) => m.role === "from" && ids.has(m.ref));
    const via = members.filter((m) => m.role === "via");
    const to = members.filter((m) => m.role === "to").map((m) => m.ref);
    for (const w of from) {
      if (via.some((v) => v.type === "way")) {
        // Suppress entry where a multi-way restriction cannot be resolved safely.
        rules.push([
          w.ref,
          -1,
          via.filter((v) => v.type === "way").map((v) => v.ref),
          false,
        ]);
      } else
        for (const v of via)
          if (nodes.has(v.ref)) {
            if (kind === "no_u_turn" && to.length === 1 && w.ref === to[0])
              continue;
            rules.push([w.ref, nodes.get(v.ref), to, kind.startsWith("only_")]);
          }
    }
  }
  if (!ways.length) throw Error("אין רשת כבישים זמינה באזור זה");
  return {
    points,
    ways,
    rules,
    date: String(data.osm3s?.timestamp_osm_base || "").slice(0, 10),
  };
}
async function readRoadFile(file, area) {
  if (!file || file.size > 22 * 1024 * 1024)
    throw Error("יש לבחור קובץ כבישים עד 22 מ״ב");
  let raw = (await file.text()).trim(),
    data;
  if (raw.startsWith("{")) data = JSON.parse(raw);
  else {
    if (/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(raw))
      throw Error("יש לטעון ייצוא OpenStreetMap תקין");
    const xml = new DOMParser().parseFromString(raw, "application/xml");
    if (
      xml.documentElement.tagName !== "osm" ||
      xml.querySelector("parsererror")
    )
      throw Error("קובץ OSM לא תקין");
    const elements = [];
    for (const item of xml.documentElement.children) {
      const type = item.tagName;
      if (!["way", "node", "relation"].includes(type)) continue;
      const e = {
        type,
        id: Number(item.getAttribute("id")),
        tags: Object.create(null),
      };
      if (type === "node") {
        e.lat = Number(item.getAttribute("lat"));
        e.lon = Number(item.getAttribute("lon"));
      } else if (type === "way") e.nodes = [];
      else e.members = [];
      for (const attr of item.children) {
        if (attr.tagName === "tag")
          e.tags[attr.getAttribute("k")] = attr.getAttribute("v") || "";
        if (attr.tagName === "nd")
          e.nodes?.push(Number(attr.getAttribute("ref")));
        if (attr.tagName === "member")
          e.members?.push({
            type: attr.getAttribute("type"),
            role: attr.getAttribute("role"),
            ref: Number(attr.getAttribute("ref")),
          });
      }
      elements.push(e);
    }
    data = { elements };
  }
  const roads = prepareRoads(data, area);
  roads.date = "קובץ מקומי · יש לוודא את עדכניות הנתונים";
  if (!drivingGraph(roads, 1).edges.length)
    throw Error("אין כבישים מתאימים בתוך המפה");
  return roads;
}

async function roadVoice() {
  const voice = await fetch(tripAssets("drive-he.json"), {
    credentials: "omit",
  });
  if (!voice.ok) throw Error("לא ניתן להוריד את ההנחיות הקוליות");
  return await voice.json();
}
async function roadDownload(area, tx, ty, n) {
  const audio = await roadVoice();
  async function roads() {
    // Each local ODbL extract spans a 3x3 square at zoom 14.
    const packs = [
      [8760, 6088, "rome"],
      [8298, 5636, "paris"],
      [9774, 6649, "tel-aviv"],
      [8937, 5681, "vienna"],
    ];
    const local = packs.find(
      ([x, y]) => Math.abs(tx - x) + n <= 1 && Math.abs(ty - y) + n <= 1,
    );
    if (local && typeof DecompressionStream === "function") {
      try {
        const source = await fetch(tripAssets(local[2] + "-roads.bin"), {
          credentials: "omit",
        });
        if (source.ok) {
          const raw = await new Response(
            source.body.pipeThrough(new DecompressionStream("gzip")),
          ).json();
          return prepareRoads(raw, area);
        }
      } catch {}
    }
    const lat = (y) =>
      (Math.atan(Math.sinh(Math.PI * (1 - y / 8192))) * 180) / Math.PI;
    const lon = (x) => (x / 16384) * 360 - 180;
    const bbox = [lat(ty + n + 1), lon(tx - n), lat(ty - n), lon(tx + n + 1)]
      .map((v) => v.toFixed(6))
      .join(",");
    const query =
      '[out:json][timeout:28];way["highway"~"^(motorway|trunk|primary|secondary|tertiary)(_link)?$|^(unclassified|residential|living_street|service)$"](' +
      bbox +
      ')->.r;(.r;node(w.r);rel(bw.r)["type"~"^restriction"];);out body qt;';
    const res = await fetch(
      "https://overpass.private.coffee/api/interpreter?data=" +
        encodeURIComponent(query),
      {
        credentials: "omit",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.timeout(36000),
      },
    );
    if (!res.ok) throw Error("שירות הכבישים אינו זמין");
    return prepareRoads(await res.json(), area);
  }
  return { roads: await roads(), audio };
}
function roadLocation(a, b, p, m) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    t = Math.min(
      1,
      Math.max(
        0,
        ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1),
      ),
    );
  const point = [a[0] + t * dx, a[1] + t * dy];
  return { t, point, d: m * Math.hypot(point[0] - p[0], point[1] - p[1]) };
}
function drivingGraph(
  { ways, points, rules, world = false, airports = [] },
  m,
) {
  const edges = [],
    out = new Map(),
    limits = new Map();
  for (const [way, via, targets, only] of rules) {
    if (!limits.has(way)) limits.set(way, []);
    limits.get(way).push({ via, targets, only });
  }
  const distance = (a, b) =>
    (world
      ? 40075016 / 2 ** 26 / Math.cosh(Math.PI * (1 - (a[1] + b[1]) / 2 ** 26))
      : m) * Math.hypot(a[0] - b[0], a[1] - b[1]);
  function edge(u, v, id, name, speed, round) {
    if (u < 0 || v < 0 || u === v) return;
    const a = points[u],
      b = points[v],
      len = distance(a, b);
    if (len < 0.01) return;
    const e = {
      u,
      v,
      a,
      b,
      id,
      name,
      speed,
      round,
      len,
      angle: Math.atan2(b[1] - a[1], b[0] - a[0]),
    };
    edges.push(e);
    if (!out.has(u)) out.set(u, []);
    out.get(u).push(e);
  }
  for (const [id, list, dir, name, speed, round] of ways)
    for (let i = 1; i < list.length; i++) {
      if (dir >= 0) edge(list[i - 1], list[i], id, name, speed, round);
      if (dir <= 0) edge(list[i], list[i - 1], id, name, speed, round);
    }
  function allowed(e, f) {
    if (f.v === e.u) return false;
    return !(limits.get(e.id) || []).some(
      (r) =>
        (r.via === -1 || r.via === e.v) && r.targets.includes(f.id) !== r.only,
    );
  }
  function near(p, heading, limit, expand = false) {
    // Airport reference points can sit between runways. Never expand a live GPS fix.
    const airport =
      world && expand && airports.some((q) => q[0] === p[0] && q[1] === p[1]);
    if (airport) limit = 3000;
    let best = Infinity;
    const choices = [];
    for (const e of edges) {
      if (
        world &&
        (p[0] < Math.min(e.a[0], e.b[0]) - limit / m ||
          p[0] > Math.max(e.a[0], e.b[0]) + limit / m ||
          p[1] < Math.min(e.a[1], e.b[1]) - limit / m ||
          p[1] > Math.max(e.a[1], e.b[1]) + limit / m)
      )
        continue;
      if (airport && (e.speed < 20 || e.speed > 50 || e.round)) continue;
      const hit = roadLocation(e.a, e.b, p, m);
      if (hit.d > limit) continue;
      const diff = Number.isFinite(heading)
        ? Math.cos(e.angle - (heading * Math.PI) / 180 + Math.PI / 2)
        : 1;
      if (diff < -0.45) continue;
      const rank = hit.d + 12 * (1 - diff);
      if (rank < best) best = rank;
      choices.push({ ...hit, rank, e });
    }
    return expand ? choices : choices.filter((v) => v.rank <= best + 2.5);
  }
  function route(a, b, heading, tracking = false, expand = false) {
    const retry = () => route(a, b, heading, tracking, true);
    const canRetry = world && !expand && distance(a, b) > 1600;
    const gapCost = expand ? 1 : 5;
    const from = near(
        a,
        heading,
        tracking ? 45 : world ? 650 : 105,
        expand && !tracking,
      ),
      to = near(b, null, world ? 650 : 105, expand);
    if (canRetry && (!from.length || !to.length)) return retry();
    if (!from.length || !to.length)
      throw Error("אין כביש מתאים ליד המוצא או היעד. בחרו נקודה על כביש זמין.");
    const targets = new Map(to.map((t) => [t.e, t])),
      prev = new Map(),
      cost = new Map(),
      queue = [];
    let winner = null,
      minimum = Infinity;
    function push(e, c, parent, source) {
      if (c >= (cost.get(e) ?? Infinity) || c >= minimum) return;
      cost.set(e, c);
      prev.set(e, { parent, source });
      let i = queue.length;
      while (i > 0) {
        const j = (i - 1) >> 1;
        if (queue[j].c <= c) break;
        queue[i] = queue[j];
        i = j;
      }
      queue[i] = { e, c };
    }
    function pop() {
      const first = queue[0],
        last = queue.pop();
      if (queue.length) {
        let i = 0;
        while (i * 2 + 1 < queue.length) {
          let j = i * 2 + 1;
          if (queue[j + 1]?.c < queue[j].c) j++;
          if (queue[j].c >= last.c) break;
          queue[i] = queue[j];
          i = j;
        }
        queue[i] = last;
      }
      return first;
    }
    function visit(e, at, parent, source) {
      const t = targets.get(e),
        frac = parent ? 0 : source.t;
      if (t && t.t >= frac) {
        const total = at + ((t.t - frac) * e.len) / e.speed + t.d / gapCost;
        if (total < minimum) {
          minimum = total;
          winner = { e, parent, source, t };
        }
      }
      push(e, at + ((1 - frac) * e.len) / e.speed, parent, source);
    }
    for (const v of from) visit(v.e, v.rank / gapCost, null, v);
    while (queue.length) {
      const { e, c } = pop();
      if (c >= minimum) break;
      if (c !== cost.get(e)) continue;
      for (const f of out.get(e.v) || [])
        if (allowed(e, f))
          visit(
            f,
            c + (e.id === f.id || (e.round && f.round) ? 0 : 0.8),
            e,
            prev.get(e).source,
          );
    }
    if (!winner && canRetry) return retry();
    if (!winner)
      throw Error(
        "אין מסלול נהיגה מחובר בכיוון המותר. נסו אזור מורחב או נקודות אחרות.",
      );
    const chain = [winner.e];
    for (let v = winner.parent; v; v = prev.get(v).parent) chain.push(v);
    chain.reverse();
    const path = [winner.source.point],
      cumulative = [0],
      turns = [];
    let meters = 0,
      seconds = 0,
      prior = null;
    for (const [i, e] of chain.entries()) {
      const target = i === chain.length - 1 ? winner.t.point : e.b,
        len = distance(path.at(-1), target);
      if (len < 0.05) continue;
      if (prior) {
        const turn = Math.atan2(
          Math.sin(e.angle - prior.angle),
          Math.cos(e.angle - prior.angle),
        );
        const kind =
          e.round && !prior.round
            ? "round"
            : !e.round && prior.round
              ? "exit"
              : !e.round &&
                  (prior.id !== e.id || (out.get(e.u)?.length || 0) > 2) &&
                  Math.abs(turn) > 0.55
                ? turn > 0
                  ? "right"
                  : "left"
                : "";
        if (kind) turns.push({ kind, at: meters, name: e.name });
      }
      meters += len;
      seconds += (len * 3.6) / e.speed;
      cumulative.push(meters);
      path.push(target);
      prior = e;
    }
    if (meters < 5) throw Error("המוצא והיעד באותה נקודה");
    return {
      path,
      meters,
      turns,
      cumulative,
      seconds,
      gaps: [winner.source.d, winner.t.d],
      ...(world ? { ids: chain.map((e) => e.id) } : {}),
    };
  }
  return { route, edges };
}
function drivingProgress(route, p, m, prior, accuracy, now) {
  let nearest = Infinity,
    along = 0;
  for (let i = 1; i < route.path.length; i++) {
    const h = roadLocation(route.path[i - 1], route.path[i], p, m);
    const at =
      route.cumulative[i - 1] +
      h.t * (route.cumulative[i] - route.cumulative[i - 1]);
    if (h.d < nearest) {
      nearest = h.d;
      along = at;
    }
  }
  const away =
    nearest > Math.max(32, accuracy * 1.7) ||
    along + Math.max(50, accuracy * 2) < (prior.along || 0);
  const since = away ? (prior.since ?? now) : null;
  return {
    along: away ? prior.along || 0 : Math.max(prior.along || 0, along),
    nearest,
    since,
    reroute: away && now - since >= 1700,
  };
}
// Decode bundled prompts locally, including when the reader runs from file://.
function tripAudio(data, status) {
  let context,
    current,
    enabled = false,
    seq = 0;
  const clips = new Map();
  async function load(id) {
    if (!context) context = new AudioContext();
    if (!clips.has(id))
      clips.set(
        id,
        context.decodeAudioData(
          Uint8Array.from(atob(data[id]), (ch) => ch.charCodeAt(0)).buffer,
        ),
      );
    return clips.get(id);
  }
  function cancel() {
    seq++;
    current?.stop();
    current = null;
  }
  async function play(id) {
    if (!enabled) return;
    cancel();
    const ticket = seq;
    try {
      const clip = await load(id);
      if (ticket !== seq || !enabled) return;
      if (context.state !== "running") {
        status.textContent = "השמע מושהה. הפעילו את הקול שוב כאשר הרכב עומד.";
        return;
      }
      current = context.createBufferSource();
      current.buffer = clip;
      current.connect(context.destination);
      current.start();
    } catch {
      status.textContent = "השמעת ההנחיות נכשלה. בדקו את השמע במכשיר.";
    }
  }
  async function toggle(button) {
    if (enabled) {
      cancel();
      enabled = false;
      button.textContent = "הפעלת קול בעברית";
      status.textContent = "הקול כבוי";
      return;
    }
    try {
      context ??= new AudioContext();
      await context.resume();
      enabled = true;
      button.textContent = "השתקת הנחיות";
      status.textContent = "קול בעברית פעיל";
      await play("ready");
    } catch {
      status.textContent = "השמע אינו זמין בדפדפן זה";
    }
  }
  async function check() {
    const keys = [
      "ready",
      "left",
      "right",
      "soonLeft",
      "soonRight",
      "straight",
      "round",
      "exit",
      "updated",
      "change",
      "weak",
      "fail",
      "outside",
      "arrive",
    ];
    for (const k of keys) {
      const b = await load(k);
      if (
        b.duration < 0.35 ||
        !b.getChannelData(0).some((x) => Math.abs(x) > 0.03)
      )
        throw Error("בדיקת השמע נכשלה");
    }
    return keys.length;
  }
  return {
    toggle,
    play,
    check,
    cancel,
    close() {
      cancel();
      enabled = false;
      context?.close().catch(() => {});
      clips.clear();
    },
  };
}
function roadTest(graph, m) {
  const { edges } = graph;
  if (!edges.length) throw Error("לא נמצאו כבישים מתאימים לבדיקה");
  for (let i = 0; i < 12; i++) {
    const a = edges[Math.floor(((i + 0.3) / 12) * edges.length)].a;
    const b = edges[Math.floor((((i + 0.3) / 12 + 0.46) % 1) * edges.length)].b;
    try {
      const r = graph.route(a, b);
      if (r.meters < 180 || !r.turns.length) continue;
      for (let j = 1; j < 9; j++) {
        const p = edges[Math.floor(((j * 0.127) % 1) * edges.length)].a;
        const first = drivingProgress(r, p, m, {}, 6, 1000),
          second = drivingProgress(r, p, m, first, 6, 3200);
        if (!second.reroute || first.reroute) continue;
        try {
          const next = graph.route(p, b, null, true);
          if (next.meters < 80 || Math.abs(next.meters - r.meters) < 5)
            continue;
          return { a, b, p, r, next };
        } catch {}
      }
    } catch {}
  }
  throw Error("לא נמצא מסלול מתאים לבדיקת סטייה. נסו אזור מורחב.");
}
