# Mine apper

Her bor alle appene mine. Hver app er en liten web-app (PWA) som kan installeres
på mobilen rett fra nettleseren, virker uten nett, og kan deles med hvem som helst
ved å sende en lenke. Alt er gratis og kjører uavhengig av AI.

**Adresse:** `https://<ditt-github-brukernavn>.github.io/mobilapper/`

## Slik fungerer det

1. Hver app ligger i sin egen mappe under `apps/` (f.eks. `apps/hverdag/`).
2. Når noe endres på `main`-grenen, publiserer GitHub automatisk alt til GitHub Pages
   (se fanen **Actions** i repoet). Det tar 1–2 minutter.
3. Appen ligger da på `https://<brukernavn>.github.io/mobilapper/apps/<appnavn>/`.

## Lage en ny app

Enklest: be Claude i prosjektet om det, for eksempel
*«Lag en app som holder styr på treningsøktene mine»*. Claude kopierer malen,
bygger appen, og publiserer den.

Vil du gjøre det selv:

1. Kopier mappen `apps/_mal` til `apps/<nytt-navn>` (små bokstaver, ingen mellomrom).
2. Endre navn og farge i `index.html` og `manifest.webmanifest`.
3. Lag ikoner: `python3 verktoy/lag-ikoner.py apps/<nytt-navn> "#e11d48" T`
4. Skriv appen i `index.html`, `app.js` og `style.css`.
5. Legg til appen i lista i `index.html` i rotmappen.
6. Lagre endringene til `main` (commit + push). Ferdig.

## Testmiljø

Alle appene finnes også i en testutgave på `https://theteefive.github.io/mobilapper/test/`,
med egne testdata, egen test-database og en 🐞-knapp som viser feil. Der prøver du nye ting
før de kommer i de ekte appene. Se [TESTMILJO.md](TESTMILJO.md).

## Installere på mobilen

- **iPhone:** Åpne lenken i **Safari** → Del-knappen → «Legg til på Hjem-skjerm».
- **Android:** Åpne lenken i **Chrome** → menyen ⋮ → «Installer app».

Appen får da eget ikon og åpner i fullskjerm, akkurat som en vanlig app.

## Dele med andre

Send lenken til appen. Mottakeren åpner den og kan installere den på samme måte.

Vanligvis har hver person sine **egne data** på sin egen telefon. Apper som skal
deles live (som Hverdag) bruker en gratis Supabase-database: med «Inviter» får alle
med lenken de samme dataene, og endringer vises med en gang. Appen **Synkstatus**
viser om synkingen virker.
Oppsettet står i [felles/SUPABASE.md](felles/SUPABASE.md).

## Om data og sikkerhet

- Repoet må være **offentlig** for gratis GitHub Pages, så ikke legg passord eller
  hemmeligheter i koden. Dataene du skriver inn ligger på telefonen, og for felles
  lister også i din egen Supabase-database (ikke i repoet).
- Sletter du nettleserdata for siden, forsvinner appens data.

## Hvorfor ikke App Store / Google Play?

Det krever utviklerkonto (Apple ca. 1000 kr/år), godkjenning og mer verktøy.
Web-apper dekker det meste for personlig bruk og deling med venner.
Trenger en app noe web ikke kan (f.eks. visse sensorer), kan den bygges om senere.
