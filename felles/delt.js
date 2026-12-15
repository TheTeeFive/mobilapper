// Delte data mellom flere telefoner, med live-oppdatering.
// Bruk i en app (etter at felles/supabase.js og felles/oppsett.js er lastet):
//
//   if (Delt.erSattOpp()) {
//     const kobling = Delt.koble('min-app', id, (innhold) => { /* noen andre endret */ });
//     const innhold = await kobling.hent();
//     await kobling.lagre(nyttInnhold);
//   }
//
// id bør lages med Delt.nyId() og deles via lenke.
(function () {
  const oppsett = window.DELT_OPPSETT || {};
  let klient = null;

  function hentKlient() {
    if (!klient) klient = window.supabase.createClient(oppsett.url, oppsett.noekkel, {
      auth: { persistSession: false },
    });
    return klient;
  }

  function erSattOpp() {
    return Boolean(oppsett.url && oppsett.noekkel && window.supabase);
  }

  // Husker siste synk per app i localStorage, så Synkstatus-appen kan vise det.
  // Alle appene ligger på samme nettadresse og deler derfor localStorage.
  function merkSynk(app, info) {
    try {
      const alle = JSON.parse(localStorage.getItem('synk.status') || '{}');
      const forrige = alle[app] || {};
      alle[app] = { ...forrige, ...info, sjekket: Date.now(), ...(info.ok ? { sistOk: Date.now() } : {}) };
      localStorage.setItem('synk.status', JSON.stringify(alle));
    } catch { /* ignorer */ }
  }

  function nyId() {
    const b = crypto.getRandomValues(new Uint8Array(18));
    return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_');
  }

  function koble(app, id, vedEndring, vedStatus = () => {}) {
    const sb = hentKlient();
    const kanal = sb.channel(`${app}:${id}`, { config: { broadcast: { self: false } } });
    kanal
      .on('broadcast', { event: 'endret' }, ({ payload }) => vedEndring(payload))
      .subscribe((status) => vedStatus(status === 'SUBSCRIBED' ? 'live' : 'frakoblet'));

    return {
      async hent() {
        const { data, error } = await sb.rpc('hent_data', { p_app: app, p_id: id });
        merkSynk(app, { ok: !error, feil: error ? error.message : null });
        if (error) throw error;
        return data;
      },
      async lagre(innhold) {
        const { error } = await sb.rpc('lagre_data', { p_app: app, p_id: id, p_innhold: innhold });
        merkSynk(app, { ok: !error, feil: error ? error.message : null });
        if (error) throw error;
        kanal.send({ type: 'broadcast', event: 'endret', payload: innhold });
      },
      koblefra() { sb.removeChannel(kanal); },
    };
  }

  window.Delt = { erSattOpp, nyId, koble, merkSynk, klient: hentKlient };
})();
