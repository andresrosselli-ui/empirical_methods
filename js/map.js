// Interactive zoomable map of Russian cities (Leaflet).
// Data: a GeoJSON FeatureCollection of points, one per city, with numeric properties.
// To use your own data, export a GeoJSON with the same structure and change DATA_URL.
(function () {
  const DATA_URL = "data/cities_demo.geojson";

  // Variables the user can choose from the dropdown. Add entries here for new columns.
  const VARIABLES = {
    vk_penetration: { label: "VK penetration (users / population)", format: v => (v * 100).toFixed(1) + "%" },
    protesters:     { label: "Number of protesters",               format: v => v.toLocaleString() },
    protest:        { label: "Protest occurred (0/1)",              format: v => (v ? "Yes" : "No") },
  };

  // Sequential colour ramp (light → dark blue).
  const RAMP = ["#dbe7f6", "#a9c6ea", "#6f9fd8", "#3a73bf", "#1d4c94"];

  const map = L.map("russia-map", {
    center: [61, 95],
    zoom: 3,
    minZoom: 2,
    maxZoom: 12,
    worldCopyJump: false,
  });

  L.tileLayer("https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png", {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/">CARTO</a>',
    subdomains: "abcd",
  }).addTo(map);

  const select = document.getElementById("map-variable");
  const legendEl = document.getElementById("map-legend");
  const noteEl = document.getElementById("map-note");
  let layer = null;
  let data = null;

  Object.entries(VARIABLES).forEach(([key, v]) => {
    const opt = document.createElement("option");
    opt.value = key;
    opt.textContent = v.label;
    select.appendChild(opt);
  });

  function colorFor(t) {
    return RAMP[Math.min(RAMP.length - 1, Math.floor(t * RAMP.length))];
  }

  function draw(varKey) {
    if (layer) layer.remove();
    const spec = VARIABLES[varKey];
    const values = data.features.map(f => f.properties[varKey]).filter(v => v != null);
    const min = Math.min(...values), max = Math.max(...values);
    const norm = v => (max === min ? 0.5 : (v - min) / (max - min));

    layer = L.geoJSON(data, {
      pointToLayer: (feature, latlng) => {
        const v = feature.properties[varKey];
        const t = norm(v);
        return L.circleMarker(latlng, {
          radius: 4 + 14 * Math.sqrt(t),
          fillColor: colorFor(t),
          color: "#1d2330",
          weight: 0.6,
          fillOpacity: 0.85,
        });
      },
      onEachFeature: (feature, lyr) => {
        const p = feature.properties;
        const rows = Object.entries(VARIABLES)
          .map(([k, s]) => `<tr><td>${s.label}</td><td><b>${p[k] != null ? s.format(p[k]) : "–"}</b></td></tr>`)
          .join("");
        lyr.bindPopup(`<strong>${p.city}</strong><table>${rows}</table>`);
        lyr.bindTooltip(`${p.city}: ${spec.format(p[varKey])}`);
      },
    }).addTo(map);

    legendEl.innerHTML =
      `<span>${spec.format(min)}</span>` +
      `<span class="bar" style="background:linear-gradient(to right, ${RAMP.join(",")})"></span>` +
      `<span>${spec.format(max)}</span>`;
  }

  select.addEventListener("change", () => draw(select.value));

  fetch(DATA_URL)
    .then(r => r.json())
    .then(json => {
      data = json;
      if (json._note) noteEl.textContent = json._note;
      draw(select.value);
    })
    .catch(err => {
      noteEl.textContent = "Could not load map data (open the site through a local server, see README).";
      console.error(err);
    });
})();
