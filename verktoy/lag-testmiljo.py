#!/usr/bin/env python3
"""Gjør en kopi av repoet om til testversjonen av appene (se TESTMILJO.md).

Bruk:  python3 verktoy/lag-testmiljo.py <mappe> [versjon]

<mappe> er en kopi av repoet (publiseringen bruker test-grenen lagt i test/).
Skriptet endrer bare kopien:
- legger felles/testmiljo.js inn som første skript i galleriet og hver app
  (egne testdata, test-database, TEST-merking og 🐞-feilsøkingslogg)
- gir appene navnet «Test …» på hjemskjermen
- gir service workerne egne cache-navn (test.<app>-<versjon>), så testversjonen
  og de ekte appene ikke sletter hverandres lagrede kopier
- skriver versjon.txt
"""
import json
import pathlib
import re
import shutil
import sys

SKRIPT = '<script src="{sti}felles/testmiljo.js"></script>'


def sett_inn_skript(html: str, sti: str) -> str:
    if 'felles/testmiljo.js' in html:
        return html
    tag = SKRIPT.format(sti=sti)
    m = re.search(r'<meta charset[^>]*>', html, re.I) or re.search(r'<head[^>]*>', html, re.I)
    if not m:
        raise SystemExit('Fant ikke <head> i en index.html')
    return html[:m.end()] + '\n' + tag + html[m.end():]


def test_navn(html: str) -> str:
    html = re.sub(r'<title>(?!TEST )', '<title>TEST ', html, count=1)
    html = re.sub(r'(name="apple-mobile-web-app-title" content=")(?!Test )', r'\1Test ', html)
    return html


def main() -> None:
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    rot = pathlib.Path(sys.argv[1])
    versjon = sys.argv[2] if len(sys.argv) > 2 else 'lokal'
    her = pathlib.Path(__file__).resolve().parent.parent

    # Eldre test-grener mangler kanskje fila; bruk den fra main.
    mal = rot / 'felles' / 'testmiljo.js'
    if not mal.exists():
        shutil.copy(her / 'felles' / 'testmiljo.js', mal)

    galleri = rot / 'index.html'
    if galleri.exists():
        galleri.write_text(test_navn(sett_inn_skript(galleri.read_text(), '')))
    manifest = rot / 'manifest.webmanifest'
    if manifest.exists():
        m = json.loads(manifest.read_text())
        m['name'] = 'Test ' + m.get('name', '')
        m['short_name'] = 'Test ' + m.get('short_name', '')
        manifest.write_text(json.dumps(m, ensure_ascii=False, indent=2) + '\n')

    for app in sorted((rot / 'apps').iterdir()):
        if not app.is_dir():
            continue
        idx = app / 'index.html'
        if idx.exists():
            idx.write_text(test_navn(sett_inn_skript(idx.read_text(), '../../')))
        man = app / 'manifest.webmanifest'
        if man.exists():
            m = json.loads(man.read_text())
            for k in ('name', 'short_name'):
                if k in m and not m[k].startswith('Test '):
                    m[k] = 'Test ' + m[k]
            man.write_text(json.dumps(m, ensure_ascii=False, indent=2) + '\n')
        sw = app / 'sw.js'
        if sw.exists():
            s = sw.read_text()
            s = re.sub(r"const CACHE = '([^']*)-__VERSJON__'", rf"const CACHE = 'test.\1-{versjon}'", s)
            s = s.replace('__VERSJON__', versjon)
            if 'felles/testmiljo.js' not in s:
                s = s.replace('const FILER = [', "const FILER = ['../../felles/testmiljo.js', ", 1)
            sw.write_text(s)

    (rot / 'versjon.txt').write_text(versjon + '\n')
    print(f'Testmiljø laget i {rot} (versjon {versjon})')


if __name__ == '__main__':
    main()
