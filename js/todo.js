// Team to-dos (remove this script, its <script> tag and the .team-note boxes before publishing).
// - Under every written paragraph / list item: "To do: check text, rewrite if necessary".
// - Numbers typed into the text get a red dotted underline and a "check numbers (n)" tag.
//   Text written by the charts (computed from the data) is not marked.
// - The to-do list at the end of the page links to every to-do; a switch hides them all.
(function () {
  const SKIP = ".team-note, .effect-panel, .city-table, #table-container, #table-tabs, #todo-list, .map-stage, " +
               ".curious-head, .chart-card, .map-caption, .effect-summary, .ext-table, .site-header, .site-footer";
  const NUM = /\d[\d,.]*(?:\s?(?:%|percentage points?|pp))?/g;
  let n = 0;

  function markNumbers(el) {
    let count = 0;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
      acceptNode: t => (t.parentElement.closest("code, kbd, sub, sup, .todo-tags") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(t => {
      const text = t.nodeValue;
      if (!NUM.test(text)) return;
      NUM.lastIndex = 0;
      const frag = document.createDocumentFragment();
      let last = 0, m;
      while ((m = NUM.exec(text))) {
        frag.append(text.slice(last, m.index));
        const span = document.createElement("span");
        span.className = "todo-number"; span.textContent = m[0];
        frag.append(span);
        last = m.index + m[0].length; count++;
      }
      frag.append(text.slice(last));
      t.replaceWith(frag);
    });
    return count;
  }

  [...document.querySelectorAll("main p, main li")].forEach(el => {
    if (el.closest(SKIP) || !el.textContent.trim() || el.closest(".todo-tags")) return;
    const nums = markNumbers(el);
    const tags = document.createElement("span");
    tags.className = "todo-tags";
    tags.id = "todo-" + (++n);
    tags.dataset.label = el.textContent.trim().replace(/\s+/g, " ").slice(0, 80);
    tags.dataset.nums = nums;
    tags.innerHTML = '<span class="todo-tag">To do: check text, rewrite if necessary</span>' +
      (nums ? `<span class="todo-tag todo-num">To do: check numbers (${nums})</span>` : "");
    el.appendChild(tags);
  });
  document.querySelectorAll(".team-note").forEach((note, i) => { note.id = note.id || "todo-note-" + (i + 1); });

  // ---- the list at the end, in page order
  const list = document.getElementById("todo-items");
  if (list) {
    [...document.querySelectorAll(".team-note, .todo-tags")].forEach(t => {
      const li = document.createElement("li");
      const a = document.createElement("a");
      a.href = "#" + t.id;
      if (t.classList.contains("team-note")) {
        a.innerHTML = `<strong>${t.querySelector(".team-note-title").textContent}</strong>`;
      } else {
        a.textContent = `Check text${+t.dataset.nums ? ` and ${t.dataset.nums} number${t.dataset.nums > 1 ? "s" : ""}` : ""}: “${t.dataset.label}${t.dataset.label.length >= 80 ? "…" : ""}”`;
      }
      a.addEventListener("click", e => {
        e.preventDefault();
        if (window.openCurious) window.openCurious(t);
        setTimeout(() => t.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
      });
      li.appendChild(a);
      list.appendChild(li);
    });
  }

  // ---- switch to preview the page without to-dos
  const sw = document.createElement("button");
  sw.type = "button"; sw.className = "todo-switch";
  const label = () => { sw.textContent = document.body.classList.contains("hide-todos") ? "Show to-dos" : "Hide to-dos"; };
  sw.addEventListener("click", () => { document.body.classList.toggle("hide-todos"); label(); });
  label();
  document.body.appendChild(sw);
})();
