// Handleliste
// - Lagres alltid på telefonen (localStorage), så den virker uten nett.
// - Hvis felles/oppsett.js er fylt ut, kan lista gjøres felles: alle som har
//   lenken ser og endrer den samme lista, og endringer vises live.
// - Uten oppsett deles lista som en kopi i en lenke.
const APP = 'handleliste';
const NOKKEL = 'handleliste';
const FELLES_NOKKEL = 'handleliste-felles';
const EGEN_NOKKEL = 'handleliste-egen';
const TRETTI_DAGER = 30 * 24 * 3600 * 1000;
const $ = (id) => document.getElementById(id);

let varer = lastVarer(localStorage.getItem(NOKKEL));
let fellesId = localStorage.getItem(FELLES_NOKKEL);
let kobling = null;
let synkTimer = null;
let sisteStatus = 'frakoblet';

// ---------- data ----------
function lastVarer(json) {
  const liste = JSON.parse(json || '[]');
  // Eldre versjon lagret varer uten id; gi dem id.
  return liste.map((v) => ({ id: v.id || nyVareId(), navn: v.navn, ferdig: !!v.ferdig, endret: v.endret || 0, slettet: !!v.slettet }));
}
function nyVareId() { return Math.random().toString(36).slice(2) + Date.now().toString(36); }
const synlige = () => varer.filter((v) => !v.slettet);

// Slår sammen to versjoner av lista: for hver vare vinner den nyeste endringen.
function flett(a, b) {
  const kart = new Map();
  for (const v of [...a, ...(b || [])]) {
    const fra = kart.get(v.id);
    if (!fra || v.endret > fra.endret) kart.set(v.id, v);
  }
  const grense = Date.now() - TRETTI_DAGER;
  return [...kart.values()].filter((v) => !(v.slettet && v.endret < grense));
}

function lagreLokalt() { localStorage.setItem(NOKKEL, JSON.stringify(varer)); }

function endre(vare, endringer) {
  Object.assign(vare, endringer, { endret: Date.now() });
  oppdatert();
}

function oppdatert() {
  lagreLokalt();
  tegn();
  if (kobling) {
    clearTimeout(synkTimer);
    synkTimer = setTimeout(synk, 300);
  }
}

// ---------- felles liste ----------
async function synk() {
  if (!kobling) return;
  try {
    const fjern = await kobling.hent();
    varer = flett(varer, fjern?.varer);
    lagreLokalt();
    tegn();
    await kobling.lagre({ varer });
    visStatus('live');
  } catch {
    visStatus('frakoblet');
  }
}

function startFelles(id) {
  if (kobling) kobling.koblefra();
  fellesId = id;
  localStorage.setItem(FELLES_NOKKEL, id);
  kobling = Delt.koble(APP, id, (innhold) => {
    varer = flett(varer, innhold?.varer);
    lagreLokalt();
    tegn();
  }, visStatus);
  synk();
}

function sluttFelles() {
  if (kobling) kobling.koblefra();
  kobling = null;
  fellesId = null;
  localStorage.removeItem(FELLES_NOKKEL);
  varer = lastVarer(localStorage.getItem(EGEN_NOKKEL));
  localStorage.removeItem(EGEN_NOKKEL);
  lagreLokalt();
  tegn();
  melding('Du bruker nå din egen liste igjen.');
}

function visStatus(status = sisteStatus) {
  sisteStatus = status;
  if (!fellesId) { $('status').textContent = 'Lista er bare på denne telefonen.'; return; }
  $('status').textContent = status === 'live'
    ? '🟢 Felles liste, oppdateres live'
    : '⚪ Felles liste, venter på nett (endringer sendes når du er på nett igjen)';
}

// ---------- visning ----------
function tegn() {
  const ul = $('liste');
  ul.replaceChildren();
  for (const v of synlige()) {
    const li = document.createElement('li');
    li.className = v.ferdig ? 'ferdig' : '';
    const label = document.createElement('label');
    const boks = document.createElement('input');
    boks.type = 'checkbox';
    boks.checked = v.ferdig;
    boks.addEventListener('change', () => endre(v, { ferdig: boks.checked }));
    const tekst = document.createElement('span');
    tekst.textContent = v.navn;
    label.append(boks, tekst);
    const slett = document.createElement('button');
    slett.className = 'slett';
    slett.setAttribute('aria-label', `Slett ${v.navn}`);
    slett.textContent = '✕';
    slett.addEventListener('click', () => endre(v, { slettet: true }));
    li.append(label, slett);
    ul.append(li);
  }
  $('tom').hidden = synlige().length > 0;
  $('slutt').hidden = !fellesId;
  $('del').textContent = fellesId ? 'Inviter flere' : (Delt.erSattOpp() ? 'Gjør lista felles' : 'Del lista');
  visStatus();
}

