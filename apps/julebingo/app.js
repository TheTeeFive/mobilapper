// Julebingo: alle legger inn ting de tror familien gjør i jula, hver spiller får sitt
// eget brett, og når noe skjer krysses det av for alle som har den ruten.
//
// Lagring: hvert spill lagres på telefonen (localStorage) og, når Supabase er satt opp,
// i den felles tabellen via felles/delt.js. Spillet deles med en lenke (#spill=<id>).
// Endringer slås sammen per ting/spiller/kryss (nyeste tidsstempel vinner), så flere
// kan endre samtidig uten å overskrive hverandre.
(function () {
  const APP = 'julebingo';
  const LS = 'julebingo.v1.';
  const FRI = 'FRI'; // midtruten på 5 × 5 er gratis

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const naa = () => Date.now();
  const lagId = (bytes) => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(bytes)))).replace(/\+/g, '-').replace(/\//g, '_');
  const les = (k, standard) => { try { const v = JSON.parse(localStorage.getItem(LS + k)); return v ?? standard; } catch { return standard; } };
  const skriv = (k, v) => localStorage.setItem(LS + k, JSON.stringify(v));

  const FORSLAG = [
    'Noen sovner på sofaen', 'Noen søler på duken', 'Noen kommer for sent', 'Noen synger med på en julesang',
    'Noen glemmer en gave', 'Noen spør «hva skal du bli?»', 'Noen snakker om været', 'Noen sier «nå er jeg mett»',
    'Noen tar en ekstra porsjon dessert', 'Noen gråter av en gave', 'Noen får sokker', 'Noen får en gave de har fra før',
    'Noen ser Tre nøtter til Askepott', 'Noen åpner en gave før det er lov', 'Noen knuser et glass', 'Noen tar en selfie',
    'Hunden/katten får julemat', 'Noen sier «det var da ikke nødvendig»', 'Noen tar en lang tur ut', 'Det snør',
    'Noen klager på at det er varmt inne', 'Noen spiller brettspill', 'Noen sovner før midnatt', 'Noen leter etter brillene',
    'Noen ringer et familiemedlem', 'Noen sier «i fjor var det …»', 'Noen spiser marsipangris', 'Noen danser rundt treet',
    'Noen gjemmer seg på kjøkkenet', 'Noen glemmer navnet på noen', 'Noen kommer med en pappa-vits', 'Noen åpner feil gave',
  ];

  // ---------- Tilstand ----------
  const tomtSpill = () => ({ v: 1, tittel: { verdi: 'Julebingo', tid: 0 }, storrelse: { verdi: 4, tid: 0 }, ting: {}, hendt: {}, spillere: {}, nullstilt: { tid: 0 } });

  let spillId = localStorage.getItem(LS + 'spill');
  let spill = spillId ? les('data.' + spillId, tomtSpill()) : tomtSpill();
  let meg = spillId ? localStorage.getItem(LS + 'meg.' + spillId) : null;
  let fane = localStorage.getItem(LS + 'fane') || 'brett';
  let redigerer = false;

  const nyest = (x, y) => (!x ? y : !y ? x : (y.tid || 0) > (x.tid || 0) ? y : x);
  function slaSammen(a, b) {
    if (!b || typeof b !== 'object') return a;
    const r = { v: 1 };
    for (const k of ['tittel', 'storrelse', 'nullstilt']) r[k] = nyest(a[k], b[k]) || tomtSpill()[k];
    for (const k of ['ting', 'hendt', 'spillere']) {
      r[k] = { ...(a[k] || {}) };
      for (const [id, x] of Object.entries(b[k] || {})) r[k][id] = nyest(r[k][id], x);
    }
    return r;
  }

  const N = () => spill.storrelse.verdi;
  const trengs = (n) => (n === 5 ? 24 : n * n);
  const aktiveTing = () => Object.entries(spill.ting).filter(([, t]) => !t.slettet).sort((a, b) => (a[1].laget || 0) - (b[1].laget || 0));
  const aktiveSpillere = () => Object.entries(spill.spillere).filter(([, s]) => !s.slettet);
  // Et kryss gjelder bare hvis det er satt etter siste «Fjern alle kryss».
  const erHendt = (id) => id === FRI || (!!spill.hendt[id]?.paa && spill.hendt[id].tid > spill.nullstilt.tid);
  const tingTekst = (id) => (id === FRI ? '⭐ Gratis' : spill.ting[id] && !spill.ting[id].slettet ? spill.ting[id].tekst : null);

  function linjer(brett, n) {
    if (!brett || brett.length !== n * n) return [];
    const res = [];
    for (let i = 0; i < n; i++) {
      res.push([...Array(n)].map((_, j) => i * n + j));
      res.push([...Array(n)].map((_, j) => j * n + i));
    }
    res.push([...Array(n)].map((_, j) => j * n + j));
    res.push([...Array(n)].map((_, j) => j * n + (n - 1 - j)));
    return res.filter((l) => l.every((i) => erHendt(brett[i]) && tingTekst(brett[i])));
  }
  const kryss = (brett) => (brett || []).filter((id) => id !== FRI && erHendt(id) && tingTekst(id)).length;

  function stokk(liste) {
    const a = [...liste];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  function trekkBrett(n) {
    const ids = stokk(aktiveTing().map(([id]) => id)).slice(0, trengs(n));
    if (ids.length < trengs(n)) return null;
    if (n === 5) ids.splice(12, 0, FRI);
    return ids;
  }

  // ---------- Lagring og synk ----------
  function lagreLokalt() {
    if (!spillId) return;
    skriv('data.' + spillId, spill);
    const liste = les('liste', []).filter((s) => s.id !== spillId);
    liste.unshift({ id: spillId, tittel: spill.tittel.verdi });
    skriv('liste', liste.slice(0, 20));
  }

  const kanSynke = () => !!(window.Delt && Delt.erSattOpp());
  let kobling = null;
  let venter = !!les('venter.' + spillId, false);
  let liveStatus = 'lokal';
  let sendKjede = Promise.resolve();
  let sendTimer = null;

  function visSynk() {
    const el = $('synk');
    const s = !kanSynke() ? 'lokal' : venter ? 'venter' : liveStatus;
    el.className = 'synk ' + s;
    el.title = { lokal: 'Lagres bare på denne telefonen', venter: 'Venter på å sende endringer', live: 'Synket med de andre', frakoblet: 'Ikke kontakt med de andre akkurat nå' }[s];
  }
  function settVenter(v) { venter = v; skriv('venter.' + spillId, v); visSynk(); }

  function koble() {
    if (!kanSynke() || !spillId) { visSynk(); return; }
    if (kobling) kobling.koblefra();
    const id = spillId;
    kobling = Delt.koble(APP, id, (innhold) => {
      if (id !== spillId) return;
      motta(innhold);
    }, (s) => { liveStatus = s; visSynk(); if (s === 'live') hent(); });
    hent();
  }
  function motta(innhold) {
    const for_ = JSON.stringify(spill);
    spill = slaSammen(spill, innhold);
    if (JSON.stringify(spill) !== for_) { lagreLokalt(); vis(); }
  }
  async function hent() {
    if (!kobling) return;
    try {
      const d = await kobling.hent();
      if (d) motta(d);
      if (venter || !d) planleggSending(0);
    } catch { liveStatus = 'frakoblet'; visSynk(); }
  }
  function planleggSending(ms = 400) {
    if (!kanSynke()) return;
    settVenter(true);
    clearTimeout(sendTimer);
    sendTimer = setTimeout(() => { sendKjede = sendKjede.then(send); }, ms);
  }
  async function send() {
    if (!kobling || !venter) return;
    try {
      const d = await kobling.hent();
      if (d) spill = slaSammen(spill, d);
      await kobling.lagre(spill);
      lagreLokalt();
      settVenter(false);
      Delt.merkSynk(APP, { ok: true, venter: 0 });
      vis();
    } catch (e) {
      Delt.merkSynk(APP, { ok: false, venter: 1, feil: e.message });
      liveStatus = 'frakoblet'; visSynk();
    }
  }
  addEventListener('online', () => hent());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') hent(); });

  function endre(fn) {
    fn(spill);
    lagreLokalt();
    vis();
    planleggSending();
  }

  // ---------- Spill: lage, bli med, bytte ----------
  function byttTil(id, data) {
    spillId = id;
    localStorage.setItem(LS + 'spill', id);
    spill = data || les('data.' + id, tomtSpill());
    meg = localStorage.getItem(LS + 'meg.' + id);
    venter = !!les('venter.' + id, false);
    fortidLinjer = null;
    lagreLokalt();
    koble();
    vis();
  }
  function nyttSpill() {
    byttTil(lagId(18), tomtSpill());
    planleggSending(0);
    if (!meg) spørNavn();
  }
  function idFraLenke(tekst) {
    const t = (tekst || '').trim();
    const m = t.match(/spill=([\w-]{20,})/) || t.match(/^([\w-]{20,})$/);
    return m ? m[1] : null;
  }
  function bliMed(tekst) {
    const id = idFraLenke(tekst);
    if (!id) { beskjed('Fant ingen spill-lenke i det du limte inn.'); return false; }
    if (id !== spillId) byttTil(id);
    if (!meg) spørNavn();
    return true;
  }
  const lenke = () => `${location.origin}${location.pathname}#spill=${spillId}`;

  // ---------- Beskjeder og feiring ----------
  let beskjedTimer = null;
  function beskjed(tekst, angre) {
    $('beskjed-tekst').textContent = tekst;
    $('angre').hidden = !angre;
    $('angre').onclick = () => { angre(); $('beskjed').hidden = true; };
    $('beskjed').hidden = false;
    clearTimeout(beskjedTimer);
    beskjedTimer = setTimeout(() => { $('beskjed').hidden = true; }, angre ? 5000 : 3000);
  }

  function feir(hvem) {
    const el = $('bingo');
    $('bingo-hvem').textContent = hvem;
    el.querySelectorAll('.fnugg').forEach((f) => f.remove());
    for (let i = 0; i < 40; i++) {
      const f = document.createElement('span');
      f.className = 'fnugg';
      f.textContent = ['❄️', '⭐', '🎄', '🎁', '✨'][i % 5];
      f.style.left = Math.random() * 100 + '%';
      f.style.animationDelay = Math.random() * 1.2 + 's';
      f.style.fontSize = 16 + Math.random() * 20 + 'px';
      el.appendChild(f);
    }
    el.hidden = false;
    if (navigator.vibrate) navigator.vibrate([80, 60, 80, 60, 200]);
    clearTimeout(feir.t);
    feir.t = setTimeout(() => { el.hidden = true; }, 3200);
  }
  $('bingo').addEventListener('click', () => { $('bingo').hidden = true; });

  // Husker antall bingolinjer per spiller, for å feire når noen får en ny.
  let fortidLinjer = null;
  function sjekkBingo() {
    const n = N();
    const nye = {};
    for (const [id, s] of aktiveSpillere()) nye[id] = s.n === n ? linjer(s.brett, n).length : 0;
    if (fortidLinjer) {
      const vinnere = aktiveSpillere().filter(([id]) => nye[id] > (fortidLinjer[id] ?? nye[id]));
      const megVant = vinnere.find(([id]) => id === meg);
      if (megVant) feir(vinnere.length > 1 ? 'Du og ' + vinnere.filter(([id]) => id !== meg).map(([, s]) => s.navn).join(', ') : 'Gratulerer, ' + megVant[1].navn + '!');
      else if (vinnere.length) feir(vinnere.map(([, s]) => s.navn).join(' og ') + ' fikk bingo!');
    }
    fortidLinjer = nye;
  }

  // ---------- Visning ----------
  function vis() {
    if (!spillId) return;
    sorgForBrett();
    document.title = spill.tittel.verdi || 'Julebingo';
    $('tittel').textContent = spill.tittel.verdi || 'Julebingo';
    document.querySelectorAll('[data-fane]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.fane === fane)));
    for (const f of ['brett', 'ting', 'stilling']) $('fane-' + f).hidden = f !== fane;
    visBrett();
    visTing();
    visStilling();
    visSynk();
    sjekkBingo();
  }

  // Spillere uten brett (eller med feil størrelse) får et nytt når det finnes nok ting.
  function sorgForBrett() {
    const n = N();
    const mangler = aktiveSpillere().filter(([, s]) => !s.brett || s.n !== n || s.brett.length !== n * n);
    if (!mangler.length || aktiveTing().length < trengs(n)) return;
    for (const [id, s] of mangler) spill.spillere[id] = { ...s, brett: trekkBrett(n), n, tid: naa() };
    lagreLokalt();
    planleggSending();
  }

  function visBrett() {
    const n = N();
    const s = meg && spill.spillere[meg];
    $('hvem').innerHTML = s ? `👤 ${esc(s.navn)} <span class="pil">▾</span>` : 'Velg hvem du er';
    const brettEl = $('brett');
    const melding = $('brett-melding');
    const antall = aktiveTing().length;
    const harBrett = s && s.brett && s.n === n && s.brett.length === n * n;
    $('rediger-brett').hidden = !harBrett;
    $('stokk-brett').hidden = !harBrett;
    if (!harBrett) {
      brettEl.innerHTML = '';
      melding.hidden = false;
      const mangler = trengs(n) - antall;
      melding.innerHTML = mangler > 0
        ? `<b>Legg inn ${mangler} ting til</b> for å lage brettene (${n} × ${n} trenger ${trengs(n)}).<br><button type="button" data-gaa="ting">📝 Legg inn ting</button>`
        : 'Lager brettet …';
      $('brett-status').textContent = '';
      $('brett-hjelp').textContent = '';
      return;
    }
    melding.hidden = true;
    const gode = new Set(linjer(s.brett, n).flat());
    brettEl.style.setProperty('--n', n);
    brettEl.className = 'brett n' + n + (redigerer ? ' redigerer' : '');
    brettEl.innerHTML = s.brett.map((id, i) => {
      const tekst = tingTekst(id);
      const krysset = tekst && erHendt(id);
      const kl = ['rute', krysset ? 'krysset' : '', gode.has(i) ? 'linje' : '', !tekst ? 'borte' : '', id === FRI ? 'fri' : ''].join(' ');
      return `<button type="button" class="${kl}" data-i="${i}"><span>${tekst ? esc(tekst) : '(fjernet)'}</span></button>`;
    }).join('');
    const l = linjer(s.brett, n).length;
    $('brett-status').textContent = `${kryss(s.brett)} kryss${l ? ` · ${l} bingo${l > 1 ? 'er' : ''} 🎉` : ''}`;
    $('brett-hjelp').textContent = redigerer
      ? 'Trykk på en rute for å bytte hva som står der.'
      : 'Trykk på en rute når det skjer. Krysset gjelder for alle som har den ruten.';
    $('rediger-brett').textContent = redigerer ? '✅ Ferdig' : '✏️ Velg rutene selv';
    $('rediger-brett').className = redigerer ? '' : 'sekundar';
  }

  function visTing() {
    const alle = aktiveTing();
    const hendt = alle.filter(([id]) => erHendt(id)).length;
    $('ting-info').textContent = alle.length
      ? `${alle.length} ting · ${hendt} har skjedd${alle.length < trengs(N()) ? ` · trenger minst ${trengs(N())} for ${N()} × ${N()}` : ''}`
      : 'Ingen ting ennå. Skriv inn noe dere tror vil skje i jula.';
    $('ting-liste').innerHTML = alle.map(([id, t]) => {
      const h = erHendt(id);
      const av = h && spill.hendt[id].av ? `<small>Krysset av ${esc(spill.hendt[id].av)}</small>` : t.av ? `<small>Lagt inn av ${esc(t.av)}</small>` : '';
      return `<li class="${h ? 'hendt' : ''}">
        <button type="button" class="avkryss" data-hendt="${esc(id)}" aria-label="Har skjedd">${h ? '✓' : ''}</button>
        <span class="ting-tekst">${esc(t.tekst)}${av}</span>
        <button type="button" class="fjern" data-slett="${esc(id)}" aria-label="Slett">×</button>
      </li>`;
    }).join('');
    $('forslag').hidden = alle.length >= 40;
  }

  function visStilling() {
    const n = N();
    const rader = aktiveSpillere().map(([id, s]) => {
      const ok = s.brett && s.n === n;
      return { id, s, l: ok ? linjer(s.brett, n).length : 0, k: ok ? kryss(s.brett) : 0, ok };
    }).sort((a, b) => b.l - a.l || b.k - a.k || a.s.navn.localeCompare(b.s.navn));
    if (!rader.length) { $('stilling').innerHTML = '<li class="dempet">Ingen spillere ennå.</li>'; return; }
    const lokale = new Set(les('lokale.' + spillId, []));
    $('stilling').innerHTML = rader.map(({ id, s, l, k, ok }, plass) => {
      const mini = ok ? `<div class="mini" style="--n:${n}">${s.brett.map((t) => `<i class="${erHendt(t) && tingTekst(t) ? 'x' : ''}"></i>`).join('')}</div>` : '<div class="mini tom"></div>';
      const merke = plass === 0 && (l || k) ? '👑 ' : '';
      const knapp = id === meg ? '<span class="du">Du</span>' : lokale.has(id) ? `<button type="button" class="sekundar liten" data-bytt="${esc(id)}">Spill som</button>` : '';
      return `<li>${mini}<span class="s-navn">${merke}${esc(s.navn)}<small>${l ? `<b>${l} bingo${l > 1 ? 'er' : ''}</b> · ` : ''}${k} kryss</small></span>${knapp}</li>`;
    }).join('');
  }

  // ---------- Handlinger ----------
  document.querySelectorAll('[data-fane]').forEach((b) => b.addEventListener('click', () => {
    fane = b.dataset.fane; localStorage.setItem(LS + 'fane', fane); redigerer = false; vis(); scrollTo(0, 0);
  }));
  document.addEventListener('click', (e) => {
    const g = e.target.closest('[data-gaa]');
    if (g) { fane = g.dataset.gaa; localStorage.setItem(LS + 'fane', fane); vis(); setTimeout(() => $('ny-ting-tekst').focus(), 50); }
  });

  function settHendt(id, paa) {
    const navn = meg && spill.spillere[meg] ? spill.spillere[meg].navn : '';
    endre((s) => { s.hendt[id] = { paa, av: navn, tid: naa() }; });
  }
  function vippHendt(id) {
    const var_ = erHendt(id);
    settHendt(id, !var_);
    const tekst = tingTekst(id);
    if (!var_) beskjed(`Krysset av: ${tekst}`, () => settHendt(id, false));
    else beskjed(`Fjernet krysset: ${tekst}`, () => settHendt(id, true));
  }

  let valgtRute = null;
  $('brett').addEventListener('click', (e) => {
    const r = e.target.closest('.rute');
    if (!r) return;
    const s = spill.spillere[meg];
    const i = Number(r.dataset.i);
    const id = s.brett[i];
    if (redigerer || !tingTekst(id)) { if (id !== FRI) aapneRute(i); return; }
    if (id === FRI) return;
    vippHendt(id);
  });

  function aapneRute(i) {
    valgtRute = i;
    const brett = spill.spillere[meg].brett;
    const ledige = aktiveTing().filter(([id]) => !brett.includes(id));
    $('rute-valg').innerHTML = ledige.length
      ? ledige.map(([id, t]) => `<li><button type="button" data-velg="${esc(id)}">${esc(t.tekst)}</button></li>`).join('')
      : '<li class="dempet">Alle tingene er allerede på brettet ditt.</li>';
    $('rute-ny-tekst').value = '';
    $('rute-vindu').showModal();
  }
  function settRute(tingId) {
    const i = valgtRute;
    endre((s) => {
      const sp = s.spillere[meg];
      const brett = [...sp.brett];
      brett[i] = tingId;
      s.spillere[meg] = { ...sp, brett, tid: naa() };
    });
    $('rute-vindu').close();
  }
  $('rute-valg').addEventListener('click', (e) => { const b = e.target.closest('[data-velg]'); if (b) settRute(b.dataset.velg); });
  $('rute-ny').addEventListener('submit', (e) => {
    e.preventDefault();
    const id = leggTilTing($('rute-ny-tekst').value);
    if (id) settRute(id);
  });
  $('rute-avbryt').addEventListener('click', () => $('rute-vindu').close());

  $('rediger-brett').addEventListener('click', () => { redigerer = !redigerer; vis(); });
  $('stokk-brett').addEventListener('click', () => {
    const s = spill.spillere[meg];
    if (kryss(s.brett) && !confirm('Vil du få et nytt tilfeldig brett? Rutene du har nå forsvinner.')) return;
    const gammelt = s.brett;
    endre((sp) => { sp.spillere[meg] = { ...s, brett: trekkBrett(N()), n: N(), tid: naa() }; });
    beskjed('Du fikk et nytt brett', () => endre((sp) => { sp.spillere[meg] = { ...sp.spillere[meg], brett: gammelt, tid: naa() }; }));
  });

  function leggTilTing(tekst) {
    tekst = (tekst || '').trim().replace(/\s+/g, ' ');
    if (!tekst) return null;
    const finnes = aktiveTing().find(([, t]) => t.tekst.toLowerCase() === tekst.toLowerCase());
    if (finnes) { beskjed('Den finnes allerede'); return finnes[0]; }
    const id = lagId(8);
    const av = meg && spill.spillere[meg] ? spill.spillere[meg].navn : '';
    endre((s) => { s.ting[id] = { tekst, av, laget: naa(), tid: naa() }; });
    return id;
  }
  $('ny-ting').addEventListener('submit', (e) => {
    e.preventDefault();
    if (leggTilTing($('ny-ting-tekst').value)) $('ny-ting-tekst').value = '';
    $('ny-ting-tekst').focus();
  });
  $('ting-liste').addEventListener('click', (e) => {
    const h = e.target.closest('[data-hendt]');
    if (h) { vippHendt(h.dataset.hendt); return; }
    const sl = e.target.closest('[data-slett]');
    if (sl) {
      const id = sl.dataset.slett;
      const t = spill.ting[id];
      const paaBrett = aktiveSpillere().filter(([, s]) => s.brett && s.brett.includes(id)).length;
      if (paaBrett && !confirm(`«${t.tekst}» står på ${paaBrett} brett. Slette den likevel? Ruten blir tom til noen velger noe annet.`)) return;
      endre((s) => { s.ting[id] = { ...t, slettet: true, tid: naa() }; });
      beskjed('Slettet', () => endre((s) => { s.ting[id] = { ...t, slettet: false, tid: naa() }; }));
    }
  });
  $('forslag').addEventListener('click', () => {
    const har = new Set(aktiveTing().map(([, t]) => t.tekst.toLowerCase()));
    const nye = FORSLAG.filter((f) => !har.has(f.toLowerCase()));
    if (!nye.length) { beskjed('Alle forslagene er lagt inn'); return; }
    const t0 = naa();
    endre((s) => { nye.forEach((tekst, i) => { s.ting[lagId(8)] = { tekst, av: '', laget: t0 + i, tid: t0 + i }; }); });
    beskjed(`La inn ${nye.length} forslag. Slett dem dere ikke vil ha.`);
  });

  // ---------- Hvem er du / spillere ----------
  let navnModus = 'meg';
  function spørNavn(modus = 'meg') {
    navnModus = modus;
    const andre = aktiveSpillere().filter(([id]) => id !== meg);
    $('navn-tittel').textContent = modus === 'ny' ? 'Hva heter den nye spilleren?' : meg ? 'Bytt spiller' : 'Hva heter du?';
    $('navn-valg').innerHTML = modus === 'meg' && andre.length
      ? '<p class="dempet">Er du en av disse?</p>' + andre.map(([id, s]) => `<button type="button" class="sekundar liten" data-er="${esc(id)}">${esc(s.navn)}</button>`).join('') + '<p class="dempet">Eller skriv et nytt navn:</p>'
      : '';
    $('navn-felt').value = '';
    $('navn-avbryt').hidden = !meg;
    $('navn-vindu').showModal();
  }
  function bliSpiller(id) {
    // Husk hvilke spillere som har spilt på denne telefonen, så man kan bytte mellom dem.
    skriv('lokale.' + spillId, [...new Set([...les('lokale.' + spillId, []), id])]);
    meg = id;
    localStorage.setItem(LS + 'meg.' + spillId, id);
    fortidLinjer = null;
    redigerer = false;
    $('navn-vindu').close();
    vis();
  }
  $('navn-valg').addEventListener('click', (e) => { const b = e.target.closest('[data-er]'); if (b) bliSpiller(b.dataset.er); });
  $('navn-skjema').addEventListener('submit', (e) => {
    e.preventDefault();
    const navn = $('navn-felt').value.trim();
    if (!navn) return;
    const finnes = aktiveSpillere().find(([, s]) => s.navn.toLowerCase() === navn.toLowerCase());
    if (finnes && navnModus === 'meg') { if (confirm(`${finnes[1].navn} finnes allerede. Er det deg?`)) bliSpiller(finnes[0]); return; }
    if (finnes) { beskjed('Det navnet er tatt'); return; }
    const id = lagId(8);
    const brett = trekkBrett(N());
    endre((s) => { s.spillere[id] = { navn, brett, n: N(), tid: naa() }; });
    bliSpiller(id);
  });
  $('navn-avbryt').addEventListener('click', () => $('navn-vindu').close());
  $('navn-vindu').addEventListener('cancel', (e) => { if (!meg) e.preventDefault(); });
  $('hvem').addEventListener('click', () => spørNavn('meg'));
  $('ny-spiller').addEventListener('click', () => spørNavn('ny'));
  $('stilling').addEventListener('click', (e) => {
    const b = e.target.closest('[data-bytt]');
    if (b) { bliSpiller(b.dataset.bytt); fane = 'brett'; vis(); }
  });

  // ---------- Inviter ----------
  $('inviter-knapp').addEventListener('click', () => {
    $('inviter-lenke').value = lenke();
    $('inviter-del').hidden = !navigator.share;
    $('inviter-vindu').showModal();
  });
  $('inviter-kopier').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(lenke()); beskjed('Lenken er kopiert'); } catch { $('inviter-lenke').select(); }
  });
  $('inviter-del').addEventListener('click', () => {
    navigator.share({ title: spill.tittel.verdi, text: `Bli med på ${spill.tittel.verdi}! 🎄`, url: lenke() }).catch(() => {});
  });
  $('inviter-lukk').addEventListener('click', () => $('inviter-vindu').close());

  // ---------- Meny ----------
  function visMeny() {
    $('m-tittel').value = spill.tittel.verdi;
    document.querySelectorAll('#m-storrelse [data-n]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.n) === N())));
    $('m-spill').innerHTML = les('liste', []).map((s) => `<li><button type="button" class="${s.id === spillId ? '' : 'sekundar'} liten" data-spill="${esc(s.id)}">${esc(s.tittel || 'Julebingo')}${s.id === spillId ? ' (åpent)' : ''}</button></li>`).join('');
  }
  $('meny-knapp').addEventListener('click', () => { visMeny(); $('meny').showModal(); });
  $('m-lukk').addEventListener('click', () => $('meny').close());
  $('m-tittel').addEventListener('change', () => {
    const t = $('m-tittel').value.trim() || 'Julebingo';
    endre((s) => { s.tittel = { verdi: t, tid: naa() }; });
  });
  $('m-storrelse').addEventListener('click', (e) => {
    const b = e.target.closest('[data-n]');
    if (!b || Number(b.dataset.n) === N()) return;
    const harKryss = aktiveSpillere().some(([, s]) => kryss(s.brett));
    if (harKryss && !confirm('Alle får nye brett i den nye størrelsen. Vil du det?')) return;
    endre((s) => { s.storrelse = { verdi: Number(b.dataset.n), tid: naa() }; });
    fortidLinjer = null;
    visMeny();
  });
  $('m-nullstill').addEventListener('click', () => {
    if (!confirm('Fjerne alle kryss for alle spillerne? Tingene og brettene blir som før.')) return;
    endre((s) => { s.nullstilt = { tid: naa() }; });
    fortidLinjer = null;
    $('meny').close();
  });
  $('m-spill').addEventListener('click', (e) => {
    const b = e.target.closest('[data-spill]');
    if (b && b.dataset.spill !== spillId) { byttTil(b.dataset.spill); $('meny').close(); if (!meg) spørNavn(); }
  });
  $('m-nytt').addEventListener('click', () => {
    if (!confirm('Starte et helt nytt spill? Det du har nå, finner du igjen under «Mine spill».')) return;
    $('meny').close();
    nyttSpill();
  });
  $('m-bli-med').addEventListener('submit', (e) => {
    e.preventDefault();
    $('meny').close();
    if (bliMed($('m-lenke').value)) $('m-lenke').value = '';
  });

  // ---------- Velkommen ----------
  $('v-nytt').addEventListener('click', () => { $('velkommen').close(); nyttSpill(); });
  $('v-bli-med').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!idFraLenke($('v-lenke').value)) { beskjed('Fant ingen spill-lenke i det du limte inn.'); return; }
    $('velkommen').close();
    bliMed($('v-lenke').value);
  });
  $('velkommen').addEventListener('cancel', (e) => e.preventDefault());

  // ---------- Oppstart ----------
  const fraLenke = idFraLenke(location.hash);
  if (/spill=/.test(location.hash)) history.replaceState(null, '', location.pathname);
  if (fraLenke && fraLenke !== spillId) byttTil(fraLenke);
  if (!spillId) {
    $('velkommen').showModal();
  } else {
    koble();
    vis();
    if (!meg) spørNavn();
  }

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
})();
