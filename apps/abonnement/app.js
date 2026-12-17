// Abonnement: en enkel oversikt over abonnement og forsikringer.
// Alt ligger i samlingen «abonnement». Forsikringer har type: 'forsikring' (abonnement har ingen type).
// «hvem» er 'felles' eller bruker-id til den det gjelder for i husstanden.
// Delt i husstanden (samme innlogging og husstand som Hverdag, via felles/husstand-db.js):
// hvert abonnement er et dokument i samlingen «abonnement», og endringer kommer live.
// Er databasen ikke satt opp, lagres alt bare på telefonen (localStorage).
const LAGRINGSNOKKEL = 'abonnement.v1';
const DELT = !!(window.Husstand && window.Husstand.aktiv);
let db = null;        // husstandens database når den er klar
let lastet = !DELT;   // har vi fått dataene ennå?

function last() {
  try {
    const data = JSON.parse(localStorage.getItem(LAGRINGSNOKKEL) || '{}');
    return Array.isArray(data.abonnement) ? data.abonnement : [];
  } catch { return []; }
}
let abonnement = DELT ? [] : last();
const lagreLokalt = () => { if (!DELT) localStorage.setItem(LAGRINGSNOKKEL, JSON.stringify({ abonnement })); };
const utenId = ({ id, ...resten }) => resten;
// Lagrer ett abonnement (i husstanden, eller på telefonen).
function lagreEn(a) { if (db) db.doc('abonnement/' + a.id).set(utenId(a)); else lagreLokalt(); }
function slettEn(a) { if (db) db.doc('abonnement/' + a.id).delete(); else lagreLokalt(); }

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const vibrer = (ms = 12) => { try { navigator.vibrate && navigator.vibrate(ms); } catch {} };

// ---------- Temaer ----------
// [id, navn, farge1, farge2, farge3, pynt]
const TEMAER = [
  ['mint', 'Mint', '#0f4c4a', '#0f766e', '#34b39a', '🌿'],
  ['hav', 'Hav', '#16324f', '#2b6c8f', '#3fb6c8', '🌊'],
  ['plomme', 'Plomme', '#4b1f48', '#8e2f6f', '#ff7a59', '🍑'],
  ['solnedgang', 'Solnedgang', '#b4325a', '#f0644a', '#ffb347', '🌅'],
  ['skog', 'Skog', '#1f3d2b', '#2f6b47', '#8fb339', '🌲'],
  ['lavendel', 'Lavendel', '#4a3a8c', '#7b61c9', '#c69df2', '💜'],
  ['jul', 'Jul', '#6e0f1d', '#b3202e', '#1f6b3a', '🎄'],
  ['natt', 'Natt', '#15112c', '#2f2363', '#7a4fc2', '🌙'],
];
const TEMANOKKEL = 'abonnement.tema';
function brukTema(id) {
  const t = TEMAER.find((x) => x[0] === id) || TEMAER[0];
  document.documentElement.dataset.tema = t[0];
  document.querySelector('meta[name=theme-color]').content = t[2];
  return t[0];
}
let tema = brukTema(localStorage.getItem(TEMANOKKEL) || 'mint');

