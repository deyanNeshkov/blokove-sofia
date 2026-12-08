// Тегли блоковете в София от OpenStreetMap (Overpass) и записва data.json.
// Пуска се от GitHub Actions всяка седмица; може и ръчно: node scripts/update-data.mjs
import { readFile, writeFile } from 'node:fs/promises';

const BBOX = '42.58,23.15,42.80,23.50';
const QUERY = `[out:json][timeout:180];(` +
  `way(${BBOX})["building"]["addr:housenumber"]["addr:place"];` +
  `relation(${BBOX})["building"]["addr:housenumber"]["addr:place"];` +
  `way(${BBOX})["building"]["addr:housenumber"~"^ *(бл|блок)",i][!"addr:place"];` +
  `);out tags center;`;
const SERVERS = [
  'https://overpass-api.de/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

const cleanPlace = p => String(p).replace(/;.*$/, '')
  .replace(/^\s*(ж\.?\s*к\.?|жк\.?|жилищен комплекс|ж\.?\s*г\.?|кв\.?|квартал)\s*/i, '')
  .replace(/\s+/g, ' ').trim();

function rowsFromOsm(j) {
  const out = [];
  for (const e of j.elements || []) {
    const t = e.tags || {}, c = e.center || (e.lat != null ? e : null);
    if (!c || !t['addr:housenumber']) continue;
    const p = t['addr:place'] || t['addr:suburb'] || (t['addr:street'] ? 'ул. ' + t['addr:street'] : 'Без квартал');
    out.push([cleanPlace(p), t['addr:housenumber'].replace(/^\s*(бл\.?|блок)\s*/i, '').trim(),
      +c.lat.toFixed(6), +c.lon.toFixed(6), +(t['building:levels'] || 0) || 0, e.type[0], e.id]);
  }
  out.sort((a, b) => a[0].localeCompare(b[0], 'bg') || a[1].localeCompare(b[1], 'bg', { numeric: true }) || a[6] - b[6]);
  return out;
}

async function fetchOsm() {
  let last;
  for (let round = 0; round < 3; round++) {
    for (const s of SERVERS) {
      try {
        const r = await fetch(s, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'blokove-sofia/1.0 (GitHub Actions)' },
          body: 'data=' + encodeURIComponent(QUERY),
          signal: AbortSignal.timeout(200000),
        });
        if (!r.ok) throw new Error(`${s}: HTTP ${r.status}`);
        const j = await r.json();
        if (!Array.isArray(j.elements)) throw new Error(`${s}: лош отговор`);
        console.log(`OK от ${s}: ${j.elements.length} елемента`);
        return j;
      } catch (e) { last = e; console.warn(String(e)); }
    }
    await new Promise(r => setTimeout(r, 30000 * (round + 1)));
  }
  throw last;
}

const rows = rowsFromOsm(await fetchOsm());
if (rows.length < 3000) throw new Error(`Твърде малко сгради (${rows.length}) – не презаписвам data.json`);

let old = null;
try { old = JSON.parse(await readFile('data.json', 'utf8')); } catch {}
if (old && JSON.stringify(old.rows) === JSON.stringify(rows)) {
  console.log('Няма промени.');
} else {
  // един ред на сграда – малки и четими разлики в git
  const body = '{"t":' + Date.now() + ',"rows":[\n' + rows.map(r => JSON.stringify(r)).join(',\n') + '\n]}\n';
  await writeFile('data.json', body);
  console.log(`Записани ${rows.length} сгради (преди: ${old ? old.rows.length : 0}).`);
}
