import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BulkActionBar } from '@/components/BulkActionBar';
import { CategoryView } from '@/components/CategoryView';
import { ConfirmDuplicateUploadModal, FolderPickerModal } from '@/components/FileDialogs';
import { MobileBreadcrumb } from '@/components/MobileBreadcrumb';
import { PinnedSpacesBar } from '@/components/PinnedSpacesBar';
import { QuickLookModal } from '@/components/QuickLookModal';
import { api, type Category, type FileItem } from '@/lib/tauri';

describe('PC Parity Features on Mobile', () => {
  it('renders BulkActionBar and fires bulk actions', () => {
    const onMove = vi.fn();
    const onTrash = vi.fn();
    render(
      <BulkActionBar
        count={3}
        categories={[]}
        onSelectAll={vi.fn()}
        onClear={vi.fn()}
        onFavorite={vi.fn()}
        onAssignCategory={vi.fn()}
        onMove={onMove}
        onCopy={vi.fn()}
        onDuplicate={vi.fn()}
        onTrash={onTrash}
      />,
    );
    expect(screen.getByText('3 sélectionnés')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Déplacer'));
    expect(onMove).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByText('Corbeille'));
    expect(onTrash).toHaveBeenCalledOnce();
  });

  it('renders clickable MobileBreadcrumb and navigates to parent crumb', () => {
    const onNav = vi.fn();
    render(
      <MobileBreadcrumb
        crumbs={[
          { id: 1, name: 'Drive' },
          { id: 2, name: 'Photos' },
          { id: 3, name: '2026' },
        ]}
        onNavigate={onNav}
      />,
    );
    fireEvent.click(screen.getByText('Photos'));
    expect(onNav).toHaveBeenCalledWith(1);
  });

  it('renders PinnedSpacesBar and opens or unpins folders', () => {
    const onOpen = vi.fn();
    const onUnpin = vi.fn();
    render(
      <PinnedSpacesBar
        spaces={[{ folder_id: 10, label: 'Projets', color: '#FF007A', sort_order: 0 }]}
        onOpenFolder={onOpen}
        onUnpin={onUnpin}
      />,
    );
    fireEvent.click(screen.getByText('Projets'));
    expect(onOpen).toHaveBeenCalledWith(10, 'Projets');
    fireEvent.click(screen.getByRole('button', { name: 'Désépingler Projets' }));
    expect(onUnpin).toHaveBeenCalledWith(10);
  });

  it('allows reordering categories in CategoryView', () => {
    const cats: Category[] = [
      { id: 1, name: 'Alpha', color: '#FF007A', is_predefined: false },
      { id: 2, name: 'Beta', color: '#008AFD', is_predefined: false },
    ];
    render(
      <CategoryView
        categories={cats}
        onOpenCategory={vi.fn()}
        onOpenCrossCategories={vi.fn()}
        onCreateCategory={vi.fn().mockResolvedValue(undefined)}
        onUpdateCategory={vi.fn().mockResolvedValue(undefined)}
        onDeleteCategory={vi.fn().mockResolvedValue(undefined)}
      />,
    );
    fireEvent.click(screen.getByText('Réorganiser'));
    fireEvent.click(screen.getByRole('button', { name: 'Déplacer Alpha après' }));
    const grid = screen.getByTestId('category-grid');
    expect(grid.textContent?.indexOf('Beta')).toBeLessThan(grid.textContent?.indexOf('Alpha') ?? 0);
  });

  it('lets the folder picker walk back up to the root', async () => {
    const sub: FileItem = {
      id: 9,
      name: 'Photos',
      type: 'dir',
      has_thumbnail: false,
      is_favorite: false,
      categories: [],
    };
    const sibling: FileItem = {
      id: 4,
      name: 'Docs',
      type: 'dir',
      has_thumbnail: false,
      is_favorite: false,
      categories: [],
    };
    const listSpy = vi
      .spyOn(api, 'listFolder')
      .mockResolvedValueOnce({ files: [sub], cursor: null, has_more: false })
      .mockResolvedValue({ files: [sibling], cursor: null, has_more: false });

    render(
      <FolderPickerModal open mode="move" rootId={1} onClose={vi.fn()} onPick={vi.fn()} />,
    );

    fireEvent.click(await screen.findByText('Photos'));
    await waitFor(() => expect(listSpy).toHaveBeenLastCalledWith(9, 'name', 'asc', false));

    fireEvent.click(screen.getByRole('button', { name: 'Dossier parent' }));
    await waitFor(() => expect(listSpy).toHaveBeenLastCalledWith(1, 'name', 'asc', false));
    expect(screen.queryByRole('button', { name: 'Dossier parent' })).toBeNull();
    listSpy.mockRestore();
  });

  it('supports editing and saving text files inside QuickLookModal', async () => {
    const readSpy = vi.spyOn(api, 'readTextPreview').mockResolvedValue({
      too_large: false,
      size: 12,
      content: 'hello mobile',
    });
    const note: FileItem = {
      id: 77,
      name: 'notes.txt',
      type: 'file',
      size: 12,
      has_thumbnail: false,
      is_favorite: false,
      categories: [],
    };
    const saveSpy = vi.spyOn(api, 'saveTextFile').mockResolvedValue(note);
    render(
      <QuickLookModal
        item={note}
        items={[note]}
        onSelectId={vi.fn()}
        onToggleFavorite={vi.fn()}
        onDownload={vi.fn()}
        onOpenExternal={vi.fn()}
      />,
    );
    await waitFor(() => expect(screen.getByText('hello mobile')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Modifier le fichier' }));
    const editor = screen.getByRole('textbox', { name: 'Éditeur de texte' });
    fireEvent.change(editor, { target: { value: 'hello updated' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer le fichier' }));
    await waitFor(() => expect(saveSpy).toHaveBeenCalledWith(77, 'hello updated'));
    readSpy.mockRestore();
    saveSpy.mockRestore();
  });

  it('renders ConfirmDuplicateUploadModal with duplicate choices', () => {
    const onAll = vi.fn();
    const onSkip = vi.fn();
    render(
      <ConfirmDuplicateUploadModal
        open
        targetFolderName="Photos"
        duplicateNames={['img1.jpg']}
        nonDuplicateCount={2}
        onCancel={vi.fn()}
        onUploadAll={onAll}
        onSkipDuplicates={onSkip}
      />,
    );
    expect(screen.getByText(/Doublons détectés/)).toBeInTheDocument();
    fireEvent.click(screen.getByText(/Importer uniquement les 2/));
    expect(onSkip).toHaveBeenCalledOnce();
  });
});
