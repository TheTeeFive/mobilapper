# Instruksjoner for Claude

Eieren skriver norsk og er ikke nødvendigvis utvikler. Svar på norsk, enkelt.

## Struktur
- `apps/<navn>/`: én selvstendig PWA per app (ingen byggesteg, ingen npm-avhengigheter).
- `apps/_mal/`: malen nye apper kopieres fra. Ikke publiser den som egen app i lista.
- `index.html` (rot): appgalleri. Legg til en `<li>` under `APPLISTE` for hver ny app.
- `apps.json` (rot): appregister som Synkstatus leser. Legg til hver ny app her (`delt: true` hvis den synker).
- `felles/`: delt kode (Supabase-klient, `delt.js`, `oppsett.js`, SQL-oppsett).
- `verktoy/lag-ikoner.py <mappe> "<farge>" <bokstav>`: lager ikon.svg og PNG-ikoner.
- `.github/workflows/deploy.yml`: publiserer repoet til GitHub Pages ved push til `main`,
  og erstatter `__VERSJON__` i alle `sw.js` slik at mobiler henter nye versjoner.
  Grenen `test` publiseres samtidig til `/test/` med egne testdata og 🐞-logg (se `TESTMILJO.md`).

## Testmiljø
- Les `TESTMILJO.md`. Sjekk endringer med `node verktoy/sjekk-apper.js [app-id]` før push.
- Større endringer: legg dem på grenen `test` først (merge `origin/main` inn i `test`, aldri force-push),
  be Tim prøve på `https://theteefive.github.io/mobilapper/test/apps/<navn>/`, og push til `main`
  når han sier ok. Små, trygge endringer kan gå rett til `main`.
- Testversjonen bruker test-databasen (`TEST` i `felles/oppsett.js`), aldri den ekte.
  Ny SQL kjøres i test-databasen først, så i den ekte (via Supabase-tråden).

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
   Kall `Delt.merkSynk(app, {ok, venter})` etter synk, så Synkstatus kan vise det.
   Apper som er laget som Claude-artefakter (`window.claude.use('db')`): ikke skriv dem om.
   Legg `data-app`/`data-lokal` på `<html>` og last `felles/rom-db.js` (se toppen av fila).
   Hent artefaktens HTML med read_file (paths) til disk, ikke ved å skrive den av.
   Ingen eksterne fonter: last ned og legg fonten i app-mappa.
6. Inputfelter må ha font-size minst 16px (ellers zoomer iPhone). Appen må åpne i fullskjerm fra
   hjemskjermen: behold `display: standalone`, `start_url`/`scope` = `./` og apple-meta-taggene fra
   malen, og ikke lenk til sider utenfor app-mappa (da åpnes nettleseren).
7. Last `../../felles/oppdater.js` (henter ny versjon automatisk; malen gjør det allerede).
8. Test lokalt med `node verktoy/sjekk-apper.js <navn>` (og `python3 -m http.server` fra rotmappen),
   legg appen i galleriet, push til `test` for at Tim kan prøve, og til `main` når han sier ok.
