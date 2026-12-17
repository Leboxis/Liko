# Notes vérifiées — API kDrive Infomaniak

Endpoints et comportements **vérifiés contre les implémentations officielles** d'Infomaniak (app iOS open source `Infomaniak/ios-kDrive`, MCP server officiel `Infomaniak/mcp-server-kdrive`, client desktop) **et contre la spécification OpenAPI 3.1 officielle** (`https://developer.infomaniak.com/openapi.json`, 1198 opérations). À consulter avant tout travail sur les fonctionnalités kDrive.

## Versions de l'API

L'API Infomaniak expose kDrive en **v2** (`/2/drive/...`) et **v3** (`/3/drive/...`).
Les endpoints **média (binaire)** sont servis en **v2** dans tous les clients officiels :

| Usage | Endpoint vérifié | Source officielle |
|---|---|---|
| Téléchargement | `GET /2/drive/{drive}/files/{id}/download` | `Endpoint.download` → `fileInfoV2` (app iOS) ; `kdrive-client.ts` (MCP server) ; `transfers` Liko |
| Aperçu image | `GET /2/drive/{drive}/files/{id}/preview` (+ `width`, `height`, `quality`, `version_id`, `as`) | `Endpoint.preview` → `fileInfoV2` (app iOS) ; `fetch_hd_preview_image` Liko |
| Miniature | `GET /2/drive/{drive}/files/{id}/thumbnail` (+ `width`/`height`, **maximum 400**) | app iOS ; `thumbs` Liko |
| Miniature corbeille | `GET /2/drive/{drive}/trash/{id}/thumbnail` | idem |
| URL temporaire | `GET /2/drive/{drive}/files/{id}/temporary_url` (+ `duration`, max 86400) | OpenAPI — ⚠️ renvoie une **URL de partage publique**, pas une URL média signée : inutilisable en `src` de `<video>` |

⚠️ Ne pas utiliser `/3/drive/.../download|preview` : ces chemins **n'existent pas** en v3 (seuls les endpoints JSON — listage, recherche, métadonnées, activités, upload — y sont exposés). Un bug de lecture vidéo a déjà été causé par cette confusion (décembre 2026). Les deux implémentations du proxy média (`liko-core::proxy` et le schéma `kdrive-media://` dans `lib.rs`) doivent rester en v2.

## Sérialisation des paramètres (vérifiée sur le client iOS)

| Paramètre | Forme correcte | Remarque |
|---|---|---|
| `order_by` | `order_by=name` (valeurs séparées par `,`) | **jamais** `order_by[]` (`Endpoint.sorted` iOS) |
| `order_for[...]` | `order_for[name]=asc` | une direction par champ trié |
| `order` | `order=desc` | direction globale, alternative mono-champ |
| `types[]`, `extensions[]`, `actions[]`, `metrics[]` | forme crochets | `Endpoint.swift` iOS |
| `category` | `(1&2)|3` | expression, pas un tableau |

`order_by` n'accepte que les valeurs déclarées par l'endpoint :

- `files/{id}/files`, `files/favorites`, `trash`, `categories/{id}/files` : `added_at`, `last_modified_at`, `mime_type`, `name`, `revised_at`, `size`, `type`, `updated_at`
- `files/search*` : **uniquement** `last_modified_at` ou `relevance` (le tri par `name`/`size` se fait côté client)
- `files/largest` : `size` ; `files/last_modified` : `last_modified_at` ; `files/activities` : `created_at`

`limit` : maximum **1000** sur tous les endpoints de listage (`10` par défaut). `with` accepte les valeurs déclarées par `FileV3` (`x-with` du schéma) : `categories`, `is_favorite`, `supported_by`, `capabilities`, `path`, `sorted_name`, `etag`, `hash`, `version`, `sharelink`, `users`, `teams`, `activity`, `lock`, `highlights`, `conversion_capabilities`, `parents`.

## Réponses

