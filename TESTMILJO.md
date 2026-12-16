# Testmiljø

Alle appene finnes i to utgaver:

| | Adresse | Data |
|---|---|---|
| **Ekte** | `https://theteefive.github.io/mobilapper/` | den ekte databasen |
| **Test** | `https://theteefive.github.io/mobilapper/test/` | egen test-database og egne testdata på telefonen |

Testversjonen er til for å prøve nye ting før de når de ekte appene, og for å finne feil.

## Slik kjenner du igjen testversjonen

- Oransje stripe øverst og en oransje **🐞 TEST**-knapp nederst til høyre
  (knappen kan dras opp eller ned hvis den ligger i veien).
- Knappen blir **rød med et tall** når noe har gått galt.
- På hjemskjermen heter den «Test Hverdag», «Test Synkstatus» osv.

## 🐞-knappen (feilsøking)

Trykk på knappen for å se hva som skjer i appen: feil, advarsler og nettverkskall som
mislyktes, i tillegg til hvilken versjon og database appen bruker.

- **Kopier logg**: kopierer alt, så du kan lime det inn til Claude når noe er rart.
- **Bare feil og advarsler**: skjuler vanlige meldinger.
- **Slett testdata og start på nytt**: tømmer testversjonen på denne telefonen
  (de ekte appene blir ikke rørt).

## Teste med flere brukere

I 🐞-panelet kan du bytte mellom **Bruker 1**, **Bruker 2** osv. (trykk **+ Ny** for flere).
Hver testbruker har sin egen innlogging og sine egne data på telefonen, så du kan for eksempel
logge inn som deg selv som Bruker 1 og som «Karoline» som Bruker 2, og se at endringer synker.

- Bytt bruker i panelet: appen lastes inn på nytt som den andre brukeren.
- **Side om side** (i nettleseren, på PC eller mobil): trykk «Åpne en annen bruker i ny fane».
  Da kan du ha én fane per bruker og se endringer komme live.
- Knappen viser hvem du er nå (f.eks. «🐞 TEST · B2»).
- I test-databasen trenger hver testbruker en egen konto (egen e-post). E-postbekreftelse er
  slått av der, så e-postene trenger ikke være ekte, f.eks. `bruker2@test.no`.

## Testdata er skilt fra ekte data

- Alt testversjonen lagrer på telefonen får et eget merke (`test:`), så den verken ser
  eller endrer dataene i de ekte appene, selv om de ligger på samme nettadresse.
- Testversjonen bruker en egen Supabase-database (satt i `TEST` i `felles/oppsett.js`).
  Er den ikke fylt inn, lagrer testversjonen bare på telefonen. Den ekte databasen
  brukes aldri i test.
- I test-databasen lager du egne testkontoer og testhusstander.

## Slik flyter en endring

1. Claude lager endringen og sjekker den automatisk med `node verktoy/sjekk-apper.js`.
2. Claude legger den på grenen **`test`**. Etter 1–2 minutter ligger den på test-adressen.
3. Du prøver den på telefonen.
4. Når du sier at den er god, legger Claude den på **`main`**, og den kommer i de ekte appene.

Små, trygge endringer kan fortsatt gå rett til `main` hvis du ber om det.

## For Claude / utviklere

- `felles/testmiljo.js` legges inn automatisk som første skript i galleriet og hver app
  i testversjonen (av `verktoy/lag-testmiljo.py`, kjørt av `.github/workflows/deploy.yml`).
  Appene trenger ingen endringer for å virke i test, heller ikke nye apper.
  Den setter `window.TESTMILJO = true`, legger `test:` (testbruker 1) eller `test:b<n>:`
  (testbruker n, valgt i panelet eller med `?bruker=n` i adressen) foran alle localStorage-nøkler,
  fanger `console`, `error`, `unhandledrejection` og mislykkede `fetch`, og viser 🐞-panelet.
  `Testlogg.skriv(...)` skriver en egen linje i loggen.
- Kode som må oppføre seg annerledes i test kan sjekke `window.TESTMILJO`.
- Service workere i test får cache-navnet `test.<app>-<versjon>`. Service workere sletter
  bare sine egne gamle cacher (`PREFIKS` i `sw.js`), så test og ekte ikke ødelegger for hverandre.
- Publisering: et push til `test` starter publiseringen fra `main`, som legger `main` i roten
  og `test`-grenen i `test/`. Finnes ikke `test`-grenen, blir test en kopi av `main`.
- Legge en endring ut til test (ikke bruk force-push, flere tråder kan teste samtidig):
  ```sh
  git fetch origin main test
  git checkout -B test origin/test
  git merge --no-edit origin/main      # hold test oppdatert med de ekte appene
  git merge --no-edit <din-gren>       # eller cherry-pick commitene dine
  git push origin test
  ```
  Når Tim har godkjent: legg de samme commitene på `main` som vanlig.
- Sjekk lokalt før push: `node verktoy/sjekk-apper.js [app-id]` åpner appene som på en
  iPhone, skriver ut feil fra 🐞-loggen og lagrer skjermbilder i `/tmp/sjekk-apper/`.
- Trenger test-databasen ny SQL, skal den kjøres i **både** test- og den ekte databasen
  (test først). Det håndteres i Supabase-tråden.
