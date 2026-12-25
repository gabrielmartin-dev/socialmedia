# Spécification — Timeline perso

Application personnelle, mobile, qui agrège des actus et des vidéos dans une timeline façon X/Twitter, triée par un algorithme simple basé sur des sujets.

Projet perso : un seul utilisateur, aucun coût, tout est livré en une fois (pas de découpage en versions).

---

## 1. Principes

- **Usage** : uniquement sur téléphone, en lecture. Pas de publication, de like, de commentaire ni de compte utilisateur.
- **Coût** : 0 €. Pas de LLM, pas d'API payante, pas de serveur payant.
- **Pas de garde-fous agressifs** : aucun badge d'avertissement, aucun seuil d'engagement. Tout ce qui vient des sources militantes et des personnalités suivies est affiché et simplement classé par l'algorithme. Seules les sources généralistes sont filtrées, pour rester dans le périmètre politique de gauche, luttes sociales et tech (voir 4.5).
- **Configuration par fichier** : sources, mots-clés et poids sont modifiables dans `config/` (pas d'écran de réglages).

## 2. Interface

### 2.1 Format
- Web app installable (PWA) : ajout à l'écran d'accueil depuis Safari ou Chrome, icône, plein écran, fonctionne hors ligne avec le dernier contenu chargé.
- Thème sombre par défaut, typographie et cartes inspirées de X.

### 2.2 Navigation
Barre d'onglets en bas, deux onglets :

| Onglet | Contenu |
|---|---|
| 📰 **Actus** | Articles des médias (RSS) + posts Bluesky des personnalités |
| 💻 **Tech** | Actus tech, dev et IA (Anthropic, Claude, OpenAI, labs, presse tech reconnue) |
| 🎥 **Vidéos** | Vidéos d'internautes (recherche Bluesky par hashtags) + chaînes YouTube + vidéos postées par les comptes suivis + Zawa Prod et ses membres |

### 2.3 Feed Actus
- Défilement infini, tirer vers le bas pour rafraîchir.
- **Carte article** : avatar et nom du média, temps relatif (« il y a 12 min »), titre, 1 à 2 lignes de chapô, image si disponible. Un tap ouvre l'article sur le site d'origine.
- **Carte post Bluesky** : avatar, nom, @handle, temps relatif, texte, images, lien vers le post. Un tap ouvre le post sur bsky.app.
- **Carte groupée (doublons)** : « 📰 N médias en parlent ». Titre principal + logos des médias. Un tap déplie la liste des articles.
- **Post ouvrable ou article web :** un post Bluesky se termine par « 💬 N réponses · Voir le fil » (en bleu), qui ouvre le fil de réponses dans l'app ; un article se termine par « ↗ Lire sur site.fr », qui ouvre le site d'origine.
- **Vidéo dans un post (Actus, Tech, fil) :** lecture automatique muette quand elle est visible, avec le temps restant dans un coin (« 0:38 ») et le bouton 🔇. Un tap (sans ouvrir le fil) active le son et affiche les commandes du lecteur du téléphone : durée, barre pour avancer ou reculer, pause, plein écran. Le plein écran ne coupe pas la vidéo. Toucher le post déjà ouvert dans le fil ne le rouvre pas.
- **Articles payants :** à côté de « Lire sur … », un badge 🔒 « Payant » (source marquée `paywall: true`, ou article que le flux signale payant) ou « Parfois payant » en pointillés (source marquée `paywall: "partial"`, sans indice sur cet article). Le badge apparaît aussi sur la carte de lien d'un post Bluesky qui pointe vers un site majoritairement payant, et sur chaque article d'une carte groupée.
- **Masquer les articles payants :** dans le menu ⋯ d'une carte payante d'Actus ou Tech. Les articles « Payant » disparaissent aussitôt (avec « Annuler »), les « Parfois payant » restent. Le réglage est mémorisé sur le téléphone ; en bas du fil, « N articles payants masqués · Les afficher » le défait.
- **Étiquettes sous la carte :** le ou les sujets détectés (Politique, Social, IA, Dev, d'après les libellés de `topics.json`), « EN » pour une source marquée `lang: "en"`, « Short » pour un Short YouTube, et pour un article l'auteur (« Par … ») et jusqu'à 2 catégories du flux.
- **Filtres par sujet :** puces en haut d'Actus (Tout / Politique / Social) et de Tech (Tout / IA / Dev). Le filtre s'applique au fil et aux posts qui arrivent ensuite ; il n'est pas mémorisé après un rechargement.
- **Heure exacte :** le temps relatif reste affiché, la date et l'heure exactes (« mercredi 11 novembre 2026 à 14:32 ») sont dans le menu ⋯ et au survol de l'heure.
- **Carte groupée :** le bouton passe de « Voir les N articles » à « Masquer » une fois dépliée ; les noms des médias sont visibles sans déplier (« Mediapart · Politis · Blast +2 »).
- **Menu ⋯ de chaque carte :** « Ajouter aux signets », « Plus de ça », « Masquer ce post », « Moins de [source] », « Moins de [sujet] » (avec les mots-clés concernés), « Masquer les articles payants » (cartes payantes seulement), « Suivre / Ne plus suivre », « Ouvrir l'original », et la date et l'heure exactes de publication. Voir §4.4.
- **Annuler :** chacune de ces actions affiche un toast avec « Annuler » (pendant 6 s), « Ne plus suivre » compris.

### 2.4 Feed Vidéos
- Plein écran, défilement vertical une vidéo à la fois (façon Reels/TikTok).
- Lecture automatique, muette par défaut, tap pour activer le son.
- Superposition : avatar, nom du compte, icône 🎥 de la plateforme d'origine, texte du post ou titre, temps relatif.
- Vidéos Bluesky : lues directement (flux HLS). Vidéos YouTube : lecteur YouTube intégré (embed).
- **Contrôles des vidéos HLS :** un tap met en pause ou relance avec une icône brève (❚❚ / ▶) ; un double-tap sur la moitié gauche ou droite recule ou avance de 10 s ; une fine barre de progression en bas ; flèches ← → au clavier. YouTube et TikTok gardent leur lecteur intégré tel quel.
- **Barre de progression :** on peut la faire glisser pour se déplacer dans la vidéo, le temps (« 0:42 / 1:30 ») s'affiche pendant le geste.
- **Plein écran :** bouton pour les vidéos Bluesky en paysage ; le téléphone passe en paysage quand il le permet (Android), le lecteur du système prend le relais sur iPhone.
- **Préchargement et data :** la vidéo suivante commence à charger (quelques secondes, en muet) pendant qu'on regarde la courante ; la qualité ne dépasse jamais la taille de l'écran.
- **Son sur YouTube :** le bouton son marche aussi sur les vidéos YouTube, qui suivent le réglage choisi ; elles se mettent en pause quand l'app passe en arrière-plan.
- **Reprise :** une vidéo Bluesky ou YouTube reprend là où on l'avait laissée (après un swipe, un profil ou un fil ouvert, un autre onglet, ou au lancement suivant), sauf si elle venait de commencer ou était presque finie. Positions gardées sur le téléphone (100 au plus).
- **Arrière-plan :** une vidéo mise en pause à la main reste en pause au retour dans l'app.
- **Chargement et erreurs :** un spinner pendant le chargement ; un flux qui casse est retenté 2 fois, puis « Vidéo indisponible » propose « Réessayer » et « Ouvrir l'original ». L'icône du son suit l'état réel (repli en muet si le navigateur refuse le son).
- Menu ⋯ également disponible (mêmes actions que sur une carte).

### 2.5 Suivre et découvrir
- **Menu ⋯ d'un post :** « Suivre » ou « Ne plus suivre » le compte. Les cartes de ce compte disparaissent aussitôt du feed.
- **Onglet 🔍 Découvrir :**
  - recherche de comptes, dans les sources et dans tout Bluesky via l'API publique ;
  - recherche de contenus : titres, textes, auteurs et catégories des posts et articles déjà chargés (fils, comptes suivis depuis l'app, signets), côté client, insensible à la casse et aux accents, tous les mots devant correspondre (30 résultats au plus) ;
  - suggestions par catégorie, venant des sources `suggested` de la config, que la collecte récupère sans les afficher tant qu'elles ne sont pas suivies. Dans chaque catégorie, les comptes actifs et pertinents passent d'abord (tri par affinité avec tes sujets × log2(1 + nombre de posts), « Moins de [sujet] » compris), les comptes sans post récent à la fin. Sous le nom : « 12 posts récents · surtout Social » ou « Aucun post récent » ;
  - **Repostés par tes abonnements** : en tête des suggestions, les comptes Bluesky que au moins 2 des comptes suivis par défaut ont reposté ou cité (12 au plus, hors comptes déjà dans la config) : « Reposté par Mathilde Panot, Manuel Bompard +2 ». La collecte les écrit à part dans `accounts.json` (`discovered`) ; « Suivre » passe par le même chemin que les comptes trouvés par la recherche ;
  - deux sections : **Abonnements** (par défaut, avec un bouton pour ne plus suivre) et **Suggestions** ;
- **Signets** (comme sur X) : bouton signet à droite de 👍 / 👎 sur chaque post, article, carte groupée (son article principal) et vidéo (colonne de droite de Vidéos). Page « Signets » ouverte par l'icône signet de la barre du haut (menu de gauche sur ordinateur), avec retour, et Paramètres → « Mes signets ». Marque-pages locaux (≠ un like : rien n'est envoyé nulle part, le classement ne change pas). L'item complet est conservé, donc lisible même après sa sortie de la fenêtre de 72 h. 300 au plus, les plus récents d'abord. Retirer un signet sur la page enlève la carte, « Annuler » la remet.
- **Poids local :** un abonnement dont le poids a été modifié par « Moins de ça » (ou « Plus de ça ») l'indique (« Réduit par « Moins de ça » »), avec un bouton **Rétablir** (annulable).
- **Stockage :** les abonnements sont enregistrés sur le téléphone. Un compte Bluesky trouvé par la recherche est récupéré directement par l'app, sans passer par GitHub. Un choix « Suivre » ou « Ne plus suivre » fait dans l'app prime sur la config, même si un compte passe ensuite de suggestion à suivi par défaut (ou l'inverse).
- **Cohérence :** le menu ⋯ d'un post, la page de profil et Découvrir donnent toujours le même état (« Suivre » / « Abonné ») ; un compte jamais suivi (réponse dans un fil, vidéo trouvée par hashtag) n'affiche jamais « Ne plus suivre ». « Ne plus suivre » retire aussi ses articles des cartes groupées, qui gardent ceux des autres médias. La pastille « Nouveaux posts ↑ » ne compte que ce que le fil affichera (comptes suivis, posts non masqués, payants exclus s'ils sont masqués).
- **Exception :** les vidéos d'internautes trouvées par hashtag restent toujours visibles.

### 2.6 Pages de profil
- **Ouverture :** on touche l'avatar ou le nom d'un post, l'auteur d'une vidéo, ou un compte dans Découvrir.
- **Contenu :**
  - bannière (Bluesky), avatar, nom, handle, bio et lien du site ;
  - bouton visible **Ouvrir le site** / **Ouvrir sur Bluesky** (YouTube, TikTok) ;
  - bouton **Suivre / Abonné** ;
  - posts dans l'ordre **chronologique**, sans compteurs ni éléments sociaux.
- **Source des posts :** les données collectées, et pour Bluesky la timeline complète récupérée en direct par l'API publique, **paginée avec le `cursor`** de l'API (30 posts par page, chargés au défilement, 300 au plus, « Fin des posts » à la fin).
- Le menu ⋯ des posts d'un profil agit sur la page (« Masquer ce post » retire la carte, avec « Annuler »).
- **Retour :** bouton ← ou geste retour du téléphone, qui ramène au feed à la même position.

### 2.7 Fraîcheur et repères
- **Sous-titre de la barre du haut :** « à jour il y a 12 min » (en orange au-delà de 2 h), « hors ligne » le cas échéant, et « N sources indisponibles » : un tap liste les sources en panne (nom, type, erreur) d'après `status.json`.
- **Retour au premier plan :** après plus de 10 min d'absence, l'app revérifie les données en arrière-plan. S'il y a du nouveau, une pastille « Nouveaux posts ↑ » apparaît en haut du fil ; au tap, le fil est rechargé et remonte. Le fil affiché n'est jamais remplacé sans ce geste.
- **Fin de liste :** « Tu es à jour » en bas d'Actus et de Tech ; « Tu as tout vu » (avec « Rafraîchir ») après la dernière vidéo.
- **Articles ouverts :** le titre d'un article déjà ouvert est atténué (mémorisé sur le téléphone 30 jours, 500 articles au plus).
- **États vides :** chacun propose une action : « Rafraîchir », ou « Découvrir des comptes » quand plus aucun compte n'est suivi.
- **Rafraîchir Vidéos :** retoucher l'onglet actif quand on est déjà en haut rafraîchit (comme le tirer-pour-rafraîchir d'Actus et Tech, qui ne s'applique pas au défilement plein écran).

### 2.8 Invitation à installer
Bannière discrète « Ajouter à l'écran d'accueil », affichée **une seule fois** (4 s après l'ouverture, jamais si l'app est déjà installée) et refermable. Sur Android / Chrome (`beforeinstallprompt`), « Installer » lance l'installation ; sur iOS Safari, qui n'offre aucune API, « Comment ? » explique les trois gestes (Partager → Sur l'écran d'accueil → Ajouter). Ailleurs, rien n'est affiché.

## 3. Sources

Toutes les sources sont déclarées dans `config/sources.json`. Les identifiants exacts (URL de flux RSS, handles Bluesky, ID de chaînes YouTube) sont vérifiés au moment du développement. Une source introuvable est retirée et signalée.

### 3.1 Médias (RSS) → Actus
Mediapart, La France insoumise (site officiel), Le Média, Blast, Politis, Regards, Reporterre, Basta!, StreetPress, Le Monde diplomatique, Frustration Magazine, Arrêt sur images.

Mediapart est payant : le flux ne fournit que le titre et le chapô. Le clic ouvre le site, où l'abonnement éventuel s'applique.

Champs facultatifs d'une source dans `config/sources.json` : `paywall` et `lang` (« EN » sur ses cartes quand ce n'est pas `fr` ; posé sur les sources anglophones de Tech).

**`paywall`** : `true` quand la plupart des articles sont réservés aux abonnés (Mediapart, Arrêt sur images, Mediacités, Courrier international, Alternatives Économiques) ; `"partial"` quand une partie seulement l'est (Le Monde et ses rubriques, Libération, L'Humanité, Le Monde diplomatique, Politis, La Déferlante, Socialter, Off Investigation, Next, The Verge, Wired, MIT Technology Review, 404 Media, LWN, The Pragmatic Engineer, Interconnects, The Decoder). En plus, la collecte marque un article payant quand son flux le dit, quelle que soit la source : titre préfixé « [$] » (LWN, retiré du titre affiché), mention « réservé aux abonnés », « abonnés uniquement », « subscribers only », « [Abonnés] », ou catégorie « Abonnés » / « Premium » / « Payant ». Une simple mention du mot « abonnés » ne suffit pas. Le code est partagé entre collecte et app (`public/paywall.js`).

Pour chaque article, la collecte conserve l'auteur (`<dc:creator>`, `<author>`, nettoyé : un simple e-mail est écarté) et les catégories du flux (`<category>`, 4 au plus) lorsqu'ils existent.

**Image et résumé.** L'image vient du flux (la plus large des `media:content`, sinon `enclosure`, sinon la première vraie image du HTML : pixels de suivi, gravatars, emojis et images de moins de 80 px écartés, `data-src` / `srcset` lus). Sans image dans le flux, la collecte lit le début de la page de l'article (`og:image` / `twitter:image`, et `og:description` si le flux n'a pas de résumé) : 40 pages au plus par run (`settings.ogImageFetchesPerRun`), réponse gardée 8 jours par URL (1 jour si rien n'est trouvé). Une image portée par 3 articles ou plus d'une même source (le logo que beaucoup de sites servent faute d'illustration) est retirée de ces articles. Une vignette de flux de moins de 300 px de large est traitée comme une absence d'image : `og:image` est tenté (dans le budget) et la remplace si elle existe. Le résumé est nettoyé des formules de fin (« The post … appeared first on … », « L'article … est apparu en premier sur … », « Lire la suite », « Continue reading », « […] »), du titre répété en tête, et vidé pour Hacker News (« Article URL: … Points: … »).

