// Henter ny versjon av appen automatisk.
// Ved publisering skriver GitHub en ny versjon.txt. Når appen åpnes igjen fra
// bakgrunnen, lastes den bare inn på nytt hvis versjonen er endret. Er appen åpen
// lenge, vises en liten knapp i stedet, så ingen mister noe de holder på å skrive.
// Dataene ligger i localStorage og databasen, så de blir værende.
(function () {
  const URL_ = new URL('../../versjon.txt', document.currentScript.src).href;
  let gjeldende = null;

  async function hent() {
    try {
      const r = await fetch(URL_, { cache: 'no-store' });
      return r.ok ? (await r.text()).trim() : null;
    } catch { return null; }
  }

  function visKnapp() {
    if (document.getElementById('ny-versjon')) return;
    const b = document.createElement('button');
    b.id = 'ny-versjon';
    b.textContent = 'Ny versjon er klar – trykk for å oppdatere';
    b.style.cssText = 'position:fixed;left:50%;top:calc(env(safe-area-inset-top) + 8px);transform:translateX(-50%);z-index:9999;'
      + 'border:0;border-radius:999px;padding:10px 18px;font:600 15px system-ui,sans-serif;background:#0f172a;color:#fff;'
      + 'box-shadow:0 6px 20px rgba(0,0,0,.3);max-width:calc(100% - 24px)';
    b.onclick = () => location.reload();
    document.body.appendChild(b);
  }

  async function sjekk(appenBleApnet) {
    const v = await hent();
    if (!v) return;
    if (!gjeldende) { gjeldende = v; return; }
    if (v === gjeldende) return;
    const skriver = /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '');
    if (appenBleApnet && !skriver) location.reload();
    else visKnapp();
  }

  sjekk(false);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sjekk(true); });
  setInterval(() => { if (!document.hidden) sjekk(false); }, 60000);
})();
