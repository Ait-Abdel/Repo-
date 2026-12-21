const $ = (s, el = document) => el.querySelector(s);
const fmt = (n, suf = '') => (n === null || n === undefined || Number.isNaN(n) ? '—' : Math.round(n).toLocaleString('fr-FR') + suf);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const state = { commune: null, code: new URLSearchParams(location.search).get('code') || localStorage.getItem('implanto-code') || '' };
const cfg = await fetch('/api/config').then((r) => r.json());

// Activités
const sel = $('#activite');
sel.innerHTML = Object.entries(cfg.activites)
  .sort((a, b) => a[1].localeCompare(b[1], 'fr'))
  .map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('');
document.querySelectorAll('[data-pay]').forEach((a) => { if (cfg.paiement) a.href = cfg.paiement; else a.href = '#form'; });

// Autocomplétion des communes
const input = $('#ville'), list = $('#suggest');
let timer, items = [], active = -1;
function close() { list.hidden = true; input.setAttribute('aria-expanded', 'false'); active = -1; }
function render() {
  list.innerHTML = items.map((c, i) => `<li role="option" id="opt${i}" data-i="${i}" aria-selected="${i === active}">${esc(c.nom)} <span class="muted">${esc(c.codeDepartement || '')} · ${fmt(c.population)} hab.</span></li>`).join('');
  list.hidden = !items.length; input.setAttribute('aria-expanded', String(!!items.length));
  input.setAttribute('aria-activedescendant', active >= 0 ? `opt${active}` : '');
}
function choose(i) { state.commune = items[i]; input.value = items[i].nom; close(); }
input.addEventListener('input', () => {
  state.commune = null; clearTimeout(timer);
  const q = input.value.trim();
  if (q.length < 2) return close();
  timer = setTimeout(async () => { items = await fetch('/api/communes?q=' + encodeURIComponent(q)).then((r) => r.json()); active = -1; render(); }, 200);
});
input.addEventListener('keydown', (e) => {
  if (list.hidden) return;
  if (e.key === 'ArrowDown') { active = Math.min(active + 1, items.length - 1); render(); e.preventDefault(); }
  else if (e.key === 'ArrowUp') { active = Math.max(active - 1, 0); render(); e.preventDefault(); }
  else if (e.key === 'Enter' && active >= 0) { choose(active); e.preventDefault(); }
  else if (e.key === 'Escape') close();
});
list.addEventListener('mousedown', (e) => { const li = e.target.closest('li'); if (li) { e.preventDefault(); choose(+li.dataset.i); } });
input.addEventListener('blur', () => setTimeout(close, 100));

// Calcul
const out = $('#resultat');
$('#form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!state.commune) { if (items[0]) choose(0); else { input.focus(); return; } }
  await charger();
});

async function charger() {
  out.hidden = false;
  out.innerHTML = `<div class="card loading"><span class="spinner" aria-hidden="true"></span> Interrogation de l'INSEE, Sirene, DVF, Géorisques et URSSAF…</div>`;
  out.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const p = new URLSearchParams({ commune: state.commune.code, naf: sel.value, ca: $('#ca').value || 60000, code: state.code });
  try {
    const r = await fetch('/api/rapport?' + p);
    const d = await r.json();
    if (!r.ok) throw new Error(d.error);
    out.innerHTML = d.verrouille ? apercu(d) : complet(d);
    bind(d);
  } catch (err) {
    out.innerHTML = `<div class="card error">Impossible de générer le rapport : ${esc(err.message)}</div>`;
  }
}

const couleur = (n) => (n >= 65 ? 'good' : n >= 45 ? 'mid' : 'bad');
function jauge(score) {
  const a = (score / 100) * 283;
  return `<svg class="gauge ${couleur(score)}" viewBox="0 0 100 100" role="img" aria-label="Score ${score} sur 100"><circle cx="50" cy="50" r="45" class="track"/><circle cx="50" cy="50" r="45" class="val" stroke-dasharray="${a} 283" transform="rotate(-90 50 50)"/><text x="50" y="55" text-anchor="middle">${score}</text></svg>`;
}
function entete(d) {
  return `<div class="report-head">${jauge(d.score.total)}<div><p class="eyebrow">${esc(d.activite.libelle)} · ${esc(d.commune.nom)}</p><h2 class="verdict ${couleur(d.score.total)}">${esc(d.score.verdict)}</h2><p class="muted">${fmt(d.commune.population)} habitants · ${d.concurrence.total >= 10000 ? "plus de 10 000" : fmt(d.concurrence.total)} établissement(s) concurrent(s) · niveau de vie médian ${fmt(d.revenus?.median, ' €')}</p></div></div>`;
}

function apercu(d) {
  return `<div class="card report">${entete(d)}
  <div class="locked"><div class="blur">${d.score.details.map((x) => `<div class="bar"><span>${esc(x.critere)}</span><div class="meter"><i style="width:${[72, 45, 88, 38][d.score.details.indexOf(x)]}%"></i></div></div>`).join('')}
  <p>Prix au m² des locaux commerciaux ███ € · Liste des concurrents ███ · Risques ███ · URSSAF ███</p></div>
  <div class="unlock"><h3>Débloquez le rapport complet</h3><p>Détail des 4 critères, concurrents nominatifs, prix immobiliers réels, risques et simulation URSSAF — export PDF.</p>
  <a class="btn primary" href="${esc(cfg.paiement || '#tarifs')}">Obtenir le rapport — 29 €</a>
  <form id="codeForm" class="row"><label class="sr" for="code">Code d'accès</label><input id="code" placeholder="Code d'accès" value="${esc(state.code)}"><button class="btn">Débloquer</button></form></div></div></div>`;
}

