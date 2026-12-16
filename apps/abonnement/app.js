// Abonnement: en enkel oversikt over hva du betaler for.
// Alt lagres bare på telefonen (localStorage). Ingen database, ingen nett, ingen AI.
// Sikkerhetskopi lagres til en fil som du selv tar vare på.
const LAGRINGSNOKKEL = 'abonnement.v1';

function last() {
  try {
    const data = JSON.parse(localStorage.getItem(LAGRINGSNOKKEL) || '{}');
    return Array.isArray(data.abonnement) ? data.abonnement : [];
  } catch { return []; }
}
let abonnement = last();
const lagre = () => localStorage.setItem(LAGRINGSNOKKEL, JSON.stringify({ abonnement }));

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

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
  let endret = false;
  for (const a of abonnement) {
    if (!a.neste) continue;
    let d = tilDato(a.neste);
    while (d < idag) { d = nestePeriode(d, a.hvorOfte, a.dag || d.getDate()); endret = true; }
    a.neste = tilTekst(d);
  }
  if (endret) lagre();
}

function nar(s) {
  const d = tilDato(s);
  const dager = Math.round((d - iDag()) / 86400000);
  const dato = d.toLocaleDateString('nb-NO', { day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) });
  if (dager === 0) return { tekst: 'Trekkes i dag', snart: true };
  if (dager === 1) return { tekst: 'Trekkes i morgen', snart: true };
  return { tekst: `${dato} · om ${dager} dager`, snart: dager <= 7 };
}

// ---------- Visning ----------
function vis() {
  oppdaterDatoer();
  const perManed = abonnement.reduce((s, a) => s + (a.hvorOfte === 'ar' ? a.pris / 12 : a.pris), 0);
  const perAr = abonnement.reduce((s, a) => s + (a.hvorOfte === 'ar' ? a.pris : a.pris * 12), 0);
  $('per-maned').textContent = kroner(Math.round(perManed));
  $('per-ar').textContent = `${kroner(Math.round(perAr))} i året`;

  const sortert = [...abonnement].sort((a, b) =>
    (a.neste || '9999').localeCompare(b.neste || '9999') || a.navn.localeCompare(b.navn, 'nb'));
  $('tom').hidden = abonnement.length > 0;
  $('liste').innerHTML = sortert.map((a) => {
    const n = a.neste ? nar(a.neste) : null;
    return `<li><button class="rad" data-id="${esc(a.id)}">
      <span class="rad-venstre"><strong>${esc(a.navn)}</strong>
        ${n ? `<small class="${n.snart ? 'snart' : ''}">${esc(n.tekst)}</small>` : ''}</span>
      <span class="rad-hoyre"><strong>${kroner(a.pris)}</strong><small>${a.hvorOfte === 'ar' ? 'i året' : 'i måneden'}</small></span>
    </button></li>`;
  }).join('');
}

// ---------- Legg til / endre ----------
const skjema = $('skjema');
let redigerer = null;

function apne(a) {
  redigerer = a || null;
  $('skjema-tittel').textContent = a ? 'Endre abonnement' : 'Nytt abonnement';
  $('f-navn').value = a ? a.navn : '';
  $('f-pris').value = a ? String(a.pris).replace('.', ',') : '';
  $('f-dato').value = a && a.neste ? a.neste : '';
  $('form').querySelector(`input[name=hvor-ofte][value=${a ? a.hvorOfte : 'maned'}]`).checked = true;
  $('slett').hidden = !a;
  skjema.showModal();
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
  };
  if (redigerer) Object.assign(redigerer, data);
  else abonnement.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ...data });
  lagre();
  vis();
});

$('slett').addEventListener('click', () => {
  if (!redigerer || !confirm(`Slette «${redigerer.navn}»?`)) return;
  abonnement = abonnement.filter((a) => a !== redigerer);
  lagre();
  skjema.close();
  vis();
});

// Lukk skjemaet ved trykk utenfor.
skjema.addEventListener('click', (e) => { if (e.target === skjema) skjema.close(); });

// ---------- Sikkerhetskopi ----------
$('eksporter').addEventListener('click', async () => {
  const innhold = JSON.stringify({ app: 'abonnement', versjon: 1, lagret: new Date().toISOString(), abonnement }, null, 2);
  const filnavn = `abonnement-${tilTekst(new Date())}.json`;
  const fil = new File([innhold], filnavn, { type: 'application/json' });
  // På mobil: åpne delingsmenyen (velg «Arkiver i Filer» eller send til deg selv).
  if (navigator.canShare && navigator.canShare({ files: [fil] })) {
    try { await navigator.share({ files: [fil], title: 'Abonnement (kopi)' }); return; }
    catch (feil) { if (feil.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(fil);
  const a = Object.assign(document.createElement('a'), { href: url, download: filnavn });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
});

$('importer').addEventListener('click', () => $('fil').click());
$('fil').addEventListener('change', async () => {
  const fil = $('fil').files[0];
  $('fil').value = '';
  if (!fil) return;
  try {
    const data = JSON.parse(await fil.text());
    const liste = Array.isArray(data.abonnement) ? data.abonnement : null;
    if (!liste || !liste.every((a) => a && typeof a.navn === 'string' && typeof a.pris === 'number')) throw new Error('feil format');
    if (!confirm(`Kopien har ${liste.length} abonnement. Erstatte det som ligger i appen nå?`)) return;
    abonnement = liste.map((a) => ({
      id: String(a.id || Date.now().toString(36) + Math.random().toString(36).slice(2, 6)),
      navn: a.navn, pris: a.pris, hvorOfte: a.hvorOfte === 'ar' ? 'ar' : 'maned',
      neste: /^\d{4}-\d{2}-\d{2}$/.test(a.neste || '') ? a.neste : '', dag: a.dag || null,
    }));
    lagre();
    vis();
  } catch {
    alert('Fant ingen abonnement i den fila. Velg en fil som er lagret med «Lagre kopi».');
  }
});

// Oppdater «om X dager» når appen åpnes igjen fra bakgrunnen.
document.addEventListener('visibilitychange', () => { if (!document.hidden) vis(); });

vis();

// Gjør appen installerbar og brukbar uten nett.
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
