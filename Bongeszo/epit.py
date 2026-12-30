#!/usr/bin/env python3
# A böngészős csarnoktervező összeállítása egyetlen HTML-fájlba.
# A számítás és a rajzok ugyanabból a forrásból jönnek, mint a bővítményben (RFIX/Images), ide csak a hiányzó függvények kerülnek át, név szerint.
# Futtatás: python3 Bongeszo/epit.py [kimenet.html]
import re, sys, pathlib
GY = pathlib.Path(__file__).resolve().parent; K = GY.parent / 'RFIX' / 'Images'
SAJAT = {'A', 'Allapot', 'Valtozas', 'SzerkRajz', 'MemoTorol', 'FkNev', 'FkValaszto', 'Konyvtar', 'PdfBetu', 'AvAlap', 'doc', 'projekt', 'akt', 'terepAdat', 'modell', 'CsarnokKeszlet'}   # ezeket az oldal.js adja
FORRAS = ['Muleiras.js', 'MuleirasAuto.js', 'MuleirasTerep.js', 'MuleirasTervell.js']
blokk = {}
for f in FORRAS:
    s = (K / f).read_text(encoding='utf8').split('\n'); i = 0
    while i < len(s):
        m = re.match(r'(?:async )?function (\$|\w+)|var ', s[i])
        if not m: i += 1; continue
        j = i + 1
        while j < len(s) and (s[j] == '' or s[j][0] in ' \t}'): j += 1
        t = '\n'.join(s[i:j]).rstrip()
        nev = [m.group(1)] if m.group(1) else re.findall(r'(?:^var |, )(\w+) ?=(?!=)', s[i])
        for n in nev: blokk.setdefault(n, (f, i, t))
        i = j
cs = '\n'.join((K / f).read_text(encoding='utf8') for f in ('MuleirasCsarnok.js', 'MuleirasCsarnokRajz.js', 'MuleirasCsarnokStat.js', 'MuleirasCsarnokMag.js', 'MuleirasCsarnokGep.js', 'MuleirasCsarnokFust.js', 'MuleirasCsarnokSzoc.js', 'MuleirasCsarnokLak.js', 'MuleirasCimke.js', 'MuleirasTervlap.js', 'MuleirasCsarnokAr.js', 'MuleirasCsarnokNyil.js', 'MuleirasCsarnokKorny.js', 'MuleirasTuz.js'))
oldal = '\n'.join((GY / f).read_text(encoding='utf8') for f in ('nezet3d.js', 'oldal.js'))
# a bővítmény saját nézete itt nem kell, ezért az általa hívott függvények sem
def szo(t):
    t = re.sub(r"//[^\n]*", '', re.sub(r"'(?:[^'\\\n]|\\.)*'", "''", t))
    return set(re.findall(r'(?<![\w.$])(\$|[A-Za-z_]\w*)(?= \()', t)) | {n for n in re.findall(r'(?<![\w.$])[A-Za-z_]\w*(?!\w| ?:| \()', t) if n in blokk and not blokk[n][2].startswith(('function', 'async'))}
nezet = re.search(r'^function CnSzerk \(\) \{.*?^\}', cs, re.S | re.M).group(0)
kell, sor = {}, list(szo(re.sub(r'^function TzSzerk [^\n]*|^function (?:TzEpulet|TzPdfMent) \(.*?^\}', '', cs.replace(nezet, ''), flags=re.S | re.M)) | szo(oldal))
van = set(re.findall(r'^(?:function|var) (\w+)', cs + '\n' + oldal, re.M))
while sor:
    n = sor.pop()
    if n in kell or n in SAJAT or n in van or n not in blokk: continue
    kell[n] = blokk[n]; sor += szo(blokk[n][2])
kozos = '\n'.join(dict.fromkeys(x[2] for x in sorted(kell.values(), key=lambda x: (FORRAS.index(x[0]), x[1]))))
html = (GY / 'oldal.html').read_text(encoding='utf8')
ver = re.search(r'"version": "([\d.]+)"', (GY.parent / 'config.json').read_text(encoding='utf8')).group(1)
for k, v in (('/*KOZOS*/', kozos), ('/*CSARNOK*/', cs), ('/*OLDAL*/', oldal), ('{{VER}}', ver)): html = html.replace(k, v.replace('</script', '<\\/script'))
html = re.sub(r'Racemark(?: raktár)?|Olimpikon\w*', 'minta', html)   # megjegyzésben se maradjon megbízó neve, az oldal megosztható
ki = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else GY / 'csarnok.html'); ki.write_text(html, encoding='utf8')
print(ki, len(html) // 1024, 'KB;', len(kell), 'közös függvény:', ' '.join(sorted(kell)))
