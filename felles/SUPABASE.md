# Felles data med Supabase (gratis)

Appene lagrer vanligvis alt på telefonen. For apper der flere skal se de samme
dataene live (som Hverdag), brukes en gratis Supabase-database.
Én database holder for alle appene dine.

## Oppsett (én gang, ca. 5 minutter)

1. Gå til https://supabase.com/dashboard/sign-up og logg inn med GitHub.
2. Trykk **New project**. Navn: `mobilapper`. Lag et databasepassord (lagre det et sted,
   du trenger det sjelden). Region: **Stockholm** eller **Frankfurt**. Trykk **Create**.
3. Når prosjektet er klart: åpne **SQL Editor** i menyen, lim inn hele innholdet i
   `felles/supabase-oppsett.sql` og trykk **Run**. Det skal stå «Success».
4. Finn to verdier og fyll dem inn i `felles/oppsett.js` (eller send dem til Claude):
   - **Project URL** (ser ut som `https://abcdefgh.supabase.co`): Project Settings → Data API
   - **Publishable key** (starter med `sb_publishable_`): Project Settings → API Keys

Den publiserbare nøkkelen er ment å ligge åpent i nettsider. **Secret key** og
databasepassordet skal aldri inn i koden.

## Godt å vite

- Gratisprosjekter settes på pause etter en uke uten bruk. Da logger du inn på
  supabase.com og trykker **Restore**. Appene virker lokalt i mellomtiden, og
  endringer sendes når databasen er i gang igjen.
- Alle med en delingslenke kan se og endre den lista. Lenken inneholder en lang,
  tilfeldig kode som ikke kan gjettes, men del den bare med folk du stoler på.

## For utviklere

`felles/delt.js` gir `Delt.erSattOpp()`, `Delt.nyId()` og
`Delt.koble(app, id, vedEndring, vedStatus)` → `{ hent, lagre, koblefra }`.
Data lagres i tabellen `delt_data` via funksjonene `hent_data`/`lagre_data`,
og endringer sendes live med Supabase Realtime Broadcast på kanalen `<app>:<id>`.
For apper laget som Claude-artefakter finnes `felles/rom-db.js`, som gir dem
`window.claude.use('db')` lagret i Supabase (se Hverdag).

## Husstander med kontoer (Hverdag)

Hverdag bruker ekte kontoer (e-post og passord via Supabase Auth) og husstander.
Kjør `felles/husstand-oppsett.sql` i SQL Editor (etter `supabase-oppsett.sql`).
I Supabase: **Authentication → URL Configuration**: sett *Site URL* til appens adresse
(f.eks. `https://theteefive.github.io/mobilapper/apps/hverdag/`) og legg den til under
*Redirect URLs*, så lenker for nytt passord åpner appen.

`felles/husstand-db.js` viser innlogging, «Lag ny husstand» og «Bli med med en kode»,
og gir appen `window.claude.use('db')` der dataene ligger i tabellen `husstand_data`,
låst med Row Level Security slik at bare medlemmer av husstanden ser dem.
Første gang tilbys det å flytte data fra den gamle rom-lenken inn i husstanden.

## Test-database

Testmiljøet (se `TESTMILJO.md`) bruker et eget gratis Supabase-prosjekt, `mobilapper-test`,
satt opp på samme måte som over (samme SQL-filer). URL og publiserbar nøkkel står under
`TEST` i `felles/oppsett.js`. Under *URL Configuration* i test-prosjektet brukes
test-adressene, f.eks. `https://theteefive.github.io/mobilapper/test/apps/hverdag/`.
Ny SQL kjøres i test-databasen først, og i den ekte når endringen publiseres.
