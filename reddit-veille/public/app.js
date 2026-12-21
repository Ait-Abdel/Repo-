const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const date = (d) => new Date(d).toLocaleDateString('fr-FR');
let data = null;

$('#f').addEventListener('submit', async (e) => {
  e.preventDefault();
  const p = new URLSearchParams({ q: $('#q').value, subs: $('#subs').value, t: $('#t').value, sort: $('#sort').value, profond: $('#profond').checked ? '1' : '0' });
  $('#etat').innerHTML = '<p class="card">Recherche sur Reddit…</p>'; $('#res').hidden = true;
  try {
    const r = await fetch('/api/recherche?' + p); data = await r.json();
    if (!r.ok) throw new Error(data.error);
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
    const f = await (await fetch('/api/fil?id=' + b.dataset.id)).json();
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
