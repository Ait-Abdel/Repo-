// Connecteurs vers les sources publiques gratuites (outils de la vidéo).
const UA = { 'user-agent': 'implanto/1.0' };
const cache = new Map();
const TTL = 6 * 3600 * 1000;

async function get(url, { type = 'json', init } = {}) {
  const key = url + (init?.body || '');
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < TTL) return hit.v;
  let res;
  for (let i = 0; ; i++) {
    try { res = await fetch(url, { ...init, headers: { ...UA, ...init?.headers }, signal: AbortSignal.timeout(20000) }); if (res.status < 500 || i) break; }
    catch (e) { if (i) throw e; }
  }
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  const v = type === 'json' ? await res.json() : await res.text();
  cache.set(key, { t: Date.now(), v });
  return v;
}

const safe = async (p, fallback = null) => { try { return await p; } catch (e) { return { error: e.message, ...fallback }; } };

// Géo (Géoportail / API Géo). Paris, Lyon, Marseille sont découpées en arrondissements.
export const PLM = { '75056': /^751\d\d$/, '69123': /^6938\d$/, '13055': /^132\d\d$/ };
export const isArm = (code) => Object.values(PLM).some((re) => re.test(code));
export const parentOf = (code) => Object.keys(PLM).find((k) => PLM[k].test(code)) || code;
export const geoPrefix = (code) => (isArm(code) ? 'ARM' : 'COM');

const FIELDS = 'fields=nom,code,population,surface,codeDepartement,codesPostaux,centre';
export async function commune(code) {
  return get(`https://geo.api.gouv.fr/communes/${code}?${FIELDS}${isArm(code) ? '&type=arrondissement-municipal' : ''}`);
}
export async function arrondissements(code) {
  if (!PLM[code]) return [];
  return get(`https://geo.api.gouv.fr/communes?codeParent=${code}&type=arrondissement-municipal&fields=code,nom,population`);
}
export async function searchCommunes(q) {
  const list = await get(`https://geo.api.gouv.fr/communes?nom=${encodeURIComponent(q)}&fields=nom,code,codeDepartement,population&boost=population&limit=8`);
  const out = [];
  for (const c of list) {
    out.push(c);
    if (PLM[c.code]) for (const a of await arrondissements(c.code)) out.push({ ...a, codeDepartement: c.codeDepartement });
  }
  return out.slice(0, 30);
}
export async function populationDepartement(dep) {
  const list = await get(`https://geo.api.gouv.fr/departements/${dep}/communes?fields=population`);
  return list.reduce((s, c) => s + (c.population || 0), 0);
}

// INSEE (Melodi) : revenus et démographie
async function melodi(ds, params) {
  const qs = new URLSearchParams(params).toString();
  const d = await get(`https://api.insee.fr/melodi/data/${ds}?${qs}`);
  return d.observations || [];
}
export async function revenus(geo) {
  const obs = await melodi('DS_FILOSOFI_CC', { GEO: geo });
  const v = (m) => obs.find((o) => o.dimensions.FILOSOFI_MEASURE === m)?.measures?.OBS_VALUE_NIVEAU?.value ?? null;
  return { median: v('MED_SL'), pauvrete: v('PR_MD60'), annee: obs[0]?.dimensions?.TIME_PERIOD ?? null };
}
export async function historiquePopulation(geo) {
  const obs = await melodi('DS_RP_POPULATION_PRINC', { GEO: geo, SEX: '_T', AGE: '_T', RP_MEASURE: 'POP' });
  return obs
    .map((o) => ({ annee: +o.dimensions.TIME_PERIOD, pop: o.measures.OBS_VALUE_NIVEAU.value }))
    .sort((a, b) => a.annee - b.annee);
}

// Sirene (annuaire des entreprises) : concurrence
export async function concurrents(naf, { commune: c, departement: d }) {
  const p = new URLSearchParams({ activite_principale: naf, etat_administratif: 'A', per_page: '25' });
  if (c) p.set('code_commune', PLM[c] ? (await arrondissements(c)).map((a) => a.code).join(',') : c);
  if (d) p.set('departement', d);
  const r = await get(`https://recherche-entreprises.api.gouv.fr/search?${p}`);
  const etabs = [];
  for (const e of r.results || []) {
    for (const m of e.matching_etablissements || []) {
      if (m.etat_administratif !== 'A') continue;
      etabs.push({
        nom: m.liste_enseignes?.[0] || m.nom_commercial || e.nom_complet,
        adresse: m.adresse,
        creation: m.date_creation,
        siret: m.siret,
        lat: +m.latitude || null,
        lon: +m.longitude || null,
      });
    }
  }
  return { total: r.total_results ?? 0, plafonne: (r.total_results ?? 0) >= 10000, etablissements: etabs };
}

