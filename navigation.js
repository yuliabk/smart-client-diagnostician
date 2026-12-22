"use strict";
// City centers adapted from GeoNames via cities.json, CC BY 4.0.
const regionCenters = [
  ["קרקוב", "KRK", 50.06143, 19.93658],
  ["ורשה", "WAW", 52.22977, 21.01178],
  ["פוזנן", "POZ", 52.40692, 16.92993],
  ["קטוביץ", "KTW", 50.2597, 19.02173],
  ["ברלין", "BER", 52.52437, 13.41053],
  ["רומא", "FCO", 41.9, 12.49],
  ["פריז", "CDG", 48.85341, 2.3488],
  ["לונדון", "LHR", 51.50853, -0.12574],
  ["טוקיו", "HND", 35.6895, 139.69171],
  ["אתונה", "ATH", 37.98376, 23.72784],
  ["רודוס", "RHO", 36.43556, 28.22199],
  ["קוס", "KGS", 36.89295, 27.28768],
  ["מילאנו", "MXP", 45.46427, 9.18951],
  ["ברצלונה", "BCN", 41.38879, 2.15899],
  ["מדריד", "MAD", 40.4165, -3.70256],
  ["אמסטרדם", "AMS", 52.37403, 4.88969],
  ["באלי", "DPS", -8.65, 115.21667],
  ["מלדיבים", "MLE", 4.17521, 73.50916],
  ["דובאי", "DXB", 25.07725, 55.30927],
  ["קפלאוויק", "KEF", 64.00492, -22.56242],
  ["זאגרב", "ZAG", 45.81444, 15.97798],
  ["דוברובניק", "DBV", 42.64125, 18.10909],
  ["פראג", "PRG", 50.08804, 14.42076],
  ["קנקון", "CUN", 21.17429, -86.84656],
  ["בנגקוק", "BKK", 13.75398, 100.50144],
  ["פוקט", "HKT", 7.89059, 98.3981],
  ["לרנקה", "LCA", 34.9221, 33.62794],
  ["פאפוס", "PFO", 34.77679, 32.42451],
  ["וינה", "VIE", 48.20849, 16.37208],
  ["בודפשט", "BUD", 47.49835, 19.04045],
  ["ברטיסלבה", "BTS", 48.14816, 17.10674],
  ["תל אביב", "TLV", 32.08088, 34.78057],
  ["אילת", "ETM", 29.55805, 34.94821],
];
let activeStreetMap = null,
  stopTripNav;
const mapFor = (x) =>
  activeStreetMap?.owner === x ? activeStreetMap.area : null;