// ---------- Ikoner ----------
const IKONER = ['📺', '🎬', '🎵', '🎧', '🎮', '📚', '📰', '☁️', '📱', '🌐', '⚡', '🏠', '🚗', '🛡️', '💪', '🍔', '🐶', '💊', '✂️', '💳', '🎁', '⭐'];
// Gjetter et ikon ut fra navnet (kan byttes i skjemaet).
const GJETT = [
  [/netflix|hbo|max|viaplay|disney|tv ?2|nrk|prime|apple ?tv|film|strøm(ming|etjeneste)|youtube|tv/i, '📺'],
  [/spotify|tidal|musikk|deezer/i, '🎵'],
  [/podcast|audible|storytel|bookbeat|lydbok/i, '🎧'],
  [/playstation|xbox|nintendo|spill|game|steam/i, '🎮'],
  [/avis|aftenposten|vg|dagbladet|nyhet|blad/i, '📰'],
  [/icloud|google one|dropbox|onedrive|sky|lagring/i, '☁️'],
  [/mobil|telefon|telia|telenor|ice|talkmore|abonnement/i, '📱'],
  [/internett|bredbånd|fiber|wifi|altibox/i, '🌐'],
  [/strøm|elektrisitet|fjordkraft|tibber/i, '⚡'],
  [/forsikring|if |gjensidige|tryg|fremtind/i, '🛡️'],
  [/bil|parkering|bom|autopass|lading/i, '🚗'],
  [/husleie|lån|bolig|felleskost/i, '🏠'],
  [/trening|sats|gym|fitness|treningssenter|evo/i, '💪'],
  [/mat|hellofresh|godtlevert|adams|kasse|foodora|wolt/i, '🍔'],
  [/hund|katt|dyr|vet/i, '🐶'],
  [/bok|kindle|lese/i, '📚'],
  [/frisør|klipp/i, '✂️'],
];
const IKONER_F = ['🚗', '🏠', '🛋️', '✈️', '❤️', '🩹', '🦷', '🐶', '⛵', '🏍️', '📱', '👶', '🛡️', '⭐'];
const GJETT_F = [
  [/bil|kasko|ansvar/i, '🚗'],
  [/innbo|løsøre|møbler/i, '🛋️'],
  [/hus|bolig|villa|hytte|eiendom/i, '🏠'],
  [/reise/i, '✈️'],
  [/liv|uføre|kritisk sykdom|død/i, '❤️'],
  [/ulykke|skade|behandling|helse/i, '🩹'],
  [/tann/i, '🦷'],
  [/hund|katt|dyr|agria/i, '🐶'],
  [/båt/i, '⛵'],
  [/mc|motorsykkel|moped|scooter/i, '🏍️'],
  [/mobil|telefon|elektronikk|pc/i, '📱'],
  [/barn/i, '👶'],
];
const erF = (a) => a.type === 'forsikring';
const gjettIkon = (navn, forsikring = fane === 'forsikring') => forsikring
  ? (GJETT_F.find(([r]) => r.test(navn)) || [null, '🛡️'])[1]
  : (GJETT.find(([r]) => r.test(navn)) || [null, '⭐'])[1];
const ikonFor = (a) => a.ikon || gjettIkon(a.navn, erF(a));

// ---------- Faner og hvem det gjelder for ----------
const TEKST = {
  abonnement: { tittel: 'Abonnement', ent: 'abonnement', ny: 'Nytt abonnement', endre: 'Endre abonnement', knapp: '＋ Legg til abonnement',
    plass: 'F.eks. Netflix', tom: 'Ingen abonnement ennå', tomTekst: 'Legg inn det dere betaler for, så ser dere totalen her.', dato: 'Neste trekk (valgfritt)' },
  forsikring: { tittel: 'Forsikringer', ent: 'forsikring', ny: 'Ny forsikring', endre: 'Endre forsikring', knapp: '＋ Legg til forsikring',
    plass: 'F.eks. Bilforsikring', tom: 'Ingen forsikringer ennå', tomTekst: 'Legg inn forsikringene deres, så ser dere hva som gjelder for hvem.', dato: 'Neste betaling (valgfritt)' },
};
let fane = localStorage.getItem('abonnement.fane') === 'forsikring' ? 'forsikring' : 'abonnement';
let filter = 'alle'; // 'alle', 'felles' eller en bruker-id
const medlemmer = () => (DELT ? Husstand.medlemmer() : []);
const harPersoner = () => medlemmer().length > 1;
const PERSONFARGER = ['#e76f51', '#2a9d8f', '#7b61c9', '#d9a21b', '#3b82f6', '#db2777'];
function person(hvem) {
  if (!hvem || hvem === 'felles') return { id: 'felles', navn: 'Felles', kort: '👥', farge: 'var(--dempet)' };
  const liste = medlemmer(), i = liste.findIndex((m) => m.bruker_id === hvem);
  const navn = i >= 0 ? liste[i].navn || '?' : 'Tidligere medlem';
  return { id: hvem, navn, kort: navn.charAt(0).toUpperCase(), farge: PERSONFARGER[(i < 0 ? 5 : i) % PERSONFARGER.length] };
}
const iFane = () => abonnement.filter((a) => (fane === 'forsikring') === erF(a));
const gjelder = (a, f = filter) => f === 'alle' || (a.hvem || 'felles') === f;

