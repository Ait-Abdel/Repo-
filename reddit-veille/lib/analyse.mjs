// Repère, dans les posts et commentaires, les phrases qui expriment un problème ou un besoin.
const SIGNAUX = [
  // français
  /\b(je (cherche|galère|n'arrive pas|ne trouve pas|ne sais pas)|j'en ai marre|ras le bol|c'est (galère|l'enfer|un cauchemar|une galère)|y a-t-il (un|une)|existe-t-il|quelqu'un (connaît|a une solution)|comment (faire|vous faites)|aucune solution|trop (cher|compliqué|long)|perte de temps|problème|frustrant|impossible de)\b/i,
  // anglais
  /\b(i (wish|hate|can't|cannot|struggle|need)|is there (a|an|any) (tool|app|way|service)|looking for|pain in the|frustrat\w*|annoying|waste of time|too expensive|nobody (has|offers)|why is it so hard|how do you (guys )?(handle|deal|manage)|any recommendations|would pay)\b/i,
];
const PAYER = /\b(je paierais|prêt à payer|would (happily )?pay|i'd pay|shut up and take my money|paying for|abonnement|subscription)\b/i;

export function phrases(texte) {
  return (texte || '').replace(/\s+/g, ' ').split(/(?<=[.!?])\s+/).filter((s) => s.length > 25 && s.length < 400);
}

export function extraire(posts, fils = []) {
  const items = [];
  const scan = (txt, src) => {
    for (const s of phrases(txt)) {
      if (PAYER.test(s) || SIGNAUX.some((re) => re.test(s))) items.push({ phrase: s, payer: PAYER.test(s), ...src });
    }
  };
  for (const p of posts) scan(`${p.titre}. ${p.texte}`, { score: p.score, lien: p.lien, sub: p.sub });
  for (const f of fils) for (const c of f.fil) scan(c.texte, { score: c.score, lien: `${f.lien}${c.id}/`, sub: f.sub });
  // Les signaux d'intention d'achat d'abord, puis par score (votes = validation par la communauté).
  return items.sort((a, b) => (b.payer - a.payer) || (b.score - a.score));
}

const VIDES = new Set('le la les un une des de du et en à au aux pour par sur dans avec que qui quoi est sont pas plus ne se ce cette ces mon ma mes ton ta son sa nos vos leur je tu il elle on nous vous ils elles a ai as ont été être fait faire comme mais ou donc car si y the a an and or of to in on for with is are was be it this that i you we they my your not have has do does can at from as by just so if what how about there their me any all would will'.split(' '));
export function motsCles(posts, n = 25) {
  const f = new Map();
  for (const p of posts) for (const w of `${p.titre} ${p.texte}`.toLowerCase().match(/[\p{L}][\p{L}'-]{3,}/gu) || []) {
    if (!VIDES.has(w)) f.set(w, (f.get(w) || 0) + 1);
  }
  return [...f].sort((a, b) => b[1] - a[1]).slice(0, n).map(([mot, n]) => ({ mot, n }));
}
