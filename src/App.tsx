import { Suspense, lazy, startTransition, useCallback, useEffect, useMemo, useState } from 'react';
import { listen } from '@tauri-apps/api/event';
import { open as openDialog } from '@tauri-apps/plugin-dialog';
import { IconFolderPlus, IconPlus, IconUpload } from '@tabler/icons-react';
import { motion, useReducedMotion } from 'motion/react';
import { ApiErrorToast, UndoToast } from '@/components/AppOverlays';
import { BulkActionBar } from '@/components/BulkActionBar';
import { CategoryView } from '@/components/CategoryView';
import {
  ConfirmDuplicateUploadModal,
  ConfirmTrashModal,
  FolderColorModal,
  FolderPickerModal,
  PromptModal,
} from '@/components/FileDialogs';
import { FileGrid } from '@/components/FileGrid';
import { FileList } from '@/components/FileList';
import { FloatingTabBar, type MobileTab } from '@/components/FloatingTabBar';
import { MobileActionSheet } from '@/components/MobileActionSheet';
import { MobileBreadcrumb } from '@/components/MobileBreadcrumb';
import { MobileFilterBar } from '@/components/MobileFilterBar';
import { MobileHeader } from '@/components/MobileHeader';
import { PinnedSpacesBar } from '@/components/PinnedSpacesBar';
import { ProfileView, type ProfileSubView } from '@/components/ProfileView';
import { SearchSheet } from '@/components/SearchSheet';
import { SettingsView } from '@/components/SettingsView';
import { TokenOnboardingModal } from '@/components/TokenOnboardingModal';
import { createTransferAggregator } from '@/lib/transferAggregator';
import { TransferPill } from '@/components/TransferPill';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { getTransition, normalizeRefreshRate } from '@/lib/motion';
import { api, type FileItem, type VideoMeta, type ViewTotalSummary } from '@/lib/tauri';
import { classifyFileFilterType, classifyVideoQuality, useDriveStore } from '@/stores/driveStore';
import { usePrefsStore } from '@/stores/prefsStore';

const QuickLookModal = lazy(() =>
  import('@/components/QuickLookModal').then((m) => ({ default: m.QuickLookModal })),
);
const StorageView = lazy(() =>
  import('@/components/StorageView').then((m) => ({ default: m.StorageView })),
);

const EMPTY_ORIENTATIONS: Record<number, 'landscape' | 'portrait' | 'square'> = {};
const EMPTY_VIDEO_META: Record<number, VideoMeta> = {};

