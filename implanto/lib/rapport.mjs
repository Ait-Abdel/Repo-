import * as S from './sources.mjs';
import { ACTIVITES } from './activites.mjs';

const clamp = (x, a = 0, b = 100) => Math.max(a, Math.min(b, x));
const isVente = (naf) => /^(10\.7|47\.|56\.)/.test(naf);

// Score 0-100 d'opportunité, transparent et explicable.
export function scorer({ pop, popDep, nbCom, nbDep, plafonne, revCom, revDep, histo, risques }) {
  const det = [];
  // 1. Concurrence (40 pts) : habitants par établissement vs moyenne départementale
  let sConc = 50, ratio = null;
  if (plafonne) { /* plus de 10 000 résultats : comparaison impossible, note neutre */ }
  else if (nbDep > 0 && pop > 0) {
    const habCom = nbCom > 0 ? pop / nbCom : pop; // aucun concurrent = très favorable
    const habDep = popDep / nbDep;
    ratio = habCom / habDep;
    sConc = clamp(50 + 50 * Math.log2(ratio));
  }
  det.push({ critere: 'Concurrence', poids: 40, note: Math.round(sConc), info: plafonne ? 'Marché très dense (plus de 10 000 établissements) : comparaison neutre' : nbCom === 0 ? 'Aucun établissement concurrent recensé dans la commune' : ratio ? `${ratio.toFixed(2).replace('.', ',')} × le nombre moyen d'habitants par établissement du département` : 'Données insuffisantes' });
  // 2. Pouvoir d'achat (25 pts)
  let sRev = 50;
  if (revCom?.median && revDep?.median) sRev = clamp(50 + 150 * (revCom.median / revDep.median - 1));
  det.push({ critere: "Pouvoir d'achat", poids: 25, note: Math.round(sRev), info: revCom?.median ? `Niveau de vie médian ${revCom.median.toLocaleString('fr-FR')} € vs ${revDep?.median?.toLocaleString('fr-FR') ?? '?'} € dans le département` : 'Non diffusé (commune trop petite)' });
  // 3. Dynamique démographique (15 pts) : croissance annuelle
  let sDemo = 50, cagr = null;
  if (histo?.length >= 2) {
    const a = histo[0], b = histo[histo.length - 1];
    cagr = Math.pow(b.pop / a.pop, 1 / (b.annee - a.annee)) - 1;
    sDemo = clamp(50 + cagr * 100 * 30);
  }
  det.push({ critere: 'Dynamique démographique', poids: 15, note: Math.round(sDemo), info: cagr !== null ? `${(cagr * 100).toFixed(2).replace('.', ',')} % / an depuis ${histo[0].annee}` : 'Non disponible' });
  // 4. Exposition aux risques (20 pts)
  const nR = risques?.risques?.length ?? 0;
  const sRisk = clamp(100 - nR * 7 - Math.min(risques?.catnat ?? 0, 50) * 0.6);
  det.push({ critere: 'Exposition aux risques', poids: 20, note: Math.round(sRisk), info: `${nR} risque(s) recensé(s), ${risques?.catnat ?? '?'} arrêté(s) de catastrophe naturelle` });

  const total = Math.round(det.reduce((s, d) => s + d.note * d.poids, 0) / 100);
  const verdict = total >= 65 ? 'Zone favorable' : total >= 45 ? 'Zone à étudier' : 'Zone risquée';
  return { total, verdict, details: det };
}

export async function rapport(codeCommune, naf, ca = 60000) {
  if (!ACTIVITES[naf]) throw new Error('Activité inconnue');
  const c = await S.commune(codeCommune);
  const dep = c.codeDepartement;
  const [popDep, revCom, revDep, histo, concCom, concDep, immo, risques, urssaf] = await Promise.all([
    S.safe(S.populationDepartement(dep)),
    S.safe(S.revenus(`${S.geoPrefix(c.code)}-${c.code}`)),
    S.safe(S.revenus(`DEP-${dep}`)),
    S.safe(S.historiquePopulation(`${S.geoPrefix(c.code)}-${c.code}`)),
    S.concurrents(naf, { commune: c.code }),
    S.concurrents(naf, { departement: dep }),
    S.safe(S.dvf(c.code, dep)),
    S.safe(S.risques(c.code)),
    S.safe(S.simulationUrssaf(ca, isVente(naf))),
  ]);
  const score = scorer({
    pop: c.population, popDep: typeof popDep === 'number' ? popDep : null,
    nbCom: concCom.total, nbDep: concDep.total, plafonne: concCom.plafonne || concDep.plafonne, revCom, revDep, histo: Array.isArray(histo) ? histo : [], risques,
  });
  return {
    genereLe: new Date().toISOString(),
    activite: { naf, libelle: ACTIVITES[naf] },
    commune: { ...c, densite: c.surface ? Math.round(c.population / (c.surface / 100)) : null },
    departement: { code: dep, population: popDep, revenus: revDep, concurrents: concDep.total },
    score,
    revenus: revCom,
    demographie: Array.isArray(histo) ? histo : [],
    concurrence: { total: concCom.total, habitantsParEtablissement: concCom.total ? Math.round(c.population / concCom.total) : null, liste: concCom.etablissements },
    immobilier: immo,
    risques,
    urssaf,
    sources: ['API Géo / Géoportail (IGN)', 'INSEE Melodi (Filosofi, recensement)', 'Annuaire des entreprises (Sirene)', 'DVF – Demandes de valeurs foncières (data.gouv.fr)', 'Géorisques', 'Mon-entreprise (URSSAF)'],
  };
}
