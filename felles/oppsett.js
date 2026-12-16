// Oppsett for delte data (Supabase). Se felles/SUPABASE.md.
// La feltene være tomme for å bruke appene bare lokalt på telefonen.
// Den publiserbare nøkkelen er laget for å ligge åpent i nettsider; den gir bare
// tilgang til funksjonene i felles/supabase-oppsett.sql.
(function () {
  const EKTE = {
    url: 'https://wqtjxgcxglqobmzpinrn.supabase.co',
    noekkel: 'sb_publishable_hYWYr4IROmVLkxnBKpMt4g_5iEi2wrQ',
  };
  // Testmiljøet (…/mobilapper/test/, se TESTMILJO.md) bruker en egen test-database,
  // så testing aldri rører de ekte dataene. Tomme felt = testversjonen lagrer bare
  // på telefonen. Bruk aldri den ekte databasen her.
  const TEST = {
    url: 'https://hklzeoscvoucevfsstuj.supabase.co',
    noekkel: 'sb_publishable_WrTmseuxF8aZT6F78Z8fFA_MEbqvBEL',
  };
  window.DELT_OPPSETT = window.TESTMILJO ? TEST : EKTE;
})();
