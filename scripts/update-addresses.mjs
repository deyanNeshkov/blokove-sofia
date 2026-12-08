// Сваля официалния адресен регистър на Столична община (ГИС София, CC BY) и записва addresses.json.
// Източник: https://urbandata.sofia.bg/dataset/address_sofia-zip
import { readFile, writeFile } from 'node:fs/promises';
import { inflateRawSync } from 'node:zlib';

const API = 'https://urbandata.sofia.bg/api/3/action/package_show?id=address_sofia-zip';
const FALLBACK_URL = 'https://urbandata.sofia.bg/dataset/5dd1b862-7b4e-4fed-9061-96f1f1288c1e/resource/97dd5d1f-1274-4303-8c68-1e652895a56b/download/address_sofia_csv.zip';
const UA = { 'User-Agent': 'blokove-sofia/1.0 (GitHub Actions)' };

async function get(url, as = 'json') {
  let last;
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(120000) });
      if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
      return as === 'json' ? await r.json() : Buffer.from(await r.arrayBuffer());
    } catch (e) { last = e; console.warn(String(e)); await new Promise(r => setTimeout(r, 10000 * (i + 1))); }
  }
  throw last;
}

// --- откриване на CSV ресурса и датата му ---
let url = FALLBACK_URL, modified = '';
try {
  const p = (await get(API)).result;
  const res = p.resources.find(r => /csv/i.test(r.format || '') || /csv/i.test(r.url || '')) || p.resources[0];
  url = res.url || url;
  modified = (res.last_modified || res.metadata_modified || p.metadata_modified || '').slice(0, 10);
} catch (e) { console.warn('API:', String(e)); }
console.log('CSV:', url, modified);

// --- разархивиране (без външни библиотеки) ---
const zip = await get(url, 'buf');
let eocd = zip.length - 22;
while (eocd > 0 && zip.readUInt32LE(eocd) !== 0x06054b50) eocd--;
const cd = zip.readUInt32LE(eocd + 16), nFiles = zip.readUInt16LE(eocd + 10);
let p = cd, entry = null;
for (let i = 0; i < nFiles; i++) {
  const meth = zip.readUInt16LE(p + 10), csize = zip.readUInt32LE(p + 20), nl = zip.readUInt16LE(p + 28),
    el = zip.readUInt16LE(p + 30), cl = zip.readUInt16LE(p + 32), lho = zip.readUInt32LE(p + 42);
  const name = zip.slice(p + 46, p + 46 + nl).toString('utf8');
  if (!entry || /\.csv$/i.test(name)) entry = { name, meth, csize, lho };
  p += 46 + nl + el + cl;
}
const start = entry.lho + 30 + zip.readUInt16LE(entry.lho + 26) + zip.readUInt16LE(entry.lho + 28);
const raw = zip.slice(start, start + entry.csize);
const csv = (entry.meth === 8 ? inflateRawSync(raw) : raw).toString('utf8').replace(/^﻿/, '');

// --- CSV (разделител ;) ---
function splitLine(l) {
  const out = []; let cur = '', q = false;
  for (let i = 0; i < l.length; i++) {
    const ch = l[i];
    if (q) { if (ch === '"') { if (l[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true; else if (ch === ';') { out.push(cur); cur = ''; } else cur += ch;
  }
  out.push(cur); return out.map(s => s.trim());
}
const lines = csv.split(/\r?\n/).filter(Boolean);
const head = splitLine(lines[0]);
const ix = k => head.indexOf(k);
const C = { region: ix('region'), sett: ix('settlement'), area: ix('lareaunit'), block: ix('block'), street: ix('street'),
  num: ix('streetnum'), ent: ix('entrance'), n: ix('n'), e: ix('e') };
if (Object.values(C).some(v => v < 0)) throw new Error('Неочаквани колони: ' + head.join(';'));

const dict = () => { const a = [''], m = new Map([['', 0]]); return { a, id: s => { s = s || ''; if (!m.has(s)) { m.set(s, a.length); a.push(s); } return m.get(s); } }; };
const SETT = dict(), REG = dict(), AREA = dict(), STR = dict();
const rows = [];
for (const l of lines.slice(1)) {
  const r = splitLine(l);
  const lat = parseFloat(r[C.n]), lon = parseFloat(r[C.e]);
  if (!(lat > 42 && lat < 43.2 && lon > 22.8 && lon < 24)) continue;
  rows.push([SETT.id(r[C.sett]), REG.id(r[C.region]), AREA.id(r[C.area]), r[C.block] || '', STR.id(r[C.street]),
    r[C.num] || '', r[C.ent] || '', Math.round((lat - 42) * 1e5), Math.round((lon - 23) * 1e5)]);
}
if (rows.length < 50000) throw new Error(`Твърде малко адреси (${rows.length}) – не презаписвам`);
const cmp = (a, b) => String(a).localeCompare(String(b), 'bg', { numeric: true });
rows.sort((a, b) => cmp(STR.a[a[4]], STR.a[b[4]]) || cmp(a[5], b[5]) || cmp(AREA.a[a[2]], AREA.a[b[2]]) || cmp(a[3], b[3]) || cmp(a[6], b[6]) || a[7] - b[7] || a[8] - b[8]);

let old = null;
try { old = JSON.parse(await readFile('addresses.json', 'utf8')); } catch {}
const meta = { source: 'Столична община / ГИС София, CC BY 4.0', date: modified, count: rows.length,
  cols: ['населено място', 'район', 'квартал', 'блок', 'улица', 'номер', 'вход', '(lat-42)*1e5', '(lon-23)*1e5'],
  setts: SETT.a, regions: REG.a, areas: AREA.a, streets: STR.a };
const same = old && JSON.stringify(old.rows) === JSON.stringify(rows) && JSON.stringify(old.streets) === JSON.stringify(STR.a) && JSON.stringify(old.areas) === JSON.stringify(AREA.a);
if (same) { console.log('Няма промени.'); }
else {
  const body = JSON.stringify(meta).slice(0, -1) + ',"rows":[\n' + rows.map(r => JSON.stringify(r)).join(',\n') + '\n]}\n';
  await writeFile('addresses.json', body);
  console.log(`Записани ${rows.length} адреса, ${STR.a.length - 1} улици, ${AREA.a.length - 1} квартала (${(body.length / 1e6).toFixed(1)} MB).`);
}
