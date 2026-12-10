// "Edit text": lets anyone edit the written text directly on the page and download the changes.
// 1. Click "Edit text": headings, paragraphs, list items, card titles and labels become editable.
//    Charts and the numbers they calculate are not editable.
// 2. Type; the page updates as you type.
// 3. Click "Save my changes": a small file (old text -> new text) downloads; send it to the team,
//    who apply it to index.html.
(function () {
  const TEXT = "main h1, main h2, main h3, main p, main li, main figcaption.chart-title, .summary-label, " +
               ".bottom-line-label, .curious-title, .curious-desc, .site-footer p";
  // Text written by the charts, the to-do notes and the to-do list are not editable.
  const SKIP = ".team-note, .effect-panel, .city-table, #table-container, #table-tabs, #todo-list, .map-stage, " +
               ".map-caption, .effect-summary, .ext-table, .chart-card svg, .study-q-hint";
  let editing = false;
  const items = [];                       // { el, oldHtml, where }

  // The text without the to-do tags and number markers added by js/todo.js
  function cleanHtml(el) {
    const c = el.cloneNode(true);
    c.querySelectorAll(".todo-tags").forEach(t => t.remove());
    c.querySelectorAll(".todo-number").forEach(s => s.replaceWith(document.createTextNode(s.textContent)));
    return c.innerHTML.replace(/\s+/g, " ").trim();
  }
  const plain = html => { const d = document.createElement("div"); d.innerHTML = html; return d.textContent.replace(/\s+/g, " ").trim(); };
  function where(el) {
    const card = el.closest(".curious-card");
    const sec = el.closest("section[id], .hero, .site-footer");
    const h = card ? card.querySelector(".curious-title") : sec && sec.querySelector("h1, h2");
    return (card ? "For the curious › " : "") + (h ? h.textContent.trim() : sec && sec.id ? sec.id : "Page");
  }

  function start() {
    editing = true;
    document.body.classList.add("editing");
    if (!items.length) {
      document.querySelectorAll(TEXT).forEach(el => {
        if (el.closest(SKIP) || !el.textContent.trim() || el.closest(".todo-tags")) return;
        if (el.parentElement.closest(TEXT)) return;         // only the outermost text element
        const html = cleanHtml(el);
        items.push({ el, oldHtml: html, fullHtml: el.innerHTML, where: where(el) });   // fullHtml keeps the to-do tags
      });
    }
    items.forEach(it => {
      if (cleanHtml(it.el) === it.oldHtml) it.el.innerHTML = it.oldHtml;              // hide to-do tags while editing
      it.el.contentEditable = "true"; it.el.spellcheck = true;
    });
    update();
  }
  function stop() {
    editing = false;
    document.body.classList.remove("editing");
    items.forEach(it => {
      it.el.contentEditable = "false";
      if (cleanHtml(it.el) === it.oldHtml) it.el.innerHTML = it.fullHtml;             // unchanged: bring the to-do tags back
    });
    update();
  }
  const changes = () => items.map(it => ({ ...it, newHtml: cleanHtml(it.el) })).filter(it => it.newHtml !== it.oldHtml);

  function save() {
    const list = changes();
    if (!list.length) { alert("You have not changed any text yet."); return; }
    const out = {
      what: "Text changes for the VK & protests website. Send this file to the team; they apply it to index.html.",
      saved: new Date().toISOString(),
      changes: list.map(c => ({ where: c.where, old: plain(c.oldHtml), new: plain(c.newHtml), oldHtml: c.oldHtml, newHtml: c.newHtml })),
    };
    const blob = new Blob([JSON.stringify(out, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `website-text-changes-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    dirty = false;
    update();
  }

  // ---- buttons (bottom right, next to the to-do switch)
  const bar = document.createElement("div");
  bar.className = "edit-bar";
  bar.innerHTML = `<button type="button" class="edit-toggle"></button><button type="button" class="edit-save"></button>
    <span class="edit-hint">Click any text to change it. Charts are not editable.</span>`;
  document.body.appendChild(bar);
  const toggle = bar.querySelector(".edit-toggle"), saveBtn = bar.querySelector(".edit-save");
  let dirty = false;                       // edited since the last save
  function update() {
    const n = changes().length;
    toggle.textContent = editing ? "Stop editing" : "Edit text";
    saveBtn.textContent = `Save my changes${n ? ` (${n})` : ""}`;
    saveBtn.hidden = !editing && !n;
    bar.querySelector(".edit-hint").hidden = !editing;
    items.forEach(it => it.el.classList.toggle("edited", cleanHtml(it.el) !== it.oldHtml));
  }
  toggle.addEventListener("click", () => (editing ? stop() : start()));
  saveBtn.addEventListener("click", save);

  // keep each paragraph a single paragraph, and paste as plain text
  document.addEventListener("keydown", e => {
    if (editing && e.key === "Enter" && e.target.isContentEditable) e.preventDefault();
  });
  document.addEventListener("paste", e => {
    if (!editing || !e.target.closest || !e.target.closest("[contenteditable=true]")) return;
    e.preventDefault();
    document.execCommand("insertText", false, (e.clipboardData || window.clipboardData).getData("text/plain"));
  });
  document.addEventListener("input", e => { if (editing && e.target.isContentEditable) { dirty = true; update(); } });
  // warn before closing the page with changes that were not saved
  window.addEventListener("beforeunload", e => {
    if (dirty && changes().length) { e.preventDefault(); e.returnValue = ""; }
  });
  update();
})();
