# Liko — Design Specification (Mobile iOS 26+ Adaptation of Orvian)

Date: 2026-12-15
Workspace: `C:\Users\KEDI-ADMIN\Documents\Project\Liko`
Reference PC App: `C:\Users\KEDI-ADMIN\Documents\Project\Orvian APP`

## 1. Intent & Why
Build **Liko**, a personal iPhone (iOS 26+) mobile client for Infomaniak kDrive (`DRIVE_ID = 871043` + personal API token), adapted from the desktop app **Orvian APP**. Built with **Tauri v2 + React 19 + TypeScript + Rust**, configured for instant Windows testing in a **390 × 844** desktop window (`npm run tauri dev` with React Hot Reload + native Rust backend + F12 touch simulation).

## 2. Goals, Non-Goals & Anti-Goals
### Goals
- **Full kDrive core parity** with Orvian PC: Drive browsing, Categories (including cross-categories), Favorites, Recents, Trash, Storage Analytics, Search, File mutations (rename, move, copy, duplicate, folder color, favorite, categories, upload, download), and QuickLook previews.
- **iOS 26+ Touch-First Ergonomics:** Clean, minimal ("épuré") mobile layout with floating bottom tab bar, swipeable bottom sheets (Vaul / shadcn Drawer), ≥44px touch targets, pull-to-refresh, long-press / menu action sheets, and safe-area awareness.
- **Faithful Artistic Direction:** Exact `Precision Product UI` tokens from Orvian PC (`#18181A` charcoal dark, `#F4F3EF` warm light, `#FF007A` default pink accent, `1px` hairlines, `tabular-nums`, pastel semantic badges, Inter / SF Pro typography).
- **Same Light/Dark Theme Animation as PC:** Exact circular `clip-path` View Transition expanding from the toggle coordinates (`420ms`, `cubic-bezier(0.22, 1, 0.36, 1)`) with spring moon/sun icon swap.
- **120Hz Fluidity + 60Hz Mode:** GPU-composited (`transform`/`opacity`) 120Hz spring animations via `motion/react`, plus a **120Hz / 60Hz** switch in Settings that adapts animation pacing, RAF throttling, and GPU blur load.
- **Custom Video Player on Apple Native Engine:** Uses WebKit/AVFoundation `<video playsInline>` (no default Apple controls) with a custom touch-first Liko HUD and clear fallback for unsupported formats.
- **Mandatory Component Sources:** Built using components from **shadcn/ui** (`ui.shadcn.com`), **devlibraries.com** ecosystem (Vaul drawers, Motion Primitives / Magic UI animated docks, tabs, numbers, pressables), and ported components/stores from **Orvian APP**.

### Non-Goals
- **No AI image upscaling** (`ort` / DirectML completely removed).
- **No bundled FFmpeg sidecar** (incompatible with iOS sandbox; unsupported video containers get a clean fallback).
- **No desktop auto-updater** (`tauri-plugin-updater` removed).
- **No multi-account or public onboarding** (personal Drive `871043` + API token).

### Anti-Goals
- No cramped desktop sidebar or hover-only controls on 390px width.
- No generic AI gradients, neon glow slop, or unstyled native browser inputs.
- No blocking the Rust/UI main thread during scroll, thumbnail decode, or transfers.

## 3. Approaches Considered
- **Approche A (Selected) — Full Mobile-Ready Rust Core (`liko-core`) + iOS 26 Touch Shell:** Port `orvian-core` (API, `redb` cache, `ThumbCache`, `MediaProxy`, `TransferManager`) minus Windows-only crates (`ort`, `ffmpeg`, `updater`), paired with a complete touch-first iOS 26 UI using shadcn/ui, devlibraries.com patterns, and Orvian PC components/stores.
- **Approche B — Stripped-down Viewer (4 screens only):** Drop Storage, Trash, and Categories. *Rejected* because the user wants full access to Categories, Storage, Trash, and Recents within a clean mobile structure.