// Hvert abonnement får en fast farge (1–8) når det lages, så fargen ikke hopper rundt.
function ledigFarge(forsikring = fane === 'forsikring') {
  const brukt = new Set(abonnement.filter((a) => erF(a) === forsikring).map((a) => a.farge));
  for (let i = 1; i <= 8; i++) if (!brukt.has(i)) return i;
  return 0; // grå når alle 8 er brukt
}

// ---------- Tall og datoer ----------
const kroner = (n) => new Intl.NumberFormat('nb-NO', { maximumFractionDigits: n % 1 ? 2 : 0, minimumFractionDigits: n % 1 ? 2 : 0 }).format(n) + ' kr';
const lesPris = (tekst) => {
  const n = parseFloat(String(tekst).replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
};

const iDag = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const tilDato = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const tilTekst = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dagerIMnd = (y, m) => new Date(y, m + 1, 0).getDate();

// Flytter neste trekk fram én periode. «dag» er dagen du valgte, så 31. blir
// 28./30. i korte måneder og 31. igjen når måneden har 31 dager.
function nestePeriode(d, hvorOfte, dag) {
  const y = d.getFullYear() + (hvorOfte === 'ar' ? 1 : 0);
  const m = d.getMonth() + (hvorOfte === 'ar' ? 0 : 1);
  const ny = new Date(y, m, 1);
  ny.setDate(Math.min(dag, dagerIMnd(ny.getFullYear(), ny.getMonth())));
  return ny;
}

// Datoer som har passert flyttes automatisk til neste gang det trekkes.
function oppdaterDatoer() {
  const idag = iDag();
  for (const a of abonnement) {
    if (!a.neste) continue;
    let d = tilDato(a.neste), endret = false;
    while (d < idag) { d = nestePeriode(d, a.hvorOfte, a.dag || d.getDate()); endret = true; }
    if (endret) { a.neste = tilTekst(d); lagreEn(a); }
  }
}

function nar(s) {
  const d = tilDato(s);
  const dager = Math.round((d - iDag()) / 86400000);
  const dato = d.toLocaleDateString('nb-NO', { day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) });
  if (dager === 0) return { tekst: 'Trekkes i dag', kort: 'i dag', snart: true };
  if (dager === 1) return { tekst: 'Trekkes i morgen', kort: 'i morgen', snart: true };
  return { tekst: `${dato} · om ${dager} dager`, kort: `om ${dager} dager`, snart: dager <= 7 };
}

// ---------- Visning ----------
const perMnd = (a) => (a.hvorOfte === 'ar' ? a.pris / 12 : a.pris);
let visteSum = 0;
let nyId = null;

// Tallet øverst teller seg opp/ned til ny verdi.
function tellTil(mal) {
  const el = $('per-maned');
  const fra = visteSum, start = performance.now(), tid = 650;
  visteSum = mal;
  if (fra === mal || matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = kroner(mal); return; }
  const steg = (na) => {
    const t = Math.min(1, (na - start) / tid), e = 1 - Math.pow(1 - t, 3);
    el.textContent = kroner(Math.round(fra + (mal - fra) * e));
    if (t < 1) requestAnimationFrame(steg);
  };
  requestAnimationFrame(steg);
}

