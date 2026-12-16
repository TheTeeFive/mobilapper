#!/usr/bin/env node
// Automatisk sjekk av appene i testmiljøet, for Claude (eller deg) før noe publiseres.
//
// Bruk (fra rotmappen):  node verktoy/sjekk-apper.js [app-id ...]
//
// Lager testversjonen i en midlertidig mappe (samme som …/mobilapper/test/), åpner
// hver app fra apps.json som på en iPhone, og skriver ut feil, advarsler og mislykkede
// nettverkskall fra 🐞-loggen. Skjermbilder havner i /tmp/sjekk-apper/<app>.png.
// Avslutter med kode 1 hvis en app har feil. Krever Playwright (finnes i Claude sitt miljø).
const { execFileSync } = require('child_process');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { chromium, devices } = require('playwright');

const ROT = path.resolve(__dirname, '..');
const UT = '/tmp/sjekk-apper';
const TYPER = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain' };

function kopier(fra, til) {
  for (const navn of fs.readdirSync(fra)) {
    if (navn === '.git' || navn === 'node_modules') continue;
    const a = path.join(fra, navn), b = path.join(til, navn);
    if (fs.statSync(a).isDirectory()) { fs.mkdirSync(b, { recursive: true }); kopier(a, b); } else fs.copyFileSync(a, b);
  }
}

(async () => {
  const mappe = fs.mkdtempSync(path.join(os.tmpdir(), 'testmiljo-'));
  kopier(ROT, mappe);
  execFileSync('python3', [path.join(ROT, 'verktoy/lag-testmiljo.py'), mappe, 'lokal'], { stdio: 'ignore' });

  const server = http.createServer((req, res) => {
    let fil = path.join(mappe, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!fil.startsWith(mappe)) { res.writeHead(403).end(); return; }
    if (fs.existsSync(fil) && fs.statSync(fil).isDirectory()) fil = path.join(fil, 'index.html');
    if (!fs.existsSync(fil)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': TYPER[path.extname(fil)] || 'application/octet-stream' });
    fs.createReadStream(fil).pipe(res);
  }).listen(0);
  const port = server.address().port;

  const valgt = process.argv.slice(2);
  const apper = JSON.parse(fs.readFileSync(path.join(ROT, 'apps.json'), 'utf8')).filter((a) => !valgt.length || valgt.includes(a.id));
  fs.mkdirSync(UT, { recursive: true });
  const nett = await chromium.launch();
  let totaltFeil = 0;

  for (const app of apper) {
    const ctx = await nett.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
    const side = await ctx.newPage();
    await side.goto(`http://localhost:${port}/${app.sti}`);
    await side.waitForTimeout(2500);
    const logg = await side.evaluate((n) => JSON.parse(Storage.prototype.getItem.call(window.localStorage, n) || '[]'), 'testlogg:' + app.id)
      .catch(() => []);
    // Loggen lagres litt forsinket; hent den direkte fra siden hvis mulig.
    const direkte = await side.evaluate(() => (window.__testmiljoLogg ? window.__testmiljoLogg() : null)).catch(() => null);
    const rader = (direkte || logg).filter((l) => l.n !== 'info' && !/Service Worker registration blocked/.test(l.m));
    await side.screenshot({ path: path.join(UT, app.id + '.png') });
    const feil = rader.filter((l) => l.n === 'feil').length;
    totaltFeil += feil;
    console.log(`\n${feil ? '✗' : '✓'} ${app.navn} (${app.sti}) – ${feil} feil, ${rader.length - feil} advarsler`);
    for (const l of rader) console.log(`   [${l.n}] ${l.m.split('\n').slice(0, 4).join('\n           ')}`);
    await ctx.close();
  }

  await nett.close();
  server.close();
  fs.rmSync(mappe, { recursive: true, force: true });
  console.log(`\nSkjermbilder: ${UT}/`);
  process.exit(totaltFeil ? 1 : 0);
})();