## 4. Navigation & Screen Architecture (390 × 844)
### Floating Bottom Tab Bar (exact left-to-right order)
1. **Réglages** (`settings`) — Appearance (Light/Dark with circular View Transition, Accent colors), **Fluidité (120Hz / 60Hz)**, Grid density & card metadata toggles, Thumbnail cache stats & clear, Token/Account management.
2. **Catégories** (`categories`) — Category cards/stack, cross-category multi-select filter, create/edit/delete category via bottom sheet.
3. **Drive** (`drive` — center & default tab) — Compact sticky header with folder title / back button, search button, sort/filter sheet trigger, Grid/List toggle; virtualized touch grid/list; pull-to-refresh; floating `+` button (New Folder / Import); long-press or `•••` opens Mobile Action Sheet.
4. **Favoris** (`favorites`) — Starred files and folders with type filter pills and instant QuickLook.
5. **Profil** (`profile`) — User profile & Drive `871043` quota card, ThemeToggle, and 3 dedicated sections/sub-views:
   - **Stockage** (Storage analytics & breakdown from `StorageView`)
   - **Corbeille** (Trash browsing, restore, permanent delete, empty trash)
   - **Récents** (Recently modified/added files)

### Global Overlays & Sheets
- **Search Overlay:** Full-height sheet with scope pills (`Tout`, `Dossier`, `Favoris`, `Corbeille`), instant local & remote kDrive search.
- **QuickLook Overlay:**
  - **ImageViewer:** Touch zoom, swipe prev/next, favorite, categories, download.
  - **Custom Native VideoPlayer:** `<video playsInline>` driven by local `MediaProxy` (HTTP Range support), custom Liko controls (tap HUD toggle, double-tap ±10s, touch scrubber, speed `0.5x–2x`, mute, fullscreen, favorite, categories, download). Unsupported containers (`.mkv`, `.avi`, `.flv`, `.wmv`, `.ts`, `.m2ts`, `.ogv`, etc.) display a clean native-styled fallback card to download or open externally (e.g. VLC / Infuse).
  - **Text/Other Preview:** Clean reader or download/open card.
- **TransferPill:** Floating compact pill above the bottom tab bar showing active upload/download progress.
- **TokenOnboardingModal:** Clean mobile token setup screen pinned to Drive `871043`.

## 5. Technical Architecture
### Rust Backend (`src-tauri` + `liko-core`)
- `liko-core` crate: `api` (Infomaniak kDrive `DRIVE_ID = 871043`), `auth` (cross-platform keyring: `windows-native` on Windows, `apple-native` on iOS/macOS, with encrypted/app-data fallback), `cache` (`redb`), `thumbs` (`ThumbCache` + `kdrive-thumb://` protocol), `proxy` (`axum` HTTP Range proxy without FFmpeg), `transfers` (`TransferManager`).
- `src-tauri/src/lib.rs`: `#[cfg_attr(mobile, tauri::mobile_entry_point)]`, registers all kDrive commands (no upscale commands), `kdrive-thumb` URI protocol, `AppState`.
- `src-tauri/tauri.conf.json`: Main window `390 × 844`, `minWidth: 390`, `minHeight: 844`, `backgroundColor: "#18181A"`, `beforeDevCommand: "npm run dev"`, `devUrl: "http://localhost:5173"`.
- `src-tauri/capabilities/default.json`: `core:default`, `dialog:default`, `opener:default`.

### Frontend (`src/`)
- **Stack:** React 19, TypeScript, Vite 6, Tailwind CSS v4, Zustand 5, Motion (`motion/react`), `@tanstack/react-virtual`, `@tabler/icons-react`, `vaul`, `clsx`, `tailwind-merge`, `class-variance-authority`, `@radix-ui/*` (for shadcn/ui primitives).
- **120Hz / 60Hz Engine (`src/lib/motion.ts`):** Centralized spring/transition presets reacting to `prefs.refresh_rate` (`'120hz' | '60hz'`). In `120hz`: crisp springs (`stiffness: 460, damping: 34, mass: 0.8`), full glass blur, native RAF. In `60hz`: damped tween/lighter springs, 60fps RAF pacing on scrub/scroll handlers, reduced backdrop-filter cost.

## 6. Verification Plan
1. `cargo check` and `cargo test` in `src-tauri`.
2. `npm run build` and `npm test` (Vitest) for TypeScript & React unit tests.
3. Launch `npm run tauri dev` (390 × 844) + automated mobile-viewport (390 × 844) verification to test all 5 tabs, Profil sub-views (Stockage, Corbeille, Récents), Dark/Light circular transition, 120Hz/60Hz toggle, Action Sheets, and QuickLook; fix any layout/overflow/interaction bugs found.