function vis(puls) {
  oppdaterDatoer();
  const T = TEKST[fane];
  document.querySelector('.topp h1').textContent = T.tittel;
  document.querySelectorAll('#faner [data-fane]').forEach((b) => b.setAttribute('aria-selected', b.dataset.fane === fane));
  $('ny').textContent = T.knapp;
  $('tom-tittel').textContent = T.tom; $('tom-tekst').textContent = T.tomTekst;
  if (filter !== 'alle' && filter !== 'felles' && !medlemmer().some((m) => m.bruker_id === filter)) filter = 'alle';
  visPersoner();
  const alleIFane = iFane();
  const abonnement = alleIFane.filter((a) => gjelder(a));
  $('sum-hvem').hidden = filter === 'alle';
  $('sum-hvem').textContent = filter === 'alle' ? '' : person(filter).navn;
  const perManed = abonnement.reduce((s, a) => s + perMnd(a), 0);
  const perAr = abonnement.reduce((s, a) => s + (a.hvorOfte === 'ar' ? a.pris : a.pris * 12), 0);
  tellTil(Math.round(perManed));
  $('per-ar').textContent = `${kroner(Math.round(perAr))} i året`;
  $('per-dag').textContent = `≈ ${kroner(Math.round(perAr / 365))} om dagen`;
  if (puls) { const s = $('sum'); s.classList.remove('puls'); void s.offsetWidth; s.classList.add('puls'); }

  const sortert = [...abonnement].sort((a, b) =>
    (a.neste || '9999').localeCompare(b.neste || '9999') || a.navn.localeCompare(b.navn, 'nb'));

  // Neste trekk øverst
  const forst = sortert.find((a) => a.neste);
  $('neste').hidden = !forst;
  if (forst) {
    const n = nar(forst.neste);
    $('neste').textContent = `${ikonFor(forst)} Neste: ${forst.navn} ${n.kort}`;
  }

  // Fordeling: andel av det du betaler per måned
  const etterStr = [...abonnement].sort((a, b) => perMnd(b) - perMnd(a));
  $('fordeling').hidden = abonnement.length < 2 || perManed <= 0;
  if (perManed > 0) {
    const andel = (a) => perMnd(a) / perManed;
    const pst = (x) => (x < 0.01 ? '<1 %' : Math.round(x * 100) + ' %');
    $('stolpe').innerHTML = etterStr.filter((a) => a.pris > 0).map((a) =>
      `<span style="flex-grow:${andel(a)};background:var(--s${a.farge || 0})" title="${esc(a.navn)}: ${kroner(Math.round(perMnd(a)))} i mnd (${pst(andel(a))})"></span>`).join('');
    $('stolpe').setAttribute('aria-label', 'Fordeling: ' + etterStr.map((a) => `${a.navn} ${pst(andel(a))}`).join(', '));
    const vis5 = etterStr.slice(0, 5), resten = etterStr.slice(5);
    const restAndel = resten.reduce((s, a) => s + andel(a), 0);
    $('forklaring').innerHTML = vis5.map((a) =>
      `<li><span class="prikk" style="background:var(--s${a.farge || 0})"></span><span class="navn">${esc(a.navn)}</span><span class="andel">${pst(andel(a))}</span></li>`).join('') +
      (resten.length ? `<li><span class="prikk" style="background:var(--s0)"></span><span class="navn">${resten.length} andre</span><span class="andel">${pst(restAndel)}</span></li>` : '');
  }

  $('tom').hidden = alleIFane.length > 0 || !lastet;
  $('ingen-her').hidden = !(alleIFane.length > 0 && abonnement.length === 0);
  $('ingen-her').textContent = `Ingenting som gjelder for ${person(filter).navn} her ennå.`;
  $('liste').innerHTML = sortert.map((a) => {
    const n = a.neste ? nar(a.neste) : null;
    const p = person(a.hvem);
    const linje = [a.selskap, a.notat].filter(Boolean).map(esc).join(' · ');
    return `<li><button class="rad${a.id === nyId ? ' ny-rad' : ''}" data-id="${esc(a.id)}">
      <span class="ikon" style="--c:var(--s${a.farge || 0})">${esc(ikonFor(a))}${harPersoner() ? `<i class="hvem" style="--p:${p.farge}" title="${esc(p.navn)}">${esc(p.kort)}</i>` : ''}</span>
      <span class="rad-midt"><strong>${esc(a.navn)}</strong>
        ${linje ? `<small>${linje}</small>` : ''}
        ${n ? `<small class="${n.snart ? 'snart' : ''}">${esc(n.tekst)}</small>` : ''}</span>
      <span class="rad-hoyre"><strong>${kroner(a.pris)}</strong><small>${a.hvorOfte === 'ar' ? 'i året' : 'i måneden'}</small></span>
    </button></li>`;
  }).join('');
  nyId = null;
}

