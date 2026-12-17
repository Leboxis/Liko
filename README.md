# Liko

Client mobile iOS 26+ personnel pour Infomaniak kDrive, codé en **Tauri v2 + React 19 + Rust** (120Hz / 60Hz, lecteur vidéo natif Apple customisé, barre Liquid Glass slidable).

## Source SideStore / LiveContainer

Ajoute cette URL dans **SideStore** ou **LiveContainer** pour installer et recevoir automatiquement chaque nouvelle version :

```
https://raw.githubusercontent.com/Leboxis/Liko/main/sidestore/source.json
```

## Développement & test mobile sur Windows (390 × 844)

```bash
npm install
npm run tauri dev
```

La fenêtre desktop s’ouvre au format iPhone (**390 × 844**) avec Hot Reload React et le backend Rust natif actif. Appuie sur `F12` pour ouvrir les DevTools et simuler le tactile.

## Tests & Build

```bash
npm test
npm run build
cargo test --manifest-path src-tauri/Cargo.toml --workspace
```

## CI & Builds iOS

- **GitHub Actions (`.github/workflows/ci.yml`) :** exécute les tests Frontend + Rust et incrémente automatiquement la version (`+1`) à chaque push sur `main`.
- **Codemagic (`codemagic.yaml`) :** compile le `.ipa` iOS ARM64 (`liko-ios-unsigned`), publie la GitHub Release et met à jour `sidestore/source.json`.

## API kDrive

Les endpoints kDrive utilisés par l'app sont vérifiés contre les implémentations officielles d'Infomaniak (app iOS open source, MCP server) et la spécification OpenAPI 3.1 publique, et documentés dans [`docs/kdrive-api-notes.md`](docs/kdrive-api-notes.md). À consulter avant tout travail touchant l'API (médias, téléchargements, prévisualisation).

Les leviers d'optimisation (ouverture de dossier, upload, download, streaming, miniatures) sont inventoriés dans [`docs/kdrive-performance.md`](docs/kdrive-performance.md).
