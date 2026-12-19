// Henter ny versjon av appen automatisk, og viser hva som er nytt.
// - Ved publisering skriver GitHub en ny versjon.txt. Når appen åpnes igjen fra
//   bakgrunnen, lastes den inn på nytt hvis versjonen er endret. Er appen åpen,
//   vises et varsel øverst med hva som er nytt og en knapp for å oppdatere.
// - endringer.json (rot) er endringsloggen. Varselet viser det nyeste punktet.
//   Et element med data-nytt åpner hele loggen, og data-reload laster inn på nytt.
//   Når ny versjon finnes, får <html> klassen ny-versjon-klar: rød prikk på
//   [data-meny] og «Ny versjon»-merke på [data-reload].
// - Appens id leses fra <html data-app="...">. Dataene påvirkes ikke.
(function () {
  const BASE = new URL('../../', document.currentScript.src).href;
  const APP = document.documentElement.dataset.app || '';
  const SETT = 'endring.sett.' + APP;
  let gjeldende = null;

  const hentTekst = async (fil) => {
    try { const r = await fetch(BASE + fil, { cache: 'no-store' }); return r.ok ? r.text() : null; } catch { return null; }
  };
  async function endringer() {
    try { return JSON.parse(await hentTekst('endringer.json')).filter((e) => e.app === 'alle' || e.app === APP); } catch { return []; }
  }
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dato = (d) => { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd).toLocaleDateString('no', { day: 'numeric', month: 'long' }); };

  const stil = document.createElement('style');
  stil.textContent = `
    #ny-versjon,#nytt-panel{position:fixed;left:50%;transform:translateX(-50%);z-index:9999;font:15px/1.4 system-ui,-apple-system,sans-serif;
      background:#0f172a;color:#fff;border-radius:18px;box-shadow:0 10px 30px rgba(0,0,0,.35);width:min(420px,calc(100% - 24px))}
    #ny-versjon{top:calc(env(safe-area-inset-top) + 10px);padding:14px;display:flex;gap:12px;align-items:center;
      background:#fff;color:#1d1d26;box-shadow:0 0 0 3px var(--pri,#e5383b),0 14px 34px rgba(0,0,0,.4);animation:nyInn .45s cubic-bezier(.3,1.4,.5,1)}
    #ny-versjon .nv-ik{flex:none;width:40px;height:40px;border-radius:50%;display:grid;place-items:center;background:var(--pri,#e5383b);color:#fff;animation:nySnurr 2.4s ease-in-out infinite}
    #ny-versjon span{flex:1;min-width:0}#ny-versjon b{display:block;font-size:16px}
    #ny-versjon small{display:block;opacity:.7;font-size:13px;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
    #ny-versjon button{min-height:44px;padding:0 16px;font-size:16px;background:var(--pri,#e5383b)!important;color:#fff!important;animation:nyKnapp 1.6s ease-in-out infinite}
    @keyframes nyKnapp{50%{transform:scale(1.07)}}
    @keyframes nyInn{from{opacity:0;transform:translate(-50%,-30px)}}
    @keyframes nySnurr{0%,60%{transform:rotate(0)}100%{transform:rotate(360deg)}}
    @media (prefers-reduced-motion:reduce){#ny-versjon,#ny-versjon .nv-ik,#ny-versjon button{animation:none}}
    #nytt-panel{top:50%;transform:translate(-50%,-50%);padding:18px;max-height:80vh;overflow:auto}
    #nytt-panel h2{margin:0 0 10px;font-size:19px}#nytt-panel ul{margin:0 0 14px;padding-left:18px}#nytt-panel li{margin:6px 0}
    #nytt-panel small{opacity:.65}
    #ny-versjon button,#nytt-panel button{border:0;border-radius:12px;min-height:40px;padding:0 14px;font:700 15px system-ui,sans-serif;background:#fff;color:#0f172a}
    #nytt-panel button{width:100%}
    #nytt-bakgrunn{position:fixed;inset:0;z-index:9998;background:rgba(0,0,0,.45)}
    .ny-versjon-klar [data-meny]{position:relative}
    .ny-versjon-klar [data-meny]::after{content:"";position:absolute;top:-2px;right:-2px;width:12px;height:12px;border-radius:50%;background:#e5383b;box-shadow:0 0 0 2px #fff;animation:nyPuls 1.6s ease-in-out infinite}
    .ny-versjon-klar [data-reload]{background:rgba(229,56,59,.12)!important}
    .ny-versjon-klar [data-reload]::after{content:"Ny";margin-left:auto;padding:3px 9px;border-radius:999px;background:#e5383b;color:#fff;font-size:12px;font-weight:800;white-space:nowrap}
    @keyframes nyPuls{50%{transform:scale(1.25)}}`;
  document.head.appendChild(stil);

  function lukkPanel() { for (const id of ['nytt-panel', 'nytt-bakgrunn']) document.getElementById(id)?.remove(); }
  function visPanel(tittel, liste) {
    lukkPanel();
    const bak = document.createElement('div'); bak.id = 'nytt-bakgrunn'; bak.onclick = lukkPanel;
    const p = document.createElement('div'); p.id = 'nytt-panel'; p.setAttribute('role', 'dialog');
    p.innerHTML = `<h2>${esc(tittel)}</h2>${liste.length ? `<ul>${liste.map((e) => `<li>${esc(e.tekst)} <small>${esc(dato(e.dato))}</small></li>`).join('')}</ul>` : '<p>Ingen endringer ennå.</p>'}<button>OK</button>`;
    p.querySelector('button').onclick = lukkPanel;
    document.body.append(bak, p);
  }

  async function visVarsel() {
    document.documentElement.classList.add('ny-versjon-klar'); // prikk på menyknappen og «Last inn på nytt»
    if (document.getElementById('ny-versjon')) return;
    const sett = +localStorage.getItem(SETT) || 0;
    const nye = (await endringer()).filter((e) => e.id > sett);
    const siste = nye[nye.length - 1];
    const b = document.createElement('div');
    b.id = 'ny-versjon'; b.setAttribute('role', 'status');
    b.innerHTML = `<i class="nv-ik" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/></svg></i><span><b>Ny versjon er klar</b><small>${siste ? esc(siste.tekst) : 'Trykk Oppdater for å få det nyeste'}</small></span><button>Oppdater</button>`;
    b.querySelector('button').onclick = () => location.reload();
    document.body.appendChild(b);
  }

  async function sjekk(appenBleApnet) {
    const v = await hentTekst('versjon.txt');
    if (!v) return;
    if (!gjeldende) { gjeldende = v.trim(); return; }
    if (v.trim() === gjeldende) return;
    const skriver = /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '');
    if (appenBleApnet && !skriver) location.reload();
    else visVarsel();
  }

  // Etter oppstart: vis det som er nytt siden sist, én gang.
  async function visNyttSidenSist() {
    const liste = await endringer();
    if (!liste.length) return;
    const nyeste = liste[liste.length - 1].id;
    const lagret = localStorage.getItem(SETT);
    const sett = lagret == null ? nyeste - 1 : +lagret; // første gang: vis bare den nyeste
    const nye = liste.filter((e) => e.id > sett);
    localStorage.setItem(SETT, String(nyeste));
    void nye; // vises i varselet før oppdatering, og under «Hva er nytt»
  }

  document.addEventListener('click', async (e) => {
    if (!e.target.closest('[data-nytt]')) return;
    visPanel('Hva er nytt', (await endringer()).reverse().slice(0, 20));
  });

  document.addEventListener('click', (e) => { if (e.target.closest('[data-reload]')) location.reload(); });

  sjekk(false);
  visNyttSidenSist();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sjekk(true); });
  setInterval(() => { if (!document.hidden) sjekk(false); }, 60000);
})();