**Qualité par source.** `status.json` donne pour chaque flux RSS la part d'articles illustrés par le flux lui-même, la longueur moyenne du résumé et le nombre d'entrées sans date (`quality`) ; le journal de collecte aussi.

### 3.2 Bluesky — personnalités → Actus
- **LFI** : Jean-Luc Mélenchon, Mathilde Panot, Manuel Bompard, Clémence Guetté, Éric Coquerel, Manon Aubry, Louis Boyard, Rima Hassan, Antoine Léaument, Thomas Portes.
- **Journalistes** : David Dufresne, Rémy Buisine, Clément Lanot.
- Les posts de ces comptes qui contiennent une vidéo vont **aussi** dans le feed Vidéos.
- Les reposts sont écartés ; pour garder assez de posts originaux d'un compte qui reposte beaucoup, la collecte lit jusqu'à 3 pages de son fil (sans remonter avant la fenêtre).

### 3.3 Vidéos d'internautes (recherche Bluesky) → Vidéos
Recherche des posts contenant une vidéo pour les hashtags : `#manif` `#manifestation` `#greve` `#grève` `#violencespolicieres` `#blocage` `#retraites` `#mobilisation`. La liste est extensible dans la config. Seuls les posts en français (ou sans langue déclarée) sont gardés.

