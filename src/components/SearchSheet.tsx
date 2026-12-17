import { useEffect, useRef, useState } from 'react';
import { IconSearch, IconX } from '@tabler/icons-react';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { normalizeRefreshRate } from '@/lib/motion';
import type { SearchScope } from '@/stores/driveTypes';
import { useDriveStore } from '@/stores/driveStore';
import { usePrefsStore } from '@/stores/prefsStore';

interface SearchSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSearched: () => void;
}

const SCOPE_OPTIONS: { value: SearchScope; label: string }[] = [
  { value: 'all', label: 'Tout' },
  { value: 'folder', label: 'Dossier' },
  { value: 'favorites', label: 'Favoris' },
  { value: 'trash', label: 'Corbeille' },
];

export function SearchSheet({ open, onOpenChange, onSearched }: SearchSheetProps) {
  const searchQuery = useDriveStore((s) => s.searchQuery);
  const searchScope = useDriveStore((s) => s.searchScope);
  const setSearchScope = useDriveStore((s) => s.setSearchScope);
  const runRemoteSearch = useDriveStore((s) => s.runRemoteSearch);
  const clearSearch = useDriveStore((s) => s.clearSearch);
  const refreshRate = normalizeRefreshRate(usePrefsStore((s) => s.prefs.refresh_rate));

  const [draft, setDraft] = useState(searchQuery);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setDraft(searchQuery);
      window.setTimeout(() => inputRef.current?.focus(), 80);
    }
  }, [open, searchQuery]);

  const submit = () => {
    const q = draft.trim();
    if (!q) {
      clearSearch();
      onOpenChange(false);
      return;
    }
    void runRemoteSearch(q);
    onSearched();
    onOpenChange(false);
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>Rechercher dans kDrive</DrawerTitle>
        </DrawerHeader>
        <div className="flex flex-col gap-3 px-5 pb-6">
          <div className="relative">
            <IconSearch
              size={18}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted"
            />
            <Input
              ref={inputRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  submit();
                }
              }}
              placeholder="Nom de fichier, dossier, extension…"
              enterKeyHint="search"
              className="pl-10 pr-10"
            />
            {draft && (
              <button
                type="button"
                aria-label="Effacer la recherche"
                onClick={() => setDraft('')}
                className="hit-target focus-ring absolute right-2.5 top-1/2 -translate-y-1/2 flex size-7 items-center justify-center rounded-full bg-tray text-ink-secondary cursor-pointer"
              >
                <IconX size={14} />
              </button>
            )}
          </div>

          <SegmentedControl
            layoutId="liko-search-scope"
            options={SCOPE_OPTIONS}
            value={searchScope}
            onChange={(s) => setSearchScope(s)}
            refreshRate={refreshRate}
          />

          <button
            type="button"
            onClick={submit}
            className="mt-1 flex h-11 w-full items-center justify-center rounded-full bg-[var(--user-accent)] text-[14px] font-semibold text-white active:scale-[0.97] transition-transform cursor-pointer"
          >
            Lancer la recherche
          </button>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
