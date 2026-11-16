// Builds the map's background geography in data/geo/ from Natural Earth (public domain).
// Needs the npm packages world-atlas@2.0.2, sane-topojson@4.0.0 and topojson-client@3.1.0 unpacked
// in a folder given as the first argument, e.g.:
//   npm pack world-atlas@2.0.2 sane-topojson@4.0.0 topojson-client@3.1.0  (then untar each into <pkgdir>/<name>/)
//   node tools/build_geo.js <pkgdir>
const fs = require('fs');
const path = require('path');
const PKG = process.argv[2];
const topojson = require(path.join(PKG, 'topojson-client/package/dist/topojson-client.js'));
const OUT = path.join(__dirname, '..', 'data', 'geo');
fs.mkdirSync(OUT, { recursive: true });
const round = c => Array.isArray(c[0]) ? c.map(round) : [Math.round(c[0] * 100) / 100, Math.round(c[1] * 100) / 100];
const bbox = ring => {
  const xs = ring.map(c => c[0]), ys = ring.map(c => c[1]);
  return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
};
const polys = g => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates);
const save = (file, features) => {
  fs.writeFileSync(path.join(OUT, file), JSON.stringify({ type: 'FeatureCollection', features }));
  console.log(file, fs.statSync(path.join(OUT, file)).size, 'bytes,', features.length, 'features');
};

// ---- Countries
const world = JSON.parse(fs.readFileSync(path.join(PKG, 'world-atlas/package/countries-50m.json')));
const countries = topojson.feature(world, world.objects.countries).features;
const isCrimea = b => b[0] >= 32 && b[1] <= 36.8 && b[2] >= 44 && b[3] <= 46.3;

// Russia (Natural Earth includes Crimea in Russia; it is internationally recognised as Ukraine)
const ru = countries.find(f => f.id === '643');
const ruPolys = polys(ru.geometry);
const crimea = ruPolys.filter(p => isCrimea(bbox(p[0])));
save('russia.geojson', [{ type: 'Feature', properties: { name: 'Russia' },
  geometry: { type: 'MultiPolygon', coordinates: round(ruPolys.filter(p => !isCrimea(bbox(p[0])))) } }]);

// Neighbours, coloured by group. Only polygons near Russia are kept to keep the file small.
const TAN = new Set(['398', '860', '795', '417', '762', '496', '004', '364', '586']); // Central Asia, Mongolia, Iran, Afghanistan, Pakistan
const near = b => b[3] > 33 && b[2] < 85 && ((b[1] > 12 && b[0] < 180) || b[0] < -150);
const neighbours = [];
countries.forEach(f => {
  if (f.id === '643' || !f.geometry) return;
  let ps = polys(f.geometry).filter(p => near(bbox(p[0])));
  if (f.id === '804') ps = ps.concat(crimea);                      // Ukraine incl. Crimea
  if (f.id === '840') ps = ps.filter(p => bbox(p[0])[0] < -140);   // USA: Alaska only
  if (!ps.length) return;
  neighbours.push({ type: 'Feature', properties: { name: f.properties.name, group: TAN.has(f.id) ? 'tan' : 'green' },
    geometry: { type: 'MultiPolygon', coordinates: round(ps) } });
});
save('neighbours.geojson', neighbours);

// ---- Lakes: Baikal, Ladoga, Onega, Caspian, Balkhash (unnamed in the data, picked by location)
const sane = JSON.parse(fs.readFileSync(path.join(PKG, 'sane-topojson/package/dist/world_50m.json')));
const LAKES = { Baikal: [103, 110.5, 51, 56], Ladoga: [29.5, 33.2, 59.8, 61.9], Onega: [33.5, 37, 60.5, 63.2],
  Rybinsk: [37, 39.2, 57.8, 59.3], Aral: [58, 61.5, 43.5, 47], Caspian: [46, 55.5, 36, 47.5] };
const lakeFeats = [];
// The Caspian Sea is in the 'ocean' layer, the rest in 'lakes'.
[...topojson.feature(sane, sane.objects.lakes).features, ...topojson.feature(sane, sane.objects.ocean).features].forEach(f => {
  if (!f.geometry) return;
  polys(f.geometry).forEach(p => {
    const b = bbox(p[0]);
    for (const [name, L] of Object.entries(LAKES))
      if (b[0] >= L[0] && b[1] <= L[1] && b[2] >= L[2] && b[3] <= L[3] && (b[1] - b[0]) > 0.8)
        lakeFeats.push({ type: 'Feature', properties: { name }, geometry: { type: 'Polygon', coordinates: round(p) } });
  });
});
save('lakes.geojson', lakeFeats);
console.log('lakes found:', [...new Set(lakeFeats.map(f => f.properties.name))].join(', '));

// ---- Rivers (unnamed in the data): keep the line segments that follow known waypoints [lon, lat]
const rivers = topojson.feature(sane, sane.objects.rivers).features;
const lines = [];
rivers.forEach(f => {
  const g = f.geometry; if (!g) return;
  (g.type === 'LineString' ? [g.coordinates] : g.coordinates).forEach(l => lines.push(l));
});

const WAYPOINTS = {
  Volga: [[33.0, 57.2], [35.9, 56.9], [38.4, 57.5], [39.9, 57.6], [41.0, 57.4], [44.0, 56.3], [46.6, 56.1], [49.1, 55.8], [48.6, 54.3], [50.1, 53.2], [48.4, 53.1], [47.0, 51.5], [46.0, 51.5], [44.5, 48.7], [46.0, 47.6], [48.0, 46.4]],
  Ob: [[85.0, 52.6], [83.8, 53.4], [82.9, 55.0], [84.9, 57.0], [77.0, 60.9], [73.4, 61.0], [69.0, 61.0], [66.0, 63.0], [65.5, 65.0], [66.6, 66.5], [69.0, 66.9]],
  Lena: [[106.5, 54.2], [108.1, 57.8], [111.0, 59.5], [114.0, 60.5], [120.4, 60.4], [125.0, 61.0], [129.7, 62.0], [127.0, 65.0], [125.5, 69.0], [127.0, 72.0]],
  Amur: [[121.5, 53.3], [125.0, 53.5], [127.5, 50.3], [130.0, 49.0], [132.5, 47.7], [135.1, 48.5], [137.0, 50.5], [138.0, 52.0], [140.7, 53.1]],
};
function densify(pts) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) for (let t = 0; t < 1; t += 0.05)
    out.push([pts[i][0] + t * (pts[i + 1][0] - pts[i][0]), pts[i][1] + t * (pts[i + 1][1] - pts[i][1])]);
  out.push(pts[pts.length - 1]); return out;
}
const dist = (a, b) => Math.hypot((a[0] - b[0]) * Math.cos(b[1] * Math.PI / 180), a[1] - b[1]);
const feats = [];
for (const [name, wp] of Object.entries(WAYPOINTS)) {
  const path = densify(wp);
  const picked = lines.filter(l => {
    const near = l.filter(p => Math.min(...path.map(q => dist(p, q))) < 0.9).length;
    return near / l.length > 0.6;
  });
    feats.push({ type: 'Feature', properties: { name }, geometry: { type: 'MultiLineString', coordinates: round(picked) } });
}
save('rivers.geojson', feats);
