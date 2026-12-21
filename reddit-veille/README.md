# Reddit Veille

Rechercher une problématique sur Reddit, lire les conversations (commentaires en arbre) et extraire
automatiquement les phrases qui expriment un problème ou une intention d'achat (FR + EN). Export CSV / Markdown.

Utilise l'**API officielle Reddit** (OAuth application-only) : Reddit refuse les requêtes anonymes venant de serveurs.

## Mode public (sans app Reddit) — par défaut
Lancez l'outil **sur votre ordinateur** (Node ≥ 20) :
```bash
cd reddit-veille && npm start      # → http://localhost:3100
```
Il lit les pages JSON publiques de Reddit. Reddit accepte ces requêtes depuis une connexion personnelle,
mais les refuse depuis les serveurs (cloud, hébergeurs). Limite : environ 10 requêtes par minute.

## Mode OAuth (app Reddit validée)
La création libre d'app est fermée (« Max clients have been reached ») : il faut une validation de Reddit.
Une fois l'app obtenue :
1. Créer une app sur https://www.reddit.com/prefs/apps (type **script**, redirect `http://localhost`).
2. Lancer :
```bash
REDDIT_CLIENT_ID=xxx REDDIT_CLIENT_SECRET=yyy npm start   # → http://localhost:3100
npm test -- "trouver un local commercial"                 # test en ligne de commande
```
Dans une session Claude Code cloud, l'identifiant peut être enregistré comme secret réseau pour
`www.reddit.com` (authentification Basic) : il est injecté par le proxy, sans variable d'environnement.
