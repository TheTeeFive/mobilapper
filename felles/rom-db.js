// Felles database for apper som opprinnelig ble laget som Claude-artefakter.
//
// Slike apper bruker `window.claude.use('db')` (samlinger og dokumenter med
// onSnapshot/set/delete/get) og `window.claude.use('user')`. Denne fila gir dem
// det samme grensesnittet, men lagrer i din egen Supabase-database. Appen
// trenger derfor ingen endringer i koden sin, og virker uten Claude.
//
// Data deles i et «rom»: alle telefoner som har samme rom-id ser de samme dataene.
// Første telefon lager rommet; andre blir med via en lenke (#rom=<id>).
//
// Bruk i en app:
//   <html data-app="hverdag" data-lokal="hverdag.v1">   (data-lokal: prefiks for
//        appens egne localStorage-nøkler, tømmes når man blir med i et annet rom)
//   <script src="../../felles/supabase.js"></script>
//   <script src="../../felles/oppsett.js"></script>
//   <script src="../../felles/delt.js"></script>
//   <script src="../../felles/rom-db.js"></script>
//   Et element med attributtet data-rom-del blir en «Inviter»-knapp.
(function () {
  if (!window.Delt || !Delt.erSattOpp()) return; // ikke satt opp: appen kjører lokalt

  const html = document.documentElement;
  const APP = html.dataset.app;
  const LOKAL = html.dataset.lokal || '';
  if (!APP) return;
  const ROM_NOKKEL = 'rom.' + APP;

  function tomLokaleData() {
    for (const k of Object.keys(localStorage)) {
      if ((LOKAL && k.startsWith(LOKAL)) || k.startsWith('romdb.' + APP + '.')) localStorage.removeItem(k);
    }
  }

  // ----- Rom: bli med via lenke, eller lag et nytt -----
  let rom = localStorage.getItem(ROM_NOKKEL);
  let kilde = location.hash;
  // Appen lagt på hjemskjermen har egen lagring og ingen adressefelt. Første gang
  // spør vi derfor om en invitasjons- eller importlenke som kan limes inn.
  const frittstaende = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  if (!rom && !kilde && frittstaende) {
    const svar = prompt('Har du fått en invitasjonslenke (eller importlenke) til ' + (document.title || 'appen') + '? Lim den inn her. Trykk Avbryt for å starte en helt ny.');
    const h = svar && svar.trim().match(/#(rom|import)=[\w-]+/);
    if (h) kilde = h[0];
  }
  const treff = kilde.match(/^#rom=([\w-]{20,})$/);
  if (/^#(rom|import)=/.test(location.hash)) history.replaceState(null, '', location.pathname);
  if (treff) {
    if (treff[1] !== rom) {
      const ok = !rom || confirm('Vil du bli med i den felles appen? Det som ligger på denne telefonen nå, byttes ut med det dere deler.');
      if (ok) { tomLokaleData(); rom = treff[1]; localStorage.setItem(ROM_NOKKEL, rom); }
    }
  }
  if (!rom) { rom = Delt.nyId(); localStorage.setItem(ROM_NOKKEL, rom); }

  // Engangsimport av gamle data: #import=<base64url av [[sti, verdi], ...]>
  let importer = null;
  const imp = kilde.match(/^#import=([\w-]+)$/);
  if (imp) {
    try {
      const b64 = imp[1].replace(/-/g, '+').replace(/_/g, '/');
      const tekst = new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));
      const par = JSON.parse(tekst);
      if (Array.isArray(par) && confirm(`Hente inn ${par.length} ting fra den gamle appen? Det som finnes fra før med samme navn, byttes ut.`)) {
        tomLokaleData();
        importer = par;
      }
    } catch { alert('Importlenken var ødelagt.'); }
  }

  // ----- Lokal kopi og utboks (endringer som ikke er sendt ennå) -----
  const sb = Delt.klient();
  const CACHE = `romdb.${APP}.cache.${rom}`;
  const UTBOKS = `romdb.${APP}.ut.${rom}`;
  let cache = JSON.parse(localStorage.getItem(CACHE) || '{}');
  let ut = JSON.parse(localStorage.getItem(UTBOKS) || '{}');
  if (importer) for (const [sti, verdi] of importer) { cache[sti] = verdi; ut[sti] = verdi; }
  let fraServer = false;
  const lyttere = [];

  const lagreLokalt = () => {
    try {
      localStorage.setItem(CACHE, JSON.stringify(cache));
      localStorage.setItem(UTBOKS, JSON.stringify(ut));
    } catch { /* full lagring */ }
  };
  lagreLokalt();

  const settStatus = (tekst) => { const el = document.getElementById('status'); if (el) el.textContent = tekst; };
  const antallUt = () => Object.keys(ut).length;

  function lagSnapshot(l) {
    const meta = { fromCache: !fraServer };
    if (l.type === 'doc') {
      const v = cache[l.sti];
      return { exists: v != null, data: () => (v == null ? undefined : structuredClone(v)), metadata: meta };
    }
    const pre = l.sti + '/';
    const docs = Object.entries(cache)
      .filter(([sti, v]) => v != null && sti.startsWith(pre) && !sti.slice(pre.length).includes('/'))
      .map(([sti, v]) => ({ id: sti.slice(pre.length), data: () => structuredClone(v) }));
    return { docs, empty: !docs.length, size: docs.length, metadata: meta };
  }

  function varsle(stier) {
    for (const l of lyttere) {
      const treffer = !stier || stier.some((s) => (l.type === 'doc' ? s === l.sti : s.startsWith(l.sti + '/')));
      if (treffer) try { l.cb(lagSnapshot(l)); } catch (e) { console.error(e); }
    }
  }

  // ----- Snakke med databasen -----
  async function sendUtboks() {
    for (const [sti, verdi] of Object.entries(ut)) {
      const id = rom + '/' + sti;
      const { error } = verdi == null
        ? await sb.rpc('slett_data', { p_app: APP, p_id: id })
        : await sb.rpc('lagre_data', { p_app: APP, p_id: id, p_innhold: verdi });
      if (error) throw error;
      if (JSON.stringify(ut[sti]) === JSON.stringify(verdi)) delete ut[sti];
    }
    lagreLokalt();
  }

  let synker = null;
  function synk() {
    if (synker) return synker;
    synker = (async () => {
      try {
        await sendUtboks();
        const { data, error } = await sb.rpc('liste_data', { p_app: APP, p_prefiks: rom + '/' });
        if (error) throw error;
        const ny = {};
        for (const r of data || []) ny[r.id.slice(rom.length + 1)] = r.innhold;
        for (const [sti, verdi] of Object.entries(ut)) ny[sti] = verdi; // egne usendte endringer vinner
        cache = ny;
        fraServer = true;
        lagreLokalt();
        varsle(null);
        Delt.merkSynk(APP, { ok: true, feil: null, venter: antallUt(), live: kanalLive });
      } catch (e) {
        Delt.merkSynk(APP, { ok: false, feil: String(e && e.message || e), venter: antallUt(), live: kanalLive });
        settStatus(navigator.onLine ? 'Får ikke kontakt med databasen. Endringer lagres og sendes senere.' : 'Uten nett. Endringer lagres og sendes senere.');
      } finally {
        synker = null;
      }
    })();
    return synker;
  }

  let sendTimer = 0;
  function planleggSending() {
    clearTimeout(sendTimer);
    sendTimer = setTimeout(async () => {
      try {
        await sendUtboks();
        Delt.merkSynk(APP, { ok: true, feil: null, venter: antallUt(), live: kanalLive });
      } catch (e) {
        Delt.merkSynk(APP, { ok: false, feil: String(e && e.message || e), venter: antallUt(), live: kanalLive });
        settStatus('Ikke sendt ennå. Prøver igjen når du har nett.');
      }
    }, 400);
  }

  // Live: endringer sendes direkte til andre telefoner som har appen åpen.
  let kanalLive = false;
  const kanal = sb.channel(`${APP}:${rom}`, { config: { broadcast: { self: false } } });
  kanal
    .on('broadcast', { event: 'd' }, ({ payload }) => {
      const stier = [];
      for (const [sti, verdi] of payload || []) {
        if (ut[sti] !== undefined) continue; // vi har en egen usendt endring her
        if (verdi == null) delete cache[sti]; else cache[sti] = verdi;
        stier.push(sti);
      }
      lagreLokalt();
      if (stier.length) varsle(stier);
    })
    .subscribe((s) => {
      const var_ = kanalLive;
      kanalLive = s === 'SUBSCRIBED';
      if (kanalLive && !var_) synk(); // hent det vi gikk glipp av mens vi var frakoblet
    });

  function skriv(sti, verdi) {
    if (verdi == null) delete cache[sti]; else cache[sti] = verdi;
    ut[sti] = verdi == null ? null : verdi;
    lagreLokalt();
    if (kanalLive) kanal.send({ type: 'broadcast', event: 'd', payload: [[sti, verdi == null ? null : verdi]] });
    planleggSending();
    return Promise.resolve();
  }

  const rens = (o) => JSON.parse(JSON.stringify(o)); // fjerner undefined, som JSON-databaser ikke tar

  // ----- Grensesnittet appen forventer -----
  const db = {
    collection(sti) {
      return {
        onSnapshot(cb) {
          const l = { type: 'col', sti, cb };
          lyttere.push(l);
          setTimeout(() => cb(lagSnapshot(l)), 0);
          return () => lyttere.splice(lyttere.indexOf(l), 1);
        },
        async get() { if (!fraServer) await Promise.race([synk(), new Promise((r) => setTimeout(r, 5000))]); return lagSnapshot({ type: 'col', sti }); },
        doc: (id) => db.doc(sti + '/' + id),
      };
    },
    doc(sti) {
      return {
        onSnapshot(cb) {
          const l = { type: 'doc', sti, cb };
          lyttere.push(l);
          setTimeout(() => cb(lagSnapshot(l)), 0);
          return () => lyttere.splice(lyttere.indexOf(l), 1);
        },
        async get() { if (!fraServer) await Promise.race([synk(), new Promise((r) => setTimeout(r, 5000))]); return lagSnapshot({ type: 'doc', sti }); },
        set: (v) => skriv(sti, rens(v)),
        update: (v) => skriv(sti, rens({ ...(cache[sti] || {}), ...v })),
        delete: () => skriv(sti, null),
      };
    },
  };

  let enhet = localStorage.getItem('romdb.enhet');
  if (!enhet) { enhet = Delt.nyId(); localStorage.setItem('romdb.enhet', enhet); }
  const bruker = { id: async () => enhet };

  window.claude = { use: async (navn) => (navn === 'db' ? db : navn === 'user' ? bruker : null) };

  // Synk når appen åpnes igjen, når nettet kommer tilbake, og jevnlig.
  addEventListener('online', synk);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) synk(); });
  setInterval(() => { if (antallUt()) synk(); }, 20000);
  setTimeout(synk, 0);

  // «Inviter»-knapp: deler en lenke som kobler andre til samme rom.
  document.addEventListener('click', async (e) => {
    if (!e.target.closest('[data-rom-del]')) return;
    const url = `${location.origin}${location.pathname}#rom=${rom}`;
    const tekst = 'Bli med i ' + (document.title || 'appen') + ' sammen med meg:';
    try {
      if (navigator.share) await navigator.share({ title: document.title, text: tekst, url });
      else { await navigator.clipboard.writeText(url); alert('Lenken er kopiert. Send den til den du vil dele med.'); }
    } catch { /* avbrutt */ }
  });
})();