// Filter-knapper og «Per person»-kortet
function visPersoner() {
  const vis_ = harPersoner();
  $('filter').hidden = !vis_;
  $('per-person').hidden = !vis_ || filter !== 'alle' || !iFane().length;
  if (!vis_) { filter = 'alle'; return; }
  const valg = [{ id: 'alle', navn: 'Alle' }, person('felles'), ...medlemmer().map((m) => person(m.bruker_id))];
  $('filter').innerHTML = valg.map((p) =>
    `<button type="button" data-filter="${esc(p.id)}" aria-pressed="${p.id === filter}">${p.id === 'alle' ? '' : `<i style="--p:${p.farge}">${esc(p.kort)}</i>`}${esc(p.navn)}</button>`).join('');
  const liste = iFane();
  const totalt = liste.reduce((s, a) => s + perMnd(a), 0) || 1;
  $('per-person-liste').innerHTML = valg.slice(1).map((p) => {
    const hans = liste.filter((a) => gjelder(a, p.id));
    const sum = hans.reduce((s, a) => s + perMnd(a), 0);
    return `<li><button type="button" data-filter="${esc(p.id)}">
      <i style="--p:${p.farge}">${esc(p.kort)}</i>
      <span class="pp-navn"><strong>${esc(p.navn)}</strong><small>${hans.length} ${hans.length === 1 ? TEKST[fane].ent : (fane === 'forsikring' ? 'forsikringer' : 'abonnement')}</small>
        <span class="pp-stolpe"><span style="width:${(sum / totalt) * 100}%;background:${p.farge}"></span></span></span>
      <span class="pp-sum">${kroner(Math.round(sum))}<small>i mnd</small></span>
    </button></li>`;
  }).join('');
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-filter]');
  if (!b) return;
  filter = b.dataset.filter; vibrer(); vis();
  if (b.closest('#per-person')) scrollTo({ top: 0, behavior: 'smooth' });
});
$('faner').addEventListener('click', (e) => {
  const b = e.target.closest('[data-fane]');
  if (!b || b.dataset.fane === fane) return;
  fane = b.dataset.fane; localStorage.setItem('abonnement.fane', fane);
  vibrer(); visteSum = 0; vis(true);
});

// ---------- Beskjed nederst (med angre) ----------
let beskjedTid;
function beskjed(tekst, angre) {
  $('beskjed-tekst').textContent = tekst;
  $('angre').hidden = !angre;
  $('angre').onclick = () => { angre(); $('beskjed').hidden = true; };
  $('beskjed').hidden = false;
  clearTimeout(beskjedTid);
  beskjedTid = setTimeout(() => { $('beskjed').hidden = true; }, angre ? 5000 : 2500);
}

// ---------- Legg til / endre ----------
const skjema = $('skjema');
let redigerer = null;
let valgtIkon = null; // null = gjett ut fra navnet

function tegnIkoner() {
  const vist = valgtIkon || gjettIkon($('f-navn').value);
  $('ikon-valg').innerHTML = (fane === 'forsikring' ? IKONER_F : IKONER).map((i) =>
    `<button type="button" role="radio" aria-checked="${i === vist}" data-ikon="${i}">${i}</button>`).join('');
  const valgt = $('ikon-valg').querySelector('[aria-checked=true]');
  if (valgt) $('ikon-valg').scrollLeft = valgt.offsetLeft - $('ikon-valg').clientWidth / 2 + valgt.offsetWidth / 2;
}
$('ikon-valg').addEventListener('click', (e) => {
  const b = e.target.closest('[data-ikon]');
  if (!b) return;
  valgtIkon = b.dataset.ikon; vibrer();
  $('ikon-valg').querySelectorAll('[data-ikon]').forEach((x) => x.setAttribute('aria-checked', x === b));
});
$('f-navn').addEventListener('input', () => { if (!valgtIkon) tegnIkoner(); });