- Enveloppe : `{ result: "success" | "error" | "asynchronous", data, cursor, has_more, response_at, error }`.
- `asynchronous` → suivre `data.uuid` via `GET /1/async/tasks/{uuid}`.
- `GET /2/drive/{drive}/statistics/sizes` renvoie un **`Chart`** :
  `{ title, labels: { name, unit, data: [timestamps] }, data: [{ name, unit, metric, data: [valeurs] }] }`
  avec `metric ∈ {files, trash, versions}`, `interval` en heures (max 720), `metrics[]` max 3 valeurs.
- `POST /3/drive/{drive}/files/archives` renvoie `{ uuid }`, téléchargeable via `GET /2/drive/{drive}/files/archives/{uuid}`.

## Téléchargement / lecture en streaming (flow vérifié)

`GET /2/drive/{drive}/files/{id}/download` **nécessite l'en-tête `Authorization: Bearer`** et répond par une **redirection 3xx** (301/302/303/307/308) vers une **URL signée à usage public** sur l'hôte `*.download.kdrive.infomaniakusercontent.com`. Référence : `AuthenticatedMediaAsset.swift` (app iOS officielle) :

1. Requête authentifiée avec `Range: bytes=0-0` et `Accept-Encoding: identity`, redirections **non suivies**.
2. Lire le header `Location` de la réponse 3xx (valider le suffixe d'hôte `.download.kdrive.infomaniakusercontent.com`).
3. L'URL signée est ensuite utilisable **sans authentification** (streaming natif AVFoundation, requêtes Range multiples).
4. Ne pas consommer l'URL signée avant de la transmettre au lecteur.

## Upload (bornes vérifiées : `RangeProvider.Config` de l'app iOS)

| Paramètre | Valeur officielle |
|---|---|
| `POST /3/drive/{drive}/upload` (`total_size`) | max **1 Go** (`1000000000`), réponse `413` au-delà → basculer en session |
| `upload/session/start` | `total_chunks` et `total_size` **requis** ; `total_chunks` < **10000** |
| `upload/session/{token}/chunk` | `chunk_number` max **10000**, `chunk_size` max **1 Gio**, `chunk_hash` optionnel (`sha256:…` ou `xxh3:…`) |
| Taille de chunk | bornes client **1 Mio – 50 Mio**, cible **~200 chunks** par fichier |
| `conflict` | `error` \| `rename` \| `version` |

L'endpoint `POST /3/drive/{drive}/upload/session/batch/{start,finish}` existe pour ouvrir/clôturer plusieurs sessions en un appel (non utilisé par Liko).

## Endpoints utilisés mais non déclarés dans l'OpenAPI

`POST /2/drive/{drive}/files/{id}/color` (couleur de dossier) n'est pas dans la spécification publique, mais est bien utilisé par l'app iOS officielle (`Endpoint.directoryColor` → `fileInfoV2` + `/color`). Considéré comme conforme.

## Points sensibles iOS (WKWebView / Tauri v2)

- `http://127.0.0.1:<port>` (serveur HTTP loopback in-app) n'est **pas joignable** depuis le WKWebView iOS → utiliser un schéma d'URI personnalisé (`kdrive-thumb://localhost`, `kdrive-media://localhost`).
- `http://<scheme>.localhost` n'est intercepté que par **WebView2 (Windows)** ; sur iOS/macOS il faut la forme `<scheme>://localhost`.
- WebKit historiquement bogué pour `<video>` sur les schémas custom (bugs 146351 / 328909) → pour la vidéo, privilégier l'URL HTTPS signée directe (flow ci-dessus) plutôt qu'un schéma custom.

## Légende d'icônes iOS

`tauri ios init` ne copie PAS les icônes de `tauri.conf.json` dans le projet Xcode : il faut `npx tauri icon <logo>` après l'init pour remplacer l'AppIcon du template (sinon l'icône Tauri par défaut s'installe sur l'appareil).
