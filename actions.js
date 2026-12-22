"use strict";
let installPrompt;
addEventListener("beforeinstallprompt", (ev) => {
  ev.preventDefault();
  installPrompt = ev;
});
function draft(k) {
  const v = c.v,
    d = c.data;
  const topic = d.topic ?? v.fDestination,
    details = d.details || "",
    price = total(c) ? money(total(c)) : "";
  const txt =
    k === "messages"
      ? {
          "בירור צרכים": v.whatsappOutput,
          "הצעת מחיר": v.q3Output,
          תשלום: v.icsMsgOut,
          "טיפול בפנייה":
            "שלום " +
            v.clientName +
            ", קיבלנו את הפנייה שלך ונעדכן בהמשך הטיפול.",
          "שימור ומשוב":
            "היי " +
            v.clientName +
            ", איך הייתה הנסיעה ל" +
            v.fDestination +
            "? נשמח לשמוע מה אהבתם ומה כדאי לשפר.",
        }[d.kind || "בירור צרכים"]
      : [
          k === "deal"
            ? "✈ " + topic
            : "מה כדאי לדעת לפני נסיעה ל" + topic + "?",
          details,
          k === "deal" && price ? "מחיר כולל להרכב המוצע " + price : "",
          d.expires && k === "deal"
            ? "בתוקף עד " + d.expires + " ובכפוף לזמינות"
            : "",
          d.channel === "Instagram"
            ? "כתבו לנו בפרטי"
            : d.channel === "אתר"
              ? "השאירו פרטים ונחזור אליכם"
              : "לפרטים ובדיקת זמינות כתבו לנו",
          state.office.name,
        ]
          .filter(Boolean)
          .join("\n\n");
  const template = db.config[k]?.template || "{text}";
  return template
    .replaceAll("{text}", () => txt || "")
    .replaceAll("{destination}", () => v.fDestination || "")
    .replaceAll("{price}", () => price);
}
function guide(k) {
  const description = {
    home: "פתחו פנייה חדשה או בחרו תיק מהרשימה. סמנו כלים בכוכב להצגה בדף הבית.",
    diagnostician:
      "בחרו הזנה ידנית והדביקו את הפנייה. לחצו על אבחון ובדקו את הפרטים. השאלון של Google הוא ערוץ נפרד לשמירה בגיליון.",
    app7: "משכו נתונים מהמאבחן, הכינו בקשת מחקר ואז מלאו כל יום במסלול. רק תוכן המסלול יוצג במסמכי הלקוח.",
    app3: "מלאו עלויות לכל הקבוצה ואת דמי התכנון. בדקו את המטבע ושמרו גרסה לפני כל שינוי.",
    ics: "מלאו יציאה, חזרה ותאריכי תשלום. הורידו את קובץ היומן וייבאו אותו ליומן שלכם.",
    payments:
      "רשמו רק תקבולים שהתקבלו בפועל ובמטבע ההצעה. היתרה עוברת לתזכורת ביומן.",
    cloud: "הירשמו עם כתובת שאושרה למשרד. לאחר אימות הדוא״ל היכנסו עם סיסמה. ",
    assistant:
      "הכינו בקשה ובדקו את המידע לפני העתקה. העבירו את התשובה למסלול לאחר אימות.",
    settings:
      "שמרו לוגו וקישורים. לחצו על גלגל השיניים בכל לשונית להתאמת הכלי.",
    compare:
      "הכניסו הצעות באותו מטבע ולאותו הרכב. בדקו תנאי ביטול לפני בחירת המחיר.",
    groups: "הוסיפו שורה לכל נוסע ומספר חדר. סכומים בטבלה אינם תקבולים בגבייה.",
  };
  modal(
    nameOf(k),
    "<p>" +
      e(
        description[k] ||
          "בחרו את התיק הפעיל בראש המסך. פתחו את הכלי, ערכו את הפרטים ושמרו. אפשר לחזור לכלי דרך הלשוניות.",
      ) +
      "</p>" +
      row(
        nav(k, "פתיחת הכלי", "main"),

        ext("https://brichka-training-studio.yulia-bk.chatgpt.site", "הדרכה"),
      ),
  );
}
function configDialog() {
  const cfg = db.config[current] || {};
  modal(
    "הגדרות · " + nameOf(current),
    `<label>הנחיות עבודה<textarea id="note">${e(cfg.note)}</textarea></label><label>הנחיות לעוזר<textarea id="hint">${e(cfg.hint)}</textarea></label>` +
      (["messages", "deal", "content"].includes(current)
        ? `<label>תבנית פלט · {text} {destination} {price}<textarea id="tpl">${e(cfg.template || "{text}")}</textarea></label>`
        : "") +
      (current === "app3"
        ? `<label>דמי תכנון לתיק חדש<input id="fee" type="number" min="0" value="${e(cfg.fee || 0)}"></label><label>מטבע לתיק חדש<select id="defaultCur">${["₪", "$", "€"].map((s) => "<option " + (s === cfg.currency ? "selected" : "") + ">" + s + "</option>").join("")}</select></label>`
        : "") +
      `<label>קישור לסרטון הדרכה<input type="url" id="video" value="${e(cfg.video)}"></label>` +
      b("שמור הגדרות", "savecfg", "main"),
  );
}
function restoreFile() {
  const f = document.createElement("input");
  f.type = "file";
  f.accept = ".json";
  f.onchange = async () => {
    try {
      let file = JSON.parse(await f.files[0].text());
      if (file.bth !== 2 || !Array.isArray(file.cases) || !file.cases.length)
        throw Error();
      let imported = file.cases.map((x) => {
        if (
          !x.v ||
          !x.data ||
          !x.lists ||
          !Array.isArray(x.versions) ||
          !Array.isArray(x.styles) ||
          !Array.isArray(x.questions)
        )
          throw Error();
        delete x.data.fileNotes;
        delete x.data.link;
        return { ...x, id: uid() };
      });
      if (
        !confirm(
          "להוסיף " +
            imported.length +
            " תיקים כעותקים חדשים ללא קבצים מצורפים?",
        )
      )
        return;
      if (file.team)
        for (const k of ["vendors", "posts", "patterns"])
          if (Array.isArray(file.team[k])) rows(k).push(...file.team[k]);
      if (file.config && remote?.role !== "agent")
        db.config = { ...file.config, ...db.config };
      db.cases.push(...imported);
      changeCase(imported[0], "cases");
    } catch {
      showToast("קובץ גיבוי לא תקין");
    }
  };
  f.click();
}
function readDictation() {
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Speech) return showToast("הכתבה אינה זמינה בדפדפן זה");
  const s = new Speech();
  s.lang = { he: "he-IL", ru: "ru-RU", en: "en-US" }[prefs.lang];
  const el = current === "assistant" ? $("d_request") : $("rawInquiry");
  if (current === "diagnostician") setInputMode("manual");
  s.onresult = (ev) => {
    el.value += " " + ev.results[0][0].transcript;
    el.dispatchEvent(new Event("input", { bubbles: true }));
  };
  s.onerror = () => showToast("ההכתבה לא הצליחה. בדקו הרשאת מיקרופון");
  s.start();
  showToast("מקשיב…");
}
function setText(k, v) {
  c.data[k] = v;
  if ($("d_" + k)) $("d_" + k).value = v;
  save();
}
const showVersion = (k) =>
  modal("הצעה שמורה", '<p class="pre">' + e(c.versions[k].values.q3Output) + "</p>");