### 3.4 YouTube (RSS des chaînes) → Vidéos
La description de chaque vidéo (`media:group`, 500 caractères) est récupérée : elle s'affiche sous le titre quand on touche le texte du reel. Les Shorts (format vertical) sont distingués des vidéos longues par une étiquette (« Short » / « Vidéo longue »). Le nombre de vues n'est ni récupéré ni affiché.

- **Terrain et médias** : Taranis News, Line Press, Le Média, Blast, Mediapart.
- **Zawa Prod et ses membres** : Zawa Prod, Zawa Prod - Replay & Live, DANYetRAZ, Wissam Xelka, Ilies (iliesomg), Mouffette (MouffetteVOD).

### 3.5 TikTok (secours) → Vidéos
Comptes TikTok @zawaprod et @valadista via un flux RSSHub. Ce flux est fragile : en cas d'échec, il est ignoré sans bloquer le reste.

### 3.6 Tech (RSS) → onglet Tech
- **Anthropic et Claude** : news, Claude blog, Research, Engineering. Anthropic ne publie pas de RSS officiel, on passe par les flux générés par le projet open source Olshansk/rss-feeds.
- **Labs IA** : OpenAI, Google DeepMind, Hugging Face.
- **Dev** : GitHub Blog, Simon Willison.
- **Presse tech reconnue** : The Verge (IA), Ars Technica, MIT Technology Review (IA), Next (FR).
- **Hacker News** : seulement le flux « best ».

