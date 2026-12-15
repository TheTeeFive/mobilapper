// Lagring: alt lagres på telefonen i localStorage, så appen virker uten nett.
const LAGRINGSNOKKEL = 'min-app';
const tilstand = JSON.parse(localStorage.getItem(LAGRINGSNOKKEL) || '{"antall":0}');
const lagre = () => localStorage.setItem(LAGRINGSNOKKEL, JSON.stringify(tilstand));

const knapp = document.getElementById('teller');
const vis = () => { knapp.textContent = `Trykket ${tilstand.antall} ganger`; };
knapp.addEventListener('click', () => { tilstand.antall++; lagre(); vis(); });
vis();

// Gjør appen installerbar og brukbar uten nett.
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
