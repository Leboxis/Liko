# Système de design — Liko

Direction retenue : Liquid Glass iOS 26 raffiné, sur une base shadcn/ui (Radix + `cva`) et
des primitives animées de type Motion Primitives (`motion`). Les règles ci-dessous sont
celles appliquées dans `src/styles/tokens.css`, `src/styles/app.css` et `src/lib/palette.ts` ;
toute nouvelle vue doit s'y conformer plutôt que d'introduire une couleur en dur.

## 1. Couleurs

Les composants ne doivent plus contenir de valeur hexadécimale. Tout passe par un token de
`tokens.css`, exposé à Tailwind via `@theme inline`.

| Famille | Tokens | Usage |
|---|---|---|
| Surfaces | `bg-canvas`, `bg-surface`, `bg-tray`, `bg-input`, `bg-sidebar` | plans de l'app |
| Encres | `text-ink`, `text-ink-secondary`, `text-ink-muted` | texte principal / secondaire / légende |
| Statut | `text-danger`, `bg-danger-soft`, `border-danger-border`, `text-success` | erreurs, actions destructives |
| Favoris | `text-star` (sur surface), `text-star-media` (sur vignette sombre) | étoile de favori |
| Média | `bg-media`, `text-media-ink` | lecteur vidéo, QuickLook |
| Code | `bg-code`, `text-code-ink`, `border-code-border` | éditeur texte QuickLook |
| Badges | `--badge-*-bg` / `--badge-*-ink` | pastilles sémantiques colorées |

Palettes partagées, hors CSS : `ACCENT_PRESETS`, `TAG_COLOR_CHOICES`,
`FOLDER_COLOR_CHOICES`, `FILE_TYPE_COLORS` dans `src/lib/palette.ts`.

## 2. Contraste (WCAG AA)

Mesuré en lumière relative, seuil 4,5:1 pour le texte et 3:1 pour les icônes.

| Paire | Ratio |
|---|---|
| `--ink-muted` sur `--bg-surface` | 5,44:1 |
| `--ink-muted` sur `--bg-tray` (pire cas clair) | 4,62:1 |
| `--ink-secondary` sur `--bg-canvas` | 6,42:1 |
| `--danger` sur `--danger-soft` | 5,02:1 |
| `--star` sur `--bg-surface` | 4,73:1 |
| Badges clairs (ambre → pourpre) | 5,16 à 6,49:1 |
| Badges sombres | 7,65 à 9,80:1 |

Deux valeurs sont calculées au runtime par `applyThemeAndAccent` :

- `--user-accent-ink` — encre à poser **sur** l'accent, blanc ou `#111113` selon la
  luminance ; utilisée par les boutons remplis d'accent (`text-[var(--user-accent-ink)]`).
- `--user-accent-text` — accent assombri (ou éclairci en sombre) jusqu'à 4,5:1 sur le canvas ;
  utilisée dès que l'accent sert de **couleur de texte** (libellé d'onglet actif, ligne de menu).

Les icônes d'accent gardent `--user-accent` brut : le seuil applicable est 3:1.

## 3. Rayons et typographie

Échelle : `rounded-chip` 8, `rounded-control` 10, `rounded-sm` 12, `rounded-squircle` 14,
`rounded-card` 16, `rounded-md` 18, `rounded-sheet` 20, `rounded-xl` 22, `rounded-drawer` 24,
`rounded-shell` 24, `rounded-pill`. Les valeurs optiques 4/5/7 px restent en dur sur les
éléments de moins de 24 px.

Interdits : libellés sous 9,5 px. Cartes et lignes de liste sont à 12 px minimum pour le nom
du fichier, 10 px pour la taille, 9,5 px pour les pastilles d'extension et de qualité.
`tabular-data` reste obligatoire sur tout chiffre (tailles, durées, compteurs).

## 4. Cibles tactiles et focus

- `.hit-target` porte la zone de clic à 44 pt via `::after` ; `.hit-target-sm` à 36 pt, réservé
  aux vignettes de grille où 44 pt empiéterait sur la carte.
- Toute zone interactive non native (`role="button"`, retours de liste, pastilles de couleur,
  curseur de volume) porte `.focus-ring` : contour 2 px `--user-accent`, offset 2 px.
- `outline-none` sans anneau de remplacement est proscrit.

## 5. Mouvement

- `prefers-reduced-motion` neutralise les durées globalement et désactive les `active:scale`
  (sélecteur `[class*='active:scale']`), en plus des gardes `useReducedMotion` des composants.
- Pressions à 90 ms (`--dur-press`), popovers à 180 ms, thème à 220 ms.
- Le thème s'anime par `View Transition` circulaire depuis le bouton, sautée si mouvement réduit.

## 6. Primitives

| Primitive | Rôle |
|---|---|
| `ui/button.tsx` | variantes `default`, `accent`, `secondary`, `outline`, `ghost`, `destructive` |
| `ui/toast.tsx` | surface de notification (`neutral`/`danger`/`cta`, `aria-live` assertif en erreur) |
| `ui/spinner.tsx` | indicateur unique, `role="status"`, arrêté en mouvement réduit |
| `ui/drawer.tsx` | `vaul`, poignée + fermeture 44 pt |
| `ui/segmented-control.tsx` | pill animée par `layoutId` |
| `ui/slider.tsx`, `ui/switch.tsx`, `ui/input.tsx` | contrôles de formulaire, anneau de focus |

## 7. Ajouter une couleur

1. Ajouter la paire (clair + sombre) dans `tokens.css`.
2. L'exposer dans `@theme inline` si elle doit devenir une classe Tailwind.
3. Vérifier le ratio avec `contrastRatio` de `src/lib/palette.ts` — la suite de tests
   `src/__tests__/design-system.test.tsx` verrouille le contrat sur les accents.
