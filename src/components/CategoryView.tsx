import { memo, useEffect, useMemo, useState } from 'react';
import {
  IconArrowLeft,
  IconArrowRight,
  IconCheck,
  IconEdit,
  IconFilter,
  IconPlus,
  IconTag,
  IconTrash,
} from '@tabler/icons-react';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { accentTextInk, TAG_COLOR_CHOICES, TAG_COLOR_NAMES } from '@/lib/palette';
import { usePrefsStore } from '@/stores/prefsStore';
import type { Category } from '@/lib/tauri';

const ORDER_STORAGE_KEY = 'liko-category-order';

function loadSavedOrder(): number[] {
  try {
    const raw = localStorage.getItem(ORDER_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is number => typeof x === 'number') : [];
  } catch {
    return [];
  }
}

interface CategoryViewProps {
  categories: Category[];
  onOpenCategory: (id: number) => void;
  onOpenCrossCategories: (ids: number[]) => void;
  onCreateCategory: (name: string, color: string) => Promise<void>;
  onUpdateCategory: (id: number, name: string, color: string) => Promise<void>;
  onDeleteCategory: (id: number) => Promise<void>;
}

export const CategoryView = memo(function CategoryView({
  categories,
  onOpenCategory,
  onOpenCrossCategories,
  onCreateCategory,
  onUpdateCategory,
  onDeleteCategory,
}: CategoryViewProps) {
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [orderIds, setOrderIds] = useState<number[]>(() => loadSavedOrder());
  const [reordering, setReordering] = useState(false);

  const [drawerMode, setDrawerMode] = useState<
    { kind: 'create' } | { kind: 'edit'; cat: Category } | null
  >(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [name, setName] = useState('');
  const [color, setColor] = useState(TAG_COLOR_CHOICES[0]);
  const [saving, setSaving] = useState(false);
  const themePref = usePrefsStore((s) => s.prefs.theme);
  const dark =
    themePref === 'dark' ||
    (themePref === 'system' &&
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-color-scheme: dark)').matches));

  const orderedCategories = useMemo(() => {
    if (orderIds.length === 0) return categories;
    const rank = new Map(orderIds.map((id, idx) => [id, idx]));
    return [...categories].sort((a, b) => {
      const ra = rank.get(a.id) ?? Number.MAX_SAFE_INTEGER;
      const rb = rank.get(b.id) ?? Number.MAX_SAFE_INTEGER;
      return ra - rb;
    });
  }, [categories, orderIds]);

  useEffect(() => {
    try {
      if (orderIds.length > 0) {
        localStorage.setItem(ORDER_STORAGE_KEY, JSON.stringify(orderIds));
      }
    } catch {
      // ignore storage errors
    }
  }, [orderIds]);

  const moveCategory = (catId: number, delta: -1 | 1) => {
    const ids = orderedCategories.map((c) => c.id);
    const idx = ids.indexOf(catId);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= ids.length) return;
    const next = [...ids];
    [next[idx], next[target]] = [next[target], next[idx]];
    setOrderIds(next);
  };

  const toggleCross = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const openCreate = () => {
    setName('');
    setColor(TAG_COLOR_CHOICES[0]);
    setConfirmDelete(false);
    setDrawerMode({ kind: 'create' });
  };

  const openEdit = (cat: Category) => {
    setName(cat.name);
    setColor(cat.color || TAG_COLOR_CHOICES[0]);
    setConfirmDelete(false);
    setDrawerMode({ kind: 'edit', cat });
  };

  const handleSubmit = async () => {
    const trimmed = name.trim();
    if (!trimmed || !drawerMode) return;
    setSaving(true);
    try {
      if (drawerMode.kind === 'create') {
        await onCreateCategory(trimmed, color);
      } else {
        await onUpdateCategory(drawerMode.cat.id, trimmed, color);
      }
      setDrawerMode(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-3 px-3 pt-3 pb-28">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted tabular-data">
          {categories.length} catégorie{categories.length > 1 ? 's' : ''}
        </span>
        <div className="flex items-center gap-1.5">
          {categories.length > 1 && (
            <Button
              size="sm"
              variant={reordering ? 'accent' : 'secondary'}
              onClick={() => setReordering((r) => !r)}
            >
              {reordering ? 'Terminé' : 'Réorganiser'}
            </Button>
          )}
          <Button size="sm" variant="secondary" onClick={openCreate}>
            <IconPlus size={15} />
            Nouvelle
          </Button>
        </div>
      </div>

      {selectedIds.length >= 2 && (
        <div className="flex items-center justify-between gap-2 rounded-card border border-[var(--user-accent)]/30 bg-[var(--user-accent)]/10 px-3.5 py-2.5">
          <span className="text-[13px] font-medium text-ink tabular-data">
            {selectedIds.length} catégories sélectionnées
          </span>
          <Button
            size="sm"
            variant="accent"
            onClick={() => onOpenCrossCategories(selectedIds)}
          >
            <IconFilter size={14} />
            Croiser
          </Button>
        </div>
      )}

      {orderedCategories.length === 0 ? (
        <div className="flex min-h-[52dvh] flex-col items-center justify-center gap-3 pb-20 text-center text-ink-secondary">
          <div className="flex size-14 items-center justify-center rounded-md bg-tray border border-border-subtle text-ink-secondary">
            <IconTag size={26} stroke={1.65} />
          </div>
          <p className="text-[14px] font-medium">Aucune catégorie disponible.</p>
        </div>
      ) : (
        <div data-testid="category-grid" className="grid grid-cols-2 gap-2.5">
          {orderedCategories.map((cat, idx) => {
            const isSelected = selectedIds.includes(cat.id);
            const catChipBg = cat.color ? `${cat.color}22` : 'var(--accent-blue-muted)';
            const catInk = cat.color ? accentTextInk(cat.color, dark) : 'var(--user-accent-text)';
            return (
              <div
                key={cat.id}
                role="button"
                tabIndex={0}
                onClick={() => !reordering && onOpenCategory(cat.id)}
                onKeyDown={(e) => {
                  if (!reordering && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    onOpenCategory(cat.id);
                  }
                }}
                className="relative flex min-h-[104px] flex-col justify-between rounded-card border border-border-subtle bg-surface p-3 shadow-[var(--shadow-card)] transition-transform duration-[90ms] active:scale-[0.97] cursor-pointer overflow-hidden"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span
                    className="flex size-8 items-center justify-center rounded-control"
                    style={{ backgroundColor: catChipBg, color: catInk }}
                  >
                    <IconTag size={16} stroke={1.9} />
                  </span>

                  {reordering ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Déplacer ${cat.name} avant`}
                        disabled={idx === 0}
                        onClick={(e) => {
                          e.stopPropagation();
                          moveCategory(cat.id, -1);
                        }}
                        className="hit-target focus-ring flex size-7 items-center justify-center rounded-full bg-tray text-ink disabled:opacity-30 cursor-pointer"
                      >
                        <IconArrowLeft size={14} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Déplacer ${cat.name} après`}
                        disabled={idx === orderedCategories.length - 1}
                        onClick={(e) => {
                          e.stopPropagation();
                          moveCategory(cat.id, 1);
                        }}
                        className="hit-target focus-ring flex size-7 items-center justify-center rounded-full bg-tray text-ink disabled:opacity-30 cursor-pointer"
                      >
                        <IconArrowRight size={14} />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Sélectionner ${cat.name} pour croisement`}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleCross(cat.id);
                        }}
                        className={`hit-target focus-ring flex size-6 items-center justify-center rounded-[7px] border transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-transparent bg-[var(--user-accent)] text-white'
                            : 'border-border-default bg-tray'
                        }`}
                      >
                        {isSelected && <IconCheck size={13} stroke={2.4} />}
                      </button>
                      <button
                        type="button"
                        aria-label={`Modifier ${cat.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          openEdit(cat);
                        }}
                        className="hit-target focus-ring flex size-7 items-center justify-center rounded-full bg-tray text-ink-secondary active:text-ink cursor-pointer"
                      >
                        <IconEdit size={14} />
                      </button>
                    </div>
                  )}
                </div>

                <div className="mt-3 flex flex-col gap-0.5 min-w-0">
                  <span className="truncate text-[14px] font-semibold tracking-[-0.015em] text-ink">
                    {cat.name}
                  </span>
                  {typeof cat.user_uses === 'number' && (
                    <span className="text-[11px] text-ink-secondary tabular-data">
                      {cat.user_uses} élément{cat.user_uses > 1 ? 's' : ''}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Drawer open={drawerMode !== null} onOpenChange={(v) => !v && setDrawerMode(null)}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>
              {drawerMode?.kind === 'edit' ? 'Modifier la catégorie' : 'Nouvelle catégorie'}
            </DrawerTitle>
          </DrawerHeader>
          <div className="flex flex-col gap-4 px-5 pb-6">
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nom de la catégorie"
              enterKeyHint="done"
              onKeyDown={(e) => e.key === 'Enter' && void handleSubmit()}
            />
            <div className="flex items-center justify-between px-1.5 py-1">
              {TAG_COLOR_CHOICES.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Couleur ${TAG_COLOR_NAMES[c] ?? c}`}
                  onClick={() => setColor(c)}
                  className={`hit-target focus-ring size-9 rounded-full cursor-pointer transition-transform duration-[90ms] ${
                    color === c ? 'scale-105 ring-2 ring-ink ring-offset-2 ring-offset-surface' : ''
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
            <Button variant="accent" disabled={saving || !name.trim()} onClick={() => void handleSubmit()}>
              {drawerMode?.kind === 'edit' ? 'Enregistrer' : 'Créer la catégorie'}
            </Button>
            {drawerMode?.kind === 'edit' && (
              confirmDelete ? (
                <div className="flex gap-2">
                  <Button variant="secondary" className="flex-1" onClick={() => setConfirmDelete(false)}>
                    Annuler
                  </Button>
                  <Button
                    variant="destructive"
                    className="flex-1"
                    onClick={async () => {
                      await onDeleteCategory(drawerMode.cat.id);
                      setDrawerMode(null);
                    }}
                  >
                    Confirmer suppression
                  </Button>
                </div>
              ) : (
                <Button variant="destructive" onClick={() => setConfirmDelete(true)}>
                  <IconTrash size={16} />
                  Supprimer cette catégorie
                </Button>
              )
            )}
          </div>
        </DrawerContent>
      </Drawer>
    </div>
  );
});