function newTransferId(prefix: string): string {
  const rnd =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${rnd}`;
}

function baseName(p: string): string {
  const parts = p.replace(/\\/g, '/').split('/').filter(Boolean);
  return parts[parts.length - 1] || p;
}

function toErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export default function App() {
  const authenticated = useDriveStore((s) => s.authenticated);
  const authChecked = useDriveStore((s) => s.authChecked);
  const view = useDriveStore((s) => s.view);
  const items = useDriveStore((s) => s.items);
  const categories = useDriveStore((s) => s.categories);
  const activeCategoryId = useDriveStore((s) => s.activeCategoryId);
  const activeCategoryIds = useDriveStore((s) => s.activeCategoryIds);
  const breadcrumbs = useDriveStore((s) => s.breadcrumbs);
  const trashBreadcrumbs = useDriveStore((s) => s.trashBreadcrumbs);
  const trashCount = useDriveStore((s) => s.trashCount);
  const rootFolder = useDriveStore((s) => s.rootFolder);
  const loading = useDriveStore((s) => s.loading);
  const loadingMore = useDriveStore((s) => s.loadingMore);
  const hasMore = useDriveStore((s) => s.hasMore);
  const viewMode = useDriveStore((s) => s.viewMode);
  const sortBy = useDriveStore((s) => s.sortBy);
  const fileTypeFilter = useDriveStore((s) => s.fileTypeFilter);
  const videoOrientationFilter = useDriveStore((s) => s.videoOrientationFilter);
  const videoQualityFilter = useDriveStore((s) => s.videoQualityFilter);
  const videoOrientations = useDriveStore((s) =>
    s.videoOrientationFilter === 'all' ? EMPTY_ORIENTATIONS : s.videoOrientations,
  );
  const videoMetaForFilter = useDriveStore((s) =>
    s.videoQualityFilter === 'all' ? EMPTY_VIDEO_META : s.videoMeta,
  );
  const videoMeta = useDriveStore((s) => s.videoMeta);
  const searchQuery = useDriveStore((s) => s.searchQuery);
  const quickLookId = useDriveStore((s) => s.quickLookId);
  const quickLookAdHoc = useDriveStore((s) => s.quickLookAdHoc);
  const pickingRandom = useDriveStore((s) => s.pickingRandom);
  const selectedIds = useDriveStore((s) => s.selectedIds);

  const bootstrap = useDriveStore((s) => s.bootstrap);
  const setAuthenticated = useDriveStore((s) => s.setAuthenticated);
  const openFolder = useDriveStore((s) => s.openFolder);
  const navigateBreadcrumb = useDriveStore((s) => s.navigateBreadcrumb);
  const openSpecialView = useDriveStore((s) => s.openSpecialView);
  const openCrossCategories = useDriveStore((s) => s.openCrossCategories);
  const openTrashFolder = useDriveStore((s) => s.openTrashFolder);
  const navigateTrashBreadcrumb = useDriveStore((s) => s.navigateTrashBreadcrumb);
  const goUp = useDriveStore((s) => s.goUp);
  const loadMore = useDriveStore((s) => s.loadMore);
  const refreshCurrent = useDriveStore((s) => s.refreshCurrent);
  const setViewMode = useDriveStore((s) => s.setViewMode);
  const openQuickLook = useDriveStore((s) => s.openQuickLook);
  const openRandomMedia = useDriveStore((s) => s.openRandomMedia);
  const clearSearch = useDriveStore((s) => s.clearSearch);
  const createCategory = useDriveStore((s) => s.createCategory);
  const updateCategory = useDriveStore((s) => s.updateCategory);
  const deleteCategory = useDriveStore((s) => s.deleteCategory);
  const emptyTrash = useDriveStore((s) => s.emptyTrash);
  const toggleSelect = useDriveStore((s) => s.toggleSelect);
  const selectAll = useDriveStore((s) => s.selectAll);
  const clearSelection = useDriveStore((s) => s.clearSelection);
  const resolveVisibleVideoOrientations = useDriveStore((s) => s.resolveVisibleVideoOrientations);
  const fetchVideoMetadata = useDriveStore((s) => s.fetchVideoMetadata);
  const startOptimisticTransfer = useDriveStore((s) => s.startOptimisticTransfer);
  const dispatchTransferEvent = useDriveStore((s) => s.handleTransferEvent);
  const handleTransferEvent = useMemo(
    () => createTransferAggregator(dispatchTransferEvent),
    [dispatchTransferEvent],
  );

  const rawRefreshRate = usePrefsStore((s) => s.prefs.refresh_rate);
  const showSize = usePrefsStore((s) => s.prefs.show_size);
  const showCategories = usePrefsStore((s) => s.prefs.show_categories);
  const showExtension = usePrefsStore((s) => s.prefs.show_extension);
  const cardAspect = usePrefsStore((s) => s.prefs.card_aspect);
  const pinnedSpaces = usePrefsStore((s) => s.pinnedSpaces);
  const loadPrefs = usePrefsStore((s) => s.loadPrefs);
  const pinFolder = usePrefsStore((s) => s.pinFolder);
  const unpinFolder = usePrefsStore((s) => s.unpinFolder);

  const refreshRate = normalizeRefreshRate(rawRefreshRate);
  const reduced = useReducedMotion();
  const pageTransition = useMemo(
    () => getTransition(refreshRate, 'page', reduced),
    [refreshRate, reduced],
  );

  const [activeTab, setActiveTab] = useState<MobileTab>('drive');
  const [profileSubView, setProfileSubView] = useState<ProfileSubView>('hub');
  const [selectMode, setSelectMode] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [createMenuOpen, setCreateMenuOpen] = useState(false);
  const [actionItem, setActionItem] = useState<FileItem | null>(null);
  const [promptModal, setPromptModal] = useState<
    { mode: 'new-folder' } | { mode: 'rename'; item: FileItem } | null
  >(null);
  const [colorFolder, setColorFolder] = useState<FileItem | null>(null);
  const [folderPicker, setFolderPicker] = useState<{ mode: 'move' | 'copy'; ids: number[] } | null>(
    null,
  );
  const [pendingTrash, setPendingTrash] = useState<{ ids: number[]; permanent: boolean } | null>(
    null,
  );
  const [confirmEmptyTrash, setConfirmEmptyTrash] = useState(false);
  const [pendingDuplicateUpload, setPendingDuplicateUpload] = useState<{
    destId: number;
    targetFolderName: string;
    allPaths: string[];
    nonDuplicatePaths: string[];
    duplicateNames: string[];
  } | null>(null);

  const isSelecting = selectMode || selectedIds.size > 0;

  useEffect(() => {
    void loadPrefs();
    void bootstrap();
  }, [bootstrap, loadPrefs]);

  useEffect(() => {
    if (videoOrientationFilter !== 'all') {
      void resolveVisibleVideoOrientations();
    }
  }, [items, videoOrientationFilter, resolveVisibleVideoOrientations]);

  useEffect(() => {
    if (videoQualityFilter !== 'all') {
      const ids = items.filter((i) => classifyFileFilterType(i) === 'video').map((i) => i.id);
      if (ids.length > 0) void fetchVideoMetadata(ids);
    }
  }, [items, videoQualityFilter, fetchVideoMetadata]);

  useEffect(() => {
    let disposed = false;
    const unlisteners: (() => void)[] = [];
    const register = (p: Promise<() => void>) => {
      void p
        .then((u) => {
          if (disposed) u();
          else unlisteners.push(u);
        })
        .catch(() => {});
    };

    register(listen('auth-required', () => setAuthenticated(false)));
    register(
      listen<number>('folder-updated', (ev) => {
        const st = useDriveStore.getState();
        const curDir = st.breadcrumbs.at(-1)?.id ?? 1;
        if (st.view === 'drive' && ev.payload === curDir) {
          void api
            .getCachedFolder(curDir, st.sortBy, st.sortDir)
            .then((page) => {
              if (page?.files) {
                useDriveStore
                  .getState()
                  .applyCachedFolder(curDir, page.files, {
                    sortBy: st.sortBy,
                    sortDir: st.sortDir,
                  }, { cursor: page.cursor ?? null, hasMore: Boolean(page.has_more) });
              }
            })
            .catch(() => {});
        }
      }),
    );
    register(
      listen<ViewTotalSummary>('view-total-updated', (ev) => {
        if (ev.payload) useDriveStore.getState().applyViewTotal(ev.payload);
      }),
    );
    register(
      listen<{ file_id: number; meta: VideoMeta }>('video-meta-updated', (ev) => {
        if (ev.payload?.meta) {
          useDriveStore.getState().applyVideoMeta(ev.payload.file_id, ev.payload.meta);
        }
      }),
    );

    return () => {
      disposed = true;
      unlisteners.forEach((u) => u());
    };
  }, [setAuthenticated]);

  const visibleItems = useMemo(() => {
    const hasType = fileTypeFilter !== 'all';
    const hasOrient = videoOrientationFilter !== 'all';
    const hasQuality = videoQualityFilter !== 'all';
    if (!hasType && !hasOrient && !hasQuality) return items;
    return items.filter((item) => {
      const itemType = classifyFileFilterType(item);
      if (hasOrient) {
        if (itemType !== 'video') return false;
        if (videoOrientations[item.id] !== videoOrientationFilter) return false;
      }
      if (hasQuality) {
        if (itemType !== 'video') return false;
        if (classifyVideoQuality(videoMetaForFilter[item.id]) !== videoQualityFilter) return false;
      }
      if (hasType && itemType !== fileTypeFilter) return false;
      return true;
    });
  }, [
    items,
    fileTypeFilter,
    videoOrientationFilter,
    videoOrientations,
    videoQualityFilter,
    videoMetaForFilter,
  ]);

  const exitSelectMode = useCallback(() => {
    setSelectMode(false);
    clearSelection();
  }, [clearSelection]);

  const handleSelectTab = useCallback(
    (tab: MobileTab) => {
      exitSelectMode();
      const wasAlreadyDrive = activeTab === 'drive';
      startTransition(() => {
        setActiveTab(tab);
        if (tab === 'profile') setProfileSubView('hub');
      });
      if (tab === 'drive') {
        const st = useDriveStore.getState();
        if (wasAlreadyDrive && st.view === 'drive' && st.breadcrumbs.length > 1) {
          void openFolder(st.rootFolder.id, st.rootFolder.name, false, true);
        } else if (st.view !== 'drive' || st.folderOrigin !== null) {
          const cur = st.breadcrumbs.at(-1);
          const target =
            cur && cur.id > 0 && st.folderOrigin == null ? cur : st.rootFolder;
          void openFolder(target.id, target.name, false, true);
        }
      } else if (tab === 'favorites') {
        void openSpecialView('favorites');
      } else if (tab === 'categories') {
        void openSpecialView('categories', null);
      } else if (tab === 'recents') {
        void openSpecialView('recents');
      }
    },
    [activeTab, exitSelectMode, openFolder, openSpecialView],
  );

  const runMutation = useCallback(async (label: string, run: () => Promise<unknown>) => {
    try {
      await run();
    } catch (err) {
      const st = useDriveStore.getState();
      st.setApiError({ message: `${label} : ${toErrorMessage(err)}` });
      await st.refreshAfterMutation().catch(() => {});
    }
  }, []);

  const handleOpenSearch = useCallback(() => setSearchOpen(true), []);
  const handleOpenFilters = useCallback(() => setFilterOpen(true), []);
  const handleToggleViewMode = useCallback(() => {
    const cur = useDriveStore.getState().viewMode;
    setViewMode(cur === 'grid' ? 'list' : 'grid');
  }, [setViewMode]);
  const handleEndReached = useCallback(() => {
    void loadMore();
  }, [loadMore]);
  const handleRefresh = useCallback(() => {
    void refreshCurrent();
  }, [refreshCurrent]);
  const prefetchFolder = useDriveStore((s) => s.prefetchFolder);
  const handlePrefetchFolder = useCallback(
    (id: number) => prefetchFolder(id),
    [prefetchFolder],
  );
  const handleToggleSelectMode = useCallback(() => {
    if (selectMode) clearSelection();
    setSelectMode(!selectMode);
  }, [clearSelection, selectMode]);
  const handleRandomMedia = useCallback(() => {
    void openRandomMedia();
  }, [openRandomMedia]);

  const handleOpenProfileSub = useCallback(
    (sub: Exclude<ProfileSubView, 'hub'>) => {
      exitSelectMode();
      setProfileSubView(sub);
      if (sub === 'trash') void openSpecialView('trash');
    },
    [exitSelectMode, openSpecialView],
  );

  const inTrash = activeTab === 'profile' && profileSubView === 'trash';

  const handleOpenItem = useCallback(
    (item: FileItem) => {
      if (item.type === 'dir') {
        if (inTrash) {
          void openTrashFolder(item.id, item.name);
        } else {
          setActiveTab('drive');
          void openFolder(item.id, item.name);
        }
        return;
      }
      openQuickLook(item.id);
    },
    [inTrash, openFolder, openQuickLook, openTrashFolder],
  );

  const handleOpenPinned = useCallback(
    (folderId: number, label: string) => {
      setActiveTab('drive');
      void openFolder(folderId, label);
    },
    [openFolder],
  );

  const handleToggleFavorite = useCallback((item: FileItem) => {
    const next = !item.is_favorite;
    useDriveStore.getState().optimisticFavorite([item.id], next);
    void api.toggleFavorite(item.id, next).catch((err) => {
      useDriveStore.getState().setApiError({ message: toErrorMessage(err) });
      void useDriveStore.getState().refreshAfterMutation();
    });
  }, []);

  const handleToggleCategory = useCallback(
    (item: FileItem, categoryId: number, assign: boolean) => {
      useDriveStore.getState().optimisticCategory([item.id], categoryId, assign);
      void api.setItemCategory(item.id, categoryId, assign).catch((err) => {
        useDriveStore.getState().setApiError({ message: toErrorMessage(err) });
        void useDriveStore.getState().refreshAfterMutation();
      });
    },
    [],
  );

  const handleDownload = useCallback(
    (item: FileItem) => {
      const txId = newTransferId('dl');
      startOptimisticTransfer(txId, item.name, 'download', { fileId: item.id, inTrash });
      void api
        .downloadItems(txId, [[item.id, item.name, item.type === 'dir']], handleTransferEvent)
        .catch((err) => useDriveStore.getState().failTransfer(txId, toErrorMessage(err)));
    },
    [handleTransferEvent, inTrash, startOptimisticTransfer],
  );

  const handleOpenExternal = useCallback(
    (item: FileItem) => {
      const txId = newTransferId('open');
      startOptimisticTransfer(txId, item.name, 'download', { fileId: item.id, inTrash });
      void api
        .downloadAndOpen(txId, item.id, item.name, handleTransferEvent)
        .catch((err) => useDriveStore.getState().failTransfer(txId, toErrorMessage(err)));
    },
    [handleTransferEvent, inTrash, startOptimisticTransfer],
  );

  const executeUpload = useCallback((paths: string[], destId: number) => {
    if (paths.length === 0) return;
    const st = useDriveStore.getState();
    const txId = newTransferId('up');
    const firstName = baseName(paths[0]) || 'Importation';
    st.startOptimisticTransfer(txId, firstName, 'upload', { localPaths: paths });
    void api
      .uploadLocalPaths(txId, paths, destId, st.handleTransferEvent)
      .then(() => useDriveStore.getState().refreshAfterMutation())
      .catch((err) => useDriveStore.getState().failTransfer(txId, toErrorMessage(err)));
  }, []);

  const handleImportFiles = useCallback(async () => {
    setCreateMenuOpen(false);
    try {
      const selected = await openDialog({ multiple: true, directory: false });
      if (!selected) return;
      const paths = Array.isArray(selected) ? selected : [selected];
      if (paths.length === 0) return;
      const st = useDriveStore.getState();
      const destId = st.breadcrumbs.at(-1)?.id ?? st.rootFolder.id;
      const targetFolderName = st.breadcrumbs.at(-1)?.name ?? st.rootFolder.name;

      const existingNames = new Set(st.items.map((i) => i.name.trim().toLowerCase()));
      const duplicateNames: string[] = [];
      const nonDuplicatePaths: string[] = [];
      for (const p of paths) {
        const name = baseName(p);
        if (existingNames.has(name.trim().toLowerCase())) duplicateNames.push(name);
        else nonDuplicatePaths.push(p);
      }

      if (duplicateNames.length > 0) {
        setPendingDuplicateUpload({
          destId,
          targetFolderName,
          allPaths: paths,
          nonDuplicatePaths,
          duplicateNames,
        });
        return;
      }

      executeUpload(paths, destId);
    } catch (err) {
      useDriveStore.getState().setApiError({ message: toErrorMessage(err) });
    }
  }, [executeUpload]);

  const selectedArray = useMemo(() => Array.from(selectedIds), [selectedIds]);

  const quickLookItem = useMemo(() => {
    if (quickLookId == null) return null;
    const found = visibleItems.find((i) => i.id === quickLookId) ?? items.find((i) => i.id === quickLookId);
    if (found) return found;
    if (quickLookAdHoc && quickLookAdHoc.id === quickLookId) return quickLookAdHoc;
    return null;
  }, [items, visibleItems, quickLookId, quickLookAdHoc]);

  // Header metadata per tab / sub-view
  const isSearchActive = activeTab === 'drive' && view === 'search';
  const isCategoryDrill =
    activeTab === 'categories' && (activeCategoryId != null || activeCategoryIds.length > 0);

  let headerTitle = 'Drive';
  let headerSubtitle: string | undefined;
  let canGoBack = false;
  let onBack: (() => void) | undefined;

  if (activeTab === 'categories') {
    if (isCategoryDrill) {
      const activeCat = categories.find((c) => c.id === activeCategoryId);
      headerTitle =
        activeCategoryIds.length > 1
          ? `${activeCategoryIds.length} catégories`
          : activeCat?.name || 'Catégorie';
      headerSubtitle = `${visibleItems.length} élément(s)`;
      canGoBack = true;
      onBack = () => void openSpecialView('categories', null);
    } else {
      headerTitle = 'Catégories';
      headerSubtitle = `${categories.length} catégorie(s)`;
    }
  } else if (activeTab === 'favorites') {
    headerTitle = 'Favoris';
    headerSubtitle = `${visibleItems.length} élément(s)`;
  } else if (activeTab === 'recents') {
    headerTitle = 'Récents';
    headerSubtitle = `${visibleItems.length} élément(s)`;
  } else if (activeTab === 'profile') {
    if (profileSubView === 'hub') {
      headerTitle = 'Profil';
      headerSubtitle = undefined;
    } else if (profileSubView === 'storage') {
      headerTitle = 'Stockage';
      canGoBack = true;
      onBack = () => setProfileSubView('hub');
    } else if (profileSubView === 'settings') {
      headerTitle = 'Réglages';
      headerSubtitle = refreshRate === '120hz' ? '120Hz Fluide' : '60Hz Éco';
      canGoBack = true;
      onBack = () => setProfileSubView('hub');
    } else if (profileSubView === 'trash') {
      headerTitle =
        trashBreadcrumbs.length > 1
          ? trashBreadcrumbs[trashBreadcrumbs.length - 1].name
          : 'Corbeille';
      headerSubtitle = `${visibleItems.length} élément(s)`;
      canGoBack = true;
      onBack = () => {
        if (trashBreadcrumbs.length > 1) {
          void navigateTrashBreadcrumb(trashBreadcrumbs.length - 2);
        } else {
          setProfileSubView('hub');
        }
      };
    }
  } else if (isSearchActive) {
    headerTitle = `« ${searchQuery} »`;
    headerSubtitle = `${visibleItems.length} résultat(s)`;
    canGoBack = true;
    onBack = () => clearSearch();
  } else {
    headerTitle = breadcrumbs.at(-1)?.name ?? rootFolder.name ?? 'Drive';
    headerSubtitle = `${visibleItems.length} élément(s)`;
    canGoBack = breadcrumbs.length > 1;
    onBack = () => void goUp();
  }

  const showFileControls =
    activeTab === 'drive' ||
    activeTab === 'favorites' ||
    activeTab === 'recents' ||
    isCategoryDrill ||
    (activeTab === 'profile' && profileSubView === 'trash');

  const hasActiveFilters =
    sortBy !== 'default' ||
    fileTypeFilter !== 'all' ||
    videoOrientationFilter !== 'all' ||
    videoQualityFilter !== 'all';

  const currentFolderId = breadcrumbs.at(-1)?.id;
  const isActionItemPinned = actionItem
    ? pinnedSpaces.some((s) => s.folder_id === actionItem.id)
    : false;

  const renderFiles = (
    emptyLabel: string,
    emptyKind: 'drive' | 'favorites' | 'trash' | 'recents' | 'search' = 'drive',
  ) =>
    viewMode === 'grid' ? (
      <FileGrid
        items={visibleItems}
        categories={categories}
        videoMeta={videoMeta}
        loading={loading}
        loadingMore={loadingMore}
        hasMore={hasMore}
        inTrash={inTrash}
        showSize={showSize}
        showCategories={showCategories}
        showExtension={showExtension}
        aspect={cardAspect}
        selecting={isSelecting}
        selectedIds={selectedIds}
        emptyLabel={emptyLabel}
        emptyKind={emptyKind}
        onOpen={handleOpenItem}
        onOpenActions={setActionItem}
        onToggleSelect={toggleSelect}
        onEndReached={handleEndReached}
        onPrefetch={handlePrefetchFolder}
        onRefresh={handleRefresh}
      />
    ) : (
      <FileList
        items={visibleItems}
        categories={categories}
        loading={loading}
        loadingMore={loadingMore}
        hasMore={hasMore}
        inTrash={inTrash}
        showSize={showSize}
        showCategories={showCategories}
        selecting={isSelecting}
        selectedIds={selectedIds}
        emptyLabel={emptyLabel}
        emptyKind={emptyKind}
        onOpen={handleOpenItem}
        onOpenActions={setActionItem}
        onToggleSelect={toggleSelect}
        onEndReached={handleEndReached}
        onPrefetch={handlePrefetchFolder}
        onRefresh={handleRefresh}
      />
    );

  const pageKey =
    activeTab === 'profile'
      ? `profile:${profileSubView}`
      : activeTab === 'categories'
        ? `categories:${activeCategoryId ?? activeCategoryIds.join(',')}`
        : activeTab;

  return (
    <div
      data-testid="liko-mobile-shell"
      className="liko-ambient relative flex h-[100dvh] w-full flex-col overflow-hidden bg-canvas text-ink"
    >
      <MobileHeader
        title={headerTitle}
        subtitle={headerSubtitle}
        canGoBack={canGoBack}
        onBack={onBack}
        showSearch={showFileControls}
        onOpenSearch={handleOpenSearch}
        viewMode={showFileControls ? viewMode : undefined}
        onToggleViewMode={showFileControls ? handleToggleViewMode : undefined}
        hasActiveFilters={hasActiveFilters}
        onOpenFilters={showFileControls ? handleOpenFilters : undefined}
        onRandomMedia={showFileControls && !inTrash ? handleRandomMedia : undefined}
        pickingRandom={pickingRandom}
        selecting={isSelecting}
        onToggleSelectMode={showFileControls ? handleToggleSelectMode : undefined}
        onEmptyTrash={inTrash && visibleItems.length > 0 ? () => setConfirmEmptyTrash(true) : undefined}
      />

      <main className="scroll-contain relative flex-1 min-h-0">
        {showFileControls && hasActiveFilters && (
          <div className="px-3 pt-2">
            <button
              type="button"
              onClick={handleOpenFilters}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--user-accent)]/14 border border-[var(--user-accent)]/32 px-3 py-1.5 text-[12px] font-medium text-[var(--user-accent)] active:scale-[0.97] transition-transform cursor-pointer"
            >
              <span className="size-1.5 rounded-full bg-[var(--user-accent)]" />
              Filtres actifs
            </button>
          </div>
        )}
        {activeTab === 'drive' && !isSearchActive && (
          <>
            <PinnedSpacesBar
              spaces={pinnedSpaces}
              activeFolderId={currentFolderId}
              onOpenFolder={handleOpenPinned}
              onUnpin={(id) => void unpinFolder(id)}
            />
            <MobileBreadcrumb
              crumbs={breadcrumbs}
              onNavigate={(idx) => void navigateBreadcrumb(idx)}
            />
          </>
        )}
        {inTrash && (
          <MobileBreadcrumb
            crumbs={trashBreadcrumbs}
            onNavigate={(idx) => void navigateTrashBreadcrumb(idx)}
          />
        )}

        <motion.div
          key={pageKey}
          initial={{ opacity: 0.72, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={pageTransition}
          className="min-h-full"
        >
          {activeTab === 'categories' &&
            (isCategoryDrill ? (
              renderFiles('Aucun fichier dans cette catégorie')
            ) : (
              <CategoryView
                categories={categories}
                onOpenCategory={(id) => void openSpecialView('categories', id)}
                onOpenCrossCategories={(ids) => void openCrossCategories(ids)}
                onCreateCategory={async (n, c) => {
                  await createCategory(n, c);
                }}
                onUpdateCategory={async (id, n, c) => {
                  await updateCategory(id, n, c);
                }}
                onDeleteCategory={async (id) => {
                  await deleteCategory(id);
                }}
              />
            ))}
          {activeTab === 'drive' &&
            renderFiles(isSearchActive ? 'Aucun résultat' : 'Dossier vide', isSearchActive ? 'search' : 'drive')}
          {activeTab === 'favorites' && renderFiles('Aucun favori pour le moment', 'favorites')}
          {activeTab === 'recents' && renderFiles('Aucun fichier récent', 'recents')}
          {activeTab === 'profile' && profileSubView === 'hub' && (
            <ProfileView onOpenSubView={handleOpenProfileSub} />
          )}
          {activeTab === 'profile' && profileSubView === 'storage' && (
            <Suspense fallback={null}>
              <StorageView onOpenItem={handleOpenItem} />
            </Suspense>
          )}
          {activeTab === 'profile' && profileSubView === 'settings' && <SettingsView />}
          {activeTab === 'profile' &&
            profileSubView === 'trash' &&
            renderFiles('La corbeille est vide', 'trash')}
        </motion.div>
      </main>

      {/* Floating + Action Button on Drive tab */}
      {activeTab === 'drive' && !isSearchActive && !isSelecting && (
        <button
          type="button"
          aria-label="Ajouter un fichier ou dossier"
          onClick={() => setCreateMenuOpen(true)}
          className="fixed right-4 bottom-[96px] z-20 flex size-14 items-center justify-center rounded-full bg-[var(--user-accent)] text-white shadow-[0_10px_28px_rgba(0,0,0,0.38),0_4px_12px_rgba(0,0,0,0.20)] active:scale-90 transition-transform cursor-pointer will-change-transform"
        >
          <IconPlus size={26} stroke={2.4} />
        </button>
      )}

      <BulkActionBar
        count={selectedArray.length}
        inTrash={inTrash}
        categories={categories}
        onSelectAll={() => selectAll(visibleItems)}
        onClear={exitSelectMode}
        onFavorite={() => {
          useDriveStore.getState().optimisticFavorite(selectedArray, true);
          void api
            .setItemsFavorite(selectedArray, true)
            .catch((err) => useDriveStore.getState().setApiError({ message: toErrorMessage(err) }));
          exitSelectMode();
        }}
        onAssignCategory={(categoryId) => {
          useDriveStore.getState().optimisticCategory(selectedArray, categoryId, true);
          void api
            .setItemsCategory(selectedArray, categoryId, true)
            .catch((err) => useDriveStore.getState().setApiError({ message: toErrorMessage(err) }));
          exitSelectMode();
        }}
        onMove={() => setFolderPicker({ mode: 'move', ids: selectedArray })}
        onCopy={() => setFolderPicker({ mode: 'copy', ids: selectedArray })}
        onDuplicate={() => {
          const ids = [...selectedArray];
          exitSelectMode();
          void api
            .duplicateItems(ids)
            .then(() => useDriveStore.getState().refreshAfterMutation())
            .catch((err) => useDriveStore.getState().setApiError({ message: toErrorMessage(err) }));
        }}
        onTrash={() => setPendingTrash({ ids: selectedArray, permanent: inTrash })}
        onRestore={() => {
          const pairs: [number, number][] = selectedArray.map((id) => {
            const it = visibleItems.find((x) => x.id === id);
            return [id, it?.parent_id ?? rootFolder.id];
          });
          useDriveStore.getState().optimisticRemove(selectedArray, { affectsTrash: true });
          exitSelectMode();
          void runMutation('Restauration', async () => {
            await api.restoreTrashItems(pairs);
            await useDriveStore.getState().refreshAfterMutation();
          });
        }}
      />

      <FloatingTabBar activeTab={activeTab} onSelect={handleSelectTab} trashCount={trashCount} />

      <TransferPill />
      <UndoToast />
      <ApiErrorToast />

      {/* Create / Import Drawer */}
      <Drawer open={createMenuOpen} onOpenChange={setCreateMenuOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Ajouter dans {breadcrumbs.at(-1)?.name ?? 'Drive'}</DrawerTitle>
          </DrawerHeader>
          <div className="flex flex-col gap-2 px-5 pb-6">
            <Button
              variant="secondary"
              size="lg"
              className="w-full justify-start"
              onClick={() => {
                setCreateMenuOpen(false);
                setPromptModal({ mode: 'new-folder' });
              }}
            >
              <IconFolderPlus size={20} />
              Nouveau dossier
            </Button>
            <Button
              variant="accent"
              size="lg"
              className="w-full justify-start"
              onClick={() => void handleImportFiles()}
            >
              <IconUpload size={20} />
              Importer des fichiers
            </Button>
          </div>
        </DrawerContent>
      </Drawer>

      <SearchSheet
        open={searchOpen}
        onOpenChange={setSearchOpen}
        onSearched={() => setActiveTab('drive')}
      />

      <MobileFilterBar open={filterOpen} onOpenChange={setFilterOpen} />

      <MobileActionSheet
        item={actionItem}
        categories={categories}
        inTrash={inTrash}
        isPinned={isActionItemPinned}
        onClose={() => setActionItem(null)}
        onOpen={handleOpenItem}
        onSelectItem={(item) => {
          setSelectMode(true);
          toggleSelect(item.id);
        }}
        onTogglePin={(item) => {
          if (isActionItemPinned) void unpinFolder(item.id);
          else void pinFolder(item.id, item.name, item.color || undefined);
        }}
        onToggleFavorite={handleToggleFavorite}
        onToggleCategory={handleToggleCategory}
        onRename={(item) => setPromptModal({ mode: 'rename', item })}
        onFolderColor={setColorFolder}
        onMove={(item) => setFolderPicker({ mode: 'move', ids: [item.id] })}
        onCopy={(item) => setFolderPicker({ mode: 'copy', ids: [item.id] })}
        onDuplicate={(item) => {
          void api
            .duplicateItem(item.id)
            .then(() => useDriveStore.getState().refreshAfterMutation())
            .catch((err) => useDriveStore.getState().setApiError({ message: toErrorMessage(err) }));
        }}
        onDownload={handleDownload}
        onTrash={(item, permanent) => setPendingTrash({ ids: [item.id], permanent })}
        onRestore={(item) => {
          useDriveStore.getState().optimisticRemove([item.id], { affectsTrash: true });
          void runMutation('Restauration', async () => {
            await api.restoreTrashItems([[item.id, item.parent_id ?? rootFolder.id]]);
            await useDriveStore.getState().refreshAfterMutation();
          });
        }}
      />

      <PromptModal
        open={promptModal !== null}
        title={promptModal?.mode === 'rename' ? 'Renommer' : 'Nouveau dossier'}
        initialValue={promptModal?.mode === 'rename' ? promptModal.item.name : ''}
        confirmLabel={promptModal?.mode === 'rename' ? 'Renommer' : 'Créer'}
        onClose={() => setPromptModal(null)}
        onSubmit={async (value) => {
          if (!promptModal) return;
          if (promptModal.mode === 'new-folder') {
            const parentId = breadcrumbs.at(-1)?.id ?? rootFolder.id;
            await runMutation('Création du dossier', async () => {
              await api.createFolder(parentId, value);
              await useDriveStore.getState().refreshAfterMutation();
            });
          } else {
            const { item } = promptModal;
            useDriveStore.getState().optimisticRename(item.id, value);
            await runMutation('Renommage', () => api.renameItem(item.id, value));
          }
        }}
      />

      <FolderColorModal
        folder={colorFolder}
        onClose={() => setColorFolder(null)}
        onSelectColor={async (id, color) => {
          useDriveStore.getState().optimisticColor([id], color);
          await runMutation('Couleur du dossier', () => api.setFolderColor(id, color));
        }}
      />

      <FolderPickerModal
        open={folderPicker !== null}
        mode={folderPicker?.mode ?? 'move'}
        rootId={rootFolder.id}
        onClose={() => setFolderPicker(null)}
        onPick={async (destId) => {
          if (!folderPicker) return;
          const { ids, mode } = folderPicker;
          if (mode === 'move') {
            useDriveStore.getState().optimisticRemove(ids, { invalidateDestId: destId });
            exitSelectMode();
            await runMutation('Déplacement', async () => {
              const res = await api.moveItems(ids, destId);
              if (res?.cancel_ids?.length) {
                useDriveStore.getState().recordUndo('Déplacement', res.cancel_ids);
              }
            });
          } else {
            exitSelectMode();
            await runMutation('Copie', async () => {
              await api.copyItems(ids, destId);
              await useDriveStore.getState().refreshAfterMutation({ invalidateFolderId: destId });
            });
          }
        }}
      />

      <ConfirmTrashModal
        open={pendingTrash !== null}
        count={pendingTrash?.ids.length ?? 0}
        permanent={pendingTrash?.permanent ?? false}
        onClose={() => setPendingTrash(null)}
        onConfirm={async () => {
          if (!pendingTrash) return;
          const { ids, permanent } = pendingTrash;
          useDriveStore.getState().optimisticRemove(ids, { affectsTrash: true });
          exitSelectMode();
          await runMutation('Suppression', async () => {
            if (permanent) {
              await api.permanentlyDeleteTrashItems(ids);
            } else {
              const res = await api.trashItems(ids);
              if (res?.cancel_ids?.length) {
                useDriveStore.getState().recordUndo('Mis à la corbeille', res.cancel_ids);
              }
            }
          });
        }}
      />

      <ConfirmTrashModal
        open={confirmEmptyTrash}
        count={trashCount > 0 ? trashCount : visibleItems.length}
        permanent
        onClose={() => setConfirmEmptyTrash(false)}
        onConfirm={async () => {
          await runMutation('Vidage de la corbeille', () => emptyTrash());
        }}
      />

      <ConfirmDuplicateUploadModal
        open={pendingDuplicateUpload !== null}
        targetFolderName={pendingDuplicateUpload?.targetFolderName ?? 'Drive'}
        duplicateNames={pendingDuplicateUpload?.duplicateNames ?? []}
        nonDuplicateCount={pendingDuplicateUpload?.nonDuplicatePaths.length ?? 0}
        onCancel={() => setPendingDuplicateUpload(null)}
        onUploadAll={() => {
          if (!pendingDuplicateUpload) return;
          const { allPaths, destId } = pendingDuplicateUpload;
          setPendingDuplicateUpload(null);
          executeUpload(allPaths, destId);
        }}
        onSkipDuplicates={() => {
          if (!pendingDuplicateUpload) return;
          const { nonDuplicatePaths, destId } = pendingDuplicateUpload;
          setPendingDuplicateUpload(null);
          executeUpload(nonDuplicatePaths, destId);
        }}
      />

      {quickLookItem && (
        <Suspense fallback={null}>
          <QuickLookModal
            item={quickLookItem}
            items={visibleItems}
            onSelectId={openQuickLook}
            onToggleFavorite={handleToggleFavorite}
            onDownload={handleDownload}
            onOpenExternal={handleOpenExternal}
          />
        </Suspense>
      )}

      {authChecked && !authenticated && <TokenOnboardingModal />}
    </div>
  );
}
