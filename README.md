# empirical_methods

Website for our replication of **Enikolopov, Makarin & Petrova (2020), "Social Media and
Protest Participation: Evidence from Russia"**, *Econometrica* 88(4).

Plain HTML/CSS/JavaScript. No build step, no frameworks.

## Run it locally

The page loads its tables and map data with `fetch`, so it must be served over HTTP
(double-clicking `index.html` will not load the data). From the repo folder:

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>.

## Structure

```
index.html                 page skeleton (sections: overview, data, results, map, figures, ...)
css/style.css              all styling
js/tables.js               renders regression tables from JSON
js/map.js                  interactive Leaflet map of Russian cities
data/tables/index.json     list of tables shown as tabs
data/tables/*.json         one file per regression table
data/cities_demo.geojson   DEMO map data: real coordinates, random values. Replace it!
assets/figures/            static PNG/SVG figures from the replication code
vendor/leaflet/            Leaflet 1.9.4 (map library), bundled so no CDN is needed
```

## Adding results

**Tables:** copy `data/tables/main.json`, fill in coefficients, standard errors and stats, and
list the file in `data/tables/index.json`. These JSON files can be written directly from
R/Stata/Python output, so the site stays in sync with the code.

**Map data:** export one point per city as GeoJSON with numeric properties, e.g. in R:
`sf::st_write(st_as_sf(df, coords = c("lon","lat"), crs = 4326), "data/cities.geojson")`.
Then set `DATA_URL` in `js/map.js` and add the column names to `VARIABLES`.

**Figures:** save them to `assets/figures/` and replace the placeholder `<div>` in the
Figures section of `index.html` with `<img src="assets/figures/figure1.png" alt="...">`.

## Publishing

Repo Settings → Pages → Deploy from branch → `main` / root. The site will be live at
`https://<user>.github.io/empirical_methods/`.