Sujets propres à l'onglet Tech : **IA** et **Dev**.

### 3.7 Exclus
- X et Instagram : pas d'accès gratuit, ignorés.
- Syndicats et associations : retirés à la demande.
- Twitch : pas d'intégration (pas de bandeau « en live »).

## 4. Algorithme

Il n'utilise aucun LLM. Le calcul est déterministe, et une partie est faite côté client pour appliquer les préférences locales.

### 4.1 Sujets
Deux sujets, chacun défini par un dictionnaire de mots-clés pondérés dans `config/topics.json` :
- **Politique** : Assemblée, gouvernement, ministre, 49.3, loi, élection, Macron, Sénat, député, motion de censure, budget, etc.
- **Social** : grève, manif, syndicat, retraites, salaire, licenciement, logement, hôpital, services publics, chômage, précarité, etc.

La correspondance est insensible à la casse et aux accents, sur le titre, le chapô et le texte du post, mais aussi sur la carte de lien, le post cité et les catégories du flux. Règles :
- Un mot compris dans un mot-clé plus long n'est pas compté deux fois : dans « Assemblée nationale », seul `assemblee nationale` compte, pas `assemblee`.
- Un mot-clé préfixé par `=` est sensible à la casse (`=AI` ne se déclenche pas sur « j'ai », `=SUD` pas sur « Corée du Sud »).
- L'étiquette et la puce d'un sujet demandent que les mots-clés de ce sujet pèsent ensemble au moins `topicMinScore` (1) : un seul mot faible comme « politique » (0,5) ne suffit pas. Le score de classement, lui, compte tous les mots.

Deux sujets de plus, **Écologie** (Actus : climat, pesticides, nucléaire, A69…) et **Libertés** (Tech : vie privée, surveillance, RGPD, failles…), comptent dans le score et donnent leur étiquette aux cartes, mais **n'ajoutent pas de puce** en haut du fil (`"chip": false` dans `config/topics.json`) : les articles de Reporterre, Vert, La Quadrature du Net ou EFF ne restent plus au plancher. Les puces restent Politique / Social et IA / Dev. Ils ne comptent pas dans le filtre hors sujet.

Les dictionnaires couvrent aussi (liste dans `config/topics.json`) : partis et courants (PS, PCF, RN, LFI…), argent et pouvoir (austérité, ultra-riches, lobbies, concentration des médias, corruption), colonialisme et Proche-Orient, libertés publiques ; côté Social, migrations et droit d'asile, droit et conditions de travail, logement et santé publique, éducation, discriminations, féminisme ; côté Tech, matériel et modèles d'IA (Nvidia, DeepSeek, RAG, AI Act…) et outils de développement (Docker, Postgres, Wasm…).

### 4.2 Score et ordre « pour toi »
```
score = √(1 + score_sujet) × poids_source × fraîcheur × engagement × déjà_vu × nouveau
fraîcheur  = 0.5 ^ (âge_en_heures / demi_vie)
engagement = 1 + 0.25 × log10(1 + likes + 2 × reposts)   (posts Bluesky)
déjà_vu    = 0.2 ^ (nombre de sessions où le post a été affiché, max 3)
nouveau    = 1.5 si publié depuis la dernière visite, sinon 1
```
- `score_sujet` est la somme des poids des mots-clés trouvés, plafonnée.
- **Tirage** : chaque carte est tirée avec la clé `log(U) / score^sharpness` (`sharpness` = 2 dans `config/topics.json`, bloc `ranking`). Plus la valeur est haute, plus le haut du fil suit sujets et fraîcheur ; à 1 le tirage est proportionnel au score.
- **Carte groupée** : son score est celui de son meilleur article × (1 + `groupBoost` × log2 N), avec `groupBoost` = 0,2 (× 1,2 pour 2 médias, × 1,46 pour 5).
- **Engagement relatif** (`relativeEngagement`) : pour un post dont l'auteur a une base connue (`stats.base`, médiane de likes + 2 × reposts de ses posts récents, calculée à la collecte), le facteur vaut 1 + min(1, 0,5 × log2((e + 10) / (base + 10))) : ×1 au niveau habituel du compte, ×1,5 pour le double, ×2 à quatre fois. Jamais de malus. Sans base (vidéos par hashtag, comptes suivis depuis l'app), la formule ci-dessus s'applique.
- **Volume par source** (`volumeDamping` = 0,5) : le score d'un élément est multiplié par clamp((médiane / n_source)^0,5 ; 0,4 ; 1), où n_source est le nombre d'éléments de sa source dans le fil : une source qui publie beaucoup n'occupe pas tout le fil.
- **Nouveau** : « depuis la dernière visite » se compte depuis la dernière génération des données que le téléphone avait affichées, pas depuis l'heure de la visite (la collecte tourne toutes les 4 à 7 h).
- **Vidéos tech** : les vidéos d'une chaîne YouTube de catégorie Tech ou d'un compte Bluesky Tech sont classées avec les mots-clés Tech.
- La demi-vie est configurable : par défaut 10 h pour Actus et 24 h pour Vidéos.
- `poids_source` vaut 1 par défaut et se règle dans la config.
- **L'ordre n'est pas chronologique.** Comme sur X, la timeline est tirée au sort en fonction du score à chaque ouverture et à chaque refresh : un post bien noté sort souvent en haut, mais l'ordre change à chaque fois. Les posts déjà vus redescendent (la mémoire des « déjà vus » dure 8 jours, plus que la fenêtre de 7 jours de Tech et Vidéos), et le même compte n'apparaît pas deux fois de suite si on peut l'éviter.

