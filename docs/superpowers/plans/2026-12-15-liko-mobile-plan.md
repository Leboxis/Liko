# Liko Mobile (iOS 26+ Adaptation of Orvian) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build **Liko**, a personal iPhone (iOS 26+) Tauri v2 + React 19 + Rust mobile kDrive client (`DRIVE_ID = 871043`) adapted from `Orvian APP`, testable immediately on Windows in a `390 × 844` window (`npm run tauri dev`).

**Architecture:** Port `orvian-core` into `liko-core` (keeping Infomaniak kDrive API, `redb` cache, `ThumbCache`, `MediaProxy` HTTP Range streaming, and `TransferManager`, while removing Windows-only `ort` AI upscaler, `ffmpeg` sidecar, and desktop updater, and making token storage cross-platform). Build a touch-first iOS 26 React UI using `Precision Product UI` tokens from Orvian PC, `shadcn/ui` primitives, `devlibraries.com` / `ui-vault` animated patterns (Vaul bottom sheets, spring floating dock, segmented controls, animated counters), and a toggleable 120Hz/60Hz motion engine.

**Tech Stack:** Tauri v2, Rust (`liko-core`, `axum`, `redb`, `reqwest`, `keyring`), React 19, TypeScript 5.8, Vite 6, Tailwind CSS v4, Zustand 5, Motion (`motion/react`), `@tanstack/react-virtual`, `@tabler/icons-react`, `vaul`, `@radix-ui/*` (`shadcn/ui`), Vitest + Testing Library.

