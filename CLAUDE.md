# Instruksjoner for Claude

Eieren skriver norsk og er ikke nødvendigvis utvikler. Svar på norsk, enkelt.

## Struktur
- `apps/<navn>/`: én selvstendig PWA per app (ingen byggesteg, ingen npm-avhengigheter).
- `apps/_mal/`: malen nye apper kopieres fra. Ikke publiser den som egen app i lista.
- `index.html` (rot): appgalleri. Legg til en `<li>` under `APPLISTE` for hver ny app.
- `felles/`: delt kode (Supabase-klient, `delt.js`, `oppsett.js`, SQL-oppsett).
- `verktoy/lag-ikoner.py <mappe> "<farge>" <bokstav>`: lager ikon.svg og PNG-ikoner.
- `.github/workflows/deploy.yml`: publiserer repoet til GitHub Pages ved push til `main`,
  og erstatter `__VERSJON__` i alle `sw.js` slik at mobiler henter nye versjoner.

## Ny app, sjekkliste
1. `cp -r apps/_mal apps/<navn>` (kebab-case, norske navn er fint, unngå æøå i mappenavn).
2. Oppdater tittel, `apple-mobile-web-app-title`, `theme-color` i `index.html` og
   `name`, `short_name`, `theme_color` i `manifest.webmanifest`. Bytt `--farge` i `style.css`.
3. Kjør ikonskriptet. Gi `CACHE` i `sw.js` et unikt prefiks (`'<navn>-__VERSJON__'`).
4. Legg nye filer til i `FILER`-lista i `sw.js` hvis appen får flere filer.
5. Hold appen uavhengig: ingen eksterne CDN-er; data i localStorage (eller IndexedDB).
   Delte/live data mellom brukere: bruk `felles/delt.js` (Supabase, se `felles/SUPABASE.md`).
   Last `../../felles/supabase.js`, `oppsett.js` og `delt.js` før `app.js`, legg dem i `FILER`
   i `sw.js`, og la appen virke lokalt når `Delt.erSattOpp()` er false. Eneste nøkkel i koden er
   den publiserbare i `felles/oppsett.js`; aldri secret key eller passord.
6. Inputfelter må ha font-size minst 16px (ellers zoomer iPhone).
7. Test lokalt med `python3 -m http.server` fra rotmappen, legg appen i galleriet, push til `main`.
