// Synkstatus: viser om databasen svarer, om live-oppdatering virker mellom
// telefoner, og når hver app sist synket. Nye apper i apps.json dukker opp av seg selv.
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function siden(tid) {
  if (!tid) return 'aldri';
  const s = Math.round((Date.now() - new Date(tid).getTime()) / 1000);
  if (s < 10) return 'akkurat nå';
  if (s < 60) return `${s} sek siden`;
  if (s < 3600) return `${Math.round(s / 60)} min siden`;
  if (s < 86400) return `${Math.round(s / 3600)} t siden`;
  return `${Math.round(s / 86400)} dager siden`;
}

function settPrikk(el, tilstand) { el.className = 'prikk ' + (tilstand || ''); }

let apper = [];
let server = null; // { app: { antall, sist_endret } }
let serverFeil = null;

async function lastApper() {
  try { apper = await (await fetch('../../apps.json', { cache: 'no-cache' })).json(); } catch { /* bruker forrige */ }
}

async function sjekkDatabase() {
  if (!Delt.erSattOpp()) {
    settPrikk($('db-prikk'), 'feil');
    $('db-tekst').textContent = 'Ikke satt opp';
    $('db-detalj').textContent = 'felles/oppsett.js mangler adresse eller nøkkel. Appene lagrer bare på telefonen.';
    return;
  }
  const start = performance.now();
  try {
    const { data, error } = await Delt.klient().rpc('synk_oversikt');
    if (error) throw error;
    const ms = Math.round(performance.now() - start);
    server = Object.fromEntries((data || []).map((r) => [r.app, r]));
    serverFeil = null;
    settPrikk($('db-prikk'), 'ok');
    $('db-tekst').textContent = 'Tilkoblet';
    $('db-detalj').textContent = `Svarte på ${ms} ms. Sjekket ${new Date().toLocaleTimeString('no')}.`;
  } catch (e) {
    server = null;
    serverFeil = String(e.message || e);
    settPrikk($('db-prikk'), 'feil');
    const mangler = /synk_oversikt|function|404|PGRST202/i.test(serverFeil);
    $('db-tekst').textContent = navigator.onLine ? 'Får ikke kontakt' : 'Uten nett';
    $('db-detalj').textContent = mangler
      ? 'Databasen svarer, men oppsettet er ikke oppdatert. Kjør SQL-fila felles/supabase-oppsett.sql på nytt i Supabase.'
      : (navigator.onLine ? `Feil: ${serverFeil}. Hvis prosjektet er satt på pause, logg inn på supabase.com og trykk Restore.` : 'Koble til nett og prøv igjen.');
  }
}

function tegnApper() {
  const lokal = JSON.parse(localStorage.getItem('synk.status') || '{}');
  $('apper').innerHTML = apper.map((a) => {
    if (!a.delt) {
      return `<div class="app"><img src="../../${esc(a.ikon)}" alt=""><div><a href="../../${esc(a.sti)}">${esc(a.navn)}</a>
        <div class="rad"><span class="prikk"></span>Lagrer ikke felles data</div></div></div>`;
    }
    const l = lokal[a.id];
    const s = server && server[a.id];
    let tilstand = '', tekst;
    if (!l) { tekst = 'Ikke åpnet på denne telefonen ennå'; }
    else if (l.venter) { tilstand = 'vent'; tekst = `${l.venter} endring${l.venter === 1 ? '' : 'er'} venter på å bli sendt`; }
    else if (l.ok) { tilstand = 'ok'; tekst = `Synket ${siden(l.sistOk)}`; }
    else { tilstand = 'feil'; tekst = `Feilet ${siden(l.sjekket)}${l.sistOk ? ', sist OK ' + siden(l.sistOk) : ''}`; }
    const serverTekst = server
      ? (s ? `I databasen: ${s.antall} ting, sist endret ${siden(s.sist_endret)}` : 'Ingenting i databasen ennå')
      : 'Databasen: ukjent';
    return `<div class="app"><img src="../../${esc(a.ikon)}" alt=""><div><a href="../../${esc(a.sti)}">${esc(a.navn)}</a>
      <div class="rad"><span class="prikk ${tilstand}"></span>Denne telefonen: ${esc(tekst)}</div>
      <div class="rad"><span class="prikk ${server ? (s ? 'ok' : '') : 'feil'}"></span>${esc(serverTekst)}</div></div></div>`;
  }).join('') || '<p class="liten">Fant ingen apper.</p>';
}

