#!/usr/bin/env python3
"""Превръща KMZ/KML файла с хидрантите (експорт FireHydrants_ДДММГГГГ) в hydrants.json за приложението.

Употреба:  python3 scripts/kmz-to-hydrants.py FireHydrants_20102025_....kmz
"""
import json, re, sys, zipfile

src = sys.argv[1]
if src.lower().endswith('.kmz'):
    z = zipfile.ZipFile(src)
    kml = z.read([n for n in z.namelist() if n.lower().endswith('.kml')][0]).decode('utf-8')
else:
    kml = open(src, encoding='utf-8').read()

m = re.search(r'FireHydrants_(\d{2})(\d{2})(\d{4})', src)
date = f'{m.group(1)}.{m.group(2)}.{m.group(3)}' if m else ''

OWN = {'Our Agency': 0, 'Private': 1, 'Other': 2}
SRC = []  # източник на координатите (GPS, геодезическо заснемане, ...)
rows = []
for pm in re.findall(r'<Placemark[^>]*>(.*?)</Placemark>', kml, re.S):
    a = dict(re.findall(r'<td>([A-Za-z_]+)</td>\s*<td>(.*?)</td>', pm, re.S))
    c = re.search(r'<coordinates>\s*([-\d.]+),([-\d.]+)', pm)
    if not c:
        continue
    lon, lat = float(c.group(1)), float(c.group(2))
    kind_txt = (a.get('d_designty') or a.get('name') or '').lower()
    kind = 1 if 'надземен' in kind_txt else 0          # 0 подземен, 1 надземен
    num = re.sub(r'^FH-', '', a.get('assetid', ''))
    op = 0 if a.get('d_operable') == 'Не' else 1
    own = OWN.get(a.get('d_ownedby', ''), 2)
    s = a.get('d_spatials', '') or 'Няма данни'
    if s not in SRC:
        SRC.append(s)
    rows.append([round(lat, 6), round(lon, 6), kind, num, op, own, SRC.index(s)])

out = {'date': date, 'count': len(rows), 'src': SRC,
       'cols': ['lat', 'lon', 'kind(0 подземен,1 надземен)', 'номер (FH-)', 'работещ', 'стопанин(0 ВиК,1 частен,2 друг)', 'източник'],
       'rows': rows}
with open('hydrants.json', 'w', encoding='utf-8') as f:
    f.write(json.dumps({k: v for k, v in out.items() if k != 'rows'}, ensure_ascii=False)[:-1])
    f.write(',"rows":[\n' + ',\n'.join(json.dumps(r, ensure_ascii=False) for r in rows) + '\n]}\n')
print(f'{len(rows)} хидранта, дата {date} → hydrants.json')
