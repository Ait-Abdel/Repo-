// Client minimal de l'API officielle Reddit (OAuth "application-only").
// Identifiants : REDDIT_CLIENT_ID / REDDIT_CLIENT_SECRET (app de type "script" créée sur
// https://www.reddit.com/prefs/apps). Sans eux, un en-tête factice est envoyé : dans un
// environnement Claude Code, le proxy y substitue l'identifiant enregistré pour www.reddit.com.
const UA = process.env.REDDIT_USER_AGENT || 'web:reddit-veille:1.0 (recherche de problematiques)';
let token = null, expires = 0;

async function auth() {
  if (token && Date.now() < expires - 60000) return token;
  const id = process.env.REDDIT_CLIENT_ID || 'client-id', secret = process.env.REDDIT_CLIENT_SECRET || 'client-secret';
  const res = await fetch('https://www.reddit.com/api/v1/access_token', {
    method: 'POST',
    headers: { authorization: 'Basic ' + Buffer.from(`${id}:${secret}`).toString('base64'), 'content-type': 'application/x-www-form-urlencoded', 'user-agent': UA },
    body: 'grant_type=client_credentials',
    signal: AbortSignal.timeout(20000),
  });
  const d = await res.json().catch(() => ({}));
  if (!res.ok || !d.access_token) throw new Error(`Authentification Reddit refusée (${res.status}) : vérifiez l'app Reddit et ses identifiants`);
  token = d.access_token; expires = Date.now() + d.expires_in * 1000;
  return token;
}

// Mode public : sans app Reddit, on lit les pages JSON publiques de www.reddit.com.
// Fonctionne depuis une connexion personnelle (ordinateur, box) ; Reddit le refuse depuis les serveurs.
export const MODE = process.env.REDDIT_MODE || (process.env.REDDIT_CLIENT_ID ? 'oauth' : 'public');

const cache = new Map();
async function api(path, params = {}, retried = false) {
  const qs = new URLSearchParams({ raw_json: '1', ...params }).toString();
  const url = MODE === 'oauth' ? `https://oauth.reddit.com${path}?${qs}` : `https://www.reddit.com${path}.json?${qs}`;
  const hit = cache.get(url);
  if (hit && Date.now() - hit.t < 10 * 60000) return hit.v;
  const headers = { 'user-agent': UA };
  if (MODE === 'oauth') headers.authorization = `Bearer ${await auth()}`;
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(20000) });
  if (res.status === 401 && MODE === 'oauth' && !retried) { token = null; return api(path, params, true); }
  if (res.status === 403 && MODE === 'public') throw new Error("Reddit refuse l'accès public depuis ce réseau : lancez l'outil depuis votre ordinateur, ou configurez une app Reddit (mode OAuth)");
  if (res.status === 429) throw new Error('Reddit limite le nombre de requêtes : patientez une minute');
  if (!res.ok) throw new Error(`Reddit ${res.status} sur ${path}`);
  const v = await res.json();
  cache.set(url, { t: Date.now(), v });
  return v;
}

const post = (p) => ({
  id: p.id, titre: p.title, sub: p.subreddit, auteur: p.author, score: p.score, commentaires: p.num_comments,
  date: new Date(p.created_utc * 1000).toISOString(), texte: p.selftext || '', lien: `https://www.reddit.com${p.permalink}`,
});

export async function rechercher(q, { subs = [], sort = 'relevance', t = 'year', limit = 50 } = {}) {
  const params = { q, sort, t, limit: String(Math.min(limit, 100)), type: 'link' };
  const lists = subs.length
    ? await Promise.all(subs.map((s) => api(`/r/${encodeURIComponent(s)}/search`, { ...params, restrict_sr: '1' })))
    : [await api('/search', params)];
  const seen = new Set();
  return lists.flatMap((l) => l.data.children.map((c) => post(c.data)))
    .filter((p) => !seen.has(p.id) && seen.add(p.id));
}

export async function subreddits(q) {
  const d = await api('/subreddits/search', { q, limit: '10' });
  return d.data.children.map(({ data: s }) => ({ nom: s.display_name, abonnes: s.subscribers, description: s.public_description }));
}

function aplatir(children, profondeur = 0, out = []) {
  for (const c of children || []) {
    if (c.kind !== 't1') continue;
    const d = c.data;
    out.push({ id: d.id, auteur: d.author, score: d.score, texte: d.body, profondeur, date: new Date(d.created_utc * 1000).toISOString() });
    if (d.replies?.data) aplatir(d.replies.data.children, profondeur + 1, out);
  }
  return out;
}

export async function fil(id) {
  const [p, c] = await api(`/comments/${encodeURIComponent(id)}`, { limit: '200', depth: '6', sort: 'top' });
  return { ...post(p.data.children[0].data), fil: aplatir(c.data.children) };
}
