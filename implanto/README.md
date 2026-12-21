# Implanto — score d'implantation commerciale

Produit construit à partir des outils de la vidéo « 82 outils business » (chapitres 1 à 6), testés un par un.
Il répond à la question que se pose tout créateur de commerce avant de signer un bail :
**« Cette ville peut-elle faire vivre mon activité ? »**

## Ce que fait le produit
Saisir une activité (30 métiers, code NAF) + une commune (arrondissements de Paris, Lyon, Marseille inclus) →
en 2 à 3 s, un rapport chiffré :

| Bloc | Source (outil de la vidéo) |
|---|---|
| Concurrents actifs, nom, adresse, date de création | Annuaire des entreprises / Sirene (data.gouv.fr) |
| Niveau de vie médian, taux de pauvreté, historique de population | INSEE (API Melodi) |
| Prix réels au m² : locaux commerciaux, appartements, maisons | DVF (data.gouv.fr) |
| Risques naturels, zone sismique, arrêtés CatNat | Géorisques |
| Cotisations micro-entreprise sur le CA visé | Mon-entreprise URSSAF |
| Commune, population, surface | Géoportail / API Géo (IGN) |

Score /100 explicable : concurrence 40 %, pouvoir d'achat 25 %, démographie 15 %, risques 20 %
(`lib/rapport.mjs`). Export PDF via l'impression du navigateur.

## Offre commerciale
- **Découverte (0 €)** : score, verdict, nombre de concurrents, revenu médian → acquisition.
- **Rapport complet (29 €)** : tout le détail + PDF à joindre au dossier bancaire / BPI.
- **Pro (79 €/mois)** : illimité, pour réseaux de franchise, agents en immobilier commercial,
  conseillers à la création (CCI, BGE, experts-comptables).

Coût des données : 0 € (sources publiques, Licence Ouverte). Hébergement : un petit serveur Node.

## Lancer
```bash
npm start                                   # mode démo : rapports débloqués
ACCESS_CODES=CODE1,CODE2 PAYMENT_URL=https://buy.stripe.com/xxx npm start   # mode vente
npm test                                    # test de bout en bout sur 6 cas réels
```
`PAYMENT_URL` : lien de paiement (Stripe Payment Link, Lemon Squeezy…). Après paiement, envoyer au
client un des `ACCESS_CODES` (ou l'URL `/?code=CODE1`).

Aucune dépendance npm. Node ≥ 20.

## Outils de la vidéo testés
| # | Outil | Résultat du test |
|---|---|---|
| 1 | Google Keyword Planner | Compte Google Ads requis — non automatisable |
| 2 | Reddit | API bloquée (403) depuis un serveur |
| 3 | Product Hunt | Flux RSS accessible — veille, pas intégré |
| 4 | Espacenet | Recherche brevets — manuel |
| 5 | Kickstarter | Bloqué (403) |
| 6 | INSEE | ✅ API Melodi sans clé — **intégré** |
| 7 | data.gouv.fr | ✅ **intégré** (DVF, Sirene) |
| 8 | Eurostat | ✅ API OK — utile pour une version européenne |
| 9 | Google Dataset Search | Recherche manuelle |
| 10 | Géoportail | ✅ API Géo IGN — **intégré** |
| 11 | DVF | ✅ **intégré** |
| 12-13 | Google Ads Transparency, LinkedIn Ad Library | Manuels (pas d'API publique) |
| 14 | Wayback Machine | ✅ API OK — piste : historique des sites concurrents |
| 15 | Wappalyzer | Payant |
| 16 | Social Blade | Bloqué (403) |
| 17 | PageSpeed Insights | API OK mais quota (429) sans clé |
| 18-24 | Thomasnet, IndiaMART, WLW, DirectIndustry, SoloStocks, Agorastore, Interenchères | Annuaires fournisseurs — manuels |
| 25 | VIES | ✅ API OK — piste : vérification TVA des fournisseurs |
| 26 | TMview | Site accessible, pas d'API ouverte |
| 27 | Géorisques | ✅ **intégré** |
| 28 | Mon-entreprise URSSAF | ✅ API **intégrée** |
| 29 | Bpifrance Création | Contenu / modèles — le PDF du rapport s'insère dans ce parcours |
