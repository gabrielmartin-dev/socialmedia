# Timeline perso

Une app perso pour téléphone, avec une timeline façon X/Twitter. Elle a deux onglets :

- **📰 Actus** : les articles des médias (RSS) et les posts Bluesky de personnalités, triés par sujets (politique, social) et par fraîcheur. Quand plusieurs médias parlent du même sujet, ils sont regroupés en « N médias en parlent ».
- **💻 Tech** : actus tech, dev et IA (Anthropic, Claude, OpenAI, DeepMind, Hugging Face, GitHub, The Verge, Ars Technica, MIT Tech Review, Next, Hacker News).
- **🎥 Vidéos** : un feed vertical plein écran, avec les vidéos Bluesky (#manif, #grève…), YouTube (chaînes de terrain, Zawa Prod et ses membres) et TikTok (Zawa Prod).

Le projet est gratuit : pas de serveur, pas de LLM, pas d'API payante. Le détail est dans la [spécification](docs/SPEC.md).

### Suivre, ne plus suivre, découvrir

- **Menu ⋯ d'un post :** « Ne plus suivre » retire ce compte de tes feeds, et « Suivre » le remet.
- **Onglet 🔍 Découvrir :**
  - une recherche de comptes, dans tes sources et dans tout Bluesky ;
  - des suggestions par catégorie (médias, personnalités, tech, YouTube) ;
  - la liste de tes abonnements.

Tes abonnements sont enregistrés sur ton téléphone.

**Pages de profil :** touche l'avatar ou le nom d'un post, d'une vidéo ou d'un compte dans Découvrir. La page affiche la bannière, la bio, le lien du site, un bouton Suivre / Abonné et les posts dans l'ordre chronologique, sans compteurs. Pour un compte Bluesky, les posts sont récupérés en direct. Le geste retour du téléphone ramène où tu étais.

- **Suggestions :** ce sont les sources marquées `"suggested": true` dans `config/sources.json`. Elles sont collectées, mais n'apparaissent dans tes feeds qu'une fois suivies.
- **Comptes Bluesky trouvés par la recherche :** l'app récupère leurs posts directement à chaque ouverture ou refresh.

### Paramètres et retours

La roue ⚙ en haut à droite ouvre les **Paramètres** : thème (sombre, clair ou automatique), taille du texte, lecture automatique des vidéos, articles payants, remise à zéro du tri et des posts masqués, export / restauration d'une sauvegarde, et « Tout effacer ». Tout reste sur le téléphone.

**Mots masqués** (Paramètres → Fil) : les posts, articles et vidéos qui contiennent un mot disparaissent des fils, pour 1 jour, 1 semaine ou toujours.

**L'essentiel du jour**, en haut d'Actus : jusqu'à 5 sujets repris par le plus de médias en 24 h (`public/essentiel.js`), jusqu'à « C'est lu ».

**Partager** (menu ⋯) ouvre le partage du téléphone, ou copie le lien sur ordinateur.

**Suivre cette affaire** (menu ⋯ d'un article ou d'un groupe) réunit ses articles sur une page, jour par jour, dans les Signets. L'app retient ses mots les plus distinctifs (`public/dossiers.js`) et ajoute les nouveaux articles à chaque ouverture ; ils restent sur le téléphone après avoir quitté le fil (60 par affaire, 20 affaires).

**Envoyer un retour** (depuis les Paramètres) envoie le message à un formulaire [Formspree](https://formspree.io), qui le transfère par email. L'identifiant du formulaire est `FEEDBACK_FORM_ID` dans `public/settings.js`.

## Mise en ligne (une seule fois)

1. **Fusionner la branche dans `main`.** Les tâches planifiées de GitHub ne tournent que sur la branche par défaut.
2. Sur GitHub, aller dans **Settings → Pages → Build and deployment → Source** et choisir **GitHub Actions**.
3. Aller dans **Actions → « Collecte et déploiement » → Run workflow** pour lancer une première collecte.
4. Ouvrir l'URL affichée à la fin du workflow (`https://<utilisateur>.github.io/<repo>/`) sur le téléphone, puis l'ajouter à l'écran d'accueil :
   - **iPhone (Safari)** : bouton Partager → « Sur l'écran d'accueil »
   - **Android (Chrome)** : menu ⋮ → « Ajouter à l'écran d'accueil »

Les données se mettent ensuite à jour toutes seules. GitHub retarde beaucoup les tâches planifiées (toutes les 4 à 7 h en pratique) : pour une collecte toutes les 30 minutes environ, aller dans **Settings → Environments → relance**, cocher **Wait timer**, mettre `30` et enregistrer. Le workflow « Relance régulière » s'occupe du reste ; sans cette minuterie, il ne fait rien.

### Optionnel : recherche Bluesky par hashtags

Il arrive que l'API publique de Bluesky refuse la recherche sans connexion. Dans ce cas, les sources `bsky-tag` apparaissent en échec dans `data/status.json`. Pour régler ça gratuitement :

1. Sur Bluesky, aller dans **Paramètres → Confidentialité et sécurité → Mots de passe d'application** et en créer un.
2. Sur GitHub, aller dans **Settings → Secrets and variables → Actions** et ajouter :
   - `BSKY_IDENTIFIER` : ton handle (ex. `moi.bsky.social`)
   - `BSKY_APP_PASSWORD` : le mot de passe d'application

### Optionnel : TikTok

TikTok passe par [RSSHub](https://docs.rsshub.app/). L'instance publique `rsshub.app` refuse désormais les collecteurs : il faut une instance [auto-hébergée](https://docs.rsshub.app/deploy/), déclarée dans la variable d'Actions `RSSHUB_BASE` (ex. `https://rsshub.mon-instance.fr`). Sans cette variable, les comptes TikTok ne sont pas collectés ; le reste de l'app fonctionne normalement.

## Modifier les sources et l'algorithme

- **`config/sources.json`** : médias (RSS), comptes Bluesky, hashtags vidéo, chaînes YouTube, TikTok.
  - Un média sans `feed` est détecté automatiquement depuis son site.
  - Un compte Bluesky sans `handle` est recherché par son nom exact, en privilégiant les comptes vérifiés. Le compte trouvé est indiqué dans `data/status.json`. Si ce n'est pas le bon, fixe le `handle` à la main.
- **`config/topics.json`** : mots-clés et poids des sujets, demi-vie de la fraîcheur, seuil de regroupement des doublons.

**Calcul du score :** `√(1 + score_sujet) × poids_source × 0.5^(âge / demi-vie) × engagement × déjà_vu × nouveau`. La timeline n'est pas chronologique : comme sur X, elle est retirée au sort en fonction du score à chaque refresh. Les posts déjà vus redescendent un peu plus à chaque affichage, ceux publiés depuis ta dernière visite remontent, et un même compte n'apparaît pas deux fois de suite.

**Bouton « moins de ça »** (menu ⋯ sur une carte) : il divise le poids de la source par deux et multiplie celui des mots-clés du post par 0,7. Ces réglages sont enregistrés sur le téléphone et se réinitialisent depuis le bas du feed.

## Développement local

```bash
npm install
npm test            # tests ; ceux qui pilotent la vraie app demandent Playwright et `npm run sample` (toujours lancés sur les PR)
npm run collect     # collecte réelle → public/data/*.json
npm run sample      # ou : données fictives pour tester l'interface hors ligne
npm run dev         # http://localhost:8080
```

`public/data/status.json` liste l'état de chaque source (ok ou erreur, nombre d'éléments).

Le workflow « Vérification des sources » (`.github/workflows/check-sources.yml`, tous les jours vers 5 h, heure de Paris) relit le `status.json` en ligne, revérifie chaque source en échec depuis un runner et cherche un flux de remplacement (autodécouverte sur le site, chemins courants, recherche de compte Bluesky). Le rapport est tenu à jour dans une issue `sources-indisponibles`, fermée quand tout remarche ; une tâche Claude planifiée s'en sert pour corriger `config/sources.json` par une PR. Lancé à la main avec le champ « probe », il teste seulement les URL ou `@handles` donnés : `PROBE="https://exemple.fr/feed @compte.bsky.social" node scripts/check-sources.mjs` fait la même chose en local.

### Ce qu'il faut savoir en développant

- **Garde-fou de collecte** : `npm run collect` sort en code 2 (et n'écrit rien) si plus de la moitié des sources échouent ou si moins de 30 éléments sont collectés (`settings.health` dans `config/sources.json`). Le workflow ne déploie alors pas : la version précédente reste en ligne.
- **Cache des résolutions** : IDs de chaînes YouTube, handles Bluesky et URLs de flux découvertes sont gardés dans `.cache/collect/resolutions.json` (restauré / sauvé par `actions/cache` dans le workflow, expiration 12 h à 14 jours, repli automatique sur la résolution normale).
- **Archive des éléments** : `.cache/collect/items.json`, même cache. Les articles restent dans le fil toute leur fenêtre même quand ils sortent du flux RSS (voir `scripts/lib/archive.mjs`).
- **Données compactes** : `public/data/{actus,tech,videos}.json` sont écrits par `public/pack.js` et relus par l'app (`unpackFeed`). `node scripts/measure-data.mjs` donne leur taille (brute et gzip).
- **Code partagé** navigateur / collecteur : `public/topics.js`, `public/bskypost.js`, `public/norm.js`, `public/url.js`, `public/pack.js`, `public/pool.js`. Pas d'API Node dedans (le test de parité et le test d'import le vérifient).
- **Service worker** : `VERSION` est un hash du contenu du shell, injecté au déploiement par `scripts/stamp-sw.mjs` (et à la volée par `npm run dev`). Tout fichier ajouté dans `public/` doit figurer dans `SHELL` de `public/sw.js` : un test échoue sinon.
- **Fils de discussion** : un tap sur un post Bluesky ouvre `public/app/thread.js` (réponses via `app.bsky.feed.getPostThread`, API publique) ; l'horodatage reste le lien vers l'original. L'historique est géré par une pile de « frames » (fil → fil, profil → fil…). Le retour de la visionneuse d'images passe par `viewerPop` (viewer.js), commun aux gestionnaires `popstate`.
- **Liens** : seuls les liens `http(s)` passent (`public/url.js`), côté collecteur comme côté client. La CSP est dans `public/index.html` ; le SRI de hls.js dans `public/app/hls.js` (à recalculer si la version change).
- Les images de `npm run sample` sont écrites dans `public/data/sample/` (ignoré par git).