// ----- Live-test med Supabase Realtime (presence + broadcast) -----
let navn = localStorage.getItem('synkstatus.navn');
if (!navn) {
  const ua = navigator.userAgent;
  navn = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : 'PC';
  navn += ' ' + Math.random().toString(36).slice(2, 5).toUpperCase();
  localStorage.setItem('synkstatus.navn', navn);
}
$('navn').value = navn;
let kanal = null;
const logg = [];

function loggFør(tekst) {
  logg.unshift({ tekst, tid: Date.now() });
  logg.length = Math.min(logg.length, 6);
  tegnLogg();
}
function tegnLogg() {
  $('logg').innerHTML = logg.map((l) => `<li>${esc(l.tekst)} <span class="liten">· ${siden(l.tid)}</span></li>`).join('');
}

function kobleLive() {
  if (!Delt.erSattOpp()) { $('live-tekst').textContent = 'Ikke satt opp'; settPrikk($('live-prikk'), 'feil'); return; }
  const sb = Delt.klient();
  if (kanal) sb.removeChannel(kanal);
  kanal = sb.channel('synkstatus', { config: { presence: { key: navn }, broadcast: { self: false } } });
  kanal
    .on('presence', { event: 'sync' }, () => {
      const andre = Object.keys(kanal.presenceState()).filter((n) => n !== navn);
      $('enheter').innerHTML = [`<span>${esc(navn)} (denne)</span>`, ...andre.map((n) => `<span>${esc(n)}</span>`)].join('');
      $('live-tekst').textContent = andre.length ? `Live: ${andre.length + 1} telefoner er koblet til` : 'Live, men ingen andre er koblet til nå';
    })
    .on('broadcast', { event: 'test' }, ({ payload }) => {
      const ms = Math.max(0, Date.now() - payload.sendt);
      loggFør(`Mottok test-signal fra ${payload.fra} (${ms} ms)`);
      kanal.send({ type: 'broadcast', event: 'svar', payload: { fra: navn, til: payload.fra, sendt: payload.sendt } });
    })
    .on('broadcast', { event: 'svar' }, ({ payload }) => {
      if (payload.til !== navn) return;
      loggFør(`${payload.fra} mottok signalet ditt (${Date.now() - payload.sendt} ms tur-retur)`);
    })
    .subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        settPrikk($('live-prikk'), 'ok');
        if (/Kobler|brutt/.test($('live-tekst').textContent)) $('live-tekst').textContent = 'Live, men ingen andre er koblet til nå';
        await kanal.track({ fra: navn, tid: Date.now() });
      } else {
        settPrikk($('live-prikk'), 'feil');
        $('live-tekst').textContent = 'Live-forbindelsen er brutt. Prøver igjen …';
      }
    });
}

$('send').addEventListener('click', () => {
  if (!kanal) return;
  kanal.send({ type: 'broadcast', event: 'test', payload: { fra: navn, sendt: Date.now() } });
  loggFør('Sendte test-signal');
});

$('navn').addEventListener('change', () => {
  const ny = $('navn').value.trim();
  if (!ny || ny === navn) return;
  navn = ny;
  localStorage.setItem('synkstatus.navn', navn);
  kobleLive();
});

async function oppdater() {
  await Promise.all([lastApper(), sjekkDatabase()]);
  tegnApper();
  tegnLogg();
}

oppdater();
kobleLive();
setInterval(oppdater, 10000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) oppdater(); });
addEventListener('online', oppdater);

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
