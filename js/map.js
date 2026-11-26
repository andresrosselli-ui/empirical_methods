// Map of Russia drawn as SVG with d3 (no free zoom; preset views only).
// Modes: "outcomes" (protests, VK), "characteristics" (city covariates), "instrument" (SPbSU student routes).
// Hover a city for a tooltip; click (or tap) to pin up to 3 info boxes with a Wikipedia photo.
// City data: data/cities.geojson, written by R/export_for_website.R.
// Geography: data/geo/*.geojson, written by tools/build_geo.js.
(function () {
  const W = 1000, H = 560;
  // Neutral base map so that only the data carries colour:
  // red = protests, blue scale = city characteristics, orange = student routes, gold = excluded outliers.
  const C = {
    sea: "#e4ecf2", green: "#ebe9e3", tan: "#ebe9e3", russia: "#fcfbf8",
    border: "#d3cfc6", russiaBorder: "#9c978c", river: "#a8c3da",
    grey: "#c3c6cc", arc: "#d9622b", protest: "#b8322a",
  };
  const BLUE = ["#e2ecf5", "#b3cde3", "#7aa6cf", "#3f78b5", "#1c4a86"];
  const OUTLIER_KEY = ' <span class="ring"></span> Moscow &amp; St Petersburg (outliers, not in sample)';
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
    europe:  { label: "Europe", box: [[27, 42], [60, 69]] },
    siberia: { label: "Urals & Siberia", box: [[58, 49], [112, 70]] },
    east:    { label: "Far East", box: [[110, 42], [163, 64]] },
  };
  const MOUNTAINS = [ // [lon, lat, size]
    [58.8, 51.9, 0.8], [59.4, 53.2, 1], [58.9, 54.6, 0.9], [59.5, 56.0, 1.1], [59.1, 57.4, 0.9], [59.5, 58.8, 1],
    [59.2, 60.2, 1.2], [59.6, 61.6, 1], [60.1, 63.0, 1.2], [60.8, 64.4, 1], [62.3, 65.9, 1.1], [64.6, 67.4, 0.9],
    [39.8, 43.6, 0.9], [41.2, 43.3, 1.1], [42.5, 43.2, 1.4], [43.9, 42.9, 1.2], [45.3, 42.6, 1], [46.7, 42.0, 0.9],
  ];
  const LANDMARKS = [
    { name: "Moscow", lonlat: [37.62, 55.75] },
    { name: "St Petersburg", lonlat: [30.31, 59.94] },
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
    loadData("data/cities.geojson"), loadData("data/tables/table1.json"), loadData("data/city_wiki.json"),
  ]).then(([russia, neighbours, lakes, rivers, cities, table1, wiki]) => {
    // English names and Wikipedia titles (data/city_wiki.json, built by tools/build_city_wiki.py)
    const nameOf = p => (wiki[p.city] && wiki[p.city].name) || p.city;
    const titleOf = p => wiki[p.city] && wiki[p.city].title;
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
      g.append("circle").attr("class", "outlier-ring").attr("r", 6);
      g.append("circle").attr("class", "outlier-core").attr("r", 2);
      g.append("text").attr("class", "landmark-label").attr("y", -10).text(l.name);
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
        fill = d => (val(d) ? (mode === "outcomes" ? C.protest : BLUE[4]) : C.grey);
        radius = d => (val(d) ? 4 : 2.5);
        feats.sort((a, b) => val(a) - val(b));
        const n = feats.filter(val).length;
        legend = `${dot(mode === "outcomes" ? C.protest : BLUE[4])} ${spec.names[0]} (${n} cities) ${dot(C.grey)} ${spec.names[1]} (${feats.length - n})`;
      } else if (spec.type === "count") {
        const max = d3.max(feats, val);
        const r = d3.scaleSqrt().domain([0, max]).range([0, 22]);
        fill = d => (val(d) > 0 ? C.protest : C.grey);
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
      legendEl.innerHTML = `<strong>${spec.label}</strong> ` + legend + OUTLIER_KEY;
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
      legendEl.innerHTML = `${dot(C.arc)} ${senders.length} cities sent ${total} students to St Petersburg State University (line width ∝ students)` + OUTLIER_KEY;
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
      markPinned();
      pins.forEach(fillBox);
      layoutPins();
    }

    function infoLines(p) {
      return mode === "instrument"
        ? [`Students at SPbSU — Durov's cohort: ${p.SPbSU2}, younger: ${p.SPbSU1}, older: ${p.SPbSU3}`,
           `VK users per capita: ${fmt.pct(p.vk_share)}`]
        : mode === "characteristics"
          ? [`Population: ${fmt.int(p.pop * 1000)}`, `Average wage: ${fmt.int(p.wage_city)} ₽`,
             `Higher education: ${fmt.pct(p.educ)}`, `Aged 20–29: ${fmt.pct(p.young_share)}`,
             `University: ${p.University_exists ? "yes" : "no"}`]
          : [`Population: ${fmt.int(p.pop * 1000)}`, `VK users per capita: ${fmt.pct(p.vk_share)}`,
             `Protest Dec 2011: ${p.dumprot ? "yes, ~" + fmt.int(p.n_ave) + " people" : "no"}`];
    }

    function showTip(event, d) {
      if (pins.some(pin => pin.d === d)) return;        // pinned box already shows this city
      const p = d.properties;
      const [x, y] = d3.pointer(event, root.node());
      tooltip.html(`<strong>${nameOf(p)}</strong><br>${infoLines(p).join("<br>")}`)
        .style("left", Math.min(x + 14, root.node().clientWidth - 230) + "px").style("top", y - 10 + "px").style("opacity", 1);
    }

    // ---------- pinned info boxes (click / tap a city; max 3) ----------
    const MAX_PINS = 3;
    const pins = [];                                     // [{ d, box }]
    const pinLayer = root.append("div").attr("class", "pin-layer");
    const pinLines = pinLayer.append("svg").attr("class", "pin-lines");
    // On narrow maps (phones) the boxes do not fit next to their cities: they are docked in a row
    // under the map instead, and numbered markers on the map show which box belongs to which city.
    const DOCK_BELOW = 560;
    const dock = document.createElement("div");
    dock.className = "pin-dock";
    root.node().insertAdjacentElement("afterend", dock);
    const photoCache = new Map();                        // Wikipedia title -> Promise<{src, page} | null>

    function photoFor(title) {
      if (!title) return Promise.resolve(null);
      if (!photoCache.has(title)) {
        const url = "https://en.wikipedia.org/api/rest_v1/page/summary/" + encodeURIComponent(title.replace(/ /g, "_"));
        // Api-User-Agent: Wikimedia asks browser scripts to identify themselves (generic, no personal data).
        photoCache.set(title, fetch(url, { headers: { "Api-User-Agent": "VK-protests-replication-site/1.0 (educational)" } })
          .then(r => (r.ok ? r.json() : null))
          .then(j => (j && j.thumbnail ? { src: j.thumbnail.source, page: j.content_urls && j.content_urls.desktop.page } : null))
          .catch(() => null));                           // offline or blocked: box without a photo
      }
      return photoCache.get(title);
    }

    function fillBox(pin) {
      const p = pin.d.properties;
      pin.box.select(".pin-name").text(nameOf(p));
      pin.box.select(".pin-info").html(infoLines(p).join("<br>"));
    }

    function pin(d) {
      if (pins.some(x => x.d === d)) return;
      if (pins.length >= MAX_PINS) clearPins();
      tooltip.style("opacity", 0);
      const box = pinLayer.append("div").attr("class", "pin-box");
      box.append("button").attr("type", "button").attr("class", "pin-close").attr("aria-label", "Close").text("✕")
        .on("click", ev => { ev.stopPropagation(); unpin(d); });
      const photo = box.append("div").attr("class", "pin-photo").property("hidden", true);
      const body = box.append("div").attr("class", "pin-body");
      body.append("span").attr("class", "pin-num");
      body.append("strong").attr("class", "pin-name");
      body.append("div").attr("class", "pin-info");
      const credit = body.append("a").attr("class", "pin-credit").attr("target", "_blank").attr("rel", "noopener")
        .text("Photo: Wikipedia").property("hidden", true);
      const entry = { d, box };
      pins.push(entry);
      fillBox(entry);
      markPinned();
      layoutPins();
      photoFor(titleOf(d.properties)).then(ph => {
        if (!ph || !pins.includes(entry)) return;
        const img = photo.append("img").attr("alt", "Photo of " + nameOf(d.properties)).attr("src", ph.src);
        img.on("load", () => { photo.property("hidden", false); credit.property("hidden", false); layoutPins(); })
          .on("error", () => photo.remove());
        if (ph.page) credit.attr("href", ph.page);
      });
    }
    function unpin(d) {
      const i = pins.findIndex(x => x.d === d);
      if (i < 0) return;
      pins[i].box.remove();
      pins.splice(i, 1);
      markPinned();
      layoutPins();
    }
    function clearPins() {
      pins.splice(0).forEach(x => x.box.remove());
      markPinned();
      layoutPins();
    }
    function markPinned() {
      gCities.selectAll("circle.city").classed("pinned", d => pins.some(x => x.d === d));
      gCities.selectAll("circle.pinned").raise();
    }

    // Place each box next to its city, avoiding other boxes, pinned cities and the map controls.
    function layoutPins() {
      const rootEl = root.node(), rr = rootEl.getBoundingClientRect();
      const ctm = zoomLayer.node().getScreenCTM();
      const RW = rootEl.clientWidth, RH = rootEl.clientHeight, M = 6, GAP = 16;
      const toLocal = c => {
        const [px, py] = projection(c);
        return [ctm.a * px + ctm.c * py + ctm.e - rr.left, ctm.b * px + ctm.d * py + ctm.f - rr.top];
      };
      const anchors = pins.map(x => toLocal(x.d.geometry.coordinates));
      // other visible cities: covering them is allowed but penalised, so boxes prefer empty areas
      const dots = [];
      gCities.selectAll("circle.city").each(function (d) {
        const [x, y] = toLocal(d.geometry.coordinates);
        if (x >= 0 && y >= 0 && x <= RW && y <= RH) dots.push([x, y]);
      });
      const obstacles = [...document.querySelectorAll("#map-stage .map-overlay")].map(o => {
        const r = o.getBoundingClientRect();
        // keep the controls usable; the legend (display only) may be covered if needed
        const weight = o.classList.contains("bottom-left") ? 0.2 : 4;
        return { x: r.left - rr.left, y: r.top - rr.top, w: r.width, h: r.height, weight };
      });
      const docked = RW < DOCK_BELOW;
      dock.classList.toggle("active", docked && pins.length > 0);
      pins.forEach((entry, i) => {
        const el = entry.box.node(), target = docked ? dock : pinLayer.node();
        if (el.parentNode !== target) target.appendChild(el);
        entry.box.select(".pin-num").text(i + 1);
      });
      const markers = docked ? anchors.map(([x, y], i) => ({ x, y, n: i + 1 })).filter(m => m.x >= 0 && m.y >= 0 && m.x <= RW && m.y <= RH) : [];
      pinLines.attr("width", RW).attr("height", RH).selectAll("g.pin-marker").data(markers).join(enter => {
        const g = enter.append("g").attr("class", "pin-marker");
        g.append("circle").attr("r", 8); g.append("text").attr("dy", "0.35em");
        return g;
      }).attr("transform", m => `translate(${m.x + 9},${m.y - 9})`).select("text").text(m => m.n);
      if (docked) {
        pins.forEach(x => { const el = x.box.node(); el.style.display = ""; el.style.left = el.style.top = ""; });
        pinLines.selectAll("line").remove();
        return;
      }

      const overlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
                                Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
      // Greedy placement in a given order; with at most 3 boxes all 6 orders are tried and the best kept.
      const visible = [];
      pins.forEach((entry, i) => {
        const [ax, ay] = anchors[i], el = entry.box.node();
        if (ax < 0 || ay < 0 || ax > RW || ay > RH) { el.style.display = "none"; return; }
        el.style.display = "";
        visible.push({ el, ax, ay, w: el.offsetWidth, h: el.offsetHeight });
      });
      function placeAll(order) {
        const placed = [], lines = [];
        let total = 0;
        order.forEach(v => {
          const { ax, ay, w, h } = v;
          const cands = [
            [ax + GAP, ay - h / 2], [ax - GAP - w, ay - h / 2], [ax - w / 2, ay - GAP - h], [ax - w / 2, ay + GAP],
            [ax + GAP, ay - h - GAP / 2], [ax + GAP, ay + GAP / 2], [ax - GAP - w, ay - h - GAP / 2], [ax - GAP - w, ay + GAP / 2],
          ];
          // fallback spots on a grid over the whole map, used when the 8 spots next to the city are taken
          for (let gx = M; gx <= RW - w - M; gx += 40) for (let gy = M; gy <= RH - h - M; gy += 40) cands.push([gx, gy]);
          let best = null;
          cands.forEach(([x0, y0], ci) => {
            const r = { x: Math.max(M, Math.min(RW - w - M, x0)), y: Math.max(M, Math.min(RH - h - M, y0)), w, h };
            // prefer the 8 spots next to the city, then grid spots close to it
            let score = ci < 8 ? ci * 0.01 : 50 + Math.hypot(r.x + w / 2 - ax, r.y + h / 2 - ay) * 6;
            placed.forEach(b => { score += overlap(r, b) * 1000; });   // boxes must not overlap each other
            obstacles.forEach(b => { score += overlap(r, b) * b.weight; });
            dots.forEach(([px, py]) => { if (px > r.x && px < r.x + w && py > r.y && py < r.y + h) score += 8; });
            // a connecting line must not run under another box, and this box must not cover earlier lines
            const ex = Math.max(r.x, Math.min(ax, r.x + w)), ey = Math.max(r.y, Math.min(ay, r.y + h));
            placed.forEach(b => { if (segmentHitsBox([ax, ay, ex, ey], b)) score += 1e5; });
            lines.forEach(l => { if (segmentHitsBox(l, r)) score += 1e5; });
            anchors.forEach(([px, py]) => {                // never cover a pinned city's dot
              if (px > r.x - 4 && px < r.x + w + 4 && py > r.y - 4 && py < r.y + h + 4) score += 1e6;
            });
            if (!best || score < best.score) best = { ...r, score };
          });
          total += best.score;
          placed.push(best);
          v.pos = v.pos || new Map();
          v.pos.set(order, best);
          lines.push([ax, ay, Math.max(best.x, Math.min(ax, best.x + w)), Math.max(best.y, Math.min(ay, best.y + h))]);
        });
        return { total, lines };
      }
      const perms = a => (a.length <= 1 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map(p => [x, ...p])));
      let bestLayout = null;
      perms(visible).forEach(order => {
        const res = placeAll(order);
        if (!bestLayout || res.total < bestLayout.total) bestLayout = { ...res, order };
      });
      const lines = bestLayout ? bestLayout.lines : [];
      if (bestLayout) bestLayout.order.forEach(v => {
        const p = v.pos.get(bestLayout.order);
        v.el.style.left = p.x + "px";
        v.el.style.top = p.y + "px";
      });
      function segmentHitsBox([x1, y1, x2, y2], b) {
        for (let t = 0.05; t < 0.96; t += 0.05) {
          const x = x1 + (x2 - x1) * t, y = y1 + (y2 - y1) * t;
          if (x > b.x + 1 && x < b.x + b.w - 1 && y > b.y + 1 && y < b.y + b.h - 1) return true;
        }
        return false;
      }
      pinLines.attr("width", RW).attr("height", RH).selectAll("line").data(lines).join("line")
        .attr("x1", l => l[0]).attr("y1", l => l[1]).attr("x2", l => l[2]).attr("y2", l => l[3]);
    }

    // Click / tap on the map: pin the nearest city if close enough, otherwise clear all pins.
    let lastPointer = "mouse";
    svg.on("pointerdown", ev => { lastPointer = ev.pointerType || "mouse"; });
    svg.on("click", ev => {
      const ctm = zoomLayer.node().getScreenCTM();
      const touch = (ev.pointerType || lastPointer) === "touch";
      let best = null;
      gCities.selectAll("circle.city").each(function (d) {
        const [px, py] = projection(d.geometry.coordinates);
        const sx = ctm.a * px + ctm.c * py + ctm.e, sy = ctm.b * px + ctm.d * py + ctm.f;
        const dist = Math.hypot(sx - ev.clientX, sy - ev.clientY);
        const reach = touch ? 22 : Math.max(6, (d.r / k) * ctm.a + 3);
        if (dist <= reach && (!best || dist < best.dist)) best = { d, dist };
      });
      if (best) pin(best.d); else clearPins();
    });
    // Re-place boxes whenever the map changes size (window resize, fullscreen, the phone dock appearing).
    if ("ResizeObserver" in window) new ResizeObserver(() => layoutPins()).observe(root.node());
    else window.addEventListener("resize", () => layoutPins());
    document.addEventListener("fullscreenchange", () => requestAnimationFrame(() => requestAnimationFrame(layoutPins)));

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
      pinLayer.classed("moving", true);
      t.on("end.pins", () => { layoutPins(); pinLayer.classed("moving", false); });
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

  document.getElementById("map-fullscreen").addEventListener("click", () => {
    const stage = document.getElementById("map-stage");
    if (document.fullscreenElement) document.exitFullscreen();
    else (stage.requestFullscreen || stage.webkitRequestFullscreen).call(stage);
  });
  const fsBtn = document.getElementById("map-fullscreen");
  if ("IntersectionObserver" in window) {
    new IntersectionObserver((entries, obs) => {
      if (entries[0].isIntersecting) { fsBtn.classList.add("hint"); obs.disconnect(); }
    }, { threshold: 0.6 }).observe(document.getElementById("map-stage"));
  }
  document.addEventListener("fullscreenchange", () => {
    fsBtn.textContent = document.fullscreenElement ? "✕ Exit full screen" : "⛶ Full screen";
  });
})();
