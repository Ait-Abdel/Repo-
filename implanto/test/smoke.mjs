import { rapport } from '../lib/rapport.mjs';
const cas = [['34172', '10.71C'], ['34129', '96.02A'], ['75056', '56.10C'], ['75111', '96.02B'], ['13055', '47.73Z']];
for (const [c, n] of cas) {
  const t = Date.now();
  const r = await rapport(c, n);
  console.log(`${r.commune.nom} / ${r.activite.libelle}: score ${r.score.total} (${r.score.verdict}) – ${r.concurrence.total} concurrents – appart ${r.immobilier?.appartement?.prixM2} €/m² – local ${r.immobilier?.local?.prixM2} €/m² – risques ${r.risques?.risques?.length} – URSSAF ${r.urssaf?.cotisations} € – ${Date.now() - t} ms`);
  for (const d of r.score.details) console.log('   ', d.critere, d.note, '·', d.info);
}
