// Static (non-zoomable) map of Russia drawn as SVG with d3.
// Layers: country outline, rivers, mountain "hills", landmark drawings, and the 625 cities.
// City data comes from data/cities.geojson, written by R/export_for_website.R.
(function () {
  const W = 1000, H = 560;

  // Variables offered in the dropdown. type: "share" (colour scale), "count" (bubble size), "binary".
  const VARIABLES = {
    dumprot:  { label: "Protest in December 2011", type: "binary" },
    n_ave:    { label: "Number of protesters, December 2011", type: "count" },
    vk_share: { label: "VK users per capita, June 2011", type: "share" },
  };
  const BLUE = ["#dbe7f6", "#a9c6ea", "#6f9fd8", "#3a73bf", "#1d4c94"];
  const RIVER = "#7fb0dc", HILL = "#a58d6f", INK = "#3b4252";

  // Hills: [lon, lat] positions along the ranges.
  const MOUNTAINS = [
    { name: "Ural Mountains", label: [61.5, 63.5], pts: [[58.9, 51.8], [59.3, 53.3], [59.0, 54.8], [59.4, 56.3], [59.2, 57.8], [59.4, 59.3], [59.2, 60.8], [59.6, 62.3], [60.0, 63.8], [60.6, 65.3], [62.5, 66.6], [64.8, 67.6]] },
    { name: "Caucasus", label: [44.5, 41.2], pts: [[39.6, 43.7], [41.0, 43.4], [42.4, 43.2], [43.8, 42.9], [45.2, 42.6], [46.6, 42.0]] },
  ];
  // Where to put each river's name.
  const RIVER_LABELS = { Volga: [44.2, 47.6], Ob: [72.0, 62.0], Lena: [123.8, 66.0], Amur: [129.5, 51.6] };
  const LANDMARKS = [
    { name: "Moscow", lonlat: [37.62, 55.75], draw: kremlin },
    { name: "St Petersburg", lonlat: [30.31, 59.94], draw: winterPalace },
  ];

  const svg = d3.select("#russia-map").append("svg")
    .attr("viewBox", `0 0 ${W} ${H}`).attr("role", "img").attr("aria-label", "Map of Russia");
  const tooltip = d3.select("#russia-map").append("div").attr("class", "map-tooltip").style("opacity", 0);
  const select = document.getElementById("map-variable");
  const legendEl = document.getElementById("map-legend");

  Object.entries(VARIABLES).forEach(([k, v]) => select.add(new Option(v.label, k)));

  Promise.all([
    d3.json("data/geo/russia.geojson"),
    d3.json("data/geo/rivers.geojson"),
    d3.json("data/cities.geojson"),
  ]).then(([russia, rivers, cities]) => {
    // Conic projection centred on Russia, so the country isn't stretched like on web maps.
    const projection = d3.geoConicEqualArea().rotate([-100, 0]).parallels([52, 68])
      .fitExtent([[10, 10], [W - 10, H - 10]], russia);
    const path = d3.geoPath(projection);

    svg.append("path").datum(russia).attr("class", "country").attr("d", path);

    const gRivers = svg.append("g");
    gRivers.selectAll("path").data(rivers.features).join("path")
      .attr("class", "river").attr("d", path).attr("stroke", RIVER);
    gRivers.selectAll("text").data(rivers.features).join("text")
      .attr("class", "river-label").attr("fill", RIVER)
      .attr("transform", d => `translate(${projection(RIVER_LABELS[d.properties.name])})`)
      .text(d => d.properties.name);

    const gHills = svg.append("g");
    MOUNTAINS.forEach(m => {
      m.pts.forEach(p => gHills.append("path").attr("class", "hill").attr("stroke", HILL)
        .attr("transform", `translate(${projection(p)})`).attr("d", "M-6,2 Q0,-8 6,2"));
      gHills.append("text").attr("class", "hill-label").attr("fill", HILL)
        .attr("transform", `translate(${projection(m.label)})`).text(m.name);
    });

    const gCities = svg.append("g");

    const gLand = svg.append("g");
    LANDMARKS.forEach(l => {
      const g = gLand.append("g").attr("transform", `translate(${projection(l.lonlat)})`);
      l.draw(g);
      g.append("text").attr("class", "landmark-label").attr("y", 12).text(l.name);
    });

    function draw(key) {
      const spec = VARIABLES[key];
      const feats = cities.features.slice();
      let fill, radius, legend;

      if (spec.type === "binary") {
        fill = d => (d.properties[key] ? BLUE[4] : "#c9ced8");
        radius = d => (d.properties[key] ? 4 : 2.5);
        feats.sort((a, b) => a.properties[key] - b.properties[key]);
        const n = feats.filter(d => d.properties[key]).length;
        legend = `<span class="dot" style="background:${BLUE[4]}"></span> Protest (${n} cities)
                  <span class="dot" style="background:#c9ced8"></span> No protest (${feats.length - n})`;
      } else if (spec.type === "count") {
        const max = d3.max(feats, d => d.properties[key]);
        const r = d3.scaleSqrt().domain([0, max]).range([0, 22]);
        fill = d => (d.properties[key] > 0 ? BLUE[3] : "#c9ced8");
        radius = d => (d.properties[key] > 0 ? Math.max(2.5, r(d.properties[key])) : 1.5);
        feats.sort((a, b) => b.properties[key] - a.properties[key]); // big circles at the back
        legend = `Circle area ∝ number of protesters (largest: ${d3.format(",")(Math.round(max))}). Grey: no protest.`;
      } else {
        const q = d3.scaleQuantile().domain(feats.map(d => d.properties[key])).range(BLUE);
        fill = d => q(d.properties[key]);
        radius = () => 3;
        const cuts = [d3.min(feats, d => d.properties[key]), ...q.quantiles(), d3.max(feats, d => d.properties[key])];
        legend = BLUE.map((c, i) => `<span class="dot" style="background:${c}"></span>${fmtPct(cuts[i])}–${fmtPct(cuts[i + 1])}`).join(" ");
      }

      gCities.selectAll("circle").data(feats, d => d.properties.city + d.geometry.coordinates)
        .join("circle")
        .attr("class", "city")
        .attr("transform", d => `translate(${projection(d.geometry.coordinates)})`)
        .attr("fill", fill)
        .attr("r", radius)
        .order()
        .on("mousemove", (event, d) => showTip(event, d))
        .on("mouseleave", () => tooltip.style("opacity", 0));

      legendEl.innerHTML = legend;
    }

    function showTip(event, d) {
      const p = d.properties;
      const [x, y] = d3.pointer(event, document.getElementById("russia-map"));
      tooltip.html(`<strong>${p.city}</strong><br>
          Population: ${d3.format(",")(Math.round(p.pop * 1000))}<br>
          VK users per capita: ${fmtPct(p.vk_share)}<br>
          Protest Dec 2011: ${p.dumprot ? "yes, ~" + d3.format(",")(Math.round(p.n_ave)) + " people" : "no"}`)
        .style("left", x + 14 + "px").style("top", y - 10 + "px").style("opacity", 1);
    }

    select.addEventListener("change", () => draw(select.value));
    draw(select.value);
  }).catch(err => {
    legendEl.innerHTML = '<span class="note">Could not load map data — open the site through a local server (see README).</span>';
    console.error(err);
  });

  function fmtPct(v) { return Math.round(v * 100) + "%"; }

  // ---- Minimal landmark drawings (local coordinates, base at y = 0) ----
  function kremlin(g) {
    let d = "M-17,0 V-7";
    for (let x = -17; x < 17; x += 2.5) d += ` h1.25 v-1.5 h1.25 v1.5`;
    d += " V0 Z";
    g.append("path").attr("d", d).attr("class", "lm kremlin-wall");
    // side towers
    [-15, 15].forEach(x => g.append("path").attr("class", "lm kremlin-wall")
      .attr("d", `M${x - 2},-7 V-13 H${x + 2} V-7 M${x - 2.5},-13 L${x},-18 L${x + 2.5},-13 Z`));
    // Spasskaya tower with spire and red star
    g.append("path").attr("class", "lm kremlin-wall")
      .attr("d", "M-3.5,-7 V-19 H3.5 V-7 M-2.5,-19 V-23 H2.5 V-19 M-2.5,-23 L0,-31 L2.5,-23 Z");
    g.append("circle").attr("cy", -32.5).attr("r", 1.6).attr("fill", "#c8102e");
  }

  function winterPalace(g) {
    g.append("rect").attr("class", "lm palace").attr("x", -20).attr("y", -11).attr("width", 40).attr("height", 11);
    g.append("path").attr("class", "lm palace").attr("d", "M-5,-11 L0,-15 L5,-11");      // central pediment
    let cols = "";
    for (let x = -18; x <= 18; x += 3) cols += `M${x},-9 V-1 `;
    g.append("path").attr("class", "lm palace-cols").attr("d", cols);
    let statues = "";
    for (let x = -18; x <= 18; x += 4) statues += `M${x},-11 V-13 `;                    // rooftop statues
    g.append("path").attr("class", "lm palace-cols").attr("d", statues);
  }
})();
