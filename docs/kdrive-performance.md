# Leviers de performance — Liko / kDrive

Inventaire des points d'accélération, classés par axe, avec le code concerné. Les valeurs
« gain » sont des ordres de grandeur à confirmer par mesure ; aucune n'est garantie sans
instrumentation sur appareil.

## 0. Implémenté

| Levier | Où |
|---|---|
| Sweep de dossier seulement sur cache froid (`view index` absent) | `commands::list_folder` |
| État de pagination (`cursor`, `has_more`) persisté en redb | `cache::db::save_directory_page` |
| `limit=1000` non dégradé définitivement après une erreur | `api::client` (`PAGE_LIMIT`) |
| `depth=child` explicite | `list_directory` |
| TTL des vues mémoire 45 s → 180 s | `driveCache.ts` |
| Prefetch d'un seul sous-dossier + prefetch à l'intention (`pointerdown`) | `driveStore.ts`, `FileCard`, `FileGrid`, `FileList` |
| Virtualisation grille + liste (fallback non virtualisé si pas de hauteur) | `FileGrid.tsx`, `FileList.tsx` (`@tanstack/react-virtual`) |
| Identité des tableaux préservée (`sameFileList`), tri mémoïsé | `driveCache.ts`, `driveStore.ts` |
| Progression des transferts agrégée à 10 Hz | `lib/transferAggregator.ts` |
| Téléchargement : sonde de taille, reprise `Range`, `BufWriter` 1 Mio, 4 plages parallèles > 32 Mio | `transfers::download_*` |
| Upload : chunks 1–50 Mio (cible ~200), concurrence adaptative 4→8, reprise de l'envoi direct, sessions pré-ouvertes en lot | `transfers`, `api::client` |
| URL signée mise en cache 10 min (invalidée au changement de token) | `proxy::MediaProxy` |
| Miniatures : TTL négatif 600 s, ETag/304, L1 128 Mio, deux tailles (400 grille / 200 liste), priorité au-dessus de la ligne de flottaison | `thumbs`, `lib.rs`, `FileCard` |
| Aperçu image plein écran via `preview` (1200 px max) au lieu du téléchargement de l'original | `QuickLookModal`, `proxy` |
| Poster vidéo = miniature 400 px | `VideoPlayer` |
| Pool HTTP 24 connexions inactives, log de requête en debug | `api::client` |

`content-visibility: auto` (levier 12) était déjà en place dans `styles/app.css`.

## 0bis. Déjà corrigé (conformité API qui impacte directement les perfs)

| Correction | Effet |
|---|---|
| `order_by[]` → `order_by` (`api/client/mod.rs`) | le tri demandé était ignoré ou rejeté → tri serveur réellement appliqué, plus de fallback `limit` 200 |
| Endpoints média v3 → v2 dans `kdrive-media://` (`lib.rs`) | la lecture média de secours sur iOS aboutissait à un 404 (donc téléchargement complet en échec/relance) |
| Taille de chunk d'upload dynamique 1–50 Mio, cible ~200 chunks (`transfers/mod.rs`) | les gros fichiers ne dépassent plus `total_chunks`/`chunk_number` (max 10 000) et utilisent des chunks plus larges (moins de requêtes, moins d'overhead TLS/TTFB) |
| `order_by=size` retiré de `/files/search` (enum non autorisé) + tri local | plus de 400 inutile sur les 5 appels de la vue Stockage |
| Parsing `statistics/sizes` aligné sur le schéma `Chart` | l'historique de stockage s'affiche au lieu de rester vide (les 8 requêtes de la vue n'étaient pas perdues mais le graphe l'était) |
| Retry transitoire (429/502/503/504) étendu aux listages/recherches | un 503 ponctuel ne fait plus échouer l'ouverture d'un dossier |

## 1. Ouverture d'un dossier (latence perçue)

Chemin actuel : `openFolder` (`stores/driveStore.ts`) → cache mémoire 45 s → `list_folder`
(`commands/mod.rs`) → cache redb avec revalidation en tâche de fond → `list_directory`
(`limit=1000`, max 1000 par l'API).

1. **Ne pas relancer le sweep complet sur cache chaud.** Sur un hit redb, `list_folder`
   lance systématiquement `fetch_all_directory_pages` (jusqu'à `MAX_DIRECTORY_PAGES = 10`
   requêtes séquentielles) puis émet `folder-updated`, ce qui provoque un re-rendu complet.
   Conditionner le sweep à l'âge de la donnée (ex. > 2 min) et/ou à un `force_refresh`.
   *Gain : jusqu'à 10 requêtes et 1 re-rendu évités par ouverture répétée.*
2. **Éviter le prefetch en cascade.** `openFolder` précharge les 2 premiers sous-dossiers,
   et chaque préchargement déclenche lui-même `list_folder` (donc son sweep). Ouvrir un
   dossier peut ainsi lancer 3 chargements de dossier + un sweep chacun.
   *Gain : division du trafic de fond par ~3.*
3. **Augmenter `VIEW_CACHE_TTL_MS`** (45 s → 3–5 min) et s'appuyer sur `folder-updated`
   pour l'invalidation : les allers-retours dans l'arborescence deviennent instantanés.
4. **Stocker `cursor`/`has_more` dans le cache redb** : `get_cached_folder` renvoie
   aujourd'hui `has_more = false`, donc l'UI croit la liste complète avant la revalidation.
5. **Prefetch à l'intention** (`pointerdown`/survol d'une carte dossier) plutôt qu'après
   rendu, avec annulation si l'utilisateur change d'écran.
