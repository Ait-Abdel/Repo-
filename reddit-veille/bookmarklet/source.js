(() => {
  if (!/reddit\.com$/.test(location.hostname)) { alert('Ouvrez d\'abord www.reddit.com, puis touchez à nouveau ce favori.'); return; }
  document.getElementById('rv-root')?.remove();
  const SIG = [/\b(je (cherche|galère|n'arrive pas|ne trouve pas|ne sais pas)|j'en ai marre|ras le bol|c'est (galère|l'enfer|un cauchemar)|y a-t-il (un|une)|existe-t-il|quelqu'un (connaît|a une solution)|comment (faire|vous faites)|aucune solution|trop (cher|compliqué|long)|perte de temps|problème|frustrant|impossible de)\b/i,
    /\b(i (wish|hate|can't|cannot|struggle|need)|is there (a|an|any) (tool|app|way|service)|looking for|pain in the|frustrat\w*|annoying|waste of time|too expensive|nobody (has|offers)|why is it so hard|how do you (guys )?(handle|deal|manage)|any recommendations|would pay)\b/i];
  const PAY = /\b(je paierais|prêt à payer|would (happily )?pay|i'd pay|paying for|abonnement|subscription)\b/i;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const api = async (p, q) => { const r = await fetch(`${p}.json?` + new URLSearchParams({ raw_json: 1, ...q })); if (!r.ok) throw new Error('Reddit ' + r.status); return r.json(); };
  const flat = (ch, d = 0, o = []) => { for (const c of ch || []) if (c.kind === 't1') { o.push({ ...c.data, d }); if (c.data.replies?.data) flat(c.data.replies.data.children, d + 1, o); } return o; };
  const phrases = (t) => (t || '').replace(/\s+/g, ' ').split(/(?<=[.!?])\s+/).filter((s) => s.length > 25 && s.length < 400);
  const root = document.createElement('div'); root.id = 'rv-root';
  root.innerHTML = `<style>#rv-root{position:fixed;inset:0;z-index:2147483647;background:#faf8f4;color:#1a1f2e;font:16px/1.5 -apple-system,system-ui,sans-serif;overflow:auto;padding:14px}#rv-root *{box-sizing:border-box}#rv-root input,#rv-root select,#rv-root button{font:inherit;font-size:16px;min-height:44px;border-radius:8px;border:1px solid #ccc6b8;padding:8px 10px;background:#fff;color:#1a1f2e}#rv-root button{background:#c2410c;color:#fff;border:0;font-weight:600}#rv-root .x{position:absolute;right:12px;top:10px;background:#1a1f2e}#rv-root form{display:grid;gap:8px;margin:8px 0 14px}#rv-root .c{background:#fff;border:1px solid #e4e1d8;border-radius:10px;padding:10px;margin:8px 0}#rv-root .m{color:#5b6474;font-size:13px}#rv-root .p{background:#dcfce7;color:#166534;font-size:12px;font-weight:700;padding:1px 6px;border-radius:99px}#rv-root a{color:#c2410c}#rv-root h2{font-size:18px;margin:16px 0 4px}#rv-root .t{all:unset;font-weight:650;cursor:pointer}#rv-root .cm{border-left:2px solid #e4e1d8;padding-left:10px;margin:6px 0}</style>
  <button class="x" aria-label="Fermer">✕</button><b style="font-size:20px;color:#c2410c">Reddit Veille</b>
  <form><input id="rv-q" placeholder="Problématique, ex. trouver un local commercial" required><input id="rv-s" placeholder="Subreddits (optionnel) : france, smallbusiness"><select id="rv-t"><option value="month">Mois</option><option value="year" selected>Année</option><option value="all">Tout</option></select><button>Rechercher</button></form><div id="rv-o"></div>`;
  document.body.appendChild(root);
  const $ = (s) => root.querySelector(s), out = $('#rv-o');
  $('.x').onclick = () => root.remove();
  let posts = [];
  $('form').onsubmit = async (e) => {
    e.preventDefault(); out.innerHTML = '<p>Recherche…</p>';
    try {
      const subs = $('#rv-s').value.split(/[\s,]+/).map((s) => s.replace(/^r\//, '')).filter(Boolean).slice(0, 6);
      const q = { q: $('#rv-q').value, t: $('#rv-t').value, sort: 'relevance', limit: 50, type: 'link' };
      const ls = subs.length ? await Promise.all(subs.map((s) => api(`/r/${encodeURIComponent(s)}/search`, { ...q, restrict_sr: 1 }))) : [await api('/search', q)];
      const seen = new Set(); posts = ls.flatMap((l) => l.data.children.map((c) => c.data)).filter((p) => !seen.has(p.id) && seen.add(p.id));
      out.innerHTML = `<p>${posts.length} conversations, lecture des commentaires des plus actives…</p>`;
      const top = [...posts].sort((a, b) => b.num_comments - a.num_comments).slice(0, 6);
      const fils = (await Promise.allSettled(top.map((p) => api(`/comments/${p.id}`, { limit: 150, depth: 5, sort: 'top' })))).filter((r) => r.status === 'fulfilled').map((r, i) => ({ p: top[i], c: flat(r.value[1].data.children) }));
      const pb = [];
      const scan = (t, score, link, sub) => { for (const s of phrases(t)) if (PAY.test(s) || SIG.some((r) => r.test(s))) pb.push({ s, pay: PAY.test(s), score, link, sub }); };
      for (const p of posts) scan(`${p.title}. ${p.selftext}`, p.score, p.permalink, p.subreddit);
      for (const f of fils) for (const c of f.c) scan(c.body, c.score, f.p.permalink + c.id + '/', f.p.subreddit);
      pb.sort((a, b) => (b.pay - a.pay) || (b.score - a.score));
      out.innerHTML = `<h2>Problèmes exprimés (${pb.length})</h2><button id="rv-cp" style="background:#fff;color:#1a1f2e;border:1px solid #1a1f2e">Copier la liste</button>`
        + pb.slice(0, 60).map((x) => `<div class="c">${x.pay ? '<span class="p">intention de payer</span> ' : ''}« ${esc(x.s)} »<div class="m"><a href="${esc(x.link)}">r/${esc(x.sub)} · ${x.score} votes</a></div></div>`).join('')
        + `<h2>Conversations (${posts.length})</h2>` + posts.map((p, i) => `<div class="c"><button class="t" data-i="${i}">${esc(p.title)}</button><div class="m">r/${esc(p.subreddit)} · ${p.score} votes · ${p.num_comments} commentaires</div><div data-f="${i}"></div></div>`).join('');
      $('#rv-cp').onclick = () => navigator.clipboard.writeText(pb.map((x) => `- ${x.pay ? '[payer] ' : ''}${x.s} (r/${x.sub}, ${x.score} votes) https://www.reddit.com${x.link}`).join('\n')).then(() => { $('#rv-cp').textContent = 'Copié ✓'; });
    } catch (err) { out.innerHTML = `<p style="color:#b91c1c">${esc(err.message)}</p>`; }
  };
  out.onclick = async (e) => {
    const b = e.target.closest('[data-i]'); if (!b) return;
    const p = posts[b.dataset.i], box = out.querySelector(`[data-f="${b.dataset.i}"]`);
    if (box.innerHTML) { box.innerHTML = ''; return; }
    box.innerHTML = '<p class="m">Chargement…</p>';
    try {
      const [, c] = await api(`/comments/${p.id}`, { limit: 150, depth: 5, sort: 'top' });
      box.innerHTML = (p.selftext ? `<p>${esc(p.selftext)}</p>` : '') + flat(c.data.children).map((x) => `<div class="cm" style="margin-left:${Math.min(x.d, 5) * 12}px"><div class="m">u/${esc(x.author)} · ${x.score}</div>${esc(x.body)}</div>`).join('') + `<a href="${esc(p.permalink)}">Ouvrir sur Reddit</a>`;
    } catch (err) { box.innerHTML = `<p style="color:#b91c1c">${esc(err.message)}</p>`; }
  };
  $('#rv-q').focus();
})();