async function action(act) {
  const [a, k, i] = act.split(":"),
    d = c.data,
    v = c.v;
  const refresh = () => {
    save();
    go(current);
  };
  switch (a) {
    case "file":
      return fileAction(k, i);
    case "link":
      return linkAction(k, i);
    case "pick":
      return pickAction(k, i);
    case "view":
      return typeof k === "string" && /^[a-z]/.test(k) ? setView(k) : showVersion(k);
    case "mcp":
      return mcpAction(k, i);
    case "pack":
      return makePack(k);
    case "go":
      if (clerkFrame() && k === "assistant") return askAssistant();
      if (clerkFrame() && k === "integrations") return leaveOffice("/agent/connections");
      if (k === "assistant") {
        d.from = current;
        d.context = nameOf(current);
      }
      return go(k);
    case "transfer":
      return modal(
        "העברת התיק לכלי אחר",
        "<p>הפרטים יישמרו בתיק הפעיל. בחרו כלי להמשך.</p>" +
          row(
            ...modules
              .filter((t) => allowed(t) && t !== current)
              .map((t) => nav(t)),
          ),
      );
    case "briefcopy":
      return copyText(v.briefOutput || "", "הועתק");
    case "addmini":
      if (remote?.role === "agent")
        return showToast("הוספת אפליקציות למנהלים בלבד");
      openMiniAppEditor();
      $("addMiniAppForm").scrollIntoView();
      return;
    case "close":
      return closePop();
    case "menu":
      if (innerWidth <= 960) document.body.classList.toggle("open");
      else {
        prefs.mini = !prefs.mini;
        refresh();
      }
      return;
    case "remove":
      prefs.tabs = prefs.tabs.filter((t) => t !== k);
      go(current === k ? "home" : current);
      return;
    case "favorite":
      prefs.fav = prefs.fav.includes(current)
        ? prefs.fav.filter((x) => x !== current)
        : [...prefs.fav, current];
      refresh();
      return;
    case "dark":
      prefs.dark = !prefs.dark;
      refresh();
      return;
    case "window":
      save();
      await flushCloud();
      return window.open(
        clerkFrame()
          ? botSite + "/agent/travel-office?tool=" + current
          : location.pathname + "#" + current,
        "_blank",
        "noopener",
      );
    case "new": {
      let x = empty();
      x.v.q3Fee = db.config.app3?.fee || "0";
      x.v.q3Curr = db.config.app3?.currency || "€";
      return createCase(x);
    }
    case "copycase": {
      save();
      const x = structuredClone(c);
      x.id = uid();
      x.v.bfDisclosureCheck = false;
      x.v.clientName = (x.v.clientName || "תיק") + " (עותק)";
      x.v.q3Client = x.v.icsClient = x.v.clientName;
      x.lists.receipts = [];
      x.versions = [];
      delete x.data.fileNotes;
      delete x.data.link;
      x.lists.reservations = [];
      x.data.stage = stages[0];
      x.v.q3Output = x.v.icsMsgOut = x.v.whatsappOutput = null;
      return createCase(x);
    }
    case "case":
      return changeCase(
        db.cases.find((x) => x.id === k),
        ["payments", "leads", "ics"].includes(current)
          ? current
          : "diagnostician",
      );
    case "legacy": {
      let h = state.history[+k],
        x = empty();
      x.v.clientName = h.clientName;
      x.v.clientPhone = h.clientPhone;
      x.inputMode = "manual";
      for (let [key, value] of Object.entries(h.fields))
        x.v["f" + key[0].toUpperCase() + key.slice(1)] = value;
      return createCase(x);
    }
    case "save":
      if (current === "settings" && remote?.role !== "agent") saveOffice(false);
      if (save()) {
        await flushCloud();
        if (dirtyCloud()) throw Error("ממתין לסנכרון");
        showToast("נשמר במשרד");
        bar();
      }
      return;
    case "backup":
    case "export":
      save();
      return download(
        "Brichka-" + today() + ".json",
        JSON.stringify(
          a === "backup" ? { bth: 2, ...db } : { bth: 2, cases: [c] },
        ),
      );
    case "restore":
      return restoreFile();
    case "add":
      rows(k).push(
        Object.fromEntries(
          fields[k].slice(1).map((h, j) => [j, h.split("|")[1] || ""]),
        ),
      );
      fillNewRow(k, rows(k).at(-1));
      return refresh();
    case "del":
      if (confirm("להסיר את השורה?")) {
        rows(k).splice(+i, 1);
        refresh();
      }
      return;
    case "csv": {
      const head = fields[k]
        .slice(1)
        .map((h) => h.split("|")[0].replace(/[#@]/g, ""));
      return download(
        k + ".csv",
        "\uFEFF" +
          [head, ...rows(k).map((r) => head.map((_, j) => r[j]))]
            .map((r) =>
              r
                .map(
                  (s) =>
                    '"' +
                    String(s ?? "")
                      .replace(/^[=\-+@\t\r]/, "'$&")
                      .replaceAll('"', '""') +
                    '"',
                )
                .join(","),
            )
            .join("\r\n"),
        "text/csv",
      );
    }
    case "version":
      snapshot();
      c.versions.unshift({
        time: new Date().toLocaleString("he-IL"),
        price: money(total(c)),
        values: Object.fromEntries(
          Object.entries(v).filter(([key]) => key.startsWith("q3")),
        ),
        expires: d.expires,
        terms: d.terms,
      });
      return refresh();
    case "revert":
      if (confirm("לשחזר את פרטי ההצעה?")) {
        let q = c.versions[k];
        Object.assign(c.v, q.values);
        d.terms = q.terms;
        d.expires = q.expires;
        hydrate();
        refresh();
      }
      return;
    case "preview":
      return modal(
        "תצוגת לקוח",
        '<p class="pre">' +
          e(documentText()) +
          "</p>" +
          b("הדפסה / PDF", "print"),
      );
    case "print": {
      closePop();
      const page = document.createElement("article");
      page.className = "print";
      let logo = $("siteLogo").cloneNode();
      logo.removeAttribute("id");
      page.append(logo, document.createElement("br"), documentText());
      document.body.append(page);
      window.print();
      page.remove();
      return;
    }
    case "draft":
      return setText(current + "Text", draft(current));
    case "copytext":
      return copyText(d[current + "Text"] || "", "הועתק");
    case "pattern":
      return copyText(rows("patterns")[+k][1], "הועתק");
    case "quotePattern":
    case "patternsave": {
      let title = prompt(
        "שם התבנית המשותפת למשרד. ודאו שאינה מכילה פרטים אישיים",
      );
      if (title) {
        rows("patterns").push({
          0: title,
          1: a === "quotePattern" ? v.q3Output : d[current + "Text"],
        });
        go("templates");
      }
      return;
    }
    case "postsave":
      rows("posts").push({
        0: today(),
        1: d.channel || "WhatsApp",
        2: d.topic || v.fDestination,
        3: d[current + "Text"],
        4: "טיוטה",
      });
      return go("content");
    case "wa": {
      let phone = (v.clientPhone || "")
        .replace(/\D/g, "")
        .replace(/^00/, "+")
        .replace(/^0/, "972")
        .replace("+", "");
      if (!phone || !d.messagesText) return showToast("נדרשים טלפון והודעה");
      return window.open(
        "https://wa.me/" +
          phone +
          "?text=" +
          encodeURIComponent(d.messagesText),
        "_blank",
        "noopener",
      );
    }
    case "voice":
      return readDictation();
    case "ask":
    case "research":
      return setText(
        "prompt",
        [
          a === "research" ? v.a7Output : d.request,
          ...[
            d.context,
            db.config[d.from]?.hint,
            db.config.assistant?.hint,
            v.fDestination,
            v.fComposition,
            v.fDates,
            v.fBudget,
            v.fStyle,
            d.route,
          ],
          total(c) ? money(total(c)) : "",
          "ציינו מה חסר, אין להמציא מחיר או זמינות.",
        ]
          .filter(Boolean)
          .join("\n"),
      );
    case "again":
      location.reload();
      return;
    case "live":
      return liveAction(k, i);
    case "toRoute":
      if (d.response) {
        d.route = d.response;
        go("app7");
      }
      return;
    case "how":
    case "guide": {
      let id = k || current;
      guide(id);
      let url = db.config[id]?.video;
      if (validMiniUrl(url)) $("notice").innerHTML = ext(url, "צפייה בסרטון");
      return;
    }
    case "configure":
      return configDialog();
    case "savecfg":
      if (remote?.role === "agent") return showToast("הגדרה זו למנהלי המשרד");
      db.config[current] = {
        note: $("note").value,
        hint: $("hint").value,
        template: $("tpl")?.value,
        currency: $("defaultCur")?.value,
        fee: $("fee")?.value,
        video: $("video").value,
      };
      return refresh();
    case "order":
      return modal(
        "סידור תפריט",
        (prefs.order || modules)
          .map((t) => line(nameOf(t), b("↑", "up:" + t)))
          .join(""),
      );
    case "up": {
      const list = prefs.order || [...modules];
      let n = list.indexOf(k);
      if (n > 0) [list[n], list[n - 1]] = [list[n - 1], list[n]];
      prefs.order = list;
      bar();
      write("bth-prefs", prefs);
      return action("order");
    }
    case "install":
      if (installPrompt) return installPrompt.prompt();
      return modal(
        "התקנה",
        ext(location.href, "פתיחת הפורטל בחלון עצמאי") +
          "<p>בתפריט הדפדפן בחרו התקנה או הוספה למסך הבית.</p>",
      );
    case "reload":
      return location.reload();
    default:
      return cloudAction(a, k);
  }
}
