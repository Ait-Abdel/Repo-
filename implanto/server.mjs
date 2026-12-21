import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rapport } from './lib/rapport.mjs';
import { searchCommunes } from './lib/sources.mjs';
import { ACTIVITES } from './lib/activites.mjs';

const PORT = +process.env.PORT || 3000;
const PUBLIC = fileURLToPath(new URL('./public/', import.meta.url));
// Codes d'accès vendus (séparés par des virgules). Vide = tout est débloqué (mode démo).
const CODES = (process.env.ACCESS_CODES || '').split(',').map((s) => s.trim()).filter(Boolean);
const PAYMENT_URL = process.env.PAYMENT_URL || '';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };

const json = (res, code, body) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(body)); };

// Version gratuite : score + verdict + 3 chiffres clés. Le reste est réservé.
function apercu(r) {
  return {
    verrouille: true, activite: r.activite, commune: { nom: r.commune.nom, code: r.commune.code, population: r.commune.population },
    score: { total: r.score.total, verdict: r.score.verdict, details: r.score.details.map(({ critere, poids }) => ({ critere, poids })) },
    concurrence: { total: r.concurrence.total }, revenus: { median: r.revenus?.median ?? null }, sources: r.sources,
  };
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname === '/api/config') return json(res, 200, { paiement: PAYMENT_URL, demo: CODES.length === 0, activites: ACTIVITES });
    if (url.pathname === '/api/communes') return json(res, 200, await searchCommunes(url.searchParams.get('q') || ''));
    if (url.pathname === '/api/rapport') {
      const code = url.searchParams.get('commune'), naf = url.searchParams.get('naf');
      const ca = Math.min(Math.max(+url.searchParams.get('ca') || 60000, 1000), 500000);
      if (!/^\w{5}$/.test(code || '') || !ACTIVITES[naf]) return json(res, 400, { error: 'Paramètres invalides' });
      const r = await rapport(code, naf, ca);
      const unlocked = CODES.length === 0 || CODES.includes(url.searchParams.get('code') || '');
      return json(res, 200, unlocked ? r : apercu(r));
    }
    const p = normalize(join(PUBLIC, url.pathname === '/' ? 'index.html' : url.pathname));
    if (!p.startsWith(PUBLIC)) return json(res, 403, { error: 'interdit' });
    const body = await readFile(p);
    res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' });
    res.end(body);
  } catch (e) {
    if (e.code === 'ENOENT') return json(res, 404, { error: 'introuvable' });
    console.error(e);
    json(res, 502, { error: 'Source de données indisponible, réessayez.' });
  }
}).listen(PORT, () => console.log(`Implanto → http://localhost:${PORT}${CODES.length ? '' : ' (mode démo : rapports débloqués)'}`));
