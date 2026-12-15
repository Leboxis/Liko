import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FloatingTabBar } from '@/components/FloatingTabBar';
import { TokenOnboardingModal } from '@/components/TokenOnboardingModal';

describe('FloatingTabBar & TokenOnboardingModal', () => {
  it('renders the 5 tabs in exact left-to-right order: Réglages, Catégories, Drive, Favoris, Profil', () => {
    const onSelect = vi.fn();
    render(<FloatingTabBar activeTab="drive" onSelect={onSelect} />);
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((t) => t.getAttribute('aria-label'))).toEqual([
      'Réglages',
      'Catégories',
      'Drive',
      'Favoris',
      'Profil',
    ]);
    expect(tabs[2]).toHaveAttribute('aria-selected', 'true');

    fireEvent.click(tabs[4]);
    expect(onSelect).toHaveBeenCalledWith('profile');
  });

  it('supports iOS 26 horizontal sliding across the FloatingTabBar', () => {
    const onSelect = vi.fn();
    render(<FloatingTabBar activeTab="drive" onSelect={onSelect} />);
    const nav = screen.getByRole('navigation', { name: 'Navigation principale' });
    vi.spyOn(nav, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      right: 366,
      bottom: 60,
      width: 366,
      height: 60,
      x: 0,
      y: 0,
      toJSON: () => {},
    });

    const dispatchPtr = (type: string, clientX: number) => {
      const ev = new MouseEvent(type, { bubbles: true, cancelable: true, clientX, button: 0 });
      Object.defineProperty(ev, 'pointerId', { value: 1 });
      Object.defineProperty(ev, 'pointerType', { value: 'touch' });
      nav.dispatchEvent(ev);
    };

    act(() => {
      dispatchPtr('pointerdown', 183);
      dispatchPtr('pointermove', 330);
      dispatchPtr('pointerup', 330);
    });

    expect(onSelect).toHaveBeenCalledWith('profile');
    expect(screen.getByTestId('tab-slider-lens')).toBeInTheDocument();
  });

  it('does not capture pointer on a normal tap so tab clicks never stall', () => {
    const onSelect = vi.fn();
    render(<FloatingTabBar activeTab="drive" onSelect={onSelect} />);
    const nav = screen.getByRole('navigation', { name: 'Navigation principale' });
    const setCap = vi.fn();
    nav.setPointerCapture = setCap;

    const settingsTab = screen.getByRole('tab', { name: 'Réglages' });
    act(() => {
      const down = new MouseEvent('pointerdown', { bubbles: true, clientX: 30, button: 0 });
      Object.defineProperty(down, 'pointerId', { value: 2 });
      settingsTab.dispatchEvent(down);
      const up = new MouseEvent('pointerup', { bubbles: true, clientX: 30, button: 0 });
      Object.defineProperty(up, 'pointerId', { value: 2 });
      settingsTab.dispatchEvent(up);
      fireEvent.click(settingsTab);
    });

    expect(setCap).not.toHaveBeenCalled();
    expect(onSelect).toHaveBeenCalledWith('settings');
  });

  it('renders TokenOnboardingModal without exposing Drive ID', () => {
    render(<TokenOnboardingModal />);
    expect(screen.queryByText(/871043/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Se connecter à kDrive/i })).toBeInTheDocument();
  });
});