function streetPanel() {
  const code =
    findPlace(c.data.liveDest || c.v.fDestination)?.[1]?.[0] || c.data.liveTo;
  return box(
    "מפת רחובות וניווט רגלי",
    "<p>בחרו אזור עם חיבור לרשת. אחרי ההורדה שמרו את התיק המוצפן למטה כדי לקחת את המפה לדרך. בכל עותק נשמר אזור אחד. בבקשת המפה נשלח ל־OpenFreeMap אזור המפה בלבד.</p>" +
      pair(
        '<label>מרכז המפה<select id="navCity"><option value="">קואורדינטות לבחירה</option>' +
          regionCenters
            .map(
              ([name, id], i) =>
                '<option value="' +
                i +
                '" ' +
                (id === code ? "selected" : "") +
                ">" +
                e(name) +
                "</option>",
            )
            .join("") +
          "</select></label>",
        '<label>כיסוי<select id="navSize"><option value="0">אזור אחד סביב היעד</option><option value="1">אזור מורחב · 9 חלקים</option></select></label>',
      ) +
      pair(
        '<label>קו רוחב<input type="number" step="any" min="-85" max="85" dir="ltr" id="navLat"></label>',
        '<label>קו אורך<input type="number" step="any" min="-180" max="180" dir="ltr" id="navLng"></label>',
      ) +
      '<small>מרכזי ערים לפי GeoNames · CC BY 4.0 · ניתן להזיז את המרכז בהקלדת קואורדינטות</small><div class="row"><button type="button" class="btn main" id="navFetch">הורדת מפת רחובות</button><button type="button" class="btn" id="navForget">הסרת המפה מהעותק הבא</button></div><p id="navMsg" role="status"></p><div id="navArea"></div>',
  );
}
function setupArea() {
  if (stopTripNav) {
    stopTripNav();
    stopTripNav = null;
  }
  const root = $("navArea");
  if (!root) return;
  const owner = c,
    city = $("navCity"),
    lat = $("navLat"),
    lon = $("navLng"),
    size = $("navSize"),
    msg = $("navMsg"),
    btn = $("navFetch"),
    del = $("navForget");
  function choose() {
    const a = regionCenters[city.value];
    lat.value = a?.[2] ?? "";
    lon.value = a?.[3] ?? "";
  }
  city.onchange = choose;
  choose();
  lat.oninput = lon.oninput = () => (city.value = "");
  function draw() {
    stopTripNav?.();
    root.replaceChildren();
    const area = mapFor(owner);
    del.hidden = !area;
    if (area) {
      msg.textContent =
        "המפה מוכנה לצירוף · " +
        area.name +
        " · יש לשמור עותק מוצפן אחרי ההורדה";
      stopTripNav = showNavigation(root, area);
    } else msg.textContent = "עדיין לא צורפה מפת רחובות";
  }
  draw();
  del.onclick = () => {
    activeStreetMap = null;
    draw();
  };
  btn.onclick = async () => {
    const a = lat.valueAsNumber,
      b = lon.valueAsNumber,
      n = Number(size.value);
    if (
      !lat.value ||
      !lon.value ||
      !Number.isFinite(a + b) ||
      Math.abs(a) > 85 ||
      Math.abs(b) >= 180
    ) {
      msg.textContent = "בחרו עיר או הזינו קואורדינטות תקינות";
      return;
    }
    const name =
      (regionCenters[city.value]?.[0] || "") +
      " (" +
      a.toFixed(4) +
      ", " +
      b.toFixed(4) +
      ")";
    const tx = Math.floor(((b + 180) / 360) * 16384),
      ty = Math.floor(
        (1 - Math.asinh(Math.tan((a * Math.PI) / 180)) / Math.PI) * 8192,
      );
    if (tx < n || tx + n >= 16384) {
      msg.textContent = "בחרו אזור קטן יותר הרחק מקו התאריך";
      return;
    }
    const features = [];
    async function read(url) {
      const r = await fetch(url, {
        credentials: "omit",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.timeout(35000),
      });
      if (!r.ok) throw Error("שירות המפות לא זמין (" + r.status + ")");
      return r;
    }
    try {
      btn.disabled = del.disabled = true;
      msg.textContent = "מתחברים ל־OpenFreeMap…";
      const { streets } = await import(tripAssets("streets.mjs"));
      const template = (
        await (await read("https://tiles.openfreemap.org/planet")).json()
      ).tiles[0];
      if (new URL(template).origin !== "https://tiles.openfreemap.org")
        throw Error("מקור מפה אינו מוכר");
      let total = 0,
        i = 0;
      for (let x = tx - n; x <= tx + n; x++)
        for (let y = ty - n; y <= ty + n; y++) {
          if (c !== owner || !root.isConnected) return;
          msg.textContent = "מכינים מפה · " + ++i + " מתוך " + (2 * n + 1) ** 2;
          const r = await read(
            template.replace("{x}", x).replace("{y}", y).replace("{z}", 14),
          );
          const bytes = new Uint8Array(await r.arrayBuffer());
          total += bytes.length;
          if (total > 30 * 1024 ** 2)
            throw Error("האזור גדול מדי. בחרו שטח קטן יותר");
          for (const item of streets(bytes, x, y, 14)) features.push(item);
        }
      if (!features.some((f) => f[0] === "walk"))
        throw Error("לא נמצאו רחובות באזור זה");
      if (c !== owner || !root.isConnected) return;
      activeStreetMap = {
        owner,
        area: {
          name,
          a,
          features,
          cx: 4096 * (tx + 0.5),
          cy: 4096 * (ty + 0.5),
          width: 4096 * (1 + 2 * n),
          date: new Date().toISOString().slice(0, 10),
        },
      };
      draw();
    } catch (err) {
      msg.textContent =
        "הורדת המפה נכשלה. בדקו את החיבור ונסו שוב. " +
        err.message +
        (mapFor(owner) ? " · המפה הקודמת נשמרה" : "");
    } finally {
      btn.disabled = del.disabled = false;
    }
  };
}
// Coordinates are global tile units at zoom 14. Only join shared vertices.
function walkingGraph(features, m) {
  const nodes = new Map(),
    dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  function node(p) {
    const k = p.join(",");
    if (!nodes.has(k)) nodes.set(k, { p, edges: new Map() });
    return nodes.get(k);
  }
  let longest = [],
    span = 0;
  for (const [kind, , , line] of features)
    if (kind === "walk" && line.length > 1) {
      let from = node(line[0]);
      for (let i = 1; i < line.length; i++) {
        const to = node(line[i]),
          len = dist(from.p, to.p);
        if (len) {
          from.edges.set(to, len);
          to.edges.set(from, len);
        }
        from = to;
      }
      const d = dist(line[0], line.at(-1));
      if (d > span) {
        span = d;
        longest = line;
      }
    }
  // A nearby cul-de-sac or isolated footpath need not block a route on an
  // adjacent street. Never invent connections across unlinked components.
  let component = 0;
  for (const seed of nodes.values()) {
    if (seed.group) continue;
    seed.group = ++component;
    const todo = [seed];
    while (todo.length) {
      for (const n of todo.pop().edges.keys())
        if (!n.group) {
          n.group = component;
          todo.push(n);
        }
    }
  }
  function snap(p) {
    const nearest = new Map();
    for (const v of nodes.values()) {
      const d = dist(v.p, p);
      if (d * m <= 90 && d < (nearest.get(v.group)?.d ?? Infinity))
        nearest.set(v.group, { d, v });
    }
    return nearest;
  }
  function route(a, b) {
    const left = snap(a),
      right = snap(b);
    if (!left.size || !right.size)
      throw Error(
        "אין רחוב קרוב במפה. בחרו נקודה אחרת או הורידו אזור רחב יותר.",
      );
    let start,
      end,
      best = Infinity;
    for (const [group, u] of left) {
      const v = right.get(group);
      if (v && u.d + v.d < best) {
        start = u.v;
        end = v.v;
        best = u.d + v.d;
      }
    }
    if (!start || !end)
      throw Error(
        "לא נמצא חיבור במפה. נסו נקודות אחרות או הורידו אזור רחב יותר.",
      );
    if (start === end) throw Error("נקודת ההתחלה והיעד סמוכים מדי");
    const cost = new Map([[start, 0]]),
      prev = new Map(),
      queue = [[0, start]],
      seen = new Set();
    function push(pair) {
      let i = queue.length;
      while (i > 0) {
        const parent = (i - 1) >> 1;
        if (queue[parent][0] <= pair[0]) break;
        queue[i] = queue[parent];
        i = parent;
      }
      queue[i] = pair;
    }
    function pop() {
      const head = queue[0],
        last = queue.pop();
      if (queue.length) {
        let i = 0;
        while (2 * i + 1 < queue.length) {
          let j = i * 2 + 1;
          if (queue[j + 1]?.[0] < queue[j][0]) j++;
          if (queue[j][0] >= last[0]) break;
          queue[i] = queue[j];
          i = j;
        }
        queue[i] = last;
      }
      return head[1];
    }
    while (queue.length) {
      const u = pop();
      if (seen.has(u)) continue;
      seen.add(u);
      if (u === end) {
        const path = [];
        for (let v = u; v; v = prev.get(v)) path.push(v.p);
        return {
          path: path.reverse(),
          meters: cost.get(end) * m,
          gaps: [dist(a, start.p) * m, dist(b, end.p) * m],
        };
      }
      for (const [v, d] of u.edges) {
        const next = cost.get(u) + d;
        if (next < (cost.get(v) ?? Infinity)) {
          cost.set(v, next);
          prev.set(v, u);
          push([next + dist(v.p, end.p), v]);
        }
      }
    }
    throw Error(
      "לא נמצא חיבור במסלולים הזמינים. נסו נקודות אחרות או אזור רחב יותר.",
    );
  }
  return { route, longest };
}
function showNavigation(root, area) {
  const { features, cx, cy, width, a } = area,
    m = (40075016 * Math.cos((a * Math.PI) / 180)) / 2 ** 26;
  function tag(type, text, parent = root) {
    const el = document.createElement(type);
    el.textContent = text;
    parent.append(el);
    return el;
  }
  tag("h2", "ניווט רגלי ללא רשת · " + area.name);
  tag(
    "p",
    "בחרו נקודת מוצא ואז יעד במפה או ברשימה. גררו להזזה. המסלול משוער ומתחיל ומסתיים ברחוב הקרוב. ייתכן שחסרים מעברים, מגבלות גישה ומידע על חסימות. יש לפעול לפי השילוט בשטח. לא לנהיגה.",
  );
  const bar = tag("div", ""),
    msg = tag("p", "בחרו נקודת מוצא"),
    gpsMsg = tag("small", ""),
    canvas = tag("canvas", "");
  msg.setAttribute("role", "status");
  canvas.style.cssText =
    "touch-action:none;display:block;width:100%;border-radius:14px;cursor:crosshair;aspect-ratio:1.25;background:#edf3f4";
  canvas.width = 1000;
  canvas.height = 800;
  canvas.setAttribute("aria-label", "מפת רחובות. ניתן לבחור מקומות גם ברשימה");
  const g = canvas.getContext("2d"),
    buttons = tag("div", ""),
    details = tag("details", "");
  tag("summary", "שלבי ההליכה", details);
  const steps = tag("ol", "", details);
  tag(
    "small",
    "מפה מיום " + area.date + " · OpenFreeMap · © OpenMapTiles · ",
    root,
  );
  const credit = tag("a", "© OpenStreetMap contributors · ODbL");
  credit.href = "https://www.openstreetmap.org/copyright";
  credit.target = "_blank";
  credit.rel = "noopener noreferrer";
  function button(text, fn, parent = buttons) {
    const el = tag("button", text, parent);
    el.type = "button";
    el.className = "btn";
    el.onclick = fn;
    return el;
  }
  let graph,
    zoom = 1,
    center = [cx, cy],
    start,
    end,
    route,
    fix,
    watch = null,
    drag,
    lastFix = 0,
    closed = false;
  const scale = () => (800 * zoom) / width;
  function xy(p) {
    return [
      500 + (p[0] - center[0]) * scale(),
      400 + (p[1] - center[1]) * scale(),
    ];
  }
  function draw() {
    g.fillStyle = "#f1efe9";
    g.fillRect(0, 0, 1000, 800);
    g.lineCap = "round";
    g.lineJoin = "round";
    function line(path, color, size, fill = false) {
      g.beginPath();
      for (const [i, p] of path.entries()) {
        const [x, y] = xy(p);
        if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      if (fill) {
        g.fillStyle = color;
        g.fill();
      } else {
        g.strokeStyle = color;
        g.lineWidth = size;
        g.stroke();
      }
    }
    const names = [];
    for (const [kind, k, name, path] of features) {
      if (kind === "park" || kind === "water")
        line(path, kind === "water" ? "#acdce9" : "#c3e4c4", 0, true);
      else if (kind === "walk" || kind === "road")
        line(
          path,
          kind === "walk" ? "#c2bbb0" : "#efd096",
          kind === "road" ? 4 : Math.min(6, 1.5 * zoom),
        );
      else if (name)
        names.push([kind, name, path[Math.floor(path.length / 2)]]);
    }
    if (route) line(route.path, "#0065b8", 10);
    const used = [],
      labels = new Set();
    for (const [kind, name, p] of names) {
      const [x, y] = xy(p);
      if (
        x < 30 ||
        x > 970 ||
        y < 25 ||
        y > 770 ||
        labels.has(name) ||
        used.some(([i, j]) => Math.abs(i - x) < 200 && Math.abs(j - y) < 48)
      )
        continue;
      used.push([x, y]);
      labels.add(name);
      g.font =
        kind === "transportation_name"
          ? "21px sans-serif"
          : "bold 24px sans-serif";
      g.textAlign = "center";
      g.fillStyle = "#253f51";
      g.strokeStyle = "white";
      g.lineWidth = 5;
      g.strokeText(name, x, y, 185);
      g.fillText(name, x, y, 185);
    }
    function dot(p, color, label) {
      if (!p) return;
      const [x, y] = xy(p);
      g.fillStyle = color;
      g.beginPath();
      g.arc(x, y, 19, 0, 2 * Math.PI);
      g.fill();
      g.strokeStyle = "white";
      g.lineWidth = 4;
      g.stroke();
      g.fillStyle = "white";
      g.font = "bold 24px sans-serif";
      g.textAlign = "center";
      g.fillText(label, x, y + 8);
    }
    dot(route?.path[0] || start, "#03785b", "א");
    dot(route?.path.at(-1) || end, "#c63c52", "ב");
    dot(fix, "#2637ab", "◎");
    g.fillStyle = "#ffffffee";
    g.fillRect(10, 740, 196, 53);
    g.fillStyle = "#183343";
    g.textAlign = "left";
    g.font = "24px sans-serif";
    g.fillText("N ↑   " + Math.round((100 * m) / scale()) + " m", 18, 767);
    g.fillRect(89, 778, 100, 5);
  }
  function fit() {
    if (!route) {
      center = [cx, cy];
      zoom = 1;
    } else {
      let x = Infinity,
        y = Infinity,
        r = -Infinity,
        b = -Infinity;
      for (const p of route.path) {
        x = Math.min(x, p[0]);
        y = Math.min(y, p[1]);
        r = Math.max(r, p[0]);
        b = Math.max(b, p[1]);
      }
      center = [(x + r) / 2, (y + b) / 2];
      zoom = Math.max(
        0.65,
        Math.min(28, (0.78 * width) / Math.max(1, r - x, b - y)),
      );
    }
    draw();
  }
  function compute(auto = false) {
    route = null;
    steps.replaceChildren();
    if (!start || !end) {
      msg.textContent = start ? "המוצא נבחר · בחרו יעד" : "בחרו נקודת מוצא";
      draw();
      return;
    }
    try {
      graph ??= walkingGraph(features, m);
      route = graph.route(start, end);
      const { path, meters, gaps } = route;
      let prev = null,
        n = 0,
        first = "";
      for (let i = 1; i < path.length; i++) {
        const dx = path[i][0] - path[i - 1][0],
          dy = path[i][1] - path[i - 1][1],
          angle = Math.atan2(dy, dx);
        if (prev !== null) {
          const turn = Math.atan2(
            Math.sin(angle - prev),
            Math.cos(angle - prev),
          );
          if (Math.abs(turn) > 0.65 && n >= 5) {
            const instruction =
              "בעוד " +
              Math.round(n) +
              " מ׳ " +
              (Math.abs(turn) > 2.55
                ? "הסתובבו"
                : turn > 0
                  ? "פנו ימינה"
                  : "פנו שמאלה");
            first ||= instruction;
            tag("li", instruction, steps);
            n = 0;
          }
        }
        n += m * Math.hypot(dx, dy);
        prev = angle;
      }
      tag("li", "המשיכו " + Math.round(n) + " מ׳ עד סוף המסלול", steps);
      const heading = [
        "מזרחה",
        "לדרום מזרח",
        "דרומה",
        "לדרום מערב",
        "מערבה",
        "לצפון מערב",
        "צפונה",
        "לצפון מזרח",
      ][
        (Math.round(
          (Math.atan2(path[1][1] - path[0][1], path[1][0] - path[0][0]) * 4) /
            Math.PI,
        ) +
          8) %
          8
      ];
      msg.textContent =
        "מסלול הליכה משוער · " +
        Math.round(meters) +
        " מ׳ · התחילו " +
        heading +
        " · " +
        (first || "המשיכו עד היעד") +
        (Math.max(...gaps) > 10
          ? " · מרחק המוצא והיעד מקצות המסלול במטרים " +
            gaps.map(Math.round).join(" / ")
          : "");
      if (!auto) fit();
      else draw();
    } catch (err) {
      msg.textContent = err.message;
      draw();
    }
  }
  function pick(point) {
    if (!start || end) {
      start = fix || point;
      end = fix ? point : null;
    } else end = point;
    compute();
  }
  const choices = tag("select", "", bar);
  choices.style.cssText =
    "padding:12px;max-width:100%;font:inherit;border-radius:10px";
  choices.setAttribute("aria-label", "בחירת מקום במפה");
  tag("option", "מקומות ורחובות במפה", choices).value = "";
  const places = new Map();
  for (const [kind, , name, line] of features)
    if (
      name &&
      ["poi", "place", "transportation_name"].includes(kind) &&
      !places.has(name)
    ) {
      const point = line[Math.floor(line.length / 2)];
      if (
        Math.abs(point[0] - cx) <= width / 2 &&
        Math.abs(point[1] - cy) <= width / 2
      )
        places.set(name, point);
    }
  for (const name of [...places.keys()].sort((a, b) =>
    a.localeCompare(b, "he"),
  ))
    tag("option", name, choices).value = name;
  choices.onchange = () => {
    if (places.has(choices.value)) pick(places.get(choices.value));
    choices.value = "";
  };
  const pointer = (e) => {
    const r = canvas.getBoundingClientRect();
    return [
      ((e.clientX - r.left) / r.width) * 1000 - 500,
      ((e.clientY - r.top) / r.height) * 800 - 400,
    ];
  };
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    drag = [pointer(e), center];
  };
  canvas.onpointermove = (e) => {
    if (!drag) return;
    const p = pointer(e);
    center = drag[1].map((v, i) => v + (drag[0][i] - p[i]) / scale());
    draw();
  };
  canvas.onpointerup = (e) => {
    if (!drag) return;
    const p = pointer(e);
    if (Math.hypot(...p.map((v, i) => v - drag[0][i])) < 12)
      pick(center.map((v, i) => v + p[i] / scale()));
    drag = null;
  };
  canvas.onpointercancel = () => (drag = null);
  button("הגדלה +", () => {
    zoom = Math.min(32, zoom * 1.7);
    draw();
  });
  button("הקטנה -", () => {
    zoom = Math.max(0.65, zoom / 1.7);
    draw();
  });
  button("התאמה למסלול", fit);
  function halt() {
    if (watch !== null) navigator.geolocation.clearWatch(watch);
    watch = null;
    fix = null;
    gps.textContent = "ניווט עם GPS";
    gpsMsg.textContent = "";
    lastFix = 0;
  }
  function clear() {
    halt();
    start = end = route = null;
    compute();
    fit();
  }
  button("איפוס", clear);
  button("בדיקת מסלול", () => {
    clear();
    graph ??= walkingGraph(features, m);
    start = graph.longest[0];
    end = graph.longest.at(-1);
    compute();
    if (route) msg.textContent += " · בדיקה על רחוב במפה";
  });
  const gps = button(
    "ניווט עם GPS",
    () => {
      if (watch !== null) {
        clear();
        return;
      }
      if (!navigator.geolocation) {
        gpsMsg.textContent = "מיקום לא זמין. אפשר לבחור מוצא במפה.";
        return;
      }
      gps.textContent = "עצירת GPS";
      gpsMsg.textContent = "ממתינים למיקום במכשיר…";
      watch = navigator.geolocation.watchPosition(
        ({ coords }) => {
          if (closed || watch === null) return;
          const { latitude, longitude, accuracy } = coords;
          const p = [
            ((longitude + 180) / 360) * 2 ** 26,
            (1 - Math.asinh(Math.tan((latitude * Math.PI) / 180)) / Math.PI) *
              2 ** 25,
          ];
          if (
            Math.max(Math.abs(p[0] - cx), Math.abs(p[1] - cy)) > width / 2 ||
            accuracy > 100
          ) {
            gpsMsg.textContent =
              accuracy > 100
                ? "הדיוק נמוך. ממתינים לאות טוב יותר."
                : "המיקום מחוץ למפה שהורדה.";
            fix = null;
            start = null;
            compute();
            return;
          }
          fix = p;
          gpsMsg.textContent =
            "GPS פעיל · דיוק כ־" + Math.round(accuracy) + " מ׳";
          if (end && m * Math.hypot(end[0] - p[0], end[1] - p[1]) < 18) {
            halt();
            gpsMsg.textContent = "הגעתם לסביבת היעד";
            draw();
            return;
          }
          if (!lastFix || Date.now() - lastFix > 3500) {
            start = p;
            lastFix = Date.now();
            center = p;
            zoom = Math.max(3, zoom);
            compute(true);
          } else draw();
        },
        () => {
          halt();
          gpsMsg.textContent = "אין גישה למיקום. אפשר לבחור נקודות ידנית.";
          draw();
        },
        { enableHighAccuracy: true, timeout: 25000, maximumAge: 5000 },
      );
    },
    bar,
  );
  draw();
  const leave = () => {
    closed = true;
    halt();
    window.removeEventListener("pagehide", leave);
  };
  window.addEventListener("pagehide", leave);
  return leave;
}
