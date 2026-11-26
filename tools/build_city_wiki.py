"""Build data/city_wiki.json: dataset city name -> English Wikipedia title and display name.

The dataset spells city names in a Russian transliteration (Jekaterinburg, Arhangel'sk, ...), so we
match on the OKATO code instead (Wikidata property P721), which is exact. Every match is checked
against the city's coordinates; MANUAL below covers the cities Wikidata cannot match by code.

Run from the repo folder (needs internet access to query.wikidata.org, and pandas):
    python3 tools/build_city_wiki.py
"""
import json
import math
import pathlib
import time
import urllib.parse
import urllib.request

import pandas as pd

ROOT = pathlib.Path(__file__).resolve().parent.parent
UA = {"User-Agent": "replication-site-builder/1.0 (educational project)"}

# Cities whose OKATO code is not on Wikidata (codes in Moscow/Leningrad oblasts etc. changed after 2011):
# dataset name -> enwiki title, picked from the Wikipedia articles within 25 km of the city and checked by hand.
MANUAL = {
    "Kamen'-na-Obi": 'Kamen-na-Obi',
    'Krasnodar': 'Krasnodar',
    'Armavir': 'Armavir, Russia',
    'Gorjachij Kljuch': 'Goryachy Klyuch, Krasnodar Krai',
    'Jejsk': 'Yeysk',
    "Bol'shoj Kamen'": 'Bolshoy Kamen',
    'Angarsk': 'Angarsk',
    'Nizhneudinsk': 'Nizhneudinsk',
    'Tajshet': 'Tayshet',
    "Ust'-Kut": 'Ust-Kut',
    'Shelehov': 'Shelekhov',
    'Kirov': 'Kirov, Kaluga Oblast',
    'Ljudinovo': 'Lyudinovo',
    'Volhov': 'Volkhov',
    'Vsevolozhsk': 'Vsevolozhsk',
    'Gatchina': 'Gatchina',
    'Kirovsk': 'Kirovsk, Leningrad Oblast',
    'Luga': 'Luga, Leningrad Oblast',
    "Podporozh'e": 'Podporozhye, Leningrad Oblast',
    'Sertolovo': 'Sertolovo',
    'Slancy': 'Slantsy, Leningrad Oblast',
    'Tihvin': 'Tikhvin',
    'ZHeleznodorozhnyj': 'Zheleznodorozhny, Moscow Oblast',
    'Ivanteevka': 'Ivanteyevka, Moscow Oblast',
    'Klimovsk': 'Klimovsk',
    'Krasnoarmejsk': 'Krasnoarmeysk, Moscow Oblast',
    'Pushhino': 'Pushchino',
    "Roshal'": 'Roshal (town)',
    'Protvino': 'Protvino',
    'Jubilejnyj': 'Yubileyny, Moscow Oblast',
    'Kudymkar': 'Kudymkar',
    'Balashov': 'Balashov (town)',
    'Korsakov': 'Korsakov (town)',
    'Holmsk': 'Kholmsk',
    'Verhnjaja Salda': 'Verkhnyaya Salda',
    'Bogorodick': 'Bogoroditsk',
    'Uzlovaja': 'Uzlovaya',
    'Novokubansk': 'Novokubansk',
    'Kulebaki': 'Kulebaki',
    'Balashiha': 'Balashikha',
    'Voskresensk': 'Voskresensk, Moscow Oblast',
    'Dmitrov': 'Dmitrov',
    'Domodedovo': 'Domodedovo (town)',
    "Jegor'evsk": 'Yegoryevsk',
    'Sergiev Posad': 'Sergiyev Posad',
    "Hot'kovo": 'Khotkovo, Moscow Oblast',
    'Zarajsk': 'Zaraysk',
    'Istra': 'Istra, Istrinsky District, Moscow Oblast',
    'Dedovsk': 'Dedovsk',
    'Kashira': 'Kashira',
    'Klin': 'Klin, Klinsky District, Moscow Oblast',
    'Krasnogorsk': 'Krasnogorsk, Moscow Oblast',
    'Vidnoe': 'Vidnoye, Moscow Oblast',
    'Ljubercy': 'Lyubertsy',
    'Mozhajsk': 'Mozhaysk',
    'Mytishhi': 'Mytishchi',
    'Naro-Fominsk': 'Naro-Fominsk',
    'Noginsk': 'Noginsk',
    'Odincovo': 'Odintsovo',
    'Golicyno': 'Golitsyno, Moscow Oblast',
    'Kurovskoe': 'Kurovskoye, Moscow Oblast',
    'Pavlovskij Posad': 'Pavlovsky Posad',
    'Pushkino': 'Pushkino, Pushkinsky District, Moscow Oblast',
    'Ramenskoe': 'Ramenskoye, Moscow Oblast',
    'Solnechnogorsk': 'Solnechnogorsk',
    'Stupino': 'Stupino, Stupinsky District, Moscow Oblast',
    'Chehov': 'Chekhov, Moscow Oblast',
    'Shatura': 'Shatura',
    "Roslavl'": 'Roslavl',
    'Shherbinka': 'Shcherbinka',
}


