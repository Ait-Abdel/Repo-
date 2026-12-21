import { extraire, motsCles } from '../lib/analyse.mjs';

const $ = (s) => document.querySelector(s);

// Accès direct aux pages JSON publiques de Reddit, depuis le navigateur de l'utilisateur.
async function api(path, params = {}) {
  const url = `https://www.reddit.com${path}.json?` + new URLSearchParams({ raw_json: '1', ...params });
  let r;
  try { r = await fetch(url); } catch { throw new Error("Le navigateur n'a pas pu joindre Reddit (réseau ou blocage). Désactivez un éventuel bloqueur de contenu puis réessayez."); }
  if (r.status === 429) throw new Error('Reddit limite le nombre de requêtes : patientez une minute.');
  if (!r.ok) throw new Error(`Reddit a répondu ${r.status}.`);
  return r.json();
}
const post = (p) => ({ id: p.id, titre: p.title, sub: p.subreddit, auteur: p.author, score: p.score, commentaires: p.num_comments,
  date: new Date(p.created_utc * 1000).toISOString(), texte: p.selftext || '', lien: `https://www.reddit.com${p.permalink}` });
async function rechercher(q, subs, sort, t) {
  const params = { q, sort, t, limit: '50', type: 'link' };
  const lists = subs.length ? await Promise.all(subs.map((s) => api(`/r/${encodeURIComponent(s)}/search`, { ...params, restrict_sr: '1' }))) : [await api('/search', params)];
  const seen = new Set();
  return lists.flatMap((l) => l.data.children.map((c) => post(c.data))).filter((p) => !seen.has(p.id) && seen.add(p.id));
}
function aplatir(children, profondeur = 0, out = []) {
  for (const c of children || []) {
    if (c.kind !== 't1') continue;
    const d = c.data;
    out.push({ id: d.id, auteur: d.author, score: d.score, texte: d.body, profondeur });
    if (d.replies?.data) aplatir(d.replies.data.children, profondeur + 1, out);
  }
  return out;
}
async function lireFil(id) {
  const [p, c] = await api(`/comments/${encodeURIComponent(id)}`, { limit: '200', depth: '6', sort: 'top' });
  return { ...post(p.data.children[0].data), fil: aplatir(c.data.children) };
}
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const date = (d) => new Date(d).toLocaleDateString('fr-FR');
let data = null;

$('#f').addEventListener('submit', async (e) => {
  e.preventDefault();
  const subs = $('#subs').value.split(/[\s,]+/).map((s) => s.replace(/^r\//, '')).filter(Boolean).slice(0, 8);
  $('#etat').innerHTML = '<p class="card">Recherche sur Reddit…</p>'; $('#res').hidden = true;
  try {
    const posts = await rechercher($('#q').value, subs, $('#sort').value, $('#t').value);
    let fils = [];
    if ($('#profond').checked) {
      const top = [...posts].sort((a, b) => b.commentaires - a.commentaires).slice(0, 8);
      $('#etat').innerHTML = `<p class="card">${posts.length} conversations trouvées, lecture des commentaires…</p>`;
      fils = (await Promise.allSettled(top.map((p) => lireFil(p.id)))).filter((r) => r.status === 'fulfilled').map((r) => r.value);
    }
    data = { posts, problemes: extraire(posts, fils).slice(0, 60), motsCles: motsCles(posts), filsLus: fils.length };
    $('#etat').innerHTML = ''; afficher();
  } catch (err) { $('#etat').innerHTML = `<p class="card error">${esc(err.message)}</p>`; }
});

function afficher() {
  $('#res').hidden = false;
  $('#np').textContent = `(${data.problemes.length}, ${data.filsLus} fils lus)`;
  $('#nposts').textContent = `(${data.posts.length})`;
  $('#problemes').innerHTML = data.problemes.map((x) => `<li>${x.payer ? '<span class="pay">intention de payer</span> ' : ''}« ${esc(x.phrase)} » <a href="${esc(x.lien)}" target="_blank" rel="noopener">r/${esc(x.sub)} · ${x.score} votes</a></li>`).join('') || '<li class="muted">Aucune phrase de problème détectée.</li>';
  $('#mots').innerHTML = data.motsCles.map((m) => `<li>${esc(m.mot)} <b>${m.n}</b></li>`).join('');
  $('#posts').innerHTML = data.posts.map((p) => `<li class="card post"><button class="link" data-id="${esc(p.id)}">${esc(p.titre)}</button><p class="muted small">r/${esc(p.sub)} · ${p.score} votes · ${p.commentaires} commentaires · ${date(p.date)}</p>${p.texte ? `<p class="small">${esc(p.texte.slice(0, 220))}${p.texte.length > 220 ? '…' : ''}</p>` : ''}</li>`).join('');
}

$('#posts').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-id]'); if (!b) return;
  const dlg = $('#dlg'); $('#dt').textContent = b.textContent; $('#db').innerHTML = '<p>Chargement…</p>'; dlg.showModal();
  try {
    const f = await lireFil(b.dataset.id);
    $('#db').innerHTML = `<p class="muted small">r/${esc(f.sub)} · u/${esc(f.auteur)} · ${f.score} votes · <a href="${esc(f.lien)}" target="_blank" rel="noopener">ouvrir sur Reddit</a></p><div class="op">${esc(f.texte).replace(/\n/g, '<br>')}</div>`
      + f.fil.map((c) => `<div class="com" style="margin-left:${Math.min(c.profondeur, 6) * 16}px"><p class="muted small">u/${esc(c.auteur)} · ${c.score} votes</p><p>${esc(c.texte).replace(/\n/g, '<br>')}</p></div>`).join('');
  } catch { $('#db').innerHTML = '<p class="error">Impossible de charger le fil.</p>'; }
});
$('#close').addEventListener('click', () => $('#dlg').close());

$('#csv').addEventListener('click', () => {
  const rows = [['phrase', 'intention_payer', 'votes', 'subreddit', 'lien'], ...data.problemes.map((x) => [x.phrase, x.payer, x.score, x.sub, x.lien])];
  const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\n');
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' })), download: `reddit-${$('#q').value}.csv` });
  a.click();
});
$('#md').addEventListener('click', async () => {
  await navigator.clipboard.writeText(`# Problèmes : ${$('#q').value}\n\n` + data.problemes.map((x) => `- ${x.payer ? '**[payer]** ' : ''}${x.phrase} ([r/${x.sub}, ${x.score} votes](${x.lien}))`).join('\n'));
  $('#md').textContent = 'Copié ✓';
});