6. **Rafraîchir la première page avant le reste** : afficher dès la page 1, puis compléter.
   (Déjà partiellement le cas, mais `folder-updated` arrive après le sweep entier.)
7. **Expliciter `depth=child`** sur le listage : évite toute ambiguïté serveur si le défaut
   change, et documente l'intention.
8. **`limit`** : garder 1000 (maximum documenté) et ne jamais redescendre à 200 de façon
   permanente après une erreur ponctuelle (le `preferred_page_limit` est aujourd'hui sticky).

## 2. Fluidité de l'UI

9. **Virtualiser la grille et la liste.** `@tanstack/react-virtual` est déjà dans les
   dépendances mais inutilisé : `FileGrid`/`FileList` rendent tous les éléments.
   Avec 1000–10 000 entrées par dossier, c'est le levier n°1 côté rendu.
   *Gain : DOM constant (~30 nœuds), scroll stable, mémoire JS divisée.*
10. **Stabiliser les identités.** Conserver la même référence de tableau `items` quand le
    contenu est identique (le re-rendu `folder-updated` remplace le tableau et invalide
    les `memo` des cartes).
11. **Regrouper les événements de progression.** `PROGRESS_EMIT_INTERVAL_MS = 60` par
    fichier, avec 3 fichiers + 4 chunks : jusqu'à ~50 événements/s qui traversent l'IPC
    Tauri. Agréger à ~10 Hz dans le store et mettre à jour la pastille en une écriture.
12. **Décaler le tri côté client** : `sortItems` recrée un tableau trié à chaque action
    (`driveStore`) ; mémoïser le résultat par `(fichiers, sortBy, sortDir)`.
13. **`content-visibility: auto` + placeholders d'aspect ratio** sur les cartes si la
    virtualisation n'est pas retenue (les skeletons existent déjà).
14. Les animations d'entrée n'utilisent pas de stagger indexé et les cartes n'animent que
    `transform` (CSS) : rien à plafonner ici.

## 3. Upload

15. **Parallélisme adaptatif.** `MAX_CONCURRENT_CHUNKS = 4` et `MAX_CONCURRENT_FILES = 3`
    sont fixes. Monter progressivement (4 → 8 chunks) tant qu'aucun 429/503 n'apparaît,
    redescendre au premier signal : c'est ce qui exploite réellement une bonne liaison.
16. **Sessions par lot.** `upload/session/batch/start` et `batch/finish` ouvrent/clôturent
    N sessions en un appel : utile pour un glisser-déposer de dizaines de fichiers
    (1 RTT au lieu de N).
17. **Seuil direct vs session.** `DIRECT_UPLOAD_THRESHOLD = 95 Mio` alors que l'API accepte
    `total_size` jusqu'à 1 Go : relever le seuil supprime 2 allers-retours (start/finish)
    pour les fichiers moyens, au prix d'un upload non parallélisé — à mesurer sur 200–500 Mio.
18. **Hash de chunk optionnel.** `chunk_hash`/`total_chunk_hash` (sha256) améliorent
    l'intégrité mais coûtent du CPU : les garder désactivés par défaut, activables.
19. **Zéro copie.** Les chunks sont déjà transmis en `Bytes` (clone par refcount) ; éviter
    toute relecture du fichier en cas de retry (déjà le cas) et envisager `pread` par chunk
    pour paralléliser la lecture disque avec l'envoi.
20. **Compression** : ne pas compresser les corps binaires (déjà `application/octet-stream`,
    pas de `Content-Encoding`) ; le client a `gzip`/`brotli` activés pour les réponses JSON.

## 4. Téléchargement

21. **Reprise sur incident.** Un échec en cours de flux supprime le fichier partiel et
    repart de zéro. Conserver le partiel et reprendre avec `Range: bytes=<offset>-`
    (`etag` via `with=etag` pour `If-Range`).
22. **Téléchargement par plages en parallèle** pour les gros fichiers : l'URL signée du CDN
    honore `Range` ; 4 connexions suffisent à saturer une liaison mobile.
23. **Progresser par écriture bufferisée** : `file.write_all` par chunk réseau (souvent 16 Kio)
    multiplie les syscalls ; passer par un `BufWriter` de 1 Mio.
24. **Réutiliser l'URL signée** (`/2/.../temporary_url`, `duration` ≤ 86400) pour les
    téléchargements répétés du même fichier.
25. **Archives** : `files/archives` (déjà utilisé pour N fichiers) évite N téléchargements ;
    pour un dossier, c'est le chemin le plus rapide côté serveur.

## 5. Lecture / streaming

26. **iOS : garder l'URL signée directe** (`MediaProxy::direct_url_for_file`) — AVFoundation
    fait le Range et le buffering nativement ; le proxy loopback n'est qu'un secours.
27. **Mettre en cache l'URL signée par `file_id`** (TTL court, invalidée au changement de
    token) : la sonde « `Range: bytes=0-0` + redirection non suivie » coûte 2 RTT à chaque
    lecture.