def sparql(query):
    url = "https://query.wikidata.org/sparql?" + urllib.parse.urlencode({"query": query, "format": "json"})
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
        return json.load(r)["results"]["bindings"]


def km(a, b):
    """Great-circle distance in km between (lon, lat) points."""
    lon1, lat1, lon2, lat2 = map(math.radians, (*a, *b))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    return 12742 * math.asin(math.sqrt(h))


def display_name(title):
    """'Lensk, Sakha Republic' -> 'Lensk'; 'Kirovsk (Murmansk Oblast)' -> 'Kirovsk'."""
    return title.split(" (")[0].split(",")[0].strip()


raw = pd.read_stata(ROOT / "data/raw/socialmedia_data_main.dta", columns=["OKATO", "city_name_eng"])
coords = {f["properties"]["city"]: f["geometry"]["coordinates"]
          for f in json.loads((ROOT / "data/cities.geojson").read_text())["features"]}
cities = [(row.OKATO.ljust(11, "0"), row.city_name_eng) for row in raw.itertuples()]

# ---- 1. look up every OKATO code on Wikidata (in batches)
found = {}
for i in range(0, len(cities), 120):
    batch = cities[i:i + 120]
    values = " ".join(f'"{code}"' for code, _ in batch)
    rows = sparql(f"""
      SELECT ?okato ?item ?article ?coord WHERE {{
        VALUES ?okato {{ {values} }}
        ?item wdt:P721 ?okato .
        OPTIONAL {{ ?item wdt:P625 ?coord }}
        OPTIONAL {{ ?article schema:about ?item; schema:isPartOf <https://en.wikipedia.org/> }}
      }}""")
    for r in rows:
        if "article" not in r:
            continue
        title = urllib.parse.unquote(r["article"]["value"].rsplit("/wiki/", 1)[1]).replace("_", " ")
        pt = None
        if "coord" in r:  # "Point(lon lat)"
            lon, lat = r["coord"]["value"][6:-1].split()
            pt = (float(lon), float(lat))
        found.setdefault(r["okato"]["value"], []).append((title, pt))
    time.sleep(1)

# ---- 2. pick the candidate closest to the dataset's coordinates and check it
mapping, problems = {}, []
for code, name in cities:
    if name in MANUAL:
        title = MANUAL[name]
        mapping[name] = {"title": title, "name": display_name(title)}
        continue
    cands = found.get(code, [])
    here = coords[name]
    cands = sorted(cands, key=lambda c: km(here, c[1]) if c[1] else 1e9)
    if not cands:
        problems.append(f"{name} ({code}): no English Wikipedia article found by OKATO")
        continue
    title, pt = cands[0]
    dist = km(here, pt) if pt else None
    if dist is None or dist > 40:
        problems.append(f"{name} ({code}): {title} is {dist and round(dist)} km away")
    mapping[name] = {"title": title, "name": display_name(title)}

out = ROOT / "data/city_wiki.json"
out.write_text(json.dumps(dict(sorted(mapping.items())), ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
print(f"Wrote {out.relative_to(ROOT)}: {len(mapping)} of {len(cities)} cities")
for p in problems:
    print("CHECK:", p)
