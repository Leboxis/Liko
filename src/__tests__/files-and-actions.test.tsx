import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FileGrid } from '@/components/FileGrid';
import { FileList } from '@/components/FileList';
import { MobileActionSheet } from '@/components/MobileActionSheet';
import type { Category, FileItem } from '@/lib/tauri';

const LONG_FILE: FileItem = {
  id: 42,
  name: 'super_long_unbreakable_filename_for_iphone_390px_width_verification_2026.mp4',
  type: 'file',
  size: 12_500_000,
  has_thumbnail: false,
  is_favorite: true,
  categories: [],
};

describe('FileGrid, FileList & MobileActionSheet', () => {
  it('truncates long filenames in grid and list and triggers actions', () => {
    const onOpen = vi.fn();
    const onActions = vi.fn();
    const { rerender } = render(
      <FileGrid
        items={[LONG_FILE]}
        categories={[]}
        loading={false}
        loadingMore={false}
        hasMore={false}
        onOpen={onOpen}
        onOpenActions={onActions}
      />,
    );

    const nameEl = screen.getByText(LONG_FILE.name);
    expect(nameEl).toHaveClass('truncate');
    expect(screen.getByTestId('file-grid-cols')).toHaveClass('grid-cols-2');
    expect(screen.getByTestId('file-card-size')).toHaveClass('text-center');

    expect(
      screen.queryByRole('button', { name: `Actions pour ${LONG_FILE.name}` }),
    ).not.toBeInTheDocument();

    rerender(
      <FileList
        items={[LONG_FILE]}
        categories={[]}
        loading={false}
        loadingMore={false}
        hasMore={false}
        onOpen={onOpen}
        onOpenActions={onActions}
      />,
    );
    expect(screen.getByText(LONG_FILE.name)).toHaveClass('truncate');
    fireEvent.click(screen.getByRole('button', { name: `Actions pour ${LONG_FILE.name}` }));
    expect(onActions).toHaveBeenCalledWith(LONG_FILE);
  });

  it('renders MobileActionSheet actions for an item', () => {
    const noop = vi.fn();
    render(
      <MobileActionSheet
        item={LONG_FILE}
        categories={[]}
        onClose={noop}
        onOpen={noop}
        onToggleFavorite={noop}
        onToggleCategory={noop}
        onRename={noop}
        onFolderColor={noop}
        onMove={noop}
        onCopy={noop}
        onDuplicate={noop}
        onDownload={noop}
        onTrash={noop}
      />,
    );
    expect(screen.getByRole('button', { name: 'Ouvrir' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retirer des favoris' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Renommer' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Supprimer' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tags' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Annuler' })).toBeInTheDocument();
  });

  it('resolves category refs that only expose an id', () => {
    const category: Category = {
      id: 5,
      name: 'Clients',
      color: '#FF007A',
      is_predefined: false,
    };
    const tagged: FileItem = { ...LONG_FILE, id: 43, categories: [{ id: 5 }] };

    render(
      <FileGrid
        items={[tagged]}
        categories={[category]}
        loading={false}
        loadingMore={false}
        hasMore={false}
        onOpen={vi.fn()}
        onOpenActions={vi.fn()}
      />,
    );
    expect(screen.getByText('Clients')).toBeInTheDocument();

    render(
      <MobileActionSheet
        item={tagged}
        categories={[category]}
        onClose={vi.fn()}
        onOpen={vi.fn()}
        onToggleFavorite={vi.fn()}
        onToggleCategory={vi.fn()}
        onRename={vi.fn()}
        onFolderColor={vi.fn()}
        onMove={vi.fn()}
        onCopy={vi.fn()}
        onDuplicate={vi.fn()}
        onDownload={vi.fn()}
        onTrash={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Tags' }));
    expect(screen.getAllByRole('button', { name: 'Clients' })[0]).toHaveClass(
      'bg-[var(--user-accent)]/14',
    );
  });
});