function leggTil(navn) {
  navn = navn.trim();
  if (!navn) return;
  const finnes = synlige().find((v) => v.navn.toLowerCase() === navn.toLowerCase());
  if (finnes) { if (finnes.ferdig) endre(finnes, { ferdig: false }); return; }
  varer.push({ id: nyVareId(), navn, ferdig: false, endret: Date.now(), slettet: false });
  oppdatert();
}

function melding(tekst) {
  $('melding').textContent = tekst;
  setTimeout(() => { $('melding').textContent = ''; }, 5000);
}

async function delLenke(url, tekst) {
  try {
    if (navigator.share) await navigator.share({ title: 'Handleliste', text: tekst, url });
    else { await navigator.clipboard.writeText(url); melding('Lenken er kopiert. Lim den inn i en melding.'); }
  } catch { /* avbrutt */ }
}

// ---------- knapper ----------
$('ny').addEventListener('submit', (e) => {
  e.preventDefault();
  leggTil($('vare').value);
  $('vare').value = '';
});

$('rydd').addEventListener('click', () => {
  for (const v of synlige()) if (v.ferdig) Object.assign(v, { slettet: true, endret: Date.now() });
  oppdatert();
});

$('del').addEventListener('click', async () => {
  const base = `${location.origin}${location.pathname}`;
  if (Delt.erSattOpp()) {
    if (!fellesId) {
      localStorage.setItem(EGEN_NOKKEL, JSON.stringify(varer));
      startFelles(Delt.nyId());
      melding('Lista er nå felles. Send lenken til dem som skal være med.');
    }
    await delLenke(`${base}#felles=${fellesId}`, 'Bli med på handlelista vår:');
    return;
  }
  const igjen = synlige().filter((v) => !v.ferdig).map((v) => v.navn);
  if (!igjen.length) return melding('Ingenting å dele ennå.');
  await delLenke(`${base}#liste=${encodeURIComponent(JSON.stringify(igjen))}`, `Handleliste: ${igjen.join(', ')}`);
});

$('slutt').addEventListener('click', sluttFelles);

// ---------- åpnet fra en lenke? ----------
function visBanner(tittel, tekst, jaTekst, vedJa) {
  $('import-tittel').textContent = tittel;
  $('import-tekst').textContent = tekst;
  $('import-ja').textContent = jaTekst;
  $('import').hidden = false;
  $('import-ja').onclick = () => { $('import').hidden = true; vedJa(); };
  $('import-nei').onclick = () => { $('import').hidden = true; };
}

function sjekkLenke() {
  const felles = location.hash.match(/^#felles=([\w-]{20,})$/);
  const kopi = location.hash.match(/^#liste=(.+)$/);
  if (felles || kopi) history.replaceState(null, '', location.pathname);

  if (felles && felles[1] !== fellesId) {
    if (!Delt.erSattOpp()) return melding('Denne lenken krever felles lister, som ikke er satt opp ennå.');
    visBanner('Du er invitert til en felles handleliste', 'Alle med lenken ser og endrer den samme lista.', 'Bli med', () => {
      if (!fellesId) localStorage.setItem(EGEN_NOKKEL, JSON.stringify(varer));
      varer = [];
      startFelles(felles[1]);
    });
  } else if (kopi) {
    let delt = [];
    try { delt = JSON.parse(decodeURIComponent(kopi[1])).filter((x) => typeof x === 'string'); } catch {}
    if (delt.length) visBanner('Noen har delt en liste med deg', delt.join(', '), 'Legg til i min liste', () => delt.forEach(leggTil));
  }
}

window.addEventListener('online', synk);
window.addEventListener('hashchange', sjekkLenke);
document.addEventListener('visibilitychange', () => { if (!document.hidden) synk(); });

if (fellesId && Delt.erSattOpp()) startFelles(fellesId);
sjekkLenke();
tegn();
lagreLokalt();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
