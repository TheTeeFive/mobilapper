// Husstand: innlogging med e-post og passord, husstander med invitasjonskode, og
// det samme `window.claude.use('db')`-grensesnittet som rom-db.js. Dataene tilhører
// husstanden og er låst med tilgangsregler i databasen (se husstand-oppsett.sql).
//
// Bruk i en app (i stedet for rom-db.js):
//   <html data-app="hverdag" data-lokal="hverdag.v1">
//   <script src="../../felles/supabase.js"></script>
//   <script src="../../felles/oppsett.js"></script>
//   <script src="../../felles/delt.js"></script>
//   <script src="../../felles/husstand-db.js"></script>
//
// Gir window.Husstand med:
//   aktiv, info() → { id, navn, kode, meg: { id, navn, epost, appBruker, rolle } }
//   medlemmer() → [{ bruker_id, navn, app_bruker, rolle }], hentMedlemmer()
//   settAppBruker(u), visPanel(), loggUt()
// og sender hendelsen 'husstand' på window når noe endrer seg.
// Et element med data-husstand åpner husstandspanelet (kode, medlemmer, personvern).
(function () {
  if (!window.Delt || !Delt.erSattOpp()) return; // ikke satt opp: appen kjører lokalt
  const html = document.documentElement;
  const APP = html.dataset.app;
  const LOKAL = html.dataset.lokal || '';
  if (!APP) return;
  const TITTEL = document.title || 'appen';
  const opp = window.DELT_OPPSETT;
  const sb = window.supabase.createClient(opp.url, opp.noekkel, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'husstand.auth' },
  });

  const les = (k, f) => { try { return JSON.parse(localStorage.getItem(k)) ?? f; } catch { return f; } };
  const skrivLS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* full */ } };
  const VALGT = 'husstand.valgt';
  const MEDL = 'husstand.medlemmer';
  let valgt = les(VALGT, null); // { id, navn, kode, bruker, epost, mittNavn, appBruker, rolle }
  let medlemmer = les(MEDL, []);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const varsleApp = () => dispatchEvent(new Event('husstand'));
  const fmtKode = (k) => (k || '').replace(/^(.{3})(.{3})$/, '$1-$2');

  // ---------- Utseende ----------
  const stil = document.createElement('style');
  stil.textContent = `
  #hs{position:fixed;inset:0;z-index:9000;overflow:auto;display:flex;flex-direction:column;padding:calc(env(safe-area-inset-top) + 24px) 18px calc(env(safe-area-inset-bottom) + 24px);
    background:linear-gradient(160deg,var(--hs-g1,#6d2f66) 0%,var(--hs-g2,#a8396f) 55%,var(--hs-g3,#ff7a59) 100%);color:#fff;font:16px/1.45 Nunito,system-ui,sans-serif}
  #hs::before,#hs::after{content:"";position:fixed;border-radius:50%;pointer-events:none}
  #hs::before{width:260px;height:260px;right:-80px;top:-90px;background:var(--hs-g3,#ff7a59);opacity:.25}
  #hs::after{width:200px;height:200px;left:-70px;bottom:-60px;background:#f5b83d;opacity:.18}
  #hs .bx{position:relative;z-index:1;width:min(400px,100%);display:grid;gap:12px;margin:auto}
  #hs h1{margin:0;font-size:40px;font-weight:900;line-height:1.05}
  #hs h2{margin:0;font-size:22px;font-weight:900}
  #hs p{margin:0;opacity:.92}
  #hs .kort{background:rgba(255,255,255,.14);border-radius:24px;padding:16px;display:grid;gap:10px}
  #hs input{font:inherit;font-size:17px;width:100%;min-height:50px;border-radius:16px;border:0;padding:0 16px;background:#fff;color:#2b1a2a}
  #hs button{font:inherit;font-weight:800;min-height:50px;border-radius:16px;border:0;padding:0 16px;cursor:pointer;background:rgba(255,255,255,.2);color:#fff}
  #hs button.pri{background:#fff;color:var(--hs-farge,#6d2f66)}
  #hs button.lenke{background:none;min-height:40px;text-decoration:underline;opacity:.9}
  #hs .feil{color:#fff;background:rgba(209,52,58,.85);border-radius:12px;padding:8px 12px;font-weight:700}
  #hs .feil:empty{display:none}
  #hs .seg{display:grid;grid-template-columns:1fr 1fr;background:rgba(255,255,255,.14);border-radius:16px;padding:4px;gap:4px}
  #hs .seg button{min-height:42px;background:none}#hs .seg button[aria-pressed=true]{background:#fff;color:var(--hs-farge,#6d2f66)}
  #hs .kode{font-size:38px;font-weight:900;letter-spacing:.12em;text-align:center;background:#fff;color:var(--hs-farge,#6d2f66);border-radius:18px;padding:10px}
  #hs small{opacity:.8;font-size:13px}
  #hs .rad{display:flex;gap:8px}#hs .rad>*{flex:1}
  #hs .med{display:flex;align-items:center;gap:10px;font-weight:800}
  #hs .med i{width:32px;height:32px;border-radius:50%;display:grid;place-items:center;background:#fff;color:var(--hs-farge,#6d2f66);font-style:normal;font-weight:900}
  #hs .lukk{position:absolute;z-index:2;right:0;top:-6px;min-height:40px;width:40px;padding:0;border-radius:50%;font-size:22px}
  #hs[hidden]{display:none}
  #hs h1,#hs h2,#hs p{opacity:1}`;
  document.head.appendChild(stil);

  let rot = null;
  function vis(innhold) {
    if (!rot) { rot = document.createElement('div'); rot.id = 'hs'; (document.body || html).appendChild(rot); }
    rot.hidden = false;
    rot.innerHTML = `<div class="bx">${innhold}</div>`;
    const f = rot.querySelector('input'); if (f && !matchMedia('(pointer:coarse)').matches) f.focus();
    return rot;
  }
  function skjul() { if (rot) { rot.hidden = true; rot.innerHTML = ''; } }
  const feilTekst = (e) => {
    const m = String((e && (e.message || e.error_description)) || e || '');
    if (/Invalid login credentials/i.test(m)) return 'Feil e-post eller passord.';
    if (/already registered|already been registered/i.test(m)) return 'Det finnes allerede en konto med den e-posten. Logg inn i stedet.';
    if (/Password should be at least/i.test(m)) return 'Passordet må ha minst 6 tegn.';
    if (/Email not confirmed/i.test(m)) return 'Du må bekrefte e-posten først. Sjekk innboksen din.';
    if (/valid email|invalid format|Unable to validate email/i.test(m)) return 'Sjekk at e-postadressen er riktig.';
    if (/rate limit|security purposes/i.test(m)) return 'For mange forsøk. Vent litt og prøv igjen.';
    if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'Får ikke kontakt. Sjekk nettet og prøv igjen.';
    return m || 'Noe gikk galt. Prøv igjen.';
  };
  const travel = (knapp, på) => { if (knapp) { knapp.disabled = på; knapp.style.opacity = på ? '.6' : ''; } };

  // ---------- Innlogging ----------
  function visInnlogging(modus = 'inn', melding = '') {
    const ny = modus === 'ny', gammel = ny && !!localStorage.getItem('rom.' + APP);
    const r = vis(`
      <h1>${esc(TITTEL)}</h1>
      <p>${gammel ? `${esc(TITTEL)} har fått egne kontoer. Lag en konto én gang, så kan du ta med alt dere har lagt inn.` : ny ? 'Lag en konto. Etterpå lager du en husstand eller blir med i en med en kode.' : 'Logg inn for å se husstanden din.'}</p>
      <div class="seg"><button type="button" data-m="inn" aria-pressed="${!ny}">Logg inn</button><button type="button" data-m="ny" aria-pressed="${ny}">Lag konto</button></div>
      <form class="kort" id="hsF">
        ${ny ? '<input id="hsNavn" autocomplete="given-name" placeholder="Fornavnet ditt" aria-label="Fornavn" required maxlength="60">' : ''}
        <input id="hsE" type="email" autocomplete="email" inputmode="email" placeholder="E-post" aria-label="E-post" required>
        <input id="hsP" type="password" autocomplete="${ny ? 'new-password' : 'current-password'}" placeholder="${ny ? 'Lag et passord (minst 6 tegn)' : 'Passord'}" aria-label="Passord" required minlength="6">
        <div class="feil" role="alert" id="hsErr">${esc(melding)}</div>
        <button class="pri" id="hsB">${ny ? 'Lag konto' : 'Logg inn'}</button>
        ${ny ? '' : '<button type="button" class="lenke" id="hsGlemt">Glemt passordet?</button>'}
      </form>
      ${ny ? '<small>Vi lagrer e-posten, fornavnet ditt og det dere legger inn i appen. Bare de i husstanden din kan se dataene.</small>' : ''}`);
    r.querySelectorAll('[data-m]').forEach((b) => (b.onclick = () => visInnlogging(b.dataset.m)));
    const glemt = r.querySelector('#hsGlemt');
    if (glemt) glemt.onclick = async () => {
      const e = r.querySelector('#hsE').value.trim();
      const err = r.querySelector('#hsErr');
      if (!e) { err.textContent = 'Skriv e-posten din først, og trykk så «Glemt passordet?» igjen.'; return; }
      travel(glemt, true);
      const { error } = await sb.auth.resetPasswordForEmail(e, { redirectTo: location.origin + location.pathname });
      travel(glemt, false);
      err.textContent = error ? feilTekst(error) : '';
      if (!error) visMelding('Sjekk e-posten din', `Vi har sendt en lenke til ${esc(e)}. Åpne den på denne telefonen for å lage et nytt passord.`, () => visInnlogging('inn'));
    };
    r.querySelector('#hsF').onsubmit = async (ev) => {
      ev.preventDefault();
      const e = r.querySelector('#hsE').value.trim(), p = r.querySelector('#hsP').value;
      const err = r.querySelector('#hsErr'), b = r.querySelector('#hsB');
      err.textContent = ''; travel(b, true);
      try {
        if (ny) {
          const navn = r.querySelector('#hsNavn').value.trim();
          const { data, error } = await sb.auth.signUp({ email: e, password: p, options: { data: { navn }, emailRedirectTo: location.origin + location.pathname } });
          if (error) throw error;
          if (!data.session) { visMelding('Bekreft e-posten din', `Vi har sendt en lenke til ${esc(e)}. Trykk på den, og logg så inn her.`, () => visInnlogging('inn')); return; }
          await etterInnlogging(data.session.user);
        } else {
          const { data, error } = await sb.auth.signInWithPassword({ email: e, password: p });
          if (error) throw error;
          await etterInnlogging(data.user);
        }
      } catch (x) { err.textContent = feilTekst(x); travel(b, false); }
    };
  }

  function visMelding(tittel, tekst, videre) {
    const r = vis(`<h1>${esc(TITTEL)}</h1><div class="kort"><h2>${esc(tittel)}</h2><p>${tekst}</p><button class="pri" id="hsOk">OK</button></div>`);
    r.querySelector('#hsOk').onclick = videre;
  }

  function visNyttPassord() {
    const r = vis(`<h1>${esc(TITTEL)}</h1><form class="kort" id="hsF"><h2>Lag et nytt passord</h2>
      <input id="hsP" type="password" autocomplete="new-password" placeholder="Nytt passord (minst 6 tegn)" aria-label="Nytt passord" required minlength="6">
      <div class="feil" role="alert" id="hsErr"></div><button class="pri" id="hsB">Lagre passordet</button></form>`);
    r.querySelector('#hsF').onsubmit = async (ev) => {
      ev.preventDefault();
      const b = r.querySelector('#hsB'); travel(b, true);
      const { data, error } = await sb.auth.updateUser({ password: r.querySelector('#hsP').value });
      if (error) { r.querySelector('#hsErr').textContent = feilTekst(error); travel(b, false); return; }
      await etterInnlogging(data.user);
    };
  }

  const navnFra = (user) => (user.user_metadata && user.user_metadata.navn) || (user.email || '').split('@')[0];

  // ---------- Husstand ----------
  async function etterInnlogging(user) {
    vis(`<h1>${esc(TITTEL)}</h1><p>Henter husstanden din…</p>`);
    const { data, error } = await sb.from('husstand_medlem')
      .select('husstand_id, navn, app_bruker, rolle, husstand(id, navn, kode)')
      .eq('bruker_id', user.id).order('lagt_til');
    if (error) { visMelding('Noe gikk galt', esc(feilTekst(error)), () => etterInnlogging(user)); return; }
    if (data && data.length) {
      const m = data[0];
      return aapne({ id: m.husstand_id, navn: m.husstand.navn, kode: m.husstand.kode, bruker: user.id, epost: user.email, mittNavn: m.navn, appBruker: m.app_bruker, rolle: m.rolle });
    }
    visHusstandValg(user);
  }

  function visHusstandValg(user, modus = '') {
    const navn = navnFra(user);
    if (modus === 'ny') {
      const r = vis(`<h1>Ny husstand</h1><form class="kort" id="hsF">
        <p>Gi husstanden et navn, for eksempel «${esc(navn)} og Kari» eller «Storgata 5».</p>
        <input id="hsH" placeholder="Navn på husstanden" aria-label="Navn på husstanden" required maxlength="80">
        <div class="feil" role="alert" id="hsErr"></div>
        <button class="pri" id="hsB">Lag husstand</button><button type="button" class="lenke" id="hsTil">Tilbake</button></form>`);
      r.querySelector('#hsTil').onclick = () => visHusstandValg(user);
      r.querySelector('#hsF').onsubmit = async (ev) => {
        ev.preventDefault();
        const b = r.querySelector('#hsB'); travel(b, true);
        const { data, error } = await sb.rpc('lag_husstand', { p_navn: r.querySelector('#hsH').value.trim(), p_mitt_navn: navn });
        if (error || !data || !data[0]) { r.querySelector('#hsErr').textContent = feilTekst(error); travel(b, false); return; }
        const h = data[0];
        aapne({ id: h.id, navn: h.navn, kode: h.kode, bruker: user.id, epost: user.email, mittNavn: navn, appBruker: null, rolle: 'eier' }, true);
      };
      return;
    }
    if (modus === 'kode') {
      const r = vis(`<h1>Bli med</h1><form class="kort" id="hsF">
        <p>Skriv inn koden du har fått fra noen i husstanden. De finner den i menyen under «Husstand».</p>
        <input id="hsK" placeholder="ABC-123" aria-label="Kode" required autocapitalize="characters" autocomplete="off" style="text-align:center;font-size:24px;font-weight:900;letter-spacing:.1em">
        <div class="feil" role="alert" id="hsErr"></div>
        <button class="pri" id="hsB">Bli med</button><button type="button" class="lenke" id="hsTil">Tilbake</button></form>`);
      r.querySelector('#hsTil').onclick = () => visHusstandValg(user);
      r.querySelector('#hsF').onsubmit = async (ev) => {
        ev.preventDefault();
        const b = r.querySelector('#hsB'); travel(b, true);
        const { data, error } = await sb.rpc('bli_med_i_husstand', { p_kode: r.querySelector('#hsK').value, p_mitt_navn: navn });
        if (error || !data || !data[0]) { r.querySelector('#hsErr').textContent = feilTekst(error); travel(b, false); return; }
        const h = data[0];
        aapne({ id: h.id, navn: h.navn, kode: h.kode, bruker: user.id, epost: user.email, mittNavn: navn, appBruker: null, rolle: 'medlem' });
      };
      return;
    }
    const r = vis(`<h1>Hei, ${esc(navn)}!</h1><p>Du er ikke med i noen husstand ennå.</p>
      <div class="kort"><button class="pri" id="hsNy">Lag ny husstand</button><button id="hsKode">Bli med med en kode</button></div>
      <button class="lenke" id="hsUt">Logg ut</button>`);
    r.querySelector('#hsNy').onclick = () => visHusstandValg(user, 'ny');
    r.querySelector('#hsKode').onclick = () => visHusstandValg(user, 'kode');
    r.querySelector('#hsUt').onclick = loggUt;
  }

  // ---------- Data (samme oppførsel som rom-db.js) ----------
  let klarFn;
  const klar = new Promise((r) => (klarFn = r));
  let hid = null, cache = {}, ut = {}, fraServer = false, kanal = null, kanalLive = false;
  const lyttere = [];
  const CK = () => `husdb.${APP}.cache.${hid}`, UK = () => `husdb.${APP}.ut.${hid}`;
  const lagreLokalt = () => { skrivLS(CK(), cache); skrivLS(UK(), ut); };
  const settStatus = (t) => { const el = document.getElementById('status'); if (el) el.textContent = t; };
  const antallUt = () => Object.keys(ut).length;

  function lagSnapshot(l) {
    const meta = { fromCache: !fraServer };
    if (l.type === 'doc') {
      const v = cache[l.sti];
      return { exists: v != null, data: () => (v == null ? undefined : structuredClone(v)), metadata: meta };
    }
    const pre = l.sti + '/';
    const docs = Object.entries(cache)
      .filter(([s, v]) => v != null && s.startsWith(pre) && !s.slice(pre.length).includes('/'))
      .map(([s, v]) => ({ id: s.slice(pre.length), data: () => structuredClone(v) }));
    return { docs, empty: !docs.length, size: docs.length, metadata: meta };
  }
  function varsle(stier) {
    for (const l of lyttere) {
      const t = !stier || stier.some((s) => (l.type === 'doc' ? s === l.sti : s.startsWith(l.sti + '/')));
      if (t) try { l.cb(lagSnapshot(l)); } catch (e) { console.error(e); }
    }
  }

  async function sendUtboks() {
    const par = Object.entries(ut);
    if (!par.length) return;
    const naa = new Date().toISOString();
    for (let i = 0; i < par.length; i += 200) {
      const del = par.slice(i, i + 200);
      const { error } = await sb.from('husstand_data').upsert(
        del.map(([sti, v]) => ({ husstand_id: hid, app: APP, sti, innhold: v, oppdatert: naa })),
        { onConflict: 'husstand_id,app,sti' });
      if (error) throw error;
      for (const [sti, v] of del) if (JSON.stringify(ut[sti]) === JSON.stringify(v)) delete ut[sti];
    }
    lagreLokalt();
  }

  async function hentAlt() {
    const ny = {};
    for (let fra = 0; ; fra += 1000) {
      const { data, error } = await sb.from('husstand_data').select('sti, innhold')
        .eq('husstand_id', hid).eq('app', APP).not('innhold', 'is', null).order('sti').range(fra, fra + 999);
      if (error) throw error;
      for (const r of data || []) ny[r.sti] = r.innhold;
      if (!data || data.length < 1000) break;
    }
    return ny;
  }

  let synker = null;
  function synk() {
    if (!hid) return Promise.resolve();
    if (synker) return synker;
    synker = (async () => {
      try {
        await sendUtboks();
        const ny = await hentAlt();
        for (const [sti, v] of Object.entries(ut)) { if (v == null) delete ny[sti]; else ny[sti] = v; }
        cache = ny; fraServer = true; lagreLokalt(); varsle(null);
        Delt.merkSynk(APP, { ok: true, feil: null, venter: antallUt(), live: kanalLive });
      } catch (e) {
        Delt.merkSynk(APP, { ok: false, feil: String((e && e.message) || e), venter: antallUt(), live: kanalLive });
        settStatus(navigator.onLine ? 'Får ikke kontakt med databasen. Endringer lagres og sendes senere.' : 'Uten nett. Endringer lagres og sendes senere.');
        if (/JWT|token|401|row-level security/i.test(String(e && e.message))) sb.auth.refreshSession().catch(() => {});
      } finally { synker = null; }
    })();
    return synker;
  }

  let sendTimer = 0;
  function planleggSending() {
    clearTimeout(sendTimer);
    sendTimer = setTimeout(async () => {
      try { await sendUtboks(); Delt.merkSynk(APP, { ok: true, feil: null, venter: antallUt(), live: kanalLive }); }
      catch (e) {
        Delt.merkSynk(APP, { ok: false, feil: String((e && e.message) || e), venter: antallUt(), live: kanalLive });
        settStatus('Ikke sendt ennå. Prøver igjen når du har nett.');
      }
    }, 400);
  }

  function kobleLive() {
    if (kanal) sb.removeChannel(kanal);
    kanal = sb.channel(`hus-${hid}-${APP}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'husstand_data', filter: `husstand_id=eq.${hid}` }, (p) => {
        const r = p.new;
        if (!r || r.app !== APP || ut[r.sti] !== undefined) return;
        if (r.innhold == null) delete cache[r.sti]; else cache[r.sti] = r.innhold;
        lagreLokalt(); varsle([r.sti]);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'husstand_medlem', filter: `husstand_id=eq.${hid}` }, () => hentMedlemmer())
      .subscribe((s) => {
        const var_ = kanalLive;
        kanalLive = s === 'SUBSCRIBED';
        if (kanalLive && !var_) synk();
      });
  }

  function skriv(sti, verdi) {
    if (verdi == null) delete cache[sti]; else cache[sti] = verdi;
    ut[sti] = verdi == null ? null : verdi;
    lagreLokalt(); planleggSending();
    return Promise.resolve();
  }
  const rens = (o) => JSON.parse(JSON.stringify(o));
  const venteHent = () => (fraServer ? null : Promise.race([synk(), new Promise((r) => setTimeout(r, 5000))]));
  const db = {
    collection(sti) {
      return {
        onSnapshot(cb) { const l = { type: 'col', sti, cb }; lyttere.push(l); setTimeout(() => cb(lagSnapshot(l)), 0); return () => lyttere.splice(lyttere.indexOf(l), 1); },
        async get() { await venteHent(); return lagSnapshot({ type: 'col', sti }); },
        doc: (id) => db.doc(sti + '/' + id),
      };
    },
    doc(sti) {
      return {
        onSnapshot(cb) { const l = { type: 'doc', sti, cb }; lyttere.push(l); setTimeout(() => cb(lagSnapshot(l)), 0); return () => lyttere.splice(lyttere.indexOf(l), 1); },
        async get() { await venteHent(); return lagSnapshot({ type: 'doc', sti }); },
        set: (v) => skriv(sti, rens(v)),
        update: (v) => skriv(sti, rens({ ...(cache[sti] || {}), ...v })),
        delete: () => skriv(sti, null),
      };
    },
  };
  window.claude = { use: async (navn) => { await klar; return navn === 'db' ? db : navn === 'user' ? { id: async () => valgt.bruker } : null; } };

  // ---------- Åpne husstanden ----------
  async function aapne(v, nyLaget) {
    valgt = v; skrivLS(VALGT, valgt);
    hid = v.id;
    cache = les(CK(), {}); ut = les(UK(), {});
    await kanskjeFlytt();
    skjul();
    kobleLive();
    klarFn();
    varsleApp();
    hentMedlemmer();
    if (nyLaget) setTimeout(() => visPanel(true), 600);
  }

  // Første gang: flytt dataene fra den gamle løsningen (rom-lenke) inn i husstanden.
  async function kanskjeFlytt() {
    const rom = localStorage.getItem('rom.' + APP);
    const merke = `husstand.flyttet.${APP}.${hid}`;
    if (!rom || localStorage.getItem(merke)) return;
    const { data, error } = await sb.from('husstand_data').select('sti').eq('husstand_id', hid).eq('app', APP).limit(1);
    if (error) return; // prøver igjen neste gang
    if (data && data.length) { localStorage.setItem(merke, 'finnes'); ferdigMedRom(rom); return; }
    const ja = await new Promise((svar) => {
      const r = vis(`<h1>${esc(TITTEL)}</h1><div class="kort"><h2>Ta med det dere har?</h2>
        <p>Denne telefonen har data fra den gamle ${esc(TITTEL)}-appen: middager, poeng, kalender, handleliste og resten. Vil du flytte alt inn i husstanden «${esc(valgt.navn)}»?</p>
        <button class="pri" id="hsJa">Ja, ta med alt</button><button id="hsNei">Nei, start tomt</button></div>`);
      r.querySelector('#hsJa').onclick = () => svar(true);
      r.querySelector('#hsNei').onclick = () => svar(false);
    });
    if (!ja) { localStorage.setItem(merke, 'nei'); ferdigMedRom(rom); return; }
    vis(`<h1>${esc(TITTEL)}</h1><p>Flytter dataene…</p>`);
    const { error: e2 } = await sb.rpc('flytt_fra_rom', { p_husstand: hid, p_app: APP, p_rom: rom });
    if (e2) {
      await new Promise((ok) => visMelding('Fikk ikke flyttet', esc(feilTekst(e2)) + ' Du kan prøve igjen neste gang du åpner appen.', ok));
      return;
    }
    // Ta også med endringer som aldri ble sendt fra denne telefonen, og den lokale kopien.
    const gammelCache = les(`romdb.${APP}.cache.${rom}`, {}), gammelUt = les(`romdb.${APP}.ut.${rom}`, {});
    cache = { ...gammelCache };
    for (const [sti, v] of Object.entries(gammelUt)) { ut[sti] = v; if (v == null) delete cache[sti]; else cache[sti] = v; }
    lagreLokalt();
    localStorage.setItem(merke, 'ja');
    ferdigMedRom(rom);
  }
  // Den gamle rom-id-en trengs ikke lenger, men tas vare på under et annet navn.
  function ferdigMedRom(rom) { localStorage.setItem('rom.' + APP + '.flyttet', rom); localStorage.removeItem('rom.' + APP); }

  // ---------- Medlemmer ----------
  async function hentMedlemmer() {
    if (!hid) return medlemmer;
    const [m, h] = await Promise.all([
      sb.from('husstand_medlem').select('bruker_id, navn, app_bruker, rolle').eq('husstand_id', hid).order('lagt_til'),
      sb.from('husstand').select('navn, kode').eq('id', hid).maybeSingle(),
    ]);
    if (m.error) return medlemmer;
    if (!m.data.some((x) => x.bruker_id === valgt.bruker)) {
      // Fjernet fra husstanden, eller den er slettet. Sjekk at vi faktisk er innlogget
      // (uten innlogging ser man ingenting), før vi rydder bort den lokale kopien.
      const { data: u } = await sb.auth.getUser();
      if (u && u.user && u.user.id === valgt.bruker) { tomLokalt(); location.reload(); }
      return medlemmer;
    }
    medlemmer = m.data; skrivLS(MEDL, medlemmer);
    const meg = medlemmer.find((x) => x.bruker_id === valgt.bruker);
    valgt = { ...valgt, mittNavn: meg.navn, appBruker: meg.app_bruker, rolle: meg.rolle, ...(h.data ? { navn: h.data.navn, kode: h.data.kode } : {}) };
    skrivLS(VALGT, valgt);
    varsleApp();
    if (rot && !rot.hidden && rot.dataset.panel) visPanel();
    return medlemmer;
  }

  async function settAppBruker(u) {
    valgt = { ...valgt, appBruker: u }; skrivLS(VALGT, valgt);
    medlemmer = medlemmer.map((x) => (x.bruker_id === valgt.bruker ? { ...x, app_bruker: u } : x)); skrivLS(MEDL, medlemmer);
    varsleApp();
    const { error } = await sb.from('husstand_medlem').update({ app_bruker: u }).eq('husstand_id', hid).eq('bruker_id', valgt.bruker);
    if (error) console.warn(error);
  }

  // ---------- Panel: kode, medlemmer, personvern ----------
  function visPanel(nyLaget) {
    const v = valgt;
    const lenke = location.origin + location.pathname;
    const r = vis(`<button class="lukk" id="hsX" aria-label="Lukk">×</button>
      <h1 style="font-size:32px;padding-right:44px">${esc(v.navn)}</h1>
      ${nyLaget ? '<p>Husstanden er laget! Send koden under til den du vil dele med.</p>' : ''}
      <div class="kort"><h2>Inviter</h2>
        <p>Den andre lager sin egen konto i ${esc(TITTEL)} og trykker «Bli med med en kode».</p>
        <div class="kode">${esc(fmtKode(v.kode))}</div>
        <div class="rad"><button class="pri" id="hsDel">Del koden</button><button id="hsNyK">Ny kode</button></div></div>
      <div class="kort"><h2>Medlemmer</h2>${medlemmer.map((m) => `<div class="med"><i>${esc((m.navn || '?').charAt(0).toUpperCase())}</i>${esc(m.navn)}${m.bruker_id === v.bruker ? ' <small>(deg)</small>' : ''}${m.rolle === 'eier' ? ' <small>· laget husstanden</small>' : ''}</div>`).join('')}</div>
      <div class="kort"><h2>Personvern</h2>
        <p style="font-size:14px">Det som lagres: e-posten og fornavnet ditt, hvilken husstand du er med i, og det dere legger inn i appen. Alt ligger i en database hos Supabase. Bare de som er med i husstanden kan se dataene, og koden trengs for å bli med. Ingen reklame og ingen deling med andre.</p>
        <small>Innlogget som ${esc(v.epost || '')}</small>
        <button id="hsUt">Logg ut</button>
        ${v.rolle === 'eier' ? '<button id="hsSlettH" style="background:rgba(209,52,58,.85)">Slett husstanden og alle data</button>' : '<button id="hsForlat">Forlat husstanden</button>'}
        <button class="lenke" id="hsSlettK">Slett kontoen min</button></div>`);
    r.dataset.panel = '1';
    // Tilbake-knappen på Android lukker panelet i stedet for appen.
    if (!(history.state && history.state.hsPanel)) history.pushState({ hsPanel: true }, '');
    r.querySelector('#hsX').onclick = () => { if (history.state && history.state.hsPanel) history.back(); else lukkPanel(); };
    r.querySelector('#hsUt').onclick = loggUt;
    r.querySelector('#hsDel').onclick = async () => {
      const tekst = `Bli med i ${v.navn} i ${TITTEL}! Lag en konto på ${lenke} og trykk «Bli med med en kode». Koden er ${fmtKode(v.kode)}`;
      try {
        if (navigator.share) await navigator.share({ title: TITTEL, text: tekst });
        else { await navigator.clipboard.writeText(tekst); alert('Teksten med koden er kopiert. Lim den inn i en melding.'); }
      } catch { /* avbrutt */ }
    };
    r.querySelector('#hsNyK').onclick = async () => {
      if (!confirm('Lage en ny kode? Den gamle slutter å virke. De som allerede er med, blir værende.')) return;
      const { data, error } = await sb.rpc('ny_kode_for_husstand', { p_husstand: hid });
      if (error) { alert(feilTekst(error)); return; }
      valgt = { ...valgt, kode: data }; skrivLS(VALGT, valgt); visPanel();
    };
    const sh = r.querySelector('#hsSlettH');
    if (sh) sh.onclick = async () => {
      const svar = prompt(`Dette sletter husstanden «${v.navn}» og ALT dere har lagt inn, for alle medlemmene. Det kan ikke angres.\n\nSkriv SLETT for å bekrefte.`);
      if (!svar || svar.trim().toUpperCase() !== 'SLETT') return;
      const { error } = await sb.rpc('slett_husstand', { p_husstand: hid });
      if (error) { alert(feilTekst(error)); return; }
      tomLokalt(); location.reload();
    };
    const fo = r.querySelector('#hsForlat');
    if (fo) fo.onclick = async () => {
      if (!confirm(`Forlate «${v.navn}»? Du ser ikke dataene lenger, men de andre beholder dem.`)) return;
      const { error } = await sb.from('husstand_medlem').delete().eq('husstand_id', hid).eq('bruker_id', v.bruker);
      if (error) { alert(feilTekst(error)); return; }
      tomLokalt(); location.reload();
    };
    r.querySelector('#hsSlettK').onclick = async () => {
      const svar = prompt('Dette sletter kontoen din (e-post og navn). Er du den eneste i husstanden, slettes også husstanden og dataene. Det kan ikke angres.\n\nSkriv SLETT for å bekrefte.');
      if (!svar || svar.trim().toUpperCase() !== 'SLETT') return;
      const { error } = await sb.rpc('slett_min_konto');
      if (error) { alert(feilTekst(error)); return; }
      await sb.auth.signOut({ scope: 'local' }).catch(() => {});
      tomLokalt(); location.reload();
    };
  }

  function tomLokalt() {
    for (const k of Object.keys(localStorage)) {
      if (k.startsWith('husdb.') || k.startsWith('husstand.') || (LOKAL && k.startsWith(LOKAL))) localStorage.removeItem(k);
    }
  }
  async function loggUt() {
    if (antallUt() && !confirm('Noen endringer er ikke sendt ennå (du er kanskje uten nett). Logger du ut nå, forsvinner de. Logge ut likevel?')) return;
    await sb.auth.signOut({ scope: 'local' }).catch(() => {});
    tomLokalt(); location.reload();
  }

  function lukkPanel() { if (rot && rot.dataset.panel) { delete rot.dataset.panel; skjul(); } }
  addEventListener('popstate', lukkPanel);
  document.addEventListener('click', (e) => { if (e.target.closest('[data-husstand]')) visPanel(); });
  addEventListener('online', synk);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) synk(); });
  setInterval(() => { if (antallUt()) synk(); }, 20000);

  window.Husstand = {
    aktiv: true,
    info: () => valgt && { id: valgt.id, navn: valgt.navn, kode: valgt.kode, meg: { id: valgt.bruker, navn: valgt.mittNavn, epost: valgt.epost, appBruker: valgt.appBruker, rolle: valgt.rolle } },
    medlemmer: () => medlemmer.slice(),
    hentMedlemmer, settAppBruker, visPanel, loggUt,
  };

  // ---------- Oppstart ----------
  let gjenoppretter = /type=recovery/.test(location.hash);
  sb.auth.onAuthStateChange((hendelse) => {
    if (hendelse === 'PASSWORD_RECOVERY') { gjenoppretter = true; visNyttPassord(); }
    if (hendelse === 'SIGNED_OUT' && valgt && hid) { tomLokalt(); location.reload(); }
  });
  async function start() {
    // Har vi en husstand fra før, åpnes den med en gang fra lagret kopi (virker uten nett).
    const lagretSesjon = les('husstand.auth', null);
    if (valgt && lagretSesjon && !gjenoppretter) {
      aapne(valgt);
      sb.auth.getSession().then(({ data }) => { if (data.session && data.session.user.id !== valgt.bruker) { tomLokalt(); location.reload(); } });
      return;
    }
    const { data } = await sb.auth.getSession();
    if (gjenoppretter) return; // venter på PASSWORD_RECOVERY
    if (data.session) etterInnlogging(data.session.user);
    else visInnlogging(localStorage.getItem('rom.' + APP) ? 'ny' : 'inn');
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
