// "Bigger cities, more VK users, more protests": two charts on city size, and a table of all 625 cities
// (sortable, searchable, 10 rows per page; columns can be added, resized and reordered).
// Data: data/cities.geojson and data/city_wiki.json (English names).
(function () {
  const RED = "#b8322a", ORANGE = "#d9622b", GREY = "#c3c6cc", INK = "#1d2330", MUTED = "#5b6475";
  const fmtInt = v => d3.format(",")(Math.round(v));
  const fmtK = v => (v >= 1e6 ? +(v / 1e6).toFixed(1) + "M" : v >= 1000 ? d3.format(",")(Math.round(v / 1000)) + "k" : fmtInt(v));

  Promise.all([loadData("data/cities.geojson"), loadData("data/city_wiki.json")]).then(([cities, wiki]) => {
    const C = cities.features.map(f => {
      const p = f.properties;
      return { ...p, name: (wiki[p.city] && wiki[p.city].name) || p.city, people: p.pop * 1000, vk: Math.exp(p.logvk) };
    });
    const tip = d3.select("body").append("div").attr("class", "chart-tooltip").style("opacity", 0);
    sizeVsProtest(document.getElementById("size-protest-chart"), C, tip);
    sizeVsVK(document.getElementById("size-vk-chart"), C, tip);
    cityTable(document.getElementById("city-table"), C);
  }).catch(err => console.error("Cities section:", err));

  function showTip(tip, ev, html) {
    tip.html(html).style("opacity", 1)
      .style("left", Math.min(ev.pageX + 14, window.scrollX + document.documentElement.clientWidth - 240) + "px")
      .style("top", ev.pageY - 12 + "px");
  }
  const hideTip = tip => tip.style("opacity", 0);

  // ------------------------------------------------------------------ chart 1: protests by city size
  // Cities in 10 equal-sized groups by population; column = share of the group with a protest.
  function sizeVsProtest(el, C, tip) {
    if (!el) return;
    const W = 520, H = 330, m = { t: 20, r: 12, b: 62, l: 44 };
    const sorted = C.slice().sort((a, b) => a.people - b.people);
    const groups = d3.range(10).map(i => {
      const g = sorted.slice(Math.round(i * sorted.length / 10), Math.round((i + 1) * sorted.length / 10));
      const prot = g.filter(c => c.dumprot === 1);
      return { i, n: g.length, lo: g[0].people, hi: g[g.length - 1].people, share: prot.length / g.length,
               nProt: prot.length, size: prot.length ? d3.mean(prot, c => c.n_ave) : 0 };
    });
    const svg = d3.select(el).append("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("role", "img")
      .attr("aria-label", "Share of cities with a protest in December 2011, by city size (10 groups)");
    const x = d3.scaleBand().domain(groups.map(g => g.i)).range([m.l, W - m.r]).padding(0.3);
    const y = d3.scaleLinear().domain([0, 1]).range([H - m.b, m.t]);
    svg.append("g").attr("class", "grid").selectAll("line").data(y.ticks(4)).join("line")
      .attr("x1", m.l).attr("x2", W - m.r).attr("y1", y).attr("y2", y);
    svg.append("g").attr("class", "axis-y").selectAll("text").data(y.ticks(4)).join("text")
      .attr("x", m.l - 8).attr("y", y).attr("dy", "0.35em").text(d => d3.format(".0%")(d));
    const bw = Math.min(24, x.bandwidth());
    const bar = svg.append("g").selectAll("g").data(groups).join("g");
    bar.append("path").attr("fill", RED)
      .attr("d", g => roundedTop(x(g.i) + (x.bandwidth() - bw) / 2, y(g.share), bw, y(0) - y(g.share), 4));
    bar.append("text").attr("class", "bar-value").attr("x", g => x(g.i) + x.bandwidth() / 2).attr("y", g => y(g.share) - 6)
      .text(g => d3.format(".0%")(g.share));
    // hit area: the whole band, taller than the mark
    bar.append("rect").attr("x", g => x(g.i)).attr("width", x.bandwidth()).attr("y", m.t).attr("height", y(0) - m.t)
      .attr("fill", "transparent")
      .on("mousemove", (ev, g) => showTip(tip, ev, `<strong>${fmtK(g.lo)}–${fmtK(g.hi)} people</strong><br>
        ${g.nProt} of ${g.n} cities had a protest (${d3.format(".0%")(g.share)})` +
        (g.nProt ? `<br>Average protest: ${fmtInt(g.size)} people` : "")))
      .on("mouseleave", () => hideTip(tip));
    svg.append("g").attr("class", "axis-x").selectAll("text").data(groups).join("text")
      .attr("x", g => x(g.i) + x.bandwidth() / 2).attr("y", H - m.b + 16).text(g => fmtK(g.hi));
    svg.append("line").attr("class", "baseline").attr("x1", m.l).attr("x2", W - m.r).attr("y1", y(0)).attr("y2", y(0));
    svg.append("text").attr("class", "axis-title").attr("x", (m.l + W - m.r) / 2).attr("y", H - 18)
      .text("City size: 10 groups of ~62 cities, labelled by their largest population");
  }

  function roundedTop(x, y, w, h, r) {
    if (h <= 0) return "";
    r = Math.min(r, h, w / 2);
    return `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`;
  }

  // ------------------------------------------------------------------ chart 2: VK users by city size
  function sizeVsVK(el, C, tip) {
    if (!el) return;
    const W = 520, H = 330, m = { t: 20, r: 16, b: 62, l: 56 };
    const svg = d3.select(el).append("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("role", "img")
      .attr("aria-label", "VK users against population, one dot per city, log scales");
    // fit the axes to the data (a "nice" log domain would add whole empty decades)
    const pad = ([a, b]) => [a / 1.15, b * 1.15];
    const x = d3.scaleLog().domain(pad(d3.extent(C, c => c.people))).range([m.l, W - m.r]);
    const y = d3.scaleLog().domain(pad(d3.extent(C, c => c.vk))).range([H - m.b, m.t]);
    const xt = x.ticks().filter(v => [1, 2, 5].includes(+String(v)[0]) && String(v).replace(/0/g, "").length === 1);
    const yt = y.ticks().filter(v => [1, 3].includes(+String(v)[0]) && String(v).replace(/0/g, "").length === 1);
    svg.append("g").attr("class", "grid").selectAll("line").data(yt).join("line")
      .attr("x1", m.l).attr("x2", W - m.r).attr("y1", y).attr("y2", y);
    svg.append("g").attr("class", "grid").selectAll("line").data(xt).join("line")
      .attr("y1", m.t).attr("y2", H - m.b).attr("x1", x).attr("x2", x);
    svg.append("g").attr("class", "axis-y").selectAll("text").data(yt).join("text")
      .attr("x", m.l - 8).attr("y", y).attr("dy", "0.35em").text(fmtK);
    svg.append("g").attr("class", "axis-x").selectAll("text").data(xt).join("text")
      .attr("x", x).attr("y", H - m.b + 16).text(fmtK);
    // protest cities on top
    const pts = C.slice().sort((a, b) => a.dumprot - b.dumprot);
    svg.append("g").selectAll("circle").data(pts).join("circle").attr("class", "dot")
      .attr("cx", c => x(c.people)).attr("cy", c => y(c.vk)).attr("r", 4)
      .attr("fill", c => (c.dumprot ? RED : GREY))
      .on("mousemove", (ev, c) => showTip(tip, ev, `<strong>${c.name}</strong><br>Population: ${fmtInt(c.people)}<br>
        VK users: ${fmtInt(c.vk)} (${Math.round(c.vk / c.people * 100)} per 100 people)<br>
        Protest Dec 2011: ${c.dumprot ? "yes, ~" + fmtInt(c.n_ave) + " people" : "no"}`))
      .on("mouseleave", () => hideTip(tip));
    svg.append("text").attr("class", "axis-title").attr("x", (m.l + W - m.r) / 2).attr("y", H - 30).text("Population (log scale)");
    svg.append("text").attr("class", "axis-title").attr("transform", `translate(14,${(m.t + H - m.b) / 2}) rotate(-90)`).text("VK users (log scale)");
    const lg = svg.append("g").attr("class", "chart-legend").attr("transform", `translate(${m.l + 8},${m.t + 6})`);
    [[RED, "Protest in Dec 2011"], [GREY, "No protest"]].forEach(([c, t], i) => {
      const g = lg.append("g").attr("transform", `translate(0,${i * 18})`);
      g.append("circle").attr("r", 4).attr("cx", 4).attr("fill", c);
      g.append("text").attr("x", 14).attr("dy", "0.35em").text(t);
    });
  }

  // ------------------------------------------------------------------ table of all cities
  function cityTable(root, C) {
    if (!root) return;
    const pct = v => Math.round(v * 100) + "%";
    // Rank and City are fixed; every other column can be shown/hidden, resized and reordered.
    const COLS = [
      { key: "people", label: "Population", val: c => c.people, fmt: fmtInt, on: true, w: 120 },
      { key: "vk", label: "VK users", val: c => c.vk, fmt: fmtInt, on: true, w: 110 },
      { key: "vkpc", label: "VK users per 100 people", val: c => c.vk_share * 100, fmt: v => Math.round(v), on: true, w: 120 },
      { key: "prot", label: "Protesters, Dec 2011", val: c => (c.dumprot ? c.n_ave : 0), fmt: v => (v ? fmtInt(v) : "–"), on: true, w: 120 },
      { key: "durov", label: "Students, Durov's cohort", val: c => c.SPbSU2, fmt: v => (v ? v : "–"), on: true, w: 110 },
      { key: "status", label: "Protest · Durov student", val: c => c.dumprot * 2 + (c.SPbSU2 > 0 ? 1 : 0), status: true, on: true, w: 150 },
      { key: "wage", label: "Average wage (₽)", val: c => c.wage_city, fmt: fmtInt, w: 120 },
      { key: "educ", label: "Higher education", val: c => c.educ, fmt: pct, w: 110 },
      { key: "young", label: "Aged 20–29", val: c => c.young_share, fmt: pct, w: 100 },
      { key: "ef", label: "Ethnic fractionalization", val: c => c.ef2010, fmt: v => d3.format(".2f")(v), w: 120 },
      { key: "ip", label: "Internet (region)", val: c => c.ip_2011, fmt: pct, w: 100 },
      { key: "uni", label: "University", val: c => c.University_exists, fmt: v => (v ? "Yes" : "–"), w: 95 },
      { key: "younger", label: "Students, younger cohort", val: c => c.SPbSU1, fmt: v => (v ? v : "–"), w: 110 },
      { key: "older", label: "Students, older cohort", val: c => c.SPbSU3, fmt: v => (v ? v : "–"), w: 110 },
      { key: "ur11", label: "United Russia vote, 2011", val: c => c.statusquo1_11, fmt: pct, w: 120 },
      { key: "old", label: "Protest 1987–92", val: c => c.dumoldprot, fmt: v => (v ? "Yes" : "–"), w: 100 },
    ];
    const byKey = Object.fromEntries(COLS.map(c => [c.key, c]));
    const initial = () => ({ order: COLS.filter(c => c.on).map(c => c.key), sort: "vk", desc: true, page: 0, query: "", per: 10 });
    const st = initial();
    const widths = Object.fromEntries(COLS.map(c => [c.key, c.w]));

    root.innerHTML = `
      <div class="ct-bar">
        <label class="ct-search"><span class="sr-only">Search a city</span><input type="search" placeholder="Search a city…"></label>
        <label class="ct-sort">Sort by <select></select></label>
        <button type="button" class="pill ct-dir" title="Change sort direction"></button>
        <details class="ct-cols"><summary class="pill">Columns</summary><div class="ct-menu"></div></details>
        <button type="button" class="pill ct-reset" title="Restore the default sorting, search, page and columns">Reset table</button>
        <span class="ct-legend"><span class="sb"><i style="background:${RED}"></i><i style="background:${GREY}"></i></span> protest / none
          <span class="sb"><i style="background:${GREY}"></i><i style="background:${ORANGE}"></i></span> student from Durov's cohort / none</span>
      </div>
      <div class="ct-wrap"><table class="ct"><colgroup></colgroup><thead><tr></tr></thead><tbody></tbody></table></div>
      <div class="ct-pager">
        <button type="button" class="ct-prev" aria-label="Previous 10">‹</button>
        <input type="number" class="ct-page" min="1" aria-label="Page"> <span class="ct-pages"></span>
        <button type="button" class="ct-next" aria-label="Next 10">›</button>
      </div>`;
    const q = s => root.querySelector(s);
    const sortSel = q(".ct-sort select");
    [{ key: "name", label: "City name" }, ...COLS.filter(c => !c.status)].forEach(c => sortSel.add(new Option(c.label, c.key)));
    sortSel.addEventListener("change", () => { st.sort = sortSel.value; st.desc = st.sort !== "name"; st.page = 0; render(); });
    q(".ct-dir").addEventListener("click", () => { st.desc = !st.desc; st.page = 0; render(); });
    q(".ct-search input").addEventListener("input", e => { st.query = e.target.value; st.page = 0; render(); });
    q(".ct-prev").addEventListener("click", () => { st.page--; render(); });
    // Reset: default sort, empty search, page 1, default columns in their default order and widths
    q(".ct-reset").addEventListener("click", () => {
      Object.assign(st, initial());
      COLS.forEach(c => { widths[c.key] = c.w; });
      q(".ct-search input").value = "";
      q(".ct-cols").open = false;
      buildMenu(); render();
    });
    q(".ct-next").addEventListener("click", () => { st.page++; render(); });
    q(".ct-page").addEventListener("change", e => { st.page = (+e.target.value || 1) - 1; render(); });

    // Columns menu: show/hide and move left/right (keyboard-friendly alternative to dragging)
    function buildMenu() {
      const menu = q(".ct-menu");
      menu.innerHTML = "";
      const list = [...st.order, ...COLS.map(c => c.key).filter(k => !st.order.includes(k))];
      list.forEach(k => {
        const c = byKey[k], on = st.order.includes(k);
        const row = document.createElement("div");
        row.className = "ct-menu-row";
        row.innerHTML = `<label><input type="checkbox" ${on ? "checked" : ""}> ${c.label}</label>
          <button type="button" title="Move left" ${on ? "" : "disabled"}>←</button><button type="button" title="Move right" ${on ? "" : "disabled"}>→</button>`;
        row.querySelector("input").addEventListener("change", e => {
          st.order = e.target.checked ? [...st.order, k] : st.order.filter(x => x !== k);
          buildMenu(); render();
        });
        const [left, right] = row.querySelectorAll("button");
        left.addEventListener("click", () => move(k, -1));
        right.addEventListener("click", () => move(k, 1));
        menu.appendChild(row);
      });
    }
    function move(k, d) {
      const i = st.order.indexOf(k), j = i + d;
      if (i < 0 || j < 0 || j >= st.order.length) return;
      [st.order[i], st.order[j]] = [st.order[j], st.order[i]];
      buildMenu(); render();
    }

    let dragKey = null;
    function render() {
      const sortVal = st.sort === "name" ? (c => c.name) : byKey[st.sort].val;
      const ranked = C.slice().sort((a, b) => {
        const va = sortVal(a), vb = sortVal(b);
        const cmp = typeof va === "string" ? va.localeCompare(vb) : va - vb;
        return (st.desc ? -cmp : cmp) || a.name.localeCompare(b.name);
      }).map((c, i) => ({ c, rank: i + 1 }));
      const needle = norm(st.query);
      const rows = needle ? ranked.filter(r => norm(r.c.name).includes(needle) || norm(r.c.city).includes(needle)) : ranked;
      const pages = Math.max(1, Math.ceil(rows.length / st.per));
      st.page = Math.max(0, Math.min(pages - 1, st.page));
      sortSel.value = st.sort;
      q(".ct-dir").textContent = st.sort === "name" ? (st.desc ? "Z → A" : "A → Z") : (st.desc ? "Highest first" : "Lowest first");
      q(".ct-page").value = st.page + 1; q(".ct-page").max = pages;
      q(".ct-pages").textContent = `/ ${pages}`;
      q(".ct-prev").disabled = st.page === 0; q(".ct-next").disabled = st.page >= pages - 1;

      const cols = [{ key: "rank", label: "Rank", fixed: true, w: 64 }, { key: "name", label: "City", fixed: true, w: 170 }, ...st.order.map(k => byKey[k])];
      const colgroup = q("colgroup");
      colgroup.innerHTML = cols.map(c => `<col style="width:${c.fixed ? c.w : widths[c.key]}px">`).join("");
      q("table.ct").style.width = d3.sum(cols, c => (c.fixed ? c.w : widths[c.key])) + "px";

      const tr = q("thead tr");
      tr.innerHTML = "";
      cols.forEach(c => {
        const th = document.createElement("th");
        th.dataset.key = c.key;
        const sortable = c.key !== "rank" && !c.status;
        const active = st.sort === c.key;
        th.className = (c.fixed ? "fixed " : "movable ") + (c.key === "name" ? "txt" : "num") + (active ? " sorted" : "");
        th.innerHTML = `<span class="th-label">${c.label}${active ? (st.desc ? " ↓" : " ↑") : ""}</span>` + (c.fixed ? "" : '<span class="th-resize" title="Drag to resize"></span>');
        if (sortable) th.querySelector(".th-label").addEventListener("click", () => {
          if (st.sort === c.key) st.desc = !st.desc; else { st.sort = c.key; st.desc = c.key !== "name"; }
          st.page = 0; render();
        });
        if (!c.fixed) {
          th.draggable = true;
          th.addEventListener("dragstart", e => { dragKey = c.key; th.classList.add("dragging"); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", c.key); });
          th.addEventListener("dragend", () => { dragKey = null; th.classList.remove("dragging"); });
          th.addEventListener("dragover", e => { if (dragKey && dragKey !== c.key) { e.preventDefault(); th.classList.add("drop"); } });
          th.addEventListener("dragleave", () => th.classList.remove("drop"));
          th.addEventListener("drop", e => {
            e.preventDefault(); th.classList.remove("drop");
            if (!dragKey || dragKey === c.key) return;
            const order = st.order.filter(k => k !== dragKey);
            order.splice(order.indexOf(c.key) + (st.order.indexOf(dragKey) < st.order.indexOf(c.key) ? 1 : 0), 0, dragKey);
            st.order = order; buildMenu(); render();
          });
          const handle = th.querySelector(".th-resize");
          handle.addEventListener("pointerdown", e => {
            e.preventDefault(); e.stopPropagation(); th.draggable = false;
            const x0 = e.clientX, w0 = widths[c.key];
            const moveFn = ev => { widths[c.key] = Math.max(60, Math.min(420, w0 + ev.clientX - x0)); render(); };
            const up = () => { window.removeEventListener("pointermove", moveFn); window.removeEventListener("pointerup", up); };
            window.addEventListener("pointermove", moveFn); window.addEventListener("pointerup", up);
          });
        }
        tr.appendChild(th);
      });

      const tbody = q("tbody");
      tbody.innerHTML = rows.slice(st.page * st.per, (st.page + 1) * st.per).map(({ c, rank }) => "<tr>" + cols.map(col => {
        if (col.key === "rank") return `<td class="num rank">${rank}</td>`;
        if (col.key === "name") return `<td class="txt name">${esc(c.name)}</td>`;
        if (col.status) {
          const p = c.dumprot === 1, s = c.SPbSU2 > 0;
          return `<td><span class="sb big" title="${p ? "Protest" : "No protest"} · ${s ? "student from Durov's cohort" : "no student from Durov's cohort"}">` +
            `<i style="background:${p ? RED : GREY}"></i><i style="background:${s ? ORANGE : GREY}"></i></span></td>`;
        }
        return `<td class="num">${col.fmt(col.val(c))}</td>`;
      }).join("") + "</tr>").join("") || `<tr><td class="txt" colspan="${cols.length}">No city matches “${esc(st.query)}”.</td></tr>`;
    }

    buildMenu();
    render();
  }

  const norm = s => String(s).normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[\s\-'’‘`ʼʹ]/g, "");
  const esc = s => String(s).replace(/[&<>"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
})();
