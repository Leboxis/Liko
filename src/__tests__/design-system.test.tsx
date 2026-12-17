import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Toast } from '@/components/ui/toast';
import {
  ACCENT_PRESETS,
  accentTextInk,
  contrastRatio,
  inkOnFill,
  mixHex,
  TAG_COLOR_CHOICES,
} from '@/lib/palette';

const LIGHT_SURFACE = '#F4F3EF';
const DARK_SURFACE = '#18181A';

describe('palette contrast contract', () => {
  it('keeps accent presets and tag choices free of duplicates', () => {
    expect(new Set(ACCENT_PRESETS.map((accent) => accent.value)).size).toBe(ACCENT_PRESETS.length);
    expect(new Set(TAG_COLOR_CHOICES).size).toBe(TAG_COLOR_CHOICES.length);
  });

  it('picks a readable ink for every accent fill', () => {
    for (const accent of ACCENT_PRESETS) {
      expect(contrastRatio(accent.value, inkOnFill(accent.value))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('adjusts accent text until it reaches AA on both themes', () => {
    for (const accent of ACCENT_PRESETS) {
      expect(contrastRatio(accentTextInk(accent.value, false), LIGHT_SURFACE)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(accentTextInk(accent.value, true), DARK_SURFACE)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('blends hex colours proportionally', () => {
    expect(mixHex('#000000', '#FFFFFF', 0.5)).toBe('#808080');
    expect(mixHex('#FF007A', '#FF007A', 0.5)).toBe('#FF007A');
  });
});

describe('Toast surface', () => {
  it('announces errors assertively and exposes a dismiss control', () => {
    render(
      <Toast open tone="danger" role="alert" onDismiss={() => {}} dismissLabel="Fermer l’erreur">
        <p>Erreur réseau</p>
      </Toast>,
    );

    const alert = screen.getByRole('alert');
    expect(alert).toHaveAttribute('aria-live', 'assertive');
    expect(alert.className).toContain('rounded-sheet');
    expect(screen.getByRole('button', { name: 'Fermer l’erreur' })).toBeInTheDocument();
  });

  it('renders nothing once closed', () => {
    render(
      <Toast open={false} role="status">
        <p>Fantôme</p>
      </Toast>,
    );
    expect(screen.queryByText('Fantôme')).not.toBeInTheDocument();
  });
});