**Même page vue par deux sources.** La collecte ne garde qu'un élément par URL. Si l'éditeur lui-même (Cloudflare, LWN…) et un agrégateur (Hacker News, Lobsters) la publient, c'est l'élément de l'éditeur qui reste ; entre deux agrégateurs, le premier de la config.

**Mesure.** Chaque collecte imprime dans son journal `scripts/algo-report.mjs` (étape « Diagnostic des algorithmes » du workflow, `npm run report` en local) : répartition par source, âge et sujet, simulation du classement, regroupements et doublons manqués, liens partagés, engagement, images répétées. C'est la base pour régler les seuils.

### 4.3 Regroupement des doublons (Actus)
Deux articles de médias différents sont regroupés quand :
- leurs titres sont suffisamment similaires (similarité de Jaccard sur les mots significatifs, au-dessus d'un seuil configurable),
- et ils ont été publiés à moins de 24 h d'écart (`dedup.windowHours`).

Les titres sont comparés avec les pluriels et familles de mots rapprochés (« grève » = « grèves », « manifestants » = « manifestation »), en gardant les nombres de deux chiffres et plus (« 49 », « 20 ans »). Quand un groupe de 3 articles ou plus s'est formé de proche en proche (A proche de B, B proche de C), l'article le plus proche de tous les autres sert de tête et ceux dont la similarité avec lui est sous `dedup.minLeadSimilarity` (0,2) sortent du groupe.

La carte groupée met en tête un article gratuit avant un « parfois payant » avant un payant ; à égalité, celui qui a une image, puis le résumé le plus long. C'est aussi l'article mis en signet.

Le groupe prend le meilleur score de ses membres.

Deux éléments qui pointent vers la même page (à `utm_*`, `www.`, `#…` et `/` final près) n'en font qu'un.

**Relais Bluesky d'un média.** Quand un média est suivi à la fois en RSS et sur Bluesky, son post Bluesky qui ne fait que renvoyer vers un de ses articles (carte de lien vers la même page) est marqué `relayOf` : l'app le masque dès que l'article est affiché, et le garde si seul le compte Bluesky est suivi. « Même média » : le handle Bluesky est le domaine du site (mediapart.fr, afp.com ↔ factuel.afp.com), ou le compte porte `sameAs` (id de la source RSS) dans `config/sources.json`. Un autre compte qui partage l'article reste affiché. L'article reprend l'image et la description de la carte quand son flux n'en a pas.

### 4.4 « Moins de ça » et « Plus de ça »
Ce sont des réglages locaux, enregistrés dans le stockage du téléphone. Chacun est annulable depuis le toast qui suit.
- **Masquer ce post** : ne retire que ce post. Pour une carte groupée, tous ses articles sont masqués : la carte ne revient pas quand un média s'y ajoute.
- **Moins de [source]** : divise le poids local de la source (× 0,5, plancher 0,1).
- **Moins de [sujet]** : divise le poids local des mots-clés du post (× 0,7, plancher 0,2). Le menu nomme les sujets (Politique, Social…) et les mots-clés concernés.
- **Plus de ça** : le signal inverse, sur la source et sur les mots-clés. C'est le miroir exact des précédents : facteurs inversés (× 2 et × 1/0,7), plafonds à 1 / plancher (10 pour une source, 5 pour un mot-clé). Un « plus » suivi d'un « moins » s'annule, et le poids revient à sa valeur par défaut.
- Un groupe n'a pas de source unique : seuls les mots-clés comptent pour lui.
- Les réglages s'appliquent au prochain rafraîchissement : le fil affiché n'est pas réordonné sous le doigt.
- Un lien en bas du feed permet de tout réinitialiser.

### 4.5 Filtre hors sujet (sources généralistes)
Les sources marquées `"generalist": true` dans `config/sources.json` (franceinfo, Le Monde, Les Décodeurs, Libération, Courrier international, AFP Factuel, et sur Bluesky l'AFP et Brèves de presse) publient aussi du sport, de la santé, des conseils conso, des faits divers, de la culture… La collecte n'en garde que ce qui relève du périmètre, d'après le bloc `scope` de `config/topics.json` :
- **gardé** si le score Politique + Social (somme des poids des mots-clés trouvés, non plafonnée) atteint `keepScore` (4), ou si l'URL est rangée dans une rubrique politique du site (`onTopic` : `/politique/`, `/elections/`, `/social/`…) ;
- **écarté** sinon, s'il a un signal hors sujet : rubrique de l'URL (`/sante/`, `/sports/`, `/faits-divers/`, `/culture/`…), catégorie du flux, ou mot-clé (beauté, football, météo…) ;
- **écarté** aussi si son score est sous `minScore` (1,5) : rien ne dit qu'il est politique ou social.
- **écarté** si l'article est dans une rubrique internationale du site (`international`, `monde`, `europe`, `afrique`, `proche-orient`…) ou vient d'une source marquée `scopeMinScore` (Courrier international) et que son score est sous 3 (`scope.international.minScore`). « Grève générale en Argentine contre l'austérité » reste ; « Élections au Chili : la droite en tête » est écarté. Gaza et la Palestine passent (« gaza » + « génocide » = 3).
- Seuls les sujets listés dans `scope.topics` (Politique, Social) comptent dans ce score : un nouveau sujet d'affichage n'élargit pas ce que les sources généralistes laissent passer.

Pour un post Bluesky, le texte et la carte de lien (titre, description, URL) sont examinés. Le journal de collecte donne le nombre d'éléments écartés et des exemples avec la raison ; `node scripts/scope-report.mjs --all` liste ce que le filtre garde et écarte sur les flux du moment, pour régler les listes sans jeter de vraies actus. L'actualité internationale sans mot-clé du périmètre (guerre en Ukraine, diplomatie) est écartée de ces sources.

## 5. Architecture technique

```
GitHub Actions (cron, et « Relance régulière »)
  └─ script de collecte (Node.js)
       ├─ RSS médias + YouTube + RSSHub
       ├─ API publique Bluesky (posts des comptes + recherche hashtags)
       ├─ normalisation, score de base, regroupement
       └─ écrit public/data/actus.json et public/data/videos.json
GitHub Pages
  └─ PWA statique (HTML/CSS/JS) qui lit les JSON
       └─ applique les ajustements locaux, trie et affiche
```

- **Collecte** : Node.js. Les éléments publiés sont gardés d'un run à l'autre (`.cache/collect/items.json`, via `actions/cache`) : un article sorti de son flux RSS, ou dont la source échoue le temps d'un run, reste affiché jusqu'à la fin de sa fenêtre (72 h Actus, 168 h Tech et Vidéos). Une source retirée de la config disparaît aussitôt. Un élément sans date prend l'heure où la collecte l'a vu pour la première fois (sauf ceux déjà présents avant la première archive, ignorés). Après une recherche de flux infructueuse, le site n'est pas réinterrogé avant 24 h (sauf si le run entier est rejeté).
- **Sources en panne** : un workflow quotidien (`check-sources.yml`, sans LLM ni dépendance en plus) revérifie les sources en échec du `status.json` déployé, cherche un flux de remplacement et tient à jour une issue `sources-indisponibles` (date de première panne gardée d'un jour à l'autre). Une tâche Claude planifiée, hors de l'app, lit l'issue et corrige ou retire la source par une PR.
- **Front** : PWA statique, avec un service worker pour le hors ligne et un manifeste pour l'installation.
- **Hébergement** : GitHub Pages, et collecte par GitHub Actions. Les deux sont gratuits.
- **Aucune clé d'API payante.** Seule option : un compte Bluesky gratuit avec un mot de passe d'application, si la recherche par hashtags est refusée sans connexion.

## 6. Hors scope

Likes, commentaires, compteurs d'engagement, bouton de partage, badge vérifié, publication, multi-utilisateur, notifications, écran de réglages, LLM, garde-fous de contenu, X, Instagram, Twitch, syndicats et associations.

## 7. Critères d'acceptation

1. L'app s'installe sur l'écran d'accueil d'un téléphone et s'ouvre en plein écran.
2. L'onglet Actus affiche des articles et des posts Bluesky récents, triés par score, avec les doublons regroupés.
3. L'onglet Vidéos affiche des vidéos lisibles en plein écran, en défilement vertical.
4. « Moins de ça » modifie visiblement l'ordre du feed, et ce réglage persiste après un rechargement.
5. Les données se mettent à jour automatiquement sans intervention.
6. La panne d'une source n'empêche pas les autres d'être affichées.
7. Coût total : 0 €.