let valgtHvem = 'felles';
function tegnHvem() {
  $('f-hvem-felt').hidden = !harPersoner();
  const valg = [person('felles'), ...medlemmer().map((m) => person(m.bruker_id))];
  if (valgtHvem !== 'felles' && !valg.some((p) => p.id === valgtHvem)) valg.push(person(valgtHvem));
  $('f-hvem').innerHTML = valg.map((p) =>
    `<button type="button" role="radio" aria-checked="${p.id === valgtHvem}" data-hvem="${esc(p.id)}"><i style="--p:${p.farge}">${esc(p.kort)}</i>${esc(p.navn)}</button>`).join('');
}
$('f-hvem').addEventListener('click', (e) => {
  const b = e.target.closest('[data-hvem]');
  if (b) { valgtHvem = b.dataset.hvem; vibrer(); tegnHvem(); }
});

function apne(a) {
  redigerer = a || null;
  const T = TEKST[fane];
  $('skjema-tittel').textContent = a ? T.endre : T.ny;
  $('f-navn').placeholder = T.plass;
  $('f-dato-tekst').textContent = T.dato;
  $('f-ekstra').hidden = fane !== 'forsikring';
  $('f-selskap').value = a ? a.selskap || '' : '';
  $('f-notat').value = a ? a.notat || '' : '';
  $('slett').textContent = fane === 'forsikring' ? 'Slett forsikring' : 'Slett abonnement';
  valgtHvem = a ? a.hvem || 'felles' : (filter !== 'alle' ? filter : 'felles');
  tegnHvem();
  $('f-navn').value = a ? a.navn : '';
  $('f-pris').value = a ? String(a.pris).replace('.', ',') : '';
  $('f-dato').value = a && a.neste ? a.neste : '';
  $('form').querySelector(`input[name=hvor-ofte][value=${a ? a.hvorOfte : 'maned'}]`).checked = true;
  $('slett').hidden = !a;
  valgtIkon = a ? a.ikon || null : null;
  skjema.showModal();
  tegnIkoner();
  if (!a) $('f-navn').focus();
}

$('ny').addEventListener('click', () => apne());
$('liste').addEventListener('click', (e) => {
  const rad = e.target.closest('.rad');
  if (rad) apne(abonnement.find((a) => a.id === rad.dataset.id));
});
$('avbryt').addEventListener('click', () => skjema.close());

$('form').addEventListener('submit', (e) => {
  const navn = $('f-navn').value.trim();
  const pris = lesPris($('f-pris').value);
  if (!navn || pris === null) {
    e.preventDefault();
    (navn ? $('f-pris') : $('f-navn')).focus();
    if (pris === null && navn) $('f-pris').setCustomValidity('Skriv inn et tall, f.eks. 149');
    $('form').reportValidity();
    $('f-pris').setCustomValidity('');
    return;
  }
  const neste = $('f-dato').value || '';
  const data = {
    navn, pris, neste,
    hvorOfte: $('form').querySelector('input[name=hvor-ofte]:checked').value,
    dag: neste ? tilDato(neste).getDate() : null,
    ikon: valgtIkon || gjettIkon(navn),
    hvem: valgtHvem || 'felles',
  };
  if (fane === 'forsikring') {
    data.type = 'forsikring';
    data.selskap = $('f-selskap').value.trim();
    data.notat = $('f-notat').value.trim();
  }
  if (redigerer) {
    if (!data.type) delete redigerer.type;
    Object.assign(redigerer, data);
    lagreEn(redigerer); vis(true); vibrer();
    beskjed(`${data.ikon} ${navn} er oppdatert`);
  } else {
    const ny = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), farge: ledigFarge(fane === 'forsikring'), ...data };
    abonnement.push(ny);
    nyId = ny.id;
    lagreEn(ny); vis(true); vibrer(20);
    beskjed(`${data.ikon} ${navn} lagt til · +${kroner(Math.round(perMnd(ny)))} i mnd`);
  }
});

