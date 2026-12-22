/* RD5 decoder adapted from BRouter MicroCache2 and lookups.dat v11.
The MIT License (MIT)

Copyright (c) 2019 BRouter contributors

Permission is hereby granted, free of charge, to any person obtaining a copy of
this software and associated documentation files (the "Software"), to deal in
the Software without restriction, including without limitation the rights to
use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of
the Software, and to permit persons to whom the Software is furnished to do so,
subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS
FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER
IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN
CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
*/
const dictionaries = [
  {
    1: [
      "highway",
      [
        "",
        "?",
        "residential",
        "service",
        "track",
        "unclassified",
        "footway",
        "tertiary",
        "path",
        "secondary",
        "primary",
        "cycleway",
        "trunk",
        "living_street",
        "motorway",
        "motorway_link",
        "steps",
        "road",
        "pedestrian",
        "trunk_link",
        "primary_link",
        "secondary_link",
        "tertiary_link",
        "construction",
        "bridleway",
        "platform",
        "proposed",
        "raceway",
        "rest_area",
        "abandoned",
        "services",
        "corridor",
        "bus_stop",
        "busway",
        "elevator",
        "via_ferrata",
      ],
    ],
    9: [
      "service",
      [
        "",
        "?",
        "parking_aisle",
        "driveway",
        "alley",
        "drive-through",
        "emergency_access",
        "bus",
        "parking",
        "logging",
        "yard",
        "spur",
        "siding",
        "crossover",
      ],
    ],
    11: [
      "access",
      [
        "",
        "?",
        "private",
        "yes",
        "no",
        "permissive",
        "destination",
        "agricultural",
        "designated",
        "customers",
        "delivery",
        "psv",
        "hov",
        "permit",
        "military",
        "forestry",
      ],
    ],
    22: [
      "motor_vehicle",
      [
        "",
        "?",
        "no",
        "yes",
        "private",
        "agricultural",
        "designated",
        "destination",
        "permissive",
        "emergency",
        "permit",
        "psv",
        "hov",
        "forestry",
      ],
    ],
    23: [
      "motorcar",
      [
        "",
        "?",
        "no",
        "yes",
        "agricultural",
        "destination",
        "private",
        "designated",
        "permissive",
        "restricted",
        "permit",
        "psv",
        "hov",
        "forestry",
      ],
    ],
    28: [
      "vehicle",
      [
        "",
        "?",
        "no",
        "destination",
        "yes",
        "agricultural",
        "private",
        "permissive",
        "designated",
        "psv",
        "permit",
        "military",
        "emergency",
        "hov",
        "forestry",
      ],
    ],
    42: ["oneway", ["", "?", "yes", "no", "-1", "reversible", "1", "true"]],
    43: [
      "junction",
      ["", "?", "roundabout", "spui", "jughandle", "approach", "circular"],
    ],
    67: ["ford", ["", "?", "yes", "stepping_stones"]],
  },
  {
    1: [
      "highway",
      [
        "",
        "?",
        "bus_stop",
        "crossing",
        "turning_circle",
        "traffic_signals",
        "street_lamp",
        "stop",
        "motorway_junction",
        "give_way",
        "mini_roundabout",
        "milestone",
        "speed_camera",
        "emergency_access_point",
        "platform",
        "passing_place",
        "ford",
        "rest_area",
        "elevator",
        "turning_loop",
        "steps",
        "services",
        "emergency_bay",
        "construction",
        "proposed",
        "traffic_sign",
        "trailhead",
        "toll_bridge",
        "city_entry",
        "traffic_mirror",
        "priority",
        "toll_gantry",
      ],
    ],
    3: [
      "barrier",
      [
        "",
        "?",
        "gate",
        "bollard",
        "lift_gate",
        "stile",
        "cycle_barrier",
        "entrance",
        "block",
        "toll_booth",
        "cattle_grid",
        "kissing_gate",
        "turnstile",
        "fence",
        "border_control",
        "sally_port",
        "chain",
        "door",
        "swing_gate",
        "bump_gate",
        "yes",
        "hampshire_gate",
        "wall",
        "bus_trap",
        "ditch",
        "debris",
        "log",
        "chicane",
        "kerb",
        "obstacle",
        "no",
        "horse_stile",
        "full-height_turnstile",
        "windfall",
        "spikes",
        "checkpoint",
        "hedge",
        "footgate",
        "tree",
        "guard_rail",
        "bar",
        "fallen_tree",
        "jersey_barrier",
        "motorcycle_barrier",
        "barrier",
        "rope",
        "height_restrictor",
        "sliding_gate",
      ],
    ],
    6: [
      "access",
      [
        "",
        "?",
        "private",
        "yes",
        "no",
        "permissive",
        "destination",
        "agricultural",
        "designated",
        "permit",
        "forestry",
      ],
    ],
    13: [
      "motorcar",
      [
        "",
        "?",
        "yes",
        "no",
        "private",
        "destination",
        "permissive",
        "agricultural",
        "designated",
        "forestry",
      ],
    ],
    14: [
      "motor_vehicle",
      [
        "",
        "?",
        "yes",
        "permissive",
        "designated",
        "destination",
        "agricultural",
        "private",
        "no",
        "permit",
        "forestry",
      ],
    ],
    16: [
      "vehicle",
      [
        "",
        "?",
        "no",
        "yes",
        "private",
        "destination",
        "agricultural",
        "permissive",
        "designated",
        "forestry",
      ],
    ],
    24: ["ford", ["", "?", "yes", "stepping_stones"]],
  },
];
const crcTable = Array.from({ length: 256 }, (_, x) => {
  for (let i = 0; i < 8; i++) x = (x >>> 1) ^ (x & 1 ? 0xedb88320 : 0);
  return x;
});
function readCell(bytes, col, row, node, link, limit) {
  function fail() {
    throw Error("נתוני כביש לא תקינים, נסו לרענן את המפות");
  }
  let crc = -1,
    cursor = 0,
    size = bytes.length - 4;
  for (let i = 0; i < size; i++)
    crc = crcTable[(crc ^ bytes[i]) & 255] ^ (crc >>> 8);
  if (
    size <= 0 ||
    (crc ^ 2) !== new DataView(bytes.buffer, bytes.byteOffset).getInt32(size)
  )
    fail();
  function bit() {
    if (cursor >= size * 8) fail();
    return (bytes[cursor >> 3] >> (cursor++ & 7)) & 1;
  }
  function bounded(max) {
    let v = 0;
    for (let m = 1; (v | m) <= max; m *= 2) if (bit()) v |= m;
    return v;
  }
  function integer() {
    let r = 0;
    while (!bit()) {
      if (r > 0xffffff) fail();
      r = r * 2 + 1;
    }
    return r + bounded(r);
  }
  function bits(n) {
    if (n > 30) fail();
    let v = 0;
    for (let i = 0; i < n; i++) v += bit() << i;
    return v;
  }
  function num(n) {
    return bits(n) + integer() * 2 ** n;
  }
  function diff(n) {
    let v = n ? bits(n) - 2 ** (n - 1) : 0,
      q = integer() * 2 ** n;
    return v + (q && bit() ? -q : q);
  }
  function predicted(d) {
    let p = Math.trunc(d),
      n = 0;
    for (let k = Math.abs(p); k > 2; k >>= 1) n++;
    return p + diff(n);
  }
  function tree(dict, depth = 0) {
    if (depth > 64) fail();
    if (bit()) return [tree(dict, depth + 1), tree(dict, depth + 1)];
    const tags = {};
    let i = 0;
    for (let step = integer(); step; step = integer()) {
      i += step;
      const d = integer(),
        entry = dict[i];
      if (entry)
        tags[entry[0]] = entry[1][d === 7 ? 1 : d < 7 ? d + 2 : d + 1] || "?";
    }
    return tags;
  }
  function tag(t) {
    while (Array.isArray(t)) t = t[bit()];
    return t;
  }
  const wt = tree(dictionaries[0]),
    nt = tree(dictionaries[1]);
  const [ni, ne, ex, ey, te] = Array.from({ length: 5 }, integer),
    count = num(5),
    ids = [];
  if (count > 200000) fail();
  function sorted(n, pos, v) {
    if (!n) return;
    if (n === 1 || pos < 0) {
      for (; pos >= 0; pos--) v |= bit() << pos;
      let x = col * 31250,
        y = row * 31250;
      for (let m = 1; m < 32768; m *= 2) {
        if (v & 1) x += m;
        if (v & 2) y += m;
        v >>= 2;
      }
      while (n-- > 0) ids.push([x, y]);
      return;
    }
    const left = bounded(n);
    sorted(left, pos - 1, v);
    sorted(n - left, pos - 1, v | (1 << pos));
  }
  sorted(count, 29, 0);
  num(10);
  for (let i = 0; i < count; i++) {
    const p = ids[i],
      [x, y] = p;
    for (let f = integer(); f; f = integer()) {
      const len = num(5);
      if (f === 2) bounded(1023);
      else if (f === 1)
        limit(
          p,
          !!bit(),
          [x + diff(10), y + diff(10)],
          [x + diff(10), y + diff(10)],
        );
      else cursor += len;
    }
    diff(ne);
    node(p, tag(nt));
    for (let n = num(1); n > 0; n--) {
      const j = i + diff(ni),
        reverse = i === j && bit(),
        q = j === i ? [x + diff(ex), y + diff(ey)] : ids[j],
        w = tag(wt);
      if (!q) fail();
      if (reverse) continue;
      const via = [];
      let a = x,
        b = y;
      for (let k = integer() + 1; k > 1; k--) {
        a += predicted((q[0] - a) / k);
        b += predicted((q[1] - b) / k);
        diff(te);
        via.push([a, b]);
      }
      link(p, q, via, w);
    }
  }
  if (Math.ceil(cursor / 8) !== size) fail();
}
const speeds = {
  motorway: 100,
  trunk: 85,
  primary: 65,
  secondary: 50,
  tertiary: 40,
  residential: 25,
  unclassified: 30,
  living_street: 10,
  service: 12,
};
function accessible(t) {
  const access = t.motorcar || t.motor_vehicle || t.vehicle || t.access;
  return (
    (!access || ["yes", "designated", "permissive"].includes(access)) &&
    (!t.barrier ||
      [
        "toll_booth",
        "entrance",
        "cattle_grid",
        "border_control",
        "no",
      ].includes(t.barrier)) &&
    !t.ford
  );
}
function mercator(lon, lat) {
  return [
    ((180 + lon) / 360) * 2 ** 26,
    (1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) * 2 ** 25,
  ];
}
// Group nearby microcells into strips. Skip unrelated cells even in a dense strip.
function corridor(a, b) {
  const lat = (a.lat + b.lat) / 2,
    cos = Math.cos((lat * Math.PI) / 180),
    sx = 111.32 * cos,
    sy = 111.32;
  const dx = (b.lon - a.lon) * sx,
    dy = (b.lat - a.lat) * sy,
    length = Math.hypot(dx, dy);
  if (length > 1100 || Math.abs(b.lon - a.lon) > 180)
    throw Error(
      "נדרשת תחנת ביניים או סימון טיסה. עד 1,100 ק״מ בקו אווירי למקטע כביש ללא חציית קו התאריך",
    );
  const radius = length ? Math.max(9, Math.min(42, length * 0.21)) : 4;
  const groups = new Map(),
    samples = Math.ceil(length / 2) || 1;
  for (let s = 0; s <= samples; s++) {
    const x = a.lon + ((b.lon - a.lon) * s) / samples,
      y = a.lat + ((b.lat - a.lat) * s) / samples;
    for (
      let i = Math.max(-180, Math.floor(x - radius / sx));
      i <= Math.min(179, Math.floor(x + radius / sx));
      i++
    ) {
      for (
        let row = Math.max(-85 * 32, Math.floor((y - radius / sy) * 32));
        row <= Math.min(85 * 32 - 1, Math.floor((y + radius / sy) * 32));
        row++
      ) {
        const j = Math.floor(row / 32),
          key = i + "," + j,
          r = row - j * 32;
        if (!groups.has(key)) groups.set(key, { x: i, y: j, start: r, end: r });
        const g = groups.get(key);
        g.start = Math.min(g.start, r);
        g.end = Math.max(g.end, r);
      }
    }
  }
  function distance(lon, lat) {
    const x = (lon - a.lon) * sx,
      y = (lat - a.lat) * sy,
      t = Math.max(0, Math.min(1, (x * dx + y * dy) / (length ** 2 || 1)));
    return {
      near: Math.min(Math.hypot(x, y), Math.hypot(x - dx, y - dy)),
      side: Math.hypot(x - t * dx, y - t * dy),
    };
  }
  return { distance, length, radius, groups: [...groups.values()], lat, cos };
}
async function worldRoads(a, b, progress) {
  const { distance, length, radius, groups, lat, cos } = corridor(a, b);
  const m = (40075016 * cos) / 2 ** 26,
    from = mercator(a.lon, a.lat),
    to = mercator(b.lon, b.lat);
  let date = "",
    bytes = 0;
  const ids = new Map(),
    points = [],
    ways = [],
    blocked = new Set(),
    restrictions = [];
  const key = (p) => p[0] + ":" + p[1];
  function id(p) {
    const k = key(p);
    if (!ids.has(k)) {
      ids.set(k, points.length);
      points.push(mercator(p[0] / 1e6, p[1] / 1e6));
    }
    return ids.get(k);
  }
  function node(p, t) {
    if (!accessible(t)) blocked.add(key(p));
  }
  function limit(p, only, f, t) {
    restrictions.push([key(p), only, key(f), key(t)]);
  }
  function link(p, q, via, t) {
    if (
      !t.highway ||
      !accessible(t) ||
      t.oneway === "reversible" ||
      t.oneway === "?"
    )
      return;
    const type = t.highway.replace(/_link$/, ""),
      speed = speeds[type];
    if (!speed || (t.service && t.service !== "alley")) return;
    const { near, side } = distance(p[0] / 1e6, p[1] / 1e6);
    if (
      side > radius + 1 ||
      (near > 3.5 && speed < 40) ||
      (near > 12 && length > 140 && speed < 50) ||
      (near > 40 && length > 400 && speed < 65)
    )
      return;
    const round = t.junction === "roundabout",
      dir =
        t.oneway === "-1"
          ? -1
          : t.oneway === "no"
            ? 0
            : round || t.oneway || t.highway === "motorway"
              ? 1
              : 0;
    const list = [id(p)];
    for (const v of via) {
      list.push(points.length);
      points.push(mercator(v[0] / 1e6, v[1] / 1e6));
    }
    list.push(id(q));
    ways.push([
      ways.length,
      list,
      dir,
      "",
      t.highway.endsWith("_link") ? 35 : speed,
      +round,
    ]);
  }
  async function strip(x, y, row, n) {
    const r = await fetch(
      "/api/agent/travel-hub/roads?x=" +
        x +
        "&y=" +
        y +
        "&row=" +
        row +
        "&n=" +
        n,
      {
        headers: { "X-Brichka-Hub": "1" },
        redirect: "error",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.timeout(55000),
      },
    );
    if (r.status === 204) return;
    if (r.status === 413 && n > 1) {
      const half = Math.floor(n / 2);
      await strip(x, y, row, half);
      await strip(x, y, row + half, n - half);
      return;
    }
    if (!r.ok)
      throw Error(
        r.status === 401
          ? "נדרשת התחברות מחדש"
          : "חסרים נתוני מפה באזור " + x + ", " + y + " (" + r.status + ")",
      );
    const stamp = Date.parse(r.headers.get("X-Map-Date"));
    if (stamp) {
      const day = new Date(stamp).toISOString().slice(0, 10);
      if (!date || day < date) date = day;
    }
    const data = await r.arrayBuffer(),
      view = new DataView(data);
    bytes += data.byteLength;
    if (bytes > 85000000) throw Error("מפה גדולה מדי. הוסיפו תחנת ביניים");
    let offset = 0;
    for (let j = 0; j < n * 32; j++) {
      const end = view.getUint32(j * 4),
        cx = x * 32 + (j % 32),
        cy = y * 32 + row + (j >> 5);
      if (
        end > offset &&
        distance((cx + 0.5) / 32, (cy + 0.5) / 32).side <= radius + 3
      )
        readCell(
          new Uint8Array(data, n * 128 + offset, end - offset),
          cx,
          cy,
          node,
          link,
          limit,
        );
      offset = end;
      if (points.length > 370000)
        throw Error("רשת כבישים צפופה מדי. חלקו את הנסיעה למקטעים");
    }
  }
  let count = 0;
  for (const { x, y, start, end } of groups) {
    progress("מורידים מפה " + ++count + " מתוך " + groups.length);
    await strip(x, y, start, end - start + 1);
  }
  progress("בודקים כבישים, כיווני נסיעה ופניות");
  const ban = new Set([...blocked].map((k) => ids.get(k)));
  // Exclude edges touching blocked nodes.
  const valid = ways.filter((w) => !ban.has(w[1][0]) && !ban.has(w[1].at(-1)));
  const pairs = new Map(),
    rules = [];
  for (const [i, list] of valid) {
    const u = list[0],
      v = list.at(-1);
    for (const k of [u + ":" + v, v + ":" + u]) {
      if (!pairs.has(k)) pairs.set(k, []);
      pairs.get(k).push(i);
    }
  }
  for (const [p, only, f, t] of restrictions) {
    const v = ids.get(p);
    if (v == null) continue;
    const targets = pairs.get(v + ":" + ids.get(t)) || [];
    for (const source of pairs.get(ids.get(f) + ":" + v) || [])
      if (targets.length || only) rules.push([source, v, targets, only]);
  }
  pairs.clear();
  ids.clear();
  const roads = {
    world: true,
    airports: [...(a.airport ? [from] : []), ...(b.airport ? [to] : [])],
    ways: valid,
    points,
    rules,
    date: date || new Date().toISOString().slice(0, 10),
  };
  if (!valid.length) throw Error("לא נמצאו כבישים מתאימים באזור");
  const area = {
    world: true,
    features: [
      ["place", "", a.name, [from]],
      ...(length ? [["place", "", b.name, [to]]] : []),
    ],
    name: length ? a.name + " ← " + b.name : a.name,
    a: lat,
    cx: (from[0] + to[0]) / 2,
    cy: (from[1] + to[1]) / 2,
    width: Math.max(
      11000 / m,
      1.7 * Math.hypot(from[0] - to[0], from[1] - to[1]),
    ),
    date: roads.date,
    roads,
  };
  if (!length) return area;
  const result = drivingGraph(roads, m).route(from, to);
  // Preserve all traversed edges, adjacent alternatives and the two city centers.
  const keep = new Set(result.ids),
    grid = new Set(),
    step = 800 / m;
  for (const p of result.path) {
    const x = Math.floor(p[0] / step),
      y = Math.floor(p[1] / step);
    for (let i = -2; i <= 2; i++)
      for (let j = -2; j <= 2; j++) grid.add(x + i + ":" + (y + j));
  }
  const remap = new Map(),
    compact = [];
  function map(i) {
    if (!remap.has(i)) {
      remap.set(i, compact.length);
      compact.push(points[i]);
    }
    return remap.get(i);
  }
  const inside = (i) => {
    const [x, y] = points[i];
    return (
      grid.has(Math.floor(x / step) + ":" + Math.floor(y / step)) ||
      Math.min(
        Math.hypot(x - from[0], y - from[1]),
        Math.hypot(x - to[0], y - to[1]),
      ) *
        m <
        3000
    );
  };
  roads.ways = valid
    .filter(([i, v]) => keep.has(i) || v.some(inside))
    .map(([i, v, ...rest]) => [i, v.map(map), ...rest]);
  roads.points = compact;
  roads.rules = rules
    .filter((r) => remap.has(r[1]))
    .map(([s, v, t, o]) => [s, remap.get(v), t, o]);
  area.leg = { from, to, meters: result.meters, gaps: result.gaps };
  return area;
}
if (typeof importScripts !== "undefined") {
  importScripts("driving.js?v=561");
  self.onmessage = async ({ data: { a, b } }) => {
    try {
      const area = await worldRoads(a, b, (progress) =>
        postMessage({ progress }),
      );
      const z = new Blob([JSON.stringify(area)])
        .stream()
        .pipeThrough(new CompressionStream("gzip"));
      const buffer = await new Response(z).arrayBuffer();
      postMessage(
        {
          buffer,
          meters: area.leg?.meters,
          date: area.date,
          gaps: area.leg?.gaps,
        },
        [buffer],
      );
    } catch (err) {
      postMessage({ error: err.message });
    }
  };
}