// DVF : prix réels des ventes immobilières
function parseCsv(text) {
  const lines = text.split('\n');
  const head = lines.shift().split(',');
  return lines.filter(Boolean).map((l) => {
    const cells = l.split(',');
    return Object.fromEntries(head.map((h, i) => [h, cells[i]]));
  });
}
const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

export async function dvf(code, dep) {
  const year = new Date().getFullYear();
  const codes = PLM[code] ? (await arrondissements(code)).map((a) => a.code) : [code];
  for (const y of [year - 1, year - 2, year - 3]) {
    const txts = await Promise.all(codes.map((c) => get(`https://files.data.gouv.fr/geo-dvf/latest/csv/${y}/communes/${dep}/${c}.csv`, { type: 'text' }).catch(() => null)));
    if (!txts.some(Boolean)) continue;
    const rows = txts.filter(Boolean).flatMap(parseCsv).filter((r) => r.nature_mutation === 'Vente');
    // Une mutation = plusieurs lignes : on garde les mutations à un seul local bâti.
    const byMut = new Map();
    for (const r of rows) {
      if (!r.type_local) continue;
      const m = byMut.get(r.id_mutation) || [];
      m.push(r); byMut.set(r.id_mutation, m);
    }
    const prix = { Appartement: [], Maison: [], 'Local industriel. commercial ou assimilé': [] };
    for (const m of byMut.values()) {
      if (m.length !== 1) continue;
      const r = m[0];
      const v = +r.valeur_fonciere, s = +r.surface_reelle_bati;
      if (!(v > 1000 && s >= 9) || !prix[r.type_local]) continue;
      const pm2 = v / s;
      if (pm2 > 200 && pm2 < 30000) prix[r.type_local].push(pm2);
    }
    const stat = (a) => ({ ventes: a.length, prixM2: a.length ? Math.round(median(a)) : null });
    return {
      annee: y,
      appartement: stat(prix.Appartement),
      maison: stat(prix.Maison),
      local: stat(prix['Local industriel. commercial ou assimilé']),
    };
  }
  return { annee: null, appartement: {}, maison: {}, local: {} };
}

// Géorisques
export async function risques(code) {
  code = parentOf(code);
  const [g, s, c] = await Promise.all([
    safe(get(`https://georisques.gouv.fr/api/v1/gaspar/risques?code_insee=${code}`)),
    safe(get(`https://georisques.gouv.fr/api/v1/zonage_sismique?code_insee=${code}`)),
    safe(get(`https://georisques.gouv.fr/api/v1/gaspar/catnat?code_insee=${code}&page_size=1`)),
  ]);
  const det = g?.data?.[0]?.risques_detail || [];
  // garder les risques "racine" (codes à 2 chiffres) pour un affichage lisible
  const principaux = [...new Set(det.filter((r) => String(r.num_risque).length <= 2).map((r) => r.libelle_risque_long))];
  return {
    risques: principaux,
    sismicite: s?.data?.[0]?.zone_sismicite ?? null,
    catnat: c?.results ?? null,
  };
}

// Mon-entreprise URSSAF : cotisations micro-entreprise sur le CA visé
export async function simulationUrssaf(ca, vente = false) {
  const caKey = vente ? "entreprise . chiffre d'affaires . vente restauration hébergement" : "entreprise . chiffre d'affaires";
  const body = JSON.stringify({
    situation: {
      'dirigeant . auto-entrepreneur': 'oui',
      [caKey]: `${Math.round(ca)} €/an`,
      'entreprise . activité . nature': "'commerciale'",
    },
    expressions: [{ valeur: 'dirigeant . auto-entrepreneur . cotisations et contributions', unité: '€/an' }],
  });
  const r = await get('https://mon-entreprise.urssaf.fr/api/v1/evaluate', {
    init: { method: 'POST', body, headers: { 'content-type': 'application/json' } },
  });
  const cotisations = Math.round(r.evaluate[0].nodeValue);
  return { ca: Math.round(ca), cotisations, taux: +(cotisations / ca * 100).toFixed(1), apresCotisations: Math.round(ca - cotisations), regime: vente ? 'vente / restauration' : 'prestations de services' };
}

export { safe };
