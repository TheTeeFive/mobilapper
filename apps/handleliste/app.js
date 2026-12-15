// Handleliste: lagres på telefonen (localStorage) og virker uten nett.
// Deling skjer via en lenke som inneholder varene, så ingen server trengs.
const NOKKEL = 'handleliste';
let varer = JSON.parse(localStorage.getItem(NOKKEL) || '[]');
const lagre = () => localStorage.setItem(NOKKEL, JSON.stringify(varer));
const $ = (id) => document.getElementById(id);

function tegn() {
  const ul = $('liste');
  ul.replaceChildren();
  varer.forEach((v, i) => {
    const li = document.createElement('li');
    li.className = v.ferdig ? 'ferdig' : '';
    const label = document.createElement('label');
    const boks = document.createElement('input');
    boks.type = 'checkbox';
    boks.checked = v.ferdig;
    boks.addEventListener('change', () => { v.ferdig = boks.checked; lagre(); tegn(); });
    const tekst = document.createElement('span');
    tekst.textContent = v.navn;
    label.append(boks, tekst);
    const slett = document.createElement('button');
    slett.className = 'slett';
    slett.setAttribute('aria-label', `Slett ${v.navn}`);
    slett.textContent = '✕';
    slett.addEventListener('click', () => { varer.splice(i, 1); lagre(); tegn(); });
    li.append(label, slett);
    ul.append(li);
  });
  $('tom').hidden = varer.length > 0;
}

function leggTil(navn) {
  navn = navn.trim();
  if (navn && !varer.some((v) => v.navn.toLowerCase() === navn.toLowerCase() && !v.ferdig)) {
    varer.push({ navn, ferdig: false });
  }
}

$('ny').addEventListener('submit', (e) => {
  e.preventDefault();
  leggTil($('vare').value);
  $('vare').value = '';
  lagre();
  tegn();
});

$('rydd').addEventListener('click', () => {
  varer = varer.filter((v) => !v.ferdig);
  lagre();
  tegn();
});

$('del').addEventListener('click', async () => {
  const igjen = varer.filter((v) => !v.ferdig).map((v) => v.navn);
  if (!igjen.length) return melding('Ingenting å dele ennå.');
  const url = `${location.origin}${location.pathname}#liste=${encodeURIComponent(JSON.stringify(igjen))}`;
  try {
    if (navigator.share) {
      await navigator.share({ title: 'Handleliste', text: `Handleliste: ${igjen.join(', ')}`, url });
    } else {
      await navigator.clipboard.writeText(url);
      melding('Lenken er kopiert. Lim den inn i en melding.');
    }
  } catch { /* brukeren avbrøt delingen */ }
});

function melding(tekst) {
  $('melding').textContent = tekst;
  setTimeout(() => { $('melding').textContent = ''; }, 4000);
}

// Åpnet fra en delt lenke? Spør før vi legger til.
function sjekkDeltListe() {
  const treff = location.hash.match(/^#liste=(.+)$/);
  if (!treff) return;
  let delt = [];
  try { delt = JSON.parse(decodeURIComponent(treff[1])).filter((x) => typeof x === 'string'); } catch {}
  history.replaceState(null, '', location.pathname);
  if (!delt.length) return;
  $('import-tekst').textContent = delt.join(', ');
  $('import').hidden = false;
  $('import-ja').onclick = () => { delt.forEach(leggTil); lagre(); tegn(); $('import').hidden = true; };
  $('import-nei').onclick = () => { $('import').hidden = true; };
}

sjekkDeltListe();
tegn();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
