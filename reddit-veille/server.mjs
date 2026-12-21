import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as R from './lib/reddit.mjs';
import { extraire, motsCles } from './lib/analyse.mjs';

const PORT = +process.env.PORT || 3100;
const PUBLIC = fileURLToPath(new URL('./public/', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };
const json = (res, c, b) => { res.writeHead(c, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(b)); };

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'), q = u.searchParams;
  try {
    if (u.pathname === '/api/recherche') {
      const subs = (q.get('subs') || '').split(/[\s,]+/).map((s) => s.replace(/^r\//, '')).filter(Boolean).slice(0, 8);
      const posts = await R.rechercher(q.get('q') || '', { subs, sort: q.get('sort') || 'relevance', t: q.get('t') || 'year', limit: 50 });
      // Analyse approfondie : on lit les 8 fils les plus commentés.
      const top = [...posts].sort((a, b) => b.commentaires - a.commentaires).slice(0, q.get('profond') === '1' ? 8 : 0);
      const fils = (await Promise.allSettled(top.map((p) => R.fil(p.id)))).filter((r) => r.status === 'fulfilled').map((r) => r.value);
      return json(res, 200, { posts, problemes: extraire(posts, fils).slice(0, 60), motsCles: motsCles(posts), filsLus: fils.length });
    }
    if (u.pathname === '/api/fil') return json(res, 200, await R.fil(q.get('id')));
    if (u.pathname === '/api/subreddits') return json(res, 200, await R.subreddits(q.get('q') || ''));
    const p = normalize(join(PUBLIC, u.pathname === '/' ? 'index.html' : u.pathname));
    if (!p.startsWith(PUBLIC)) return json(res, 403, { error: 'interdit' });
    const body = await readFile(p);
    res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }); res.end(body);
  } catch (e) {
    if (e.code === 'ENOENT') return json(res, 404, { error: 'introuvable' });
    console.error(e.message); json(res, 502, { error: e.message });
  }
}).listen(PORT, () => console.log(`Reddit Veille → http://localhost:${PORT} (mode ${R.MODE})`));