function sparkline(h) {
  if (!h?.length || h.length < 2) return '';
  const xs = h.map((p) => p.annee), ys = h.map((p) => p.pop);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys) * 0.98, y1 = Math.max(...ys) * 1.02;
  const pt = (p) => `${((p.annee - x0) / (x1 - x0)) * 200},${60 - ((p.pop - y0) / (y1 - y0)) * 60}`;
  return `<svg class="spark" viewBox="-18 -6 236 84" role="img" aria-label="Évolution de la population"><polyline points="${h.map(pt).join(' ')}"/>${h.map((p) => `<circle cx="${pt(p).split(',')[0]}" cy="${pt(p).split(',')[1]}" r="3"/><text x="${pt(p).split(',')[0]}" y="76" text-anchor="middle">${p.annee}</text>`).join('')}</svg>`;
}

function complet(d) {
  const im = d.immobilier || {}, rk = d.risques || {}, u = d.urssaf || {};
  return `<article class="card report" id="rapport">${entete(d)}
  <div class="actions noprint"><button class="btn" id="print">Exporter en PDF</button></div>
  <h3>Détail du score</h3>
  ${d.score.details.map((x) => `<div class="bar"><span>${esc(x.critere)} <small class="muted">(${x.poids} %)</small></span><div class="meter ${couleur(x.note)}"><i style="width:${x.note}%"></i></div><b>${x.note}</b><p class="muted small">${esc(x.info)}</p></div>`).join('')}

  <div class="grid2">
    <section><h3>Population</h3><p class="kpi">${fmt(d.commune.population)} <small>hab.</small></p><p class="muted">Densité ${fmt(d.commune.densite)} hab./km²</p>${sparkline(d.demographie)}</section>
    <section><h3>Revenus</h3><p class="kpi">${fmt(d.revenus?.median, ' €')}</p><p class="muted">Niveau de vie médian ${esc(d.revenus?.annee || '')} — département : ${fmt(d.departement.revenus?.median, ' €')}<br>Taux de pauvreté : ${d.revenus?.pauvrete != null ? String(d.revenus.pauvrete).replace('.', ',') : '—'} %</p></section>
    <section><h3>Immobilier (DVF ${esc(im.annee || '')})</h3><table><tr><th>Type</th><th>Prix médian</th><th>Ventes</th></tr>
      <tr><td>Local commercial</td><td>${fmt(im.local?.prixM2, ' €/m²')}</td><td>${fmt(im.local?.ventes)}</td></tr>
      <tr><td>Appartement</td><td>${fmt(im.appartement?.prixM2, ' €/m²')}</td><td>${fmt(im.appartement?.ventes)}</td></tr>
      <tr><td>Maison</td><td>${fmt(im.maison?.prixM2, ' €/m²')}</td><td>${fmt(im.maison?.ventes)}</td></tr></table></section>
    <section><h3>Risques (Géorisques)</h3><p>Zone sismique : <b>${esc(rk.sismicite || '—')}</b> · Arrêtés CatNat : <b>${fmt(rk.catnat)}</b></p><ul class="chips">${(rk.risques || []).map((r) => `<li>${esc(r)}</li>`).join('') || '<li>Aucun risque recensé</li>'}</ul></section>
    <section class="span2"><h3>Simulation URSSAF (micro-entreprise, ${esc(u.regime || '')})</h3>
      <div class="grid3 mini"><div><small class="muted">CA annuel</small><p class="kpi">${fmt(u.ca, ' €')}</p></div><div><small class="muted">Cotisations (${u.taux != null ? String(u.taux).replace('.', ',') : '—'} %)</small><p class="kpi">${fmt(u.cotisations, ' €')}</p></div><div><small class="muted">Reste avant charges</small><p class="kpi">${fmt(u.apresCotisations, ' €')}</p></div></div>
      <p class="muted small">Avant loyer, achats et impôt sur le revenu. Source : simulateur Mon-entreprise.</p></section>
  </div>

  <h3>Concurrents dans la commune (${fmt(d.concurrence.total)})</h3>
  <p class="muted">Un établissement pour ${fmt(d.concurrence.habitantsParEtablissement)} habitants (extrait de la base Sirene).</p>
  <table class="comp"><tr><th>Établissement</th><th>Adresse</th><th>Créé en</th></tr>
  ${d.concurrence.liste.map((c) => `<tr><td>${esc(c.nom)}</td><td>${esc(c.adresse)}</td><td>${esc((c.creation || '').slice(0, 4))}</td></tr>`).join('') || '<tr><td colspan="3">Aucun concurrent recensé</td></tr>'}</table>
  <p class="muted small">Sources : ${d.sources.map(esc).join(' · ')}. Généré le ${new Date(d.genereLe).toLocaleString('fr-FR')}.</p>
  </article>`;
}

function bind() {
  $('#print')?.addEventListener('click', () => window.print());
  $('#codeForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    state.code = $('#code').value.trim();
    localStorage.setItem('implanto-code', state.code);
    await charger();
  });
}