**Spec:** [2026-12-15-liko-mobile-design.md](file:///C:/Users/KEDI-ADMIN/Documents/Project/Liko/docs/superpowers/specs/2026-12-15-liko-mobile-design.md)

## Global Constraints

- Window size in `src-tauri/tauri.conf.json`: `390 × 844`, `backgroundColor: "#18181A"`, `beforeDevCommand: "npm run dev"`, `devUrl: "http://localhost:5173"`.
- Infomaniak kDrive pinned to `DRIVE_ID = 871043` + personal API token.
- Floating bottom tab bar order (left → right): **Réglages** (`settings`), **Catégories** (`categories`), **Drive** (`drive`, default), **Favoris** (`favorites`), **Profil** (`profile`).
- **Profil** gives access to **Stockage**, **Corbeille**, and **Récents**.
- Video player uses native `<video playsInline>` (no native Apple controls) with custom Liko touch HUD + explicit fallback for unsupported containers (`.mkv`, `.avi`, `.flv`, `.wmv`, `.asf`, `.ogv`, `.ogg`, `.ts`, `.m2ts`, `.vob`, `.mpeg`, `.mpg`, `.rm`, `.rmvb`).
- No AI image upscaling (`ort`), no FFmpeg sidecar, no desktop auto-updater.
- Dark/Light mode uses the exact PC circular `clip-path` View Transition (`420ms`, `cubic-bezier(0.22, 1, 0.36, 1)`) + spring moon/sun swap.
- 120Hz fluidity by default (`refresh_rate: '120hz'`) with toggleable 60Hz mode (`'60hz'`) in Settings.
- Mandatory component sources: `shadcn/ui` (`ui.shadcn.com`), `devlibraries.com` / `ui-vault` free patterns (Vaul, Motion, animated dock/segmented control/counters), and ported `Orvian APP` components & stores.
- Mobile-native baseline: `100dvh`, `viewport-fit=cover`, `env(safe-area-inset-*)`, `-webkit-tap-highlight-color: transparent`, `16px` minimum input font size, `touch-action: manipulation`, `@media (hover: hover) and (pointer: fine)` for hover states, `tabular-nums` on all numeric readouts, `1px` hairlines, no `#000000` canvas.

## Review Focus

1. **Unsupported video formats** (`.mkv`, `.avi`, `.flv`, `.wmv`, `.ts`, `.ogv`): opening one in QuickLook must display a clean fallback card with Download / Open External actions instead of a broken black video frame. *(Pinned in Task 7)*
2. **Unauthenticated / expired token**: launching without a token or receiving `auth-required` must show `TokenOnboardingModal` for Drive `871043` without unhandled rejections or blank screens. *(Pinned in Task 4)*
3. **60Hz mode toggle**: toggling `60Hz` in Settings must set `data-fps="60"` on `<html>`, persist `refresh_rate: '60hz'`, and switch `getMotionTransition()` to lightweight 60Hz timing. *(Pinned in Task 3 & Task 6)*
4. **Long filenames & deep folders at 390px**: long unbreakable filenames and 5-level breadcrumbs must truncate with `scrollWidth <= 390` and preserve ≥44px touch targets. *(Pinned in Task 5 & Task 8)*
5. **Theme transition fallback**: clicking `ThemeToggle` when `document.startViewTransition` is unavailable or `prefers-reduced-motion: reduce` is active must still switch `data-theme` and `.dark` cleanly without throwing. *(Pinned in Task 3)*

---

### Task 1: Project Scaffolding & Rust Backend (`liko-core` + `src-tauri`)

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `index.html`, `components.json`
- Create: `src-tauri/Cargo.toml`, `src-tauri/build.rs`, `src-tauri/tauri.conf.json`, `src-tauri/capabilities/default.json`
- Create: `src-tauri/src/main.rs`, `src-tauri/src/lib.rs`, `src-tauri/src/state.rs`, `src-tauri/src/commands/mod.rs`, `src-tauri/src/commands/media.rs`, `src-tauri/src/commands/storage.rs`
- Create: `src-tauri/liko-core/Cargo.toml`, `src-tauri/liko-core/src/{lib.rs,auth.rs,error.rs,api/*,cache/*,proxy/*,thumbs/*,transfers/*}`
- Copy: `src-tauri/icons/*` from `Orvian APP/src-tauri/icons/`

**Interfaces:**
- Produces: Tauri v2 IPC commands (`auth_status`, `auth_save_token`, `auth_clear_token`, `get_profile`, `get_drive_info`, `list_folder`, `get_cached_folder`, `get_cached_special_view`, `list_special_view`, `list_cross_category_files`, `list_trash_folder`, `get_trash_count`, `empty_trash`, `cancel_actions`, `get_video_orientations`, `get_video_metadata`, `save_video_metadata`, `search_files`, `get_view_all_items`, `pick_random_media`, `list_categories`, `create_category`, `update_category`, `delete_category`, `get_quicklook_info`, `read_text_preview`, `save_text_file`, `create_folder`, `set_folder_color`, `rename_item`, `move_items`, `copy_items`, `duplicate_item`, `duplicate_items`, `trash_items`, `restore_trash_items`, `permanently_delete_trash_items`, `toggle_favorite`, `set_items_favorite`, `set_item_category`, `set_items_category`, `upload_local_paths`, `download_items`, `download_and_open`, `cancel_transfer`, `get_local_thumbnail`, `get_preferences`, `save_preferences`, `get_pinned_spaces`, `save_pinned_spaces`, `get_cache_stats`, `clear_thumb_cache`, `get_storage_analytics`), `kdrive-thumb://` URI protocol, and `MediaProxy` HTTP Range server.

- [ ] **Step 1: Initialize frontend config & install dependencies**
  Create `package.json` (React 19, Vite 6, Tailwind v4, Zustand 5, `motion`, `@tanstack/react-virtual`, `@tabler/icons-react`, `vaul`, `clsx`, `tailwind-merge`, `class-variance-authority`, `@radix-ui/react-dialog`, `@radix-ui/react-switch`, `@radix-ui/react-tabs`, `@radix-ui/react-slider`, `@radix-ui/react-progress`, `@radix-ui/react-separator`, `@radix-ui/react-avatar`, `@tauri-apps/api`, `@tauri-apps/plugin-dialog`, `@tauri-apps/plugin-opener`, `@tauri-apps/cli`, Vitest + Testing Library), `tsconfig.json`, `vite.config.ts` (with `@` alias to `src/`), `vitest.config.ts`, `components.json`, and `index.html` (with `viewport-fit=cover`, dual `theme-color` meta tags, Inter + Plus Jakarta Sans fonts). Run `npm install`.

- [ ] **Step 2: Port `orvian-core` → `liko-core` without `ort` or `ffmpeg`**
  Copy `api`, `cache`, `thumbs`, `transfers`, `error.rs`, and `proxy` from `Orvian APP/src-tauri/orvian-core/src`. Strip `upscale` module, remove `ort` dependency, remove FFmpeg transcode route from `proxy/mod.rs` (keep direct HTTP Range proxy), add `refresh_rate: String` (default `"120hz"`) to `UserPreferences` in `cache/db.rs` with `#[serde(default)]`, and update `auth.rs` with target-conditional `keyring` (`windows-native` on Windows, `apple-native` on iOS/macOS) + app-data fallback.

- [ ] **Step 3: Wire `src-tauri` for mobile + Windows 390×844 dev**
  Configure `src-tauri/tauri.conf.json` (`390 × 844`, `#18181A`, `npm run dev`), `src-tauri/capabilities/default.json` (`core:default`, `dialog:default`, `opener:default`), `src-tauri/src/lib.rs` (with `#[cfg_attr(mobile, tauri::mobile_entry_point)]`, no `upscaler`, no `updater`), `state.rs`, and `commands/*` (strip upscale/ffmpeg helpers).

- [ ] **Step 4: Verify Rust compilation and core tests**
  Run: `cargo test --manifest-path src-tauri/Cargo.toml`
  Expected: PASS (0 compile errors, all `liko-core` unit tests pass).

---

### Task 2: Design Tokens, Mobile-Native Baseline, Motion 120Hz/60Hz Engine & UI Primitives

**Files:**
- Create: `src/styles/tokens.css`, `src/styles/app.css`, `src/lib/utils.ts`, `src/lib/motion.ts`
- Create: `src/components/ui/{button.tsx,drawer.tsx,dialog.tsx,switch.tsx,tabs.tsx,badge.tsx,input.tsx,separator.tsx,skeleton.tsx,progress.tsx,slider.tsx,avatar.tsx}` (shadcn/ui primitives)
- Create: `src/components/ui/{segmented-control.tsx,animated-number.tsx}` (devlibraries.com / ui-vault spring patterns)
- Test: `src/__tests__/motion.test.ts`

**Interfaces:**
- Produces: `cn(...inputs)`, `RefreshRate = '120hz' | '60hz'`, `getSpring(rate, variant)`, `getTransition(rate, variant)`, `createRafThrottle(rate, fn)`, shadcn/ui exports (`Button`, `Drawer*`, `Dialog*`, `Switch`, `Tabs*`, `Badge`, `Input`, `Separator`, `Skeleton`, `Progress`, `Slider`, `Avatar*`), `SegmentedControl`, `AnimatedNumber`.

- [ ] **Step 1: Write unit test for 120Hz/60Hz motion engine**
  Test `getSpring('120hz', 'snappy')` returns high-stiffness spring (`stiffness >= 420`), `getSpring('60hz', 'snappy')` returns lighter tween/damped config, and `createRafThrottle('60hz', cb)` gates calls at ~16.6ms intervals.

- [ ] **Step 2: Create `tokens.css`, `app.css` (mobile-native baseline) & `src/lib/motion.ts`**
  Port `Orvian APP/src/styles/tokens.css` verbatim, map shadcn CSS variables (`--background`, `--foreground`, `--card`, `--muted`, `--border`, `--primary`, etc.) to `Precision Product UI` tokens, and add the `mobile-native` CSS baseline (`100dvh`, `env(safe-area-inset-*)`, `-webkit-tap-highlight-color: transparent`, `overscroll-behavior: none`, `16px` inputs, `touch-action: manipulation`, `@media (hover: hover) and (pointer: fine)`, `[data-fps="60"]` blur reduction).

- [ ] **Step 3: Add shadcn/ui primitives & devlibraries.com spring primitives**
  Implement accessible `Button`, `Drawer` (Vaul), `Dialog`, `Switch`, `Tabs`, `Badge`, `Input`, `Separator`, `Skeleton`, `Progress`, `Slider`, `Avatar`, plus `SegmentedControl` (`layoutId` sliding pill) and `AnimatedNumber` (`tabular-nums` spring counter).

- [ ] **Step 4: Run test to verify**
  Run: `npx vitest run src/__tests__/motion.test.ts`
  Expected: PASS.

---

### Task 3: Stores, Tauri API Bridge & PC Circular `ThemeToggle`

**Files:**
- Create: `src/lib/tauri.ts`, `src/lib/format.ts`, `src/lib/searchQuery.ts`, `src/lib/preload.ts`
- Create: `src/stores/driveTypes.ts`, `src/stores/driveCache.ts`, `src/stores/driveStore.ts`, `src/stores/prefsStore.ts`
- Create: `src/components/ThemeToggle.tsx`
- Test: `src/__tests__/theme-and-prefs.test.tsx`

**Interfaces:**
- Consumes: `src/lib/motion.ts`, Tauri IPC commands from Task 1.
- Produces: `api` client in `src/lib/tauri.ts`, `useDriveStore`, `usePrefsStore` (including `refresh_rate: '120hz' | '60hz'` and `applyThemeAndAccent` setting `data-theme`, `.dark`, `data-fps`, `--user-accent`), `ThemeToggle`.

- [ ] **Step 1: Write unit tests for `ThemeToggle` fallback and `prefsStore` 120Hz/60Hz**
  Assert `ThemeToggle` toggles `data-theme` (`dark` ↔ `light`) cleanly even when `document.startViewTransition` is undefined, and `usePrefsStore.getState().updatePrefs({ refresh_rate: '60hz' })` sets `document.documentElement.dataset.fps === '60'`.

- [ ] **Step 2: Port `lib/*` and `stores/*` from `Orvian APP`**
  Port `tauri.ts` (without upscale commands, adding `refresh_rate` to `UserPreferences`), `format.ts`, `searchQuery.ts`, `preload.ts`, `driveTypes.ts`, `driveCache.ts`, `driveStore.ts`, and `prefsStore.ts` (syncing `data-fps` and updating `<meta name="theme-color">` on theme change).

- [ ] **Step 3: Port `ThemeToggle.tsx` with exact PC circular `clip-path` View Transition**
  Preserve the exact `420ms cubic-bezier(0.22, 1, 0.36, 1)` `circle(0px at x y)` → `circle(maxRadius at x y)` `::view-transition-new(root)` animation and spring moon/sun swap.

- [ ] **Step 4: Run tests**
  Run: `npx vitest run src/__tests__/theme-and-prefs.test.tsx`
  Expected: PASS.

---

### Task 4: iOS 26 Mobile Shell, Floating Bottom Tab Bar, Onboarding & Search Sheet

**Files:**
- Create: `src/components/FloatingTabBar.tsx`
- Create: `src/components/MobileHeader.tsx`
- Create: `src/components/TokenOnboardingModal.tsx`
- Create: `src/components/SearchSheet.tsx`
- Create: `src/components/TransferPill.tsx`
- Create: `src/components/AppOverlays.tsx`
- Test: `src/__tests__/shell.test.tsx`

**Interfaces:**
- Consumes: `useDriveStore`, `usePrefsStore`, `FloatingTabBar`, `Drawer`, `Input`, `Badge`, `Button`.
- Produces: `MobileTab = 'settings' | 'categories' | 'drive' | 'favorites' | 'profile'`, `FloatingTabBar`, `MobileHeader`, `TokenOnboardingModal` (Drive `871043`), `SearchSheet`, `TransferPill`, `ApiErrorToast`.

- [ ] **Step 1: Write unit tests for tab bar order & unauthenticated onboarding**
  Assert `FloatingTabBar` renders exactly 5 tabs in order: `Réglages`, `Catégories`, `Drive`, `Favoris`, `Profil`, with `Drive` active by default; assert `TokenOnboardingModal` renders Drive `871043` when `!authenticated`.

- [ ] **Step 2: Implement `FloatingTabBar` (iOS 26 Liquid Glass Pill + `layoutId` spring)**
  Fixed floating pill (`rounded-full`, `backdrop-blur-[20px]`, `1px` hairline border, safe-area bottom padding), 5 tabs in exact order (`IconSettings`, `IconCategory`, `IconFolder`, `IconStar`, `IconUser`), spring capsule highlight reacting to `refresh_rate`.

- [ ] **Step 3: Implement `MobileHeader`, `TokenOnboardingModal`, `SearchSheet`, `TransferPill`, `AppOverlays`**
  Build compact sticky top bar (back button, truncated title, search trigger, view/filter triggers), full-height mobile `SearchSheet` with scope pills (`Tout`, `Dossier`, `Favoris`, `Corbeille`), compact floating `TransferPill` positioned above the tab bar, and Drive `871043` token onboarding screen.

- [ ] **Step 4: Run tests**
  Run: `npx vitest run src/__tests__/shell.test.tsx`
  Expected: PASS.

---

### Task 5: Drive, Favorites & Categories Views (Touch Grid/List + Mobile Action Sheets)

**Files:**
- Create: `src/components/FileCard.tsx`, `src/components/FileGrid.tsx`, `src/components/FileList.tsx`
- Create: `src/components/MobileFilterBar.tsx`
- Create: `src/components/MobileActionSheet.tsx`
- Create: `src/components/CategoryView.tsx`
- Create: `src/components/PromptModal.tsx`, `src/components/FolderPickerModal.tsx`, `src/components/FolderColorModal.tsx`, `src/components/ConfirmTrashModal.tsx`
- Test: `src/__tests__/files-and-actions.test.tsx`

**Interfaces:**
- Consumes: `useDriveStore`, `usePrefsStore`, `Drawer`, `Dialog`, `Button`, `Badge`, `Input`, `Skeleton`, `SegmentedControl`.
- Produces: Touch-optimized `FileGrid` (2-column mobile grid via `@tanstack/react-virtual`), `FileList` (≥56px touch rows), `MobileFilterBar` (sort/type/orientation/quality drawer + Grid/List switch), `MobileActionSheet` (Vaul bottom sheet for file/folder actions), `CategoryView` (category cards + cross-category toggle + create/edit/delete).

- [ ] **Step 1: Write unit tests for touch grid/list, long filename truncation & action sheet**
  Assert 2-column grid and list render items with `truncate` on long filenames, tapping `•••` opens `MobileActionSheet` with expected actions (Favori, Catégories, Renommer, Déplacer, Télécharger, Corbeille).

- [ ] **Step 2: Implement `FileCard`, `FileGrid`, `FileList`, `MobileFilterBar`**
  Adapt `Orvian APP` file cards and virtualized lists for 390px width: 2-column grid with `kdrive-thumb://` thumbnails, pastel category pills, `tabular-nums` file sizes, pull-to-refresh gesture, long-press / `•••` trigger, and multi-select mode bar above the floating tab bar.

- [ ] **Step 3: Implement `MobileActionSheet`, `CategoryView`, and mutation dialogs**
  Use Vaul `Drawer` for file actions, folder color picker, folder destination picker, and confirm trash; port `SortableCategoryStack` into a clean mobile `CategoryView` supporting single & multi-category cross-filtering.

- [ ] **Step 4: Run tests**
  Run: `npx vitest run src/__tests__/files-and-actions.test.tsx`
  Expected: PASS.

---

### Task 6: Profil Hub (Stockage, Corbeille, Récents) & Réglages View

**Files:**
- Create: `src/components/ProfileView.tsx`
- Create: `src/components/StorageView.tsx`
- Create: `src/components/SettingsView.tsx`
- Test: `src/__tests__/profile-and-settings.test.tsx`

**Interfaces:**
- Consumes: `useDriveStore`, `usePrefsStore`, `ThemeToggle`, `SegmentedControl`, `AnimatedNumber`, `Switch`, `Progress`, `Avatar`, `Badge`, `Separator`, `FileGrid`, `FileList`.
- Produces: `ProfileView` (profile summary + Drive `871043` storage bar + navigation cards to `Stockage`, `Corbeille`, `Récents`), `StorageView` (mobile analytics adapted from PC `StorageView`), `SettingsView` (ThemeToggle, Accent swatches, **120Hz / 60Hz** toggle, Grid/Metadata switches, Cache stats & clear, Sign out).

- [ ] **Step 1: Write unit tests for Profil sub-views & Settings 60Hz toggle**
  Assert `ProfileView` exposes `Stockage`, `Corbeille`, and `Récents` triggers; assert toggling `60Hz` in `SettingsView` updates `usePrefsStore` and sets `document.documentElement.dataset.fps = '60'`.

- [ ] **Step 2: Implement `ProfileView` & `StorageView`**
  Build clean grouped iOS 26 trays in `ProfileView`: user avatar/name/email, live Drive `871043` quota bar (`stripe-vivid-blue` + `tabular-nums`), and 3 tactile rows (`Récents`, `Stockage`, `Corbeille` with live `trashCount` badge) that push smoothly into their respective sub-views with a back button. Adapt `Orvian APP/src/components/StorageView.tsx` for 390px vertical layout.

- [ ] **Step 3: Implement `SettingsView`**
  Grouped iOS 26 settings trays: Apparence (`ThemeToggle` + accent colors), Performance & Fluidité (`SegmentedControl` for `120Hz ProMotion` / `60Hz Éco` with description), Affichage (default grid/list, card aspect, show size/date/categories/extension), Cache local (`AnimatedNumber` disk usage + Clear Cache button), Compte (Drive `871043` status + Déconnexion).

- [ ] **Step 4: Run tests**
  Run: `npx vitest run src/__tests__/profile-and-settings.test.tsx`
  Expected: PASS.

---

### Task 7: QuickLook Mobile Overlay (ImageViewer + Custom Native Apple VideoPlayer + Text Preview)

**Files:**
- Create: `src/lib/videoSupport.ts`
- Create: `src/components/VideoPlayer.tsx`
- Create: `src/components/ImageViewer.tsx`
- Create: `src/components/QuickLookModal.tsx`
- Create: `src/components/MediaActions.tsx`
- Test: `src/__tests__/video-and-quicklook.test.tsx`

**Interfaces:**
- Consumes: `useDriveStore`, `usePrefsStore`, `api.getQuicklookInfo`, `api.readTextPreview`, `Drawer`, `Slider`, `Button`, `Badge`.
- Produces: `isAppleNativeVideoSupported(name, mimeType)` returning `{ supported: boolean; reason?: string }`, custom `VideoPlayer` over `<video playsInline>` (no native controls), `ImageViewer`, `QuickLookModal`.

- [ ] **Step 1: Write unit tests for Apple native video format support & custom player fallback**
  Assert `.mp4`, `.mov`, `.m4v`, `.m3u8` return `supported: true`; assert `.mkv`, `.avi`, `.flv`, `.wmv`, `.ts`, `.ogv` return `supported: false` with reason; assert `VideoPlayer` renders custom controls (play/pause, speed, scrubber, no `controls` attribute on `<video>`) for `.mp4` and renders the Download / Open External fallback card for `.mkv`.

- [ ] **Step 2: Implement `src/lib/videoSupport.ts` & custom `VideoPlayer.tsx`**
  Render `<video playsInline preload="metadata">` (strictly without `controls`), driven by local `MediaProxy` URL. Build custom Liko touch HUD: tap to toggle HUD, double-tap left/right for `-10s/+10s` with spring ripple, bottom glass scrubber with buffered progress & `tabular-nums` timecode, play/pause, speed cycle (`0.5x–2x`), mute, fullscreen, prev/next, favorite & category pills. Handle unsupported containers and runtime `MEDIA_ERR_SRC_NOT_SUPPORTED` with the clean fallback card.

- [ ] **Step 3: Implement `ImageViewer.tsx`, `MediaActions.tsx`, and `QuickLookModal.tsx`**
  Full-screen touch QuickLook with swipe prev/next, double-tap zoom on images, text file preview, and download/share fallback for other formats.

- [ ] **Step 4: Run tests**
  Run: `npx vitest run src/__tests__/video-and-quicklook.test.tsx`
  Expected: PASS.

---

### Task 8: Wire `App.tsx`, Full Build, Live Mobile Testing (390 × 844) & Bug-Fix/Optimization Pass

**Files:**
- Create: `src/main.tsx`, `src/App.tsx`, `src/vite-env.d.ts`
- Test: `src/__tests__/app-integration.test.tsx`

**Interfaces:**
- Consumes: All views, overlays, stores, and Tauri events (`auth-required`, `folder-updated`, `special-view-updated`, `view-total-updated`, `video-meta-updated`).

- [ ] **Step 1: Wire `src/App.tsx` and `src/main.tsx`**
  Connect all 5 tabs (`settings`, `categories`, `drive`, `favorites`, `profile` with sub-views `storage`, `trash`, `recents`), `FloatingTabBar`, `SearchSheet`, `QuickLookModal`, `MobileActionSheet`, `TransferPill`, `TokenOnboardingModal`, Tauri event listeners, and `data-fps` / theme initialization.

- [ ] **Step 2: Run full test suite and production builds**
  Run: `cargo test --manifest-path src-tauri/Cargo.toml`
  Run: `npx vitest run`
  Run: `npm run build`
  Expected: All Rust tests, Vitest tests, TypeScript checks, and Vite production build PASS.

- [ ] **Step 3: Live Mobile Test (390 × 844) & Bug-Fix/Optimization Pass**
  Launch dev server and inspect the live app at `390 × 844` mobile viewport (plus verify `npm run tauri dev` boots cleanly on Windows). Check:
  - All 5 bottom tabs in exact order (`Réglages`, `Catégories`, `Drive`, `Favoris`, `Profil`)
  - Profil → Stockage, Corbeille, Récents transitions
  - Dark ↔ Light circular View Transition
  - 120Hz ↔ 60Hz toggle in Settings
  - Zero horizontal overflow (`document.documentElement.scrollWidth <= 390`)
  - Console errors = 0
  Fix any visual, layout, or runtime issues found and re-verify.
