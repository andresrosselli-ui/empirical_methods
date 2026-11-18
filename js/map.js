// Map of Russia drawn as SVG with d3 (no free zoom; preset views only).
// Modes: "outcomes" (protests, VK), "characteristics" (city covariates), "instrument" (SPbSU student routes).
// City data: data/cities.geojson, written by R/export_for_website.R.
// Geography: data/geo/*.geojson, written by tools/build_geo.js.
(function () {
  const W = 1000, H = 560;
  const C = {
    sea: "#cfe3f5", green: "#dcebd0", tan: "#efe5c6", russia: "#ffffff",
    border: "#b9c2b0", russiaBorder: "#8f99a8", river: "#6fa6d6",
    grey: "#c9ced8", arc: "#d9622b",
  };
  const BLUE = ["#dbe7f6", "#a9c6ea", "#6f9fd8", "#3a73bf", "#1d4c94"];
  const fmt = {
    pct: v => Math.round(v * 100) + "%",
    int: v => d3.format(",")(Math.round(v)),
    k: v => d3.format(",")(Math.round(v)) + "k",
    rub: v => d3.format(",")(Math.round(v / 1000)) + "k ₽",
    dec: v => d3.format(".2f")(v),
  };

  // type: "binary", "count" (bubble area) or "quantile" (5 colour classes)
  const VARIABLES = {
    outcomes: {
      dumprot:  { label: "Protest in December 2011", short: "Protest yes/no", type: "binary", names: ["Protest", "No protest"] },
      n_ave:    { label: "Number of protesters, December 2011", short: "Protesters", type: "count" },
      vk_share: { label: "VK users per capita, June 2011", short: "VK users", type: "quantile", f: fmt.pct },
    },
    characteristics: {
      pop:               { label: "Population, 2010", short: "Population", type: "quantile", f: fmt.k },
      wage_city:         { label: "Average monthly wage, 2011", short: "Wage", type: "quantile", f: fmt.rub },
      educ:              { label: "Adults with higher education, 2010", short: "Higher education", type: "quantile", f: fmt.pct },
      young_share:       { label: "Share of adults aged 20–29, 2010", short: "Aged 20–29", type: "quantile", f: fmt.pct },
      ef2010:            { label: "Ethnic fractionalization, 2010", short: "Ethnic mix", type: "quantile", f: fmt.dec },
      ip_2011:           { label: "Internet penetration (region), 2011", short: "Internet", type: "quantile", f: fmt.pct },
      University_exists: { label: "City has a university", short: "University", type: "binary", names: ["University", "No university"] },
    },
  };
  const COHORTS = {
    SPbSU2: { label: "Durov's cohort", row: "same 5-year cohort" },
    SPbSU1: { label: "One cohort younger", row: "one cohort younger" },
    SPbSU3: { label: "One cohort older", row: "one cohort older" },
  };
  const VIEWS = {
    all:     { label: "All Russia", box: null },
    europe:  { label: "European Russia", box: [[27, 42], [60, 69]] },
    siberia: { label: "Urals & Siberia", box: [[58, 49], [112, 70]] },
    east:    { label: "Far East", box: [[110, 42], [163, 64]] },
  };
  const MOUNTAINS = [ // [lon, lat, size]
    [58.8, 51.9, 0.8], [59.4, 53.2, 1], [58.9, 54.6, 0.9], [59.5, 56.0, 1.1], [59.1, 57.4, 0.9], [59.5, 58.8, 1],
    [59.2, 60.2, 1.2], [59.6, 61.6, 1], [60.1, 63.0, 1.2], [60.8, 64.4, 1], [62.3, 65.9, 1.1], [64.6, 67.4, 0.9],
    [39.8, 43.6, 0.9], [41.2, 43.3, 1.1], [42.5, 43.2, 1.4], [43.9, 42.9, 1.2], [45.3, 42.6, 1], [46.7, 42.0, 0.9],
  ];
  const LANDMARKS = [
    { name: "Moscow", lonlat: [37.62, 55.75], draw: kremlin },
    { name: "St Petersburg", lonlat: [30.31, 59.94], draw: winterPalace },
  ];
  const SPB = [30.31, 59.94];

  const root = d3.select("#russia-map");
  const svg = root.append("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("role", "img").attr("aria-label", "Map of Russia");
  svg.append("rect").attr("width", W).attr("height", H).attr("fill", C.sea);
  const zoomLayer = svg.append("g");
  const tooltip = root.append("div").attr("class", "map-tooltip").style("opacity", 0);
  const legendEl = document.getElementById("map-legend");
  const modeControls = document.getElementById("map-mode-controls");
  const captionEl = document.getElementById("map-caption");

  let k = 1;                      // current zoom factor (used to keep symbols a constant size)
  let mode = "outcomes", varKey = "dumprot", cohort = "SPbSU2";

  Promise.all([
    loadData("data/geo/russia.geojson"), loadData("data/geo/neighbours.geojson"),
    loadData("data/geo/lakes.geojson"), loadData("data/geo/rivers.geojson"),
    loadData("data/cities.geojson"), loadData("data/tables/table1.json"),
  ]).then(([russia, neighbours, lakes, rivers, cities, table1]) => {
    // Conic projection centred on Russia (central meridian 100°E, as on Russian national maps).
    const projection = d3.geoConicEqualArea().rotate([-100, 0]).parallels([52, 68])
      .fitExtent([[10, 10], [W - 10, H - 10]], russia);
    const path = d3.geoPath(projection);

    zoomLayer.append("g").selectAll("path").data(neighbours.features).join("path")
      .attr("d", path).attr("fill", d => C[d.properties.group]).attr("class", "neighbour").attr("stroke", C.border);
    zoomLayer.append("path").datum(russia).attr("class", "country").attr("d", path)
      .attr("fill", C.russia).attr("stroke", C.russiaBorder);
    zoomLayer.append("g").selectAll("path").data(lakes.features).join("path")
      .attr("class", "lake").attr("d", path).attr("fill", C.sea);
    zoomLayer.append("g").selectAll("path").data(rivers.features).join("path")
      .attr("class", "river").attr("d", path).attr("stroke", C.river);

    const hills = zoomLayer.append("g").selectAll("g").data(MOUNTAINS).join("g").attr("class", "peak");
    hills.append("path").attr("d", "M-6,3 L-0.5,-9 L0.5,-9 L6,3 Z").attr("fill", "#a3a9b1");
    hills.append("path").attr("d", "M-2.6,-3.6 L-0.5,-9 L0.5,-9 L2.6,-3.6 L1.2,-4.6 L0,-3.4 L-1.2,-4.6 Z").attr("fill", "#fff");

    const gArcs = zoomLayer.append("g");
    const gCities = zoomLayer.append("g");
    const gLand = zoomLayer.append("g");
    const landmarks = gLand.selectAll("g").data(LANDMARKS).join("g");
    landmarks.each(function (l) {
      const g = d3.select(this).append("g").attr("class", "landmark-inner");
      l.draw(g);
      g.append("text").attr("class", "landmark-label").attr("y", 12).text(l.name);
    });

    const xy = d => projection(d.geometry.coordinates);

    // ---------- symbols keep their screen size when zooming ----------
    function placeSymbols(t) {
      const sel = s => (t ? s.transition(t) : s);
      sel(hills).attr("transform", d => `translate(${projection(d)}) scale(${1.45 * d[2] / Math.sqrt(k)})`);
      sel(landmarks).attr("transform", d => `translate(${projection(d.lonlat)}) scale(${1 / Math.sqrt(k)})`);
      sel(gCities.selectAll("circle")).attr("r", d => d.r / k);
    }

    // ---------- mode: outcomes / characteristics ----------
    function drawVariable() {
      gArcs.selectAll("path").remove();
      const spec = VARIABLES[mode][varKey];
      const feats = cities.features.slice();
      let fill, radius, legend;
      const val = d => d.properties[varKey];

      if (spec.type === "binary") {
        fill = d => (val(d) ? BLUE[4] : C.grey);
        radius = d => (val(d) ? 4 : 2.5);
        feats.sort((a, b) => val(a) - val(b));
        const n = feats.filter(val).length;
        legend = `${dot(BLUE[4])} ${spec.names[0]} (${n} cities) ${dot(C.grey)} ${spec.names[1]} (${feats.length - n})`;
      } else if (spec.type === "count") {
        const max = d3.max(feats, val);
        const r = d3.scaleSqrt().domain([0, max]).range([0, 22]);
        fill = d => (val(d) > 0 ? BLUE[3] : C.grey);
        radius = d => (val(d) > 0 ? Math.max(2.5, r(val(d))) : 1.5);
        feats.sort((a, b) => val(b) - val(a));
        legend = `Circle area ∝ number of protesters (largest: ${fmt.int(max)}). Grey: no protest.`;
      } else {
        const q = d3.scaleQuantile().domain(feats.map(val)).range(BLUE);
        fill = d => q(val(d));
        radius = () => 3;
        const cuts = [d3.min(feats, val), ...q.quantiles(), d3.max(feats, val)];
        legend = BLUE.map((c, i) => `${dot(c)}${spec.f(cuts[i])}–${spec.f(cuts[i + 1])}`).join(" ")
          + ` <span class="legend-note">(each colour = one fifth of cities)</span>`;
      }
      feats.forEach(d => { d.r = radius(d); });
      drawCities(feats, fill);
      legendEl.innerHTML = `<strong>${spec.label}</strong> ` + legend;
      captionEl.innerHTML = mode === "characteristics"
        ? "Cities differ a lot. If these differences also drive both VK use and protests, a simple OLS comparison is biased. That is why the paper needs an instrument."
        : "";
    }

    // ---------- mode: instrument (student routes to St Petersburg) ----------
    function drawInstrument() {
      const key = cohort;
      const feats = cities.features.slice().sort((a, b) => a.properties[key] - b.properties[key]);
      const w = d3.scaleSqrt().domain([1, d3.max(cities.features, d => d.properties.SPbSU2)]).range([0.7, 7]);
      const senders = feats.filter(d => d.properties[key] > 0);
      const [sx, sy] = projection(SPB);

      gArcs.selectAll("path").data(senders, d => d.properties.city).join(
        enter => enter.append("path").attr("class", "arc"),
        update => update,
        exit => exit.transition().duration(300).attr("stroke-opacity", 0).remove()
      )
        .attr("d", d => {
          // Curved "flight path": bend sideways, towards the north-east side, by 15% of the distance.
          const [x, y] = xy(d);
          const dx = sx - x, dy = sy - y, len = Math.hypot(dx, dy) || 1;
          let px = -dy / len, py = dx / len;
          if (px - py < 0) { px = -px; py = -py; }
          const bend = 0.15 * len;
          return `M${x},${y} Q${(x + sx) / 2 + px * bend},${(y + sy) / 2 + py * bend} ${sx},${sy}`;
        })
        .attr("stroke", C.arc)
        .attr("stroke-width", d => w(d.properties[key]))
        .attr("stroke-opacity", 0.45)
        .each(function () {
          const len = this.getTotalLength();
          d3.select(this).attr("stroke-dasharray", `${len} ${len}`).attr("stroke-dashoffset", len)
            .transition().duration(1100).delay(() => Math.random() * 500).ease(d3.easeCubicOut)
            .attr("stroke-dashoffset", 0);
        });

      feats.forEach(d => { d.r = d.properties[key] > 0 ? 2 + w(d.properties[key]) / 2 : 1.5; });
      drawCities(feats, d => (d.properties[key] > 0 ? C.arc : C.grey));

      const total = d3.sum(senders, d => d.properties[key]);
      const fs = firstStage(table1, COHORTS[key].row);
      legendEl.innerHTML = `${dot(C.arc)} ${senders.length} cities sent ${total} students to St Petersburg State University (line width ∝ students)`;
      captionEl.innerHTML = `<strong>${COHORTS[key].label}.</strong> Effect on log VK users (Table I, col. 8): <strong>${fs}</strong>. ` +
        (key === "SPbSU2"
          ? "VK's founder studied here; his fellow students from these towns were among VK's first users, so their home towns got a head start."
          : "A placebo: students from the neighbouring cohort did not know VK's founder, so they should not (and do not) predict VK use.");
    }

    function drawCities(feats, fill) {
      gCities.selectAll("circle").data(feats, d => d.properties.city + d.geometry.coordinates).join("circle")
        .attr("class", "city")
        .attr("transform", d => `translate(${xy(d)})`)
        .on("mousemove", showTip).on("mouseleave", () => tooltip.style("opacity", 0))
        .order()
        .transition().duration(400)
        .attr("fill", fill).attr("r", d => d.r / k);
    }

    function showTip(event, d) {
      const p = d.properties;
      const [x, y] = d3.pointer(event, root.node());
      const lines = mode === "instrument"
        ? [`Students at SPbSU — Durov's cohort: ${p.SPbSU2}, younger: ${p.SPbSU1}, older: ${p.SPbSU3}`,
           `VK users per capita: ${fmt.pct(p.vk_share)}`]
        : mode === "characteristics"
          ? [`Population: ${fmt.int(p.pop * 1000)}`, `Average wage: ${fmt.int(p.wage_city)} ₽`,
             `Higher education: ${fmt.pct(p.educ)}`, `Aged 20–29: ${fmt.pct(p.young_share)}`,
             `University: ${p.University_exists ? "yes" : "no"}`]
          : [`Population: ${fmt.int(p.pop * 1000)}`, `VK users per capita: ${fmt.pct(p.vk_share)}`,
             `Protest Dec 2011: ${p.dumprot ? "yes, ~" + fmt.int(p.n_ave) + " people" : "no"}`];
      tooltip.html(`<strong>${p.city}</strong><br>${lines.join("<br>")}`)
        .style("left", Math.min(x + 14, root.node().clientWidth - 230) + "px").style("top", y - 10 + "px").style("opacity", 1);
    }

    // ---------- preset zoom views ----------
    function zoomTo(view) {
      const box = VIEWS[view].box;
      let tx = 0, ty = 0;
      k = 1;
      if (box) {
        const inBox = ([lon, lat]) => lon >= box[0][0] && lon <= box[1][0] && lat >= box[0][1] && lat <= box[1][1];
        const pts = cities.features.map(f => f.geometry.coordinates).filter(inBox)
          .concat(LANDMARKS.map(l => l.lonlat).filter(inBox)).map(projection);
        const [x0, x1] = d3.extent(pts, p => p[0]), [y0, y1] = d3.extent(pts, p => p[1]);
        k = Math.min(5, Math.min(W / (x1 - x0), H / (y1 - y0)) * 0.85);
        tx = W / 2 - k * (x0 + x1) / 2;
        ty = H / 2 - k * (y0 + y1) / 2;
      }
      const t = d3.transition().duration(900).ease(d3.easeCubicInOut);
      zoomLayer.transition(t).attr("transform", `translate(${tx},${ty}) scale(${k})`);
      placeSymbols(t);
      document.querySelectorAll("#map-views button").forEach(b => b.classList.toggle("active", b.dataset.view === view));
    }

    // ---------- controls ----------
    function buildModeControls() {
      modeControls.replaceChildren();
      if (mode === "instrument") {
        Object.entries(COHORTS).forEach(([key, c]) => modeControls.appendChild(
          button(c.label, key === cohort, () => { cohort = key; buildModeControls(); drawInstrument(); })));
      } else {
        Object.entries(VARIABLES[mode]).forEach(([key, v]) => modeControls.appendChild(
          button(v.short || v.label, key === varKey, () => { varKey = key; buildModeControls(); drawVariable(); })));
      }
    }
    function setMode(m) {
      mode = m;
      if (m !== "instrument") varKey = Object.keys(VARIABLES[m])[0];
      document.querySelectorAll("#map-modes button").forEach(b => b.classList.toggle("active", b.dataset.mode === m));
      buildModeControls();
      m === "instrument" ? drawInstrument() : drawVariable();
    }
    document.querySelectorAll("#map-modes button").forEach(b => b.addEventListener("click", () => setMode(b.dataset.mode)));
    const viewsEl = document.getElementById("map-views");
    Object.entries(VIEWS).forEach(([key, v]) => {
      const b = button(v.label, key === "all", () => zoomTo(key));
      b.dataset.view = key;
      viewsEl.appendChild(b);
    });

    placeSymbols();
    setMode("outcomes");
  }).catch(err => {
    legendEl.innerHTML = '<span class="note">Could not load map data. Re-run Rscript R/export_for_website.R to rebuild data/site_data.js.</span>';
    console.error(err);
  });

  // ---------- helpers ----------
  function dot(c) { return `<span class="dot" style="background:${c}"></span>`; }
  function button(label, active, onClick) {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = label; b.className = "pill" + (active ? " active" : "");
    b.addEventListener("click", onClick);
    return b;
  }
  // Coefficient and SE from Table I, column (8), for the row whose label contains `text`.
  function firstStage(table, text) {
    const i = table.body.findIndex(r => r[0].includes(text));
    return i < 0 ? "n/a" : `${table.body[i][8]} ${table.body[i + 1][8]}`;
  }

  // ---------- landmark drawings (local coordinates, base at y = 0) ----------
  function kremlin(g) {
    let d = "M-17,0 V-7";
    for (let x = -17; x < 17; x += 2.5) d += " h1.25 v-1.5 h1.25 v1.5";
    d += " V0 Z";
    g.append("path").attr("d", d).attr("class", "lm kremlin-wall");
    [-15, 15].forEach(x => g.append("path").attr("class", "lm kremlin-wall")
      .attr("d", `M${x - 2},-7 V-13 H${x + 2} V-7 M${x - 2.5},-13 L${x},-18 L${x + 2.5},-13 Z`));
    g.append("path").attr("class", "lm kremlin-wall")
      .attr("d", "M-3.5,-7 V-19 H3.5 V-7 M-2.5,-19 V-23 H2.5 V-19 M-2.5,-23 L0,-31 L2.5,-23 Z");
    g.append("circle").attr("cy", -32.5).attr("r", 1.6).attr("fill", "#c8102e");
  }
  function winterPalace(g) {
    g.append("rect").attr("class", "lm palace").attr("x", -20).attr("y", -11).attr("width", 40).attr("height", 11);
    g.append("path").attr("class", "lm palace").attr("d", "M-5,-11 L0,-15 L5,-11");
    let cols = "";
    for (let x = -18; x <= 18; x += 3) cols += `M${x},-9 V-1 `;
    g.append("path").attr("class", "lm palace-cols").attr("d", cols);
    let statues = "";
    for (let x = -18; x <= 18; x += 4) statues += `M${x},-11 V-13 `;
    g.append("path").attr("class", "lm palace-cols").attr("d", statues);
  }
  document.getElementById("map-fullscreen").addEventListener("click", () => {
    const stage = document.getElementById("map-stage");
    if (document.fullscreenElement) document.exitFullscreen();
    else (stage.requestFullscreen || stage.webkitRequestFullscreen).call(stage);
  });
})();
