"use strict";
// A real drop-down in front of a free text field. The text field stays the one source
// of truth, so old values, saving and printing keep working exactly as before.
const OTHER = "\u0000other";
function choiceFor(el, options, many = false) {
  if (!el || el.tagName !== "INPUT" || !options?.length) return;
  let pick = el.previousElementSibling;
  if (!pick?.classList.contains("choice")) {
    pick = document.createElement("select");
    pick.className = "choice";
    pick.setAttribute("aria-label", el.getAttribute("aria-label") || el.closest("label")?.firstChild?.textContent?.trim() || el.placeholder || "בחירה");
    el.before(pick);
    pick.addEventListener("input", (ev) => ev.stopPropagation());
    pick.addEventListener("change", (ev) => {
      ev.stopPropagation();
      if (pick.value === OTHER) {
        el.hidden = false;
        el.focus();
        return;
      }
      if (many) {
        const list = el.value.split(",").map((s) => s.trim()).filter(Boolean);
        if (pick.value && (many === "repeat" || !list.includes(pick.value))) list.push(pick.value);
        el.value = list.join(", ");
        pick.value = "";
      } else el.value = pick.value;
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      paintChoice(el);
    });
  }
  const list = [...new Set(options.map(String).filter(Boolean))];
  pick.replaceChildren(
    new Option(many ? "＋ הוספה מהרשימה" : "לבחירה", ""),
    ...list.map((s) => new Option(s, s)),
    ...(many ? [] : [new Option("אחר · כתיבה חופשית", OTHER)]),
  );
  pick.dataset.many = many ? "1" : "";
  el.removeAttribute("list");
  pick.disabled = el.disabled;
  paintChoice(el);
}
function paintChoice(el) {
  const pick = el.previousElementSibling;
  if (!pick?.classList.contains("choice")) return;
  if (pick.dataset.many) {
    pick.value = "";
    el.hidden = false;
    return;
  }
  const known = [...pick.options].some((o) => o.value === el.value && o.value !== OTHER);
  if (document.activeElement === el) return;
  pick.value = known ? el.value : OTHER;
  el.hidden = known;
}
function paintChoices() {
  for (const pick of document.querySelectorAll("select.choice")) {
    const el = pick.nextElementSibling;
    if (el?.tagName === "INPUT") paintChoice(el);
  }
}
