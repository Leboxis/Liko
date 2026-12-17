# Notes vérifiées — API kDrive Infomaniak

Endpoints et comportements **vérifiés contre les implémentations officielles** d'Infomaniak (app iOS open source `Infomaniak/ios-kDrive`, MCP server officiel `Infomaniak/mcp-server-kdrive`, client desktop). À consulter avant tout travail sur les fonctionnalités kDrive.

## Versions de l'API

L'API Infomaniak expose kDrive en **v2** (`/2/drive/...`) et **v3** (`/3/drive/...`).
Les endpoints **média (binaire)** sont servis en **v2** dans tous les clients officiels :

| Usage | Endpoint vérifié | Source officielle |
|---|---|---|
| Téléchargement | `GET /2/drive/{drive}/files/{id}/download` | `Endpoint.download` → `fileInfoV2` (app iOS) ; `kdrive-client.ts` (MCP server) ; `transfers` Liko |
| Aperçu image | `GET /2/drive/{drive}/files/{id}/preview` (+ `width`, `height`, `quality`, `t`) | `Endpoint.preview` → `fileInfoV2` (app iOS) ; `fetch_hd_preview_image` Liko |
| Miniature | `GET /2/drive/{drive}/files/{id}/thumbnail` | app iOS ; `thumbs` Liko |
| Miniature corbeille | `GET /2/drive/{drive}/trash/{id}/thumbnail` | idem |

⚠️ Ne pas utiliser `/3/drive/.../download|preview` : seuls les endpoints JSON (listage, recherche, métadonnées, activités…) sont utilisés en v3 par les clients officiels. Un bug de lecture vidéo a déjà été causé par cette confusion (décembre 2026 — voir historique Git).

## Téléchargement / lecture en streaming (flow vérifié)

`GET /2/drive/{drive}/files/{id}/download` **nécessite l'en-tête `Authorization: Bearer`** et répond par une **redirection 3xx** (301/302/303/307/308) vers une **URL signée à usage public** sur l'hôte `*.download.kdrive.infomaniakusercontent.com`. Référence : `AuthenticatedMediaAsset.swift` (app iOS officielle) :

1. Requête authentifiée avec `Range: bytes=0-0` et `Accept-Encoding: identity`, redirections **non suivies**.
2. Lire le header `Location` de la réponse 3xx (valider le suffixe d'hôte `.download.kdrive.infomaniakusercontent.com`).
3. L'URL signée est ensuite utilisable **sans authentification** (streaming natif AVFoundation, requêtes Range multiples).
4. Ne pas consommer l'URL signée avant de la transmettre au lecteur.

## Points sensibles iOS (WKWebView / Tauri v2)

- `http://127.0.0.1:<port>` (serveur HTTP loopback in-app) n'est **pas joignable** depuis le WKWebView iOS → utiliser un schéma d'URI personnalisé (`kdrive-thumb://localhost`, `kdrive-media://localhost`).
- `http://<scheme>.localhost` n'est intercepté que par **WebView2 (Windows)** ; sur iOS/macOS il faut la forme `<scheme>://localhost`.
- WebKit historiquement bogué pour `<video>` sur les schémas custom (bugs 146351 / 328909) → pour la vidéo, privilégier l'URL HTTPS signée directe (flow ci-dessus) plutôt qu'un schéma custom.

## Légende d'icônes iOS

`tauri ios init` ne copie PAS les icônes de `tauri.conf.json` dans le projet Xcode : il faut `npx tauri icon <logo>` après l'init pour remplacer l'AppIcon du template (sinon l'icône Tauri par défaut s'installe sur l'appareil).
