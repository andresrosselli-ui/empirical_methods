// Renders regression tables from JSON files listed in data/tables/index.json.
// To add a table: drop a new JSON file in data/tables/ and list it in index.json.
(function () {
  const BASE = "data/tables/";
  const tabsEl = document.getElementById("table-tabs");
  const containerEl = document.getElementById("table-container");

  function el(tag, attrs = {}, text) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function renderTable(spec) {
    const table = el("table", { class: "reg" });
    table.appendChild(el("caption", {}, spec.title || ""));

    const thead = el("thead");
    if (spec.header_groups) {
      const tr = el("tr");
      spec.header_groups.forEach(g => tr.appendChild(el("th", { colspan: g.span }, g.label)));
      thead.appendChild(tr);
    }
    const trCols = el("tr");
    spec.columns.forEach(c => trCols.appendChild(el("th", {}, c)));
    thead.appendChild(trCols);
    table.appendChild(thead);

    const tbody = el("tbody");
    (spec.rows || []).forEach(row => {
      const tr = el("tr");
      tr.appendChild(el("td", {}, row.label));
      row.coef.forEach(v => tr.appendChild(el("td", {}, v)));
      tbody.appendChild(tr);
      if (row.se) {
        const trSe = el("tr", { class: "se" });
        trSe.appendChild(el("td", {}, ""));
        row.se.forEach(v => trSe.appendChild(el("td", {}, v)));
        tbody.appendChild(trSe);
      }
    });
    (spec.stats || []).forEach((s, i) => {
      const tr = el("tr", { class: i === 0 ? "stat stats-start" : "stat" });
      tr.appendChild(el("td", {}, s.label));
      s.values.forEach(v => tr.appendChild(el("td", {}, v)));
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);

    containerEl.replaceChildren(table);
    if (spec.notes) containerEl.appendChild(el("p", { class: "table-notes" }, "Notes: " + spec.notes));
  }

  async function init() {
    try {
      const index = await (await fetch(BASE + "index.json")).json();
      const specs = await Promise.all(
        index.tables.map(t => fetch(BASE + t.file).then(r => r.json()))
      );
      index.tables.forEach((t, i) => {
        const btn = el("button", { type: "button" }, t.tab);
        btn.addEventListener("click", () => {
          tabsEl.querySelectorAll("button").forEach(b => b.classList.remove("active"));
          btn.classList.add("active");
          renderTable(specs[i]);
        });
        tabsEl.appendChild(btn);
      });
      tabsEl.querySelector("button")?.click();
    } catch (err) {
      containerEl.innerHTML =
        '<p class="note">Could not load tables. If you opened index.html directly from disk, ' +
        'run a local server instead: <code>python3 -m http.server</code> and open ' +
        '<code>http://localhost:8000</code>.</p>';
      console.error(err);
    }
  }

  init();
})();
