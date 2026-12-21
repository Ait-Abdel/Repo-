(() => {
  if (location.hostname !== 'old.reddit.com') {
    if (confirm('Reddit Veille fonctionne sur old.reddit.com. Y aller maintenant ? Touchez ensuite à nouveau le favori.')) location.href = 'https://old.reddit.com/';
    return;
  }
  document.getElementById('rv-root')?.remove();
  const SIG = [/\b(je (cherche|galère|n'arrive pas|ne trouve pas|ne sais pas)|j'en ai marre|ras le bol|c'est (galère|l'enfer|un cauchemar)|y a-t-il (un|une)|existe-t-il|quelqu'un (connaît|a une solution)|comment (faire|vous faites)|aucune solution|trop (cher|compliqué|long)|perte de temps|problème|frustrant|impossible de)\b/i,
    /\b(i (wish|hate|can't|cannot|struggle|need)|is there (a|an|any) (tool|app|way|service)|looking for|pain in the|frustrat\w*|annoying|waste of time|too expensive|nobody (has|offers)|why is it so hard|how do you (guys )?(handle|deal|manage)|any recommendations|would pay)\b/i];
  const BRUIT = /\b((not|n't|nor) looking for|looking for (some |practical |honest |real |outside )?(advice|feedback|insights?|guidance|help|opinions|perspective|investors|interviews|clients|a (new )?job|another job)|i wish you|good luck|no subscription|not (up for|a) subscription|without (a|any) (monthly )?subscription)\b/i;
  const ASK = /\b(would (you|anyone|people)( actually| really)? (pay|buy|use)|what would you pay|worth paying for|be brutally honest|looking for (honest )?feedback|what (product|website|tool) would you)\b/i;
  const PRICE = /([$€£₹]\s?\d|\d[\d,.]*\s?(€|\$|euros?|dollars?)|\/\s?(mo|month|mois)\b|par mois|a month|lifetime)/i;
  const PAY = /\b(je paierais|prêt à payer|would (happily )?pay|i'd pay|paying for|abonnement|subscription)\b/i;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  let useHtml = false;
  let last = 0;
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  let gap = 2000;
  const get = async (u, essai = 0) => {
    const wait = last + gap - Date.now(); if (wait > 0) await pause(wait); last = Date.now();
    const r = await fetch(u, { credentials: 'include' });
    if (r.status === 429) {
      if (essai >= 4) throw new Error('Reddit limite le rythme : patientez quelques minutes.');
      gap = Math.min(gap * 2, 8000);
      const ra = parseInt(r.headers.get('retry-after') || '', 10);
      let s = Math.max(Number.isFinite(ra) ? ra : 0, [30, 60, 120, 180][essai]);
      while (s > 0) { status?.(`Reddit demande de ralentir : reprise dans ${s} s… (laissez l'écran allumé)`); await pause(1000); s--; }
      return get(u, essai + 1);
    }
    if (!r.ok) throw new Error('Reddit ' + r.status); return r;
  };
  let status = null;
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
  <form><input id="rv-q" placeholder="Problématique, ex. trouver un local commercial" required><input id="rv-s" placeholder="Subreddits (optionnel) : france, smallbusiness"><select id="rv-t"><option value="month">Mois</option><option value="year" selected>Année</option><option value="all">Tout</option></select><button>Rechercher</button></form><details style="margin:0 0 14px"><summary style="font-weight:600;min-height:44px;display:flex;align-items:center">Plusieurs recherches (JSON)</summary><textarea id="rv-j" rows="6" style="width:100%;font:14px ui-monospace,monospace;border:1px solid #ccc6b8;border-radius:8px;padding:8px" placeholder='[{"q":"paperwork","subs":["smallbusiness","Accounting"]},{"q":"galère","subs":["AutoEntrepreneur"]}]'></textarea><button type="button" id="rv-go" style="width:100%;margin-top:8px">Lancer le lot</button></details><div id="rv-o"></div>`;
  document.body.appendChild(root);
  const $ = (s) => root.querySelector(s), out = $('#rv-o');
  $('.x').onclick = () => root.remove();
  let posts = [];
  const scanAll = (posts, fils) => {
    const pb = [];
    const scan = (t, score, link, sub) => { for (const s of phrases(t)) { if ((ASK.test(s) && /\?\s*$/.test(s)) || BRUIT.test(s)) continue; if (PAY.test(s) || SIG.some((r) => r.test(s))) pb.push({ s, pay: PAY.test(s) || PRICE.test(s), prix: PRICE.test(s), score, link, sub }); } };
    for (const p of posts) scan(`${p.title}. ${p.selftext}`, p.score, p.permalink, p.subreddit);
    for (const f of fils) for (const c of f.c) scan(c.body, c.score, c.id ? f.p.permalink + c.id + '/' : f.p.permalink, f.p.subreddit);
    pb.sort((a, b) => (b.prix - a.prix) || (b.pay - a.pay) || (b.score - a.score));
    const vu = new Set(); return pb.filter((x) => { const k = x.s.toLowerCase(); return !vu.has(k) && vu.add(k); });
  };
  const ligne = (x) => `${x.prix ? '[prix] ' : x.pay ? '[payer] ' : ''}${x.s} (r/${x.sub}, ${x.score} votes) https://www.reddit.com${x.link}`;
  // Une recherche complète : posts + commentaires des fils les plus actifs + phrases de problème.
  async function run(query, subs, t, nFils = 6) {
    const q = { q: query, t: t || 'year', sort: 'relevance', limit: 50, type: 'link' };
    const ls = [], absents = []; for (const s of (subs.length ? subs : [''])) { try { ls.push(await search(s ? `/r/${encodeURIComponent(s)}/search` : '/search', { ...q, ...(s ? { restrict_sr: 1 } : {}) })); } catch (e) { if (s && /Reddit 40[34]/.test(e.message)) absents.push(s); else throw e; } }
    if (!ls.length && absents.length) throw new Error('Subreddit introuvable ou privé : ' + absents.join(', '));
    const seen = new Set(); const ps = ls.flat().filter((p) => p.id && !seen.has(p.id) && seen.add(p.id));
    status?.(`« ${query} » : ${ps.length} conversations, lecture des commentaires…`);
    const top = [...ps].sort((a, b) => b.num_comments - a.num_comments).slice(0, nFils);
    const fils = []; for (const p of top) { try { const th = await thread(p); p.selftext ||= th.selftext; fils.push({ p, c: th.comments }); } catch (e) { if (/rythme/.test(e.message)) break; } }
    return { posts: ps, pb: scanAll(ps, fils), absents };
  }
  const subsOf = (v) => (Array.isArray(v) ? v : String(v || '').split(/[\s,]+/)).map((s) => String(s).replace(/^r\//, '')).filter(Boolean).slice(0, 6);
  $('form').onsubmit = async (e) => {
    e.preventDefault(); out.innerHTML = '<p id="rv-st">Recherche…</p>'; status = (m) => { const el = out.querySelector('#rv-st'); if (el) el.textContent = m; };
    try {
      const r = await run($('#rv-q').value, subsOf($('#rv-s').value), $('#rv-t').value);
      posts = r.posts; const pb = r.pb;
      if (!posts.length) { out.innerHTML = '<p>Aucun résultat. Essayez une autre formulation ou sans subreddit.</p>'; return; }
      out.innerHTML = `<h2>Problèmes exprimés (${pb.length})</h2><button id="rv-cp" style="background:#fff;color:#1a1f2e;border:1px solid #1a1f2e">Copier la liste</button>`
        + pb.slice(0, 60).map((x) => `<div class="c">${x.prix ? '<span class="p">prix cité</span> ' : x.pay ? '<span class="p">intention de payer</span> ' : ''}« ${esc(x.s)} »<div class="m"><a href="${esc(x.link)}">r/${esc(x.sub)} · ${x.score} votes</a></div></div>`).join('')
        + `<h2>Conversations (${posts.length})</h2>` + posts.map((p, i) => `<div class="c"><button class="t" data-i="${i}">${esc(p.title)}</button><div class="m">r/${esc(p.subreddit)} · ${p.score} votes · ${p.num_comments} commentaires</div><div data-f="${i}"></div></div>`).join('');
      $('#rv-cp').onclick = () => navigator.clipboard.writeText(pb.map((x) => '- ' + ligne(x)).join('\n')).then(() => { $('#rv-cp').textContent = 'Copié ✓'; });
    } catch (err) { out.innerHTML = `<p style="color:#b91c1c">${esc(err.message)}</p>`; }
  };
  // Mode lot : [{"q": "...", "subs": ["a","b"], "t": "year"}, ...] ou ["requête", ...]
  $('#rv-go').onclick = async () => {
    let lot;
    try { lot = JSON.parse($('#rv-j').value.trim()); if (!Array.isArray(lot)) lot = [lot]; lot = lot.map((x) => (typeof x === 'string' ? { q: x } : x)).filter((x) => x && x.q); if (!lot.length) throw 0; }
    catch { out.innerHTML = '<p style="color:#b91c1c">JSON invalide. Exemple : [{"q":"paperwork","subs":["smallbusiness"]}]</p>'; return; }
    lot = lot.slice(0, 10); posts = [];
    out.innerHTML = '<p id="rv-st"></p><div id="rv-lot"></div>'; status = (m) => { const el = out.querySelector('#rv-st'); if (el) el.textContent = m; };
    const res = [];
    for (const [i, x] of lot.entries()) {
      status(`Recherche ${i + 1}/${lot.length} : « ${x.q} »…`);
      try { const r = await run(x.q, subsOf(x.subs), x.t, x.fils ?? 3); res.push({ q: x.q, subs: subsOf(x.subs), ...(r.absents.length ? { introuvables: r.absents } : {}), conversations: r.posts.length, problemes: r.pb.slice(0, x.max ?? 40).map(ligne) }); }
      catch (err) { res.push({ q: x.q, subs: subsOf(x.subs), erreur: err.message }); if (/rythme/.test(err.message)) { for (let k = 120; k > 0; k--) { status(`Pause de ${k} s avant la recherche suivante…`); await pause(1000); } } }
      out.querySelector('#rv-lot').innerHTML = res.map((r) => `<div class="c"><b>${esc(r.q)}</b> <span class="m">${r.subs.map((s) => 'r/' + esc(s)).join(', ')}</span><div class="m">${r.erreur ? esc(r.erreur) : `${r.conversations} conversations · ${r.problemes.length} problèmes`}</div></div>`).join('');
    }
    status(`Terminé : ${res.length} recherche(s).`);
    const json = JSON.stringify(res, null, 1);
    out.insertAdjacentHTML('afterbegin', '<button id="rv-cpj">Copier tous les résultats (JSON)</button>');
    $('#rv-cpj').onclick = () => navigator.clipboard.writeText(json).then(() => { $('#rv-cpj').textContent = 'Copié ✓'; });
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
