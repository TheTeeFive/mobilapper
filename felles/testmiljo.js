// Testmiljø: lastes bare i testversjonen av appene (…/mobilapper/test/).
// Publiseringen legger den inn som første skript i hver app (se verktoy/lag-testmiljo.py),
// så appene selv trenger ingen endringer. Se TESTMILJO.md.
//
// Den gjør tre ting:
// 1. Skiller testdata fra ekte data: alt appen lagrer i localStorage får prefikset
//    «test:», så testversjonen aldri ser eller endrer dataene i de ekte appene.
// 2. Setter window.TESTMILJO = true, så felles/oppsett.js velger test-databasen.
// 3. Viser en oransje TEST-stripe og en 🐞-knapp med en feilsøkingslogg: feil,
//    console-meldinger og mislykkede nettverkskall, med knapper for å kopiere loggen
//    (lim den inn til Claude) og slette testdataene.
(function () {
  if (window.TESTMILJO) return;
  window.TESTMILJO = true;

  const APP = document.documentElement.dataset.app || location.pathname.split('/').filter(Boolean).slice(-1)[0] || 'galleri';
  const S = Storage.prototype;
  const ekte = window.localStorage;
  const les = (k) => S.getItem.call(ekte, k);
  const skriv = (k, v) => S.setItem.call(ekte, k, v);
  const fjern = (k) => S.removeItem.call(ekte, k);

  // ---------- Testbrukere ----------
  // Hver testbruker (1, 2, 3 …) har sin egen lagring, og dermed sin egen innlogging,
  // så man kan være flere brukere på samme telefon. Velg i 🐞-panelet, eller åpne
  // appen med ?bruker=2 i en egen fane for å se to brukere side om side.
  // Valget huskes per fane (sessionStorage) og som standard for nye faner.
  const VALGT_BRUKER = 'testbruker:valgt';
  const BRUKERE = 'testbruker:liste';
  const fraUrl = new URLSearchParams(location.search).get('bruker');
  let bruker = (fraUrl && /^\d{1,2}$/.test(fraUrl) && fraUrl) || sessionStorage.getItem(VALGT_BRUKER) || les(VALGT_BRUKER) || '1';
  try { sessionStorage.setItem(VALGT_BRUKER, bruker); } catch { /* privat modus */ }
  let brukerListe = [];
  try { brukerListe = JSON.parse(les(BRUKERE) || '[]'); } catch { brukerListe = []; }
  if (!brukerListe.includes('1')) brukerListe.unshift('1');
  if (!brukerListe.includes(bruker)) brukerListe.push(bruker);
  skriv(BRUKERE, JSON.stringify(brukerListe));
  // Bruker 1 beholder de gamle testdataene (test:…); andre får test:b<n>:…
  const prefiksFor = (b) => (b === '1' ? 'test:' : 'test:b' + b + ':');
  const ANNEN_BRUKER = /^test:b\d+:/;
  const PREFIKS = prefiksFor(bruker);
  const LOGGNOKKEL = 'testlogg:' + APP;

  // ---------- 1. Egen lagring for testdata ----------
  function testNokler() {
    const ut = [];
    for (let i = 0; i < ekte.length; i++) {
      const k = S.key.call(ekte, i);
      if (k && k.startsWith(PREFIKS) && (bruker !== '1' || !ANNEN_BRUKER.test(k))) ut.push(k.slice(PREFIKS.length));
    }
    return ut;
  }
  const api = {
    getItem: (k) => les(PREFIKS + k),
    setItem: (k, v) => skriv(PREFIKS + k, String(v)),
    removeItem: (k) => fjern(PREFIKS + k),
    clear: () => testNokler().forEach((k) => fjern(PREFIKS + k)),
    key: (i) => testNokler()[i] ?? null,
    get length() { return testNokler().length; },
  };
  const testLagring = new Proxy(api, {
    get(m, p) { if (p in m) return m[p]; if (typeof p === 'symbol') return undefined; return les(PREFIKS + p) ?? undefined; },
    set(m, p, v) { skriv(PREFIKS + String(p), String(v)); return true; },
    deleteProperty(m, p) { fjern(PREFIKS + String(p)); return true; },
    has(m, p) { return p in m || les(PREFIKS + String(p)) !== null; },
    ownKeys() { return testNokler(); },
    getOwnPropertyDescriptor(m, p) {
      const v = typeof p === 'string' ? les(PREFIKS + p) : null;
      return v === null ? undefined : { value: v, enumerable: true, configurable: true, writable: true };
    },
  });
  let skilt = false;
  try {
    Object.defineProperty(window, 'localStorage', { configurable: true, get: () => testLagring });
    skilt = window.localStorage === testLagring;
  } catch { /* nettleseren tillot det ikke */ }

  // ---------- 3a. Logg ----------
  let knapp = null, panel = null, bareFeil = false;
  const MAKS = 300;
  let logg = [];
  try { logg = JSON.parse(les(LOGGNOKKEL) || '[]'); } catch { logg = []; }
  let feilSidenApnet = 0;
  let lagreTimer = null;
  const tid = () => new Date().toLocaleTimeString('no', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  function tekst(x) {
    if (x instanceof Error) return x.stack || x.message;
    if (typeof x === 'string') return x;
    try { return JSON.stringify(x); } catch { return String(x); }
  }
  function loggfor(niva, deler) {
    const t = deler.map(tekst).join(' ').slice(0, 2000);
    logg.push({ t: tid(), n: niva, m: t });
    if (logg.length > MAKS) logg = logg.slice(-MAKS);
    if (niva === 'feil') { feilSidenApnet++; oppdaterKnapp(); }
    clearTimeout(lagreTimer);
    lagreTimer = setTimeout(() => { try { skriv(LOGGNOKKEL, JSON.stringify(logg)); } catch { /* full */ } }, 300);
    if (panel) visLogg();
  }
  window.Testlogg = { skriv: (...d) => loggfor('info', d) };
  window.__testmiljoLogg = () => logg.slice();

  const NIVA = { log: 'info', info: 'info', debug: 'info', warn: 'advarsel', error: 'feil' };
  for (const [metode, niva] of Object.entries(NIVA)) {
    const orig = console[metode].bind(console);
    console[metode] = (...d) => { loggfor(niva, d); orig(...d); };
  }
  addEventListener('error', (e) => {
    if (e.target && e.target !== window && (e.target.src || e.target.href)) loggfor('feil', ['Kunne ikke laste ' + (e.target.src || e.target.href)]);
    else loggfor('feil', [e.error || e.message + ' (' + (e.filename || '').split('/').pop() + ':' + e.lineno + ')']);
  }, true);
  addEventListener('unhandledrejection', (e) => loggfor('feil', ['Uhåndtert feil i løfte:', e.reason]));
  addEventListener('online', () => loggfor('info', ['Nett: tilkoblet']));
  addEventListener('offline', () => loggfor('advarsel', ['Nett: frakoblet']));

  const kortUrl = (u) => { try { const x = new URL(u, location.href); return x.host === location.host ? x.pathname : x.host + x.pathname; } catch { return String(u); } };
  const origFetch = window.fetch.bind(window);
  window.fetch = async (inn, valg) => {
    const url = typeof inn === 'string' ? inn : (inn && inn.url) || String(inn);
    const metode = (valg && valg.method) || (inn && inn.method) || 'GET';
    try {
      const svar = await origFetch(inn, valg);
      if (!svar.ok) loggfor(svar.status >= 500 || svar.status === 0 ? 'feil' : 'advarsel', [`${metode} ${kortUrl(url)} → ${svar.status}`]);
      return svar;
    } catch (feil) {
      loggfor(feil && feil.name === 'AbortError' ? 'info' : 'feil', [`${metode} ${kortUrl(url)} feilet: ${feil && feil.message}`]);
      throw feil;
    }
  };

  loggfor('info', [`Åpnet ${APP} (${location.pathname})`]);
  if (!skilt) loggfor('advarsel', ['Klarte ikke å skille testdata fra ekte data i denne nettleseren.']);

  // ---------- 3b. Utseende ----------
  const stil = document.createElement('style');
  stil.textContent = `
    html.testmiljo::before{content:"";position:fixed;left:0;right:0;top:0;height:4px;z-index:2147483646;pointer-events:none;
      background:repeating-linear-gradient(45deg,#f97316 0 12px,#fbbf24 12px 24px)}
    #tm-knapp{position:fixed;right:10px;bottom:calc(env(safe-area-inset-bottom) + 96px);z-index:2147483645;
      min-width:48px;height:48px;border-radius:24px;border:2px solid #fff;padding:0 10px;cursor:pointer;
      background:#f97316;color:#fff;font:800 13px/1 system-ui,-apple-system,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.3);
      display:flex;align-items:center;gap:4px;opacity:.9;touch-action:none}
    #tm-knapp.feil{background:#dc2626}
    #tm-knapp b{background:#fff;color:#dc2626;border-radius:10px;padding:2px 6px;font-size:12px}
    #tm-panel{position:fixed;inset:0;z-index:2147483647;background:#0f172a;color:#e2e8f0;display:flex;flex-direction:column;
      font:14px/1.4 system-ui,-apple-system,sans-serif;padding:calc(env(safe-area-inset-top) + 10px) 12px calc(env(safe-area-inset-bottom) + 10px)}
    #tm-panel h2{margin:0 0 6px;font-size:18px;color:#fb923c}
    #tm-panel .info{font-size:13px;color:#94a3b8;margin-bottom:8px;white-space:pre-wrap}
    #tm-panel .brukere{background:#1e293b;border-radius:12px;padding:8px;margin-bottom:8px}
    #tm-panel .brukere .tittel{font-size:12px;color:#94a3b8;margin-bottom:6px}
    #tm-panel .brukere .rad{display:flex;flex-wrap:wrap;gap:6px}
    #tm-panel .brukere .rad button{min-height:38px;padding:0 12px;font-size:14px;background:#334155}
    #tm-panel .brukere .rad button[aria-pressed=true]{background:#f97316}
    #tm-panel .brukere button.lenke{min-height:34px;background:none;color:#fdba74;font-size:13px;text-decoration:underline;padding:0;margin-top:4px}
    #tm-panel .filter{display:flex;gap:6px;margin-bottom:8px}
    #tm-panel .logg{flex:1;overflow:auto;background:#020617;border-radius:10px;padding:8px;font:12px/1.45 ui-monospace,Menlo,monospace}
    #tm-panel .logg div{padding:3px 0;border-bottom:1px solid #1e293b;white-space:pre-wrap;word-break:break-word}
    #tm-panel .logg .feil{color:#fca5a5}#tm-panel .logg .advarsel{color:#fcd34d}
    #tm-panel .logg span{color:#64748b;margin-right:6px}
    #tm-panel .knapper{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px}
    #tm-panel button{min-height:44px;border:0;border-radius:12px;font:700 15px system-ui,sans-serif;background:#1e293b;color:#fff;cursor:pointer}
    #tm-panel button.pri{background:#f97316}#tm-panel button.fare{background:#7f1d1d}
    #tm-panel .filter button{min-height:34px;padding:0 12px;font-size:13px}
    #tm-panel .filter button[aria-pressed=true]{background:#f97316}`;

  function oppdaterKnapp() {
    if (!knapp) return;
    knapp.classList.toggle('feil', feilSidenApnet > 0);
    knapp.innerHTML = '🐞 TEST' + (brukerListe.length > 1 ? ' · B' + bruker : '') + (feilSidenApnet ? ` <b>${feilSidenApnet}</b>` : '');
  }
  const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

  function infoTekst() {
    const db = window.DELT_OPPSETT && window.DELT_OPPSETT.url ? 'test-database (' + kortUrl(window.DELT_OPPSETT.url) + ')' : 'ingen (lagrer bare på telefonen)';
    const fritt = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
    return [
      `App: ${APP} · versjon ${window.__testVersjon || '?'}`,
      `Database: ${db}`,
      `Testbruker: ${bruker}${brukerNavn(bruker) ? ' (' + brukerNavn(bruker) + ')' : ''}`,
      `Testdata: ${skilt ? testNokler().length + ' nøkler, skilt fra ekte data' : 'IKKE skilt fra ekte data'}`,
      `Nett: ${navigator.onLine ? 'på' : 'av'} · ${fritt ? 'fra hjemskjermen' : 'i nettleseren'} · ${innerWidth}×${innerHeight}`,
      navigator.userAgent,
    ].join('\n');
  }
  // Viser navnet brukeren har i appen (Hverdag: husstand.valgt), hvis det finnes.
  function brukerNavn(b) {
    try {
      const v = JSON.parse(les(prefiksFor(b) + 'husstand.valgt') || 'null');
      return (v && (v.mittNavn || v.epost)) || '';
    } catch { return ''; }
  }
  function byttBruker(b) {
    skriv(VALGT_BRUKER, b);
    try { sessionStorage.setItem(VALGT_BRUKER, b); } catch { /* privat modus */ }
    const u = new URL(location.href); u.searchParams.delete('bruker');
    location.replace(u.href);
  }
  function brukerKnapper() {
    return brukerListe.map((b) => {
      const navn = brukerNavn(b);
      return `<button data-b="${b}" aria-pressed="${b === bruker}">Bruker ${b}${navn ? ' · ' + esc(navn) : ''}</button>`;
    }).join('') + '<button data-b="ny">+ Ny</button>';
  }
  function loggTekst() { return infoTekst() + '\n\n' + logg.map((l) => `${l.t} [${l.n}] ${l.m}`).join('\n'); }

  function visLogg() {
    const boks = panel.querySelector('.logg');
    const rader = logg.filter((l) => !bareFeil || l.n !== 'info');
    boks.innerHTML = rader.length ? rader.map((l) => `<div class="${l.n}"><span>${l.t}</span>${esc(l.m)}</div>`).join('') : '<div>Ingenting her ennå.</div>';
    boks.scrollTop = boks.scrollHeight;
    panel.querySelector('.info').textContent = infoTekst();
  }

  function apnePanel() {
    if (panel) return;
    feilSidenApnet = 0; oppdaterKnapp();
    panel = document.createElement('div');
    panel.id = 'tm-panel';
    panel.setAttribute('role', 'dialog');
    panel.innerHTML = `<h2>🐞 Testmiljø</h2><div class="info"></div>
      <div class="brukere"><div class="tittel">Testbruker (egen innlogging og egne data for hver)</div>
        <div class="rad">${brukerKnapper()}</div>
        <button data-k="fane" class="lenke">Åpne en annen bruker i ny fane (side om side)</button></div>
      <div class="filter"><button data-f="alle" aria-pressed="true">Alt</button><button data-f="feil" aria-pressed="false">Bare feil og advarsler</button></div>
      <div class="logg"></div>
      <div class="knapper">
        <button class="pri" data-k="kopier">Kopier logg</button><button data-k="lukk">Lukk</button>
        <button data-k="tom">Tøm logg</button><button data-k="last">Last inn på nytt</button>
        <button class="fare" data-k="slett" style="grid-column:1/-1">Slett alle testdata og start på nytt</button>
      </div>`;
    panel.addEventListener('click', async (e) => {
      const f = e.target.closest('[data-f]');
      if (f) {
        bareFeil = f.dataset.f === 'feil';
        panel.querySelectorAll('[data-f]').forEach((b) => b.setAttribute('aria-pressed', String(b === f)));
        visLogg(); return;
      }
      const bb = e.target.closest('[data-b]');
      if (bb) {
        let b = bb.dataset.b;
        if (b === 'ny') {
          b = String(Math.max(...brukerListe.map(Number)) + 1);
          brukerListe.push(b); skriv(BRUKERE, JSON.stringify(brukerListe));
        }
        if (b !== bruker) byttBruker(b);
        return;
      }
      const k = e.target.closest('[data-k]');
      if (!k) return;
      if (k.dataset.k === 'fane') {
        const annen = brukerListe.find((b) => b !== bruker) || String(Number(bruker) + 1);
        if (!brukerListe.includes(annen)) { brukerListe.push(annen); skriv(BRUKERE, JSON.stringify(brukerListe)); }
        const u = new URL(location.href); u.searchParams.set('bruker', annen); u.hash = '';
        window.open(u.href, '_blank');
        return;
      }
      if (k.dataset.k === 'lukk') { panel.remove(); panel = null; }
      if (k.dataset.k === 'last') location.reload();
      if (k.dataset.k === 'tom') { logg = []; skriv(LOGGNOKKEL, '[]'); visLogg(); }
      if (k.dataset.k === 'kopier') {
        const t = loggTekst();
        try { await navigator.clipboard.writeText(t); k.textContent = 'Kopiert ✓'; }
        catch {
          const ta = document.createElement('textarea'); ta.value = t; ta.style.cssText = 'position:fixed;opacity:0';
          document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); k.textContent = 'Kopiert ✓';
        }
        setTimeout(() => { k.textContent = 'Kopier logg'; }, 2000);
      }
      if (k.dataset.k === 'slett') {
        if (!confirm('Slette alle testdata for alle testbrukere på denne telefonen (gjelder bare testversjonen, ikke de ekte appene)?')) return;
        for (let i = ekte.length - 1; i >= 0; i--) {
          const n = S.key.call(ekte, i);
          if (n && (n.startsWith('test:') || n.startsWith('testlogg:') || n.startsWith('testbruker:'))) fjern(n);
        }
        try { sessionStorage.removeItem(VALGT_BRUKER); } catch { /* privat modus */ }
        try { for (const c of await caches.keys()) if (c.startsWith('test.')) await caches.delete(c); } catch { /* ingen cache */ }
        location.reload();
      }
    });
    document.body.appendChild(panel);
    visLogg();
  }

  function lagKnapp() {
    document.head.appendChild(stil);
    document.documentElement.classList.add('testmiljo');
    if (!/^test/i.test(document.title)) document.title = 'TEST ' + document.title;
    knapp = document.createElement('button');
    knapp.id = 'tm-knapp';
    knapp.type = 'button';
    knapp.setAttribute('aria-label', 'Testmiljø: vis feilsøkingslogg');
    oppdaterKnapp();
    // Knappen kan dras opp og ned hvis den ligger i veien.
    let start = null, flyttet = false;
    knapp.addEventListener('pointerdown', (e) => { start = { y: e.clientY, b: parseFloat(getComputedStyle(knapp).bottom) }; flyttet = false; knapp.setPointerCapture(e.pointerId); });
    knapp.addEventListener('pointermove', (e) => {
      if (!start) return;
      const dy = e.clientY - start.y;
      if (Math.abs(dy) > 6) flyttet = true;
      if (flyttet) knapp.style.bottom = Math.max(8, Math.min(innerHeight - 60, start.b - dy)) + 'px';
    });
    knapp.addEventListener('pointerup', () => { start = null; });
    knapp.addEventListener('click', () => { if (!flyttet) apnePanel(); });
    document.body.appendChild(knapp);
  }
  if (document.body) lagKnapp(); else document.addEventListener('DOMContentLoaded', lagKnapp);

  // Versjonen testversjonen kjører (skrevet av publiseringen).
  fetch(new URL('../versjon.txt', document.currentScript.src), { cache: 'no-store' })
    .then((r) => (r.ok ? r.text() : '')).then((v) => { window.__testVersjon = v.trim(); }).catch(() => {});
})();