$('slett').addEventListener('click', () => {
  if (!redigerer) return;
  const slettet = redigerer;
  abonnement = abonnement.filter((a) => a !== slettet);
  slettEn(slettet);
  skjema.close();
  vis(true); vibrer();
  beskjed(`${slettet.navn} er slettet`, () => {
    if (!abonnement.some((a) => a.id === slettet.id)) abonnement.push(slettet);
    lagreEn(slettet); nyId = slettet.id; vis(true);
  });
});

// Lukk skjemaet ved trykk utenfor.
skjema.addEventListener('click', (e) => { if (e.target === skjema) skjema.close(); });

// ---------- Temavelger ----------
function tegnTemaer() {
  $('temaer').innerHTML = TEMAER.map(([id, navn, a, b, c, pynt]) =>
    `<button type="button" data-tema="${id}" aria-pressed="${id === tema}"><i style="background:linear-gradient(140deg,${a},${b} 55%,${c})">${pynt}</i>${navn}</button>`).join('');
}
$('tema-knapp').addEventListener('click', () => { tegnTemaer(); $('tema-vindu').showModal(); });
$('temaer').addEventListener('click', (e) => {
  const b = e.target.closest('[data-tema]');
  if (!b) return;
  tema = brukTema(b.dataset.tema);
  localStorage.setItem(TEMANOKKEL, tema);
  vibrer(); tegnTemaer();
});
$('tema-lukk').addEventListener('click', () => $('tema-vindu').close());
$('tema-vindu').addEventListener('click', (e) => { if (e.target === $('tema-vindu')) $('tema-vindu').close(); });

// Abonnement uten farge (fra før temaene): gi dem en.
function giFarger() {
  for (const a of abonnement) if (!Number.isInteger(a.farge)) { a.farge = null; a.farge = ledigFarge(erF(a)); lagreEn(a); }
}

// ---------- Husstand: delte data ----------
function visDeling() {
  vis();
  const el = $('deling');
  if (!DELT) { el.hidden = true; return; }
  const meg = Husstand.info() && Husstand.info().meg.id;
  const alle = Husstand.medlemmer();
  const andre = alle.filter((m) => m.bruker_id !== meg).map((m) => m.navn);
  el.hidden = false;
  const tekst = andre.length ? `Delt med ${andre.length > 1 ? andre.slice(0, -1).join(', ') + ' og ' + andre.slice(-1) : andre[0]}` : 'Bare deg i husstanden';
  el.setAttribute('aria-label', tekst); el.title = tekst;
  $('deling-antall').hidden = alle.length < 2;
  $('deling-antall').textContent = alle.length;
}

async function startDelt() {
  addEventListener('husstand', visDeling);
  db = await window.claude.use('db');
  visDeling();
  // Første gang: ta med det som ligger lagret bare på denne telefonen.
  const lokale = last();
  if (lokale.length) {
    const snap = await db.collection('abonnement').get();
    const finnes = new Set(snap.docs.map((d) => d.id));
    for (const a of lokale) if (!finnes.has(a.id)) db.doc('abonnement/' + a.id).set(utenId(a));
    localStorage.removeItem(LAGRINGSNOKKEL);
    beskjed(`${lokale.length} abonnement fra telefonen er nå delt`);
  }
  db.collection('abonnement').onSnapshot((snap) => {
    const forrigeSum = abonnement.reduce((s, a) => s + perMnd(a), 0);
    abonnement = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const forst = !lastet;
    lastet = true;
    giFarger();
    // Åpne skjema peker på et objekt som kan være byttet ut: finn det igjen.
    if (redigerer) redigerer = abonnement.find((a) => a.id === redigerer.id) || redigerer;
    vis(!forst && Math.round(abonnement.reduce((s, a) => s + perMnd(a), 0)) !== Math.round(forrigeSum));
  });
}

if (DELT) startDelt(); else giFarger();

// Oppdater «om X dager» når appen åpnes igjen fra bakgrunnen.
document.addEventListener('visibilitychange', () => { if (!document.hidden) vis(); });

vis();

// Gjør appen installerbar og brukbar uten nett.
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
