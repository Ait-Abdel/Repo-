# Reddit Veille

Rechercher une problématique sur Reddit, lire les conversations (commentaires en arbre) et extraire
automatiquement les phrases qui expriment un problème ou une intention d'achat (FR + EN). Export CSV / Markdown.

Utilise l'**API officielle Reddit** (OAuth application-only) : Reddit refuse les requêtes anonymes venant de serveurs.

## Configuration
1. Créer une app sur https://www.reddit.com/prefs/apps (type **script**, redirect `http://localhost`).
2. Lancer :
```bash
REDDIT_CLIENT_ID=xxx REDDIT_CLIENT_SECRET=yyy npm start   # → http://localhost:3100
npm test -- "trouver un local commercial"                 # test en ligne de commande
```
Dans une session Claude Code cloud, l'identifiant peut être enregistré comme secret réseau pour
`www.reddit.com` (authentification Basic) : il est injecté par le proxy, sans variable d'environnement.
