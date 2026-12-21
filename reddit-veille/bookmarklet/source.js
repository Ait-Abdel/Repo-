(() => {
  if (location.hostname !== 'old.reddit.com') {
    if (confirm('Reddit Veille fonctionne sur old.reddit.com. Y aller maintenant ? Touchez ensuite à nouveau le favori.')) location.href = 'https://old.reddit.com/';
    return;
  }
  document.getElementById('rv-root')?.remove();
  const SIG = [/\b(je (cherche|galère|n'arrive pas|ne trouve pas|ne sais pas)|j'en ai marre|ras le bol|c'est (galère|l'enfer|un cauchemar)|y a-t-il (un|une)|existe-t-il|quelqu'un (connaît|a une solution)|comment (faire|vous faites)|aucune solution|trop (cher|compliqué|long)|perte de temps|problème|frustrant|impossible de)\b/i,
    /\b(i (wish|hate|can't|cannot|struggle|need)|is there (a|an|any) (tool|app|way|service)|looking for|pain in the|frustrat\w*|annoying|waste of time|too expensive|nobody (has|offers)|why is it so hard|how do you (guys )?(handle|deal|manage)|any recommendations|would pay)\b/i];
  const ASK = /\b(would (you|anyone|people)( actually| really)? (pay|buy|use)|what would you pay|worth paying for|be brutally honest|looking for (honest )?feedback|what (product|website|tool) would you)\b/i;
  const PRICE = /([$€£₹]\s?\d|\d[\d,.]*\s?(€|\$|euros?|dollars?)|\/\s?(mo|month|mois)\b|par mois|a month|lifetime)/i;
  const PAY = /\b(je paierais|prêt à payer|would (happily )?pay|i'd pay|paying for|abonnement|subscription)\b/i;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  let useHtml = false;
  const get = async (u) => { const r = await fetch(u, { credentials: 'include' }); if (r.status === 429) throw new Error('Reddit limite le rythme : patientez une minute.'); if (!r.ok) throw new Error('Reddit ' + r.status); return r; };
  const doc = async (u) => new DOMParser().parseFromString(await (await get(u)).text(), 'text/html');
  const txt = (el) => (el?.innerText ?? el?.textContent ?? '').trim();
  const num = (s) => parseInt(String(s || '').replace(/[^\d-]/g, ''), 10) || 0;
  const flat = (ch, d = 0, o = []) => { for (const c of ch || []) if (c.kind === 't1') { o.push({ ...c.data, d }); if (c.data.replies?.data) flat(c.data.replies.data.children, d + 1, o); } return o; };
  // Recherche : JSON si Reddit l'accepte, sinon lecture de la page de résultats old.reddit.
  async function search(path, q) {
    if (!useHtml) {
      try { const j = await (await get(`${path}.json?` + new URLSearchParams({ raw_json: 1, ...q }))).json(); return j.data.children.map((c) => c.data); }
      catch (e) { if (!/Reddit 40[13]/.test(e.message)) throw e; useHtml = true; }
    }
    const d = await doc(`${path}?` + new URLSearchParams({ q: q.q, t: q.t, sort: q.sort, ...(q.restrict_sr ? { restrict_sr: 'on' } : {}) }));
    return [...d.querySelectorAll('.search-result-link')].map((el) => {
      const a = el.querySelector('a.search-title'), href = new URL(a.getAttribute('href'), location.origin);
      return { id: el.getAttribute('data-fullname')?.replace(/^t3_/, '') || href.pathname.split('/')[4], title: txt(a), subreddit: txt(el.querySelector('.search-subreddit-link')).replace(/^r\//, ''),
        score: num(txt(el.querySelector('.search-score'))), num_comments: num(txt(el.querySelector('.search-comments'))), selftext: txt(el.querySelector('.search-result-body')), permalink: href.pathname };
    });
  }
  // Conversation : renvoie { post, comments[{author,score,body,d}] }
  async function thread(p) {
    if (!useHtml) {
      try { const j = await (await get(`/comments/${p.id}.json?` + new URLSearchParams({ raw_json: 1, limit: 150, depth: 5, sort: 'top' }))).json(); return { selftext: j[0].data.children[0].data.selftext, comments: flat(j[1].data.children) }; }
      catch (e) { if (!/Reddit 40[13]/.test(e.message)) throw e; useHtml = true; }
    }
    const d = await doc(`${p.permalink}?sort=top&limit=150`);
    const comments = [...d.querySelectorAll('.commentarea .thing.comment')].map((el) => {
      let depth = 0, x = el.parentElement; while (x && !x.classList.contains('commentarea')) { if (x.classList.contains('child')) depth++; x = x.parentElement; }
      const sc = el.querySelector(':scope > .entry .score.unvoted');
      return { id: (el.getAttribute('data-fullname') || '').replace(/^t1_/, ''), author: el.getAttribute('data-author') || '?', score: num(sc?.getAttribute('title') ?? txt(sc)), body: txt(el.querySelector(':scope > .entry .usertext-body .md')), d: depth };
    }).filter((c) => c.body);
    return { selftext: txt(d.querySelector('#siteTable .thing.link .usertext-body .md')), comments };
  }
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
      const ls = []; for (const s of (subs.length ? subs : [''])) ls.push(await search(s ? `/r/${encodeURIComponent(s)}/search` : '/search', { ...q, ...(s ? { restrict_sr: 1 } : {}) }));
      const seen = new Set(); posts = ls.flat().filter((p) => p.id && !seen.has(p.id) && seen.add(p.id));
      out.innerHTML = `<p>${posts.length} conversations, lecture des commentaires des plus actives…</p>`;
      const top = [...posts].sort((a, b) => b.num_comments - a.num_comments).slice(0, 6);
      const fils = []; for (const p of top) { try { const t = await thread(p); p.selftext ||= t.selftext; fils.push({ p, c: t.comments }); } catch (e) { if (/429/.test(e.message)) break; } }
      const pb = [];
      const scan = (t, score, link, sub) => { for (const s of phrases(t)) { if (ASK.test(s) && /\?\s*$/.test(s)) continue; if (PAY.test(s) || SIG.some((r) => r.test(s))) pb.push({ s, pay: PAY.test(s) || PRICE.test(s), prix: PRICE.test(s), score, link, sub }); } };
      for (const p of posts) scan(`${p.title}. ${p.selftext}`, p.score, p.permalink, p.subreddit);
      for (const f of fils) for (const c of f.c) scan(c.body, c.score, c.id ? f.p.permalink + c.id + '/' : f.p.permalink, f.p.subreddit);
      pb.sort((a, b) => (b.prix - a.prix) || (b.pay - a.pay) || (b.score - a.score));
      { const vu = new Set(); pb.splice(0, pb.length, ...pb.filter((x) => { const k = x.s.toLowerCase(); return !vu.has(k) && vu.add(k); })); }
      if (!posts.length) { out.innerHTML = '<p>Aucun résultat. Essayez une autre formulation ou sans subreddit.</p>'; return; }
      out.innerHTML = `<h2>Problèmes exprimés (${pb.length})</h2><button id="rv-cp" style="background:#fff;color:#1a1f2e;border:1px solid #1a1f2e">Copier la liste</button>`
        + pb.slice(0, 60).map((x) => `<div class="c">${x.prix ? '<span class="p">prix cité</span> ' : x.pay ? '<span class="p">intention de payer</span> ' : ''}« ${esc(x.s)} »<div class="m"><a href="${esc(x.link)}">r/${esc(x.sub)} · ${x.score} votes</a></div></div>`).join('')
        + `<h2>Conversations (${posts.length})</h2>` + posts.map((p, i) => `<div class="c"><button class="t" data-i="${i}">${esc(p.title)}</button><div class="m">r/${esc(p.subreddit)} · ${p.score} votes · ${p.num_comments} commentaires</div><div data-f="${i}"></div></div>`).join('');
      $('#rv-cp').onclick = () => navigator.clipboard.writeText(pb.map((x) => `- ${x.prix ? '[prix] ' : x.pay ? '[payer] ' : ''}${x.s} (r/${x.sub}, ${x.score} votes) https://www.reddit.com${x.link}`).join('\n')).then(() => { $('#rv-cp').textContent = 'Copié ✓'; });
    } catch (err) { out.innerHTML = `<p style="color:#b91c1c">${esc(err.message)}</p>`; }
  };
  out.onclick = async (e) => {
    const b = e.target.closest('[data-i]'); if (!b) return;
    const p = posts[b.dataset.i], box = out.querySelector(`[data-f="${b.dataset.i}"]`);
    if (box.innerHTML) { box.innerHTML = ''; return; }
    box.innerHTML = '<p class="m">Chargement…</p>';
    try {
      const t = await thread(p);
      box.innerHTML = ((t.selftext || p.selftext) ? `<p>${esc(t.selftext || p.selftext)}</p>` : '') + t.comments.map((x) => `<div class="cm" style="margin-left:${Math.min(x.d, 5) * 12}px"><div class="m">u/${esc(x.author)} · ${x.score}</div>${esc(x.body)}</div>`).join('') + `<a href="${esc(p.permalink)}">Ouvrir sur Reddit</a>`;
    } catch (err) { box.innerHTML = `<p style="color:#b91c1c">${esc(err.message)}</p>`; }
  };
  $('#rv-q').focus();
})();