28. ~~`temporary_url` comme alternative~~ : l'endpoint renvoie une **URL de partage publique**
    (`kdrive.infomaniak.com/.../public/d/...`), pas une URL média signée ; inutilisable comme
    `src` de `<video>`/`<img>`. Le flow d'extraction du `Location` reste la seule voie pour
    le streaming.
29. **Préchauffer la connexion CDN** en lançant la sonde dès l'ouverture de la fiche média
    (déjà fait via `get_quicklook_info`), et envoyer `Accept-Encoding: identity` pour garder
    des offsets d'octets exacts.
30. **Poster vidéo** : utiliser `thumbnail?width=400` comme `poster` plutôt qu'une première
    frame décodée côté client.
31. **Proxy de secours** : il diffuse déjà en streaming avec `Range`/`HEAD`. Le handler
    `kdrive-media://` de `lib.rs` **bufferise la réponse entière** en RAM : une redirection 302
    n'est pas suivie de façon fiable par WKWebView pour un schéma personnalisé, donc la parade
    retenue est un **garde-fou à 256 Mio** (au-delà : 502) plutôt qu'un 302 risqué.

## 6. Affichage / miniatures

32. **Deux tailles de miniature** au lieu d'une seule (400×400 partout) : ~200 px pour les
    listes, 400 px (plafond API) pour la grille. *Gain : ~4× moins d'octets sur les vues
    liste et les petits écrans.*
33. **Images plein écran** : `fetch_hd_preview_image(file_id, width.max(400), height.max(400), 85)`
    demande en pratique 400×400 ; pour une image ouverte en plein écran, demander
    800–1200 px (`width`/`height` vont jusqu'à 10 000) avec `quality` 80–85.
34. **Priorité de chargement** : servir d'abord les miniatures visibles (file d'attente
    prioritaire + `fetchpriority="high"` sur les premières cartes), et garder le sémaphore
    (6) comme limite globale.
35. **Préchargement au scroll** : demander la miniature des éléments à venir (fenêtre
    suivante) pendant que l'utilisateur lit la première.
36. **Cache** : L1 = 64 Mio / 2048 entrées, L2 disque plafonné par préférence, déduplication
    des requêtes en vol et cache négatif 60 s. Monter le cache négatif à 5–10 min pour les
    fichiers sans miniature (moins de 404 répétés) et exposer `ETag`/304 dans le handler de
    schéma pour que le WKWebView ne redemande pas.
37. **`with=supported_by`** (déjà) évite un appel par fichier pour savoir s'il y a une
    miniature : ne jamais tenter une miniature hors `supported_by` + types image/vidéo/pdf.

## 7. Réseau / backend

38. **Client HTTP** : `pool_max_idle_per_host(12)`, `gzip`+`brotli`, keepalive HTTP/2 et TCP
    à 30 s, `connect_timeout` 15 s, `read_timeout` 60 s (watchdog par lecture).
    Monter `pool_max_idle_per_host` si l'on parallélise les prefetchs de dossiers.
39. **Retry** : 3 tentatives sur 429/502/503/504 en respectant `Retry-After` (plafonné à
    15 s) — désormais appliqué aussi aux listages et aux recherches.
40. **Requêtes groupées** : `tokio::join!` est déjà utilisé pour la vue Stockage (8 appels
    en parallèle) ; réduire `list_largest_files(1000)` à une fenêtre plus petite accélère
    l'affichage sans perte perceptible.
41. **Instrumentation** : `view-total-updated` remonte déjà `elapsed_ms` ; ajouter un log
    par requête (méthode, endpoint, statut, durée, octets) pour arbitrer les leviers
    ci-dessus avec des chiffres plutôt qu'à l'intuition.
