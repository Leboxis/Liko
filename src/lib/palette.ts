export interface AccentPreset {
  name: string;
  value: string;
}

export const ACCENT_PRESETS: AccentPreset[] = [
  { name: 'Rose Liko', value: '#FF007A' },
  { name: 'Bleu iOS', value: '#008AFD' },
  { name: 'Violet', value: '#5A0EF4' },
  { name: 'Orange', value: '#E85D22' },
  { name: 'Émeraude', value: '#10B981' },
];

export const DEFAULT_ACCENT = ACCENT_PRESETS[0].value;

export const TAG_COLOR_CHOICES: string[] = [
  '#FF007A',
  '#008AFD',
  '#10B981',
  '#F59E0B',
  '#8B5CF6',
  '#EF4444',
  '#06B6D4',
];

export const TAG_COLOR_NAMES: Record<string, string> = {
  '#FF007A': 'Rose Liko',
  '#008AFD': 'Bleu iOS',
  '#10B981': 'Émeraude',
  '#F59E0B': 'Ambre',
  '#8B5CF6': 'Violet',
  '#EF4444': 'Rouge',
  '#06B6D4': 'Cyan',
};

export const FOLDER_COLOR_CHOICES: string[] = [
  '#FF007A',
  '#008AFD',
  '#10B981',
  '#F59E0B',
  '#8B5CF6',
  '#EF4444',
  '#64748B',
];

export const FILE_TYPE_COLORS: Record<string, string> = {
  video: '#5A0EF4',
  image: '#008AFD',
  audio: '#E85D22',
  document: '#10B981',
  archive: '#F59E0B',
  other: '#9A9BA3',
};

const WHITE = '#FFFFFF';
const NEAR_BLACK = '#111113';
const LIGHT_SURFACE = '#F4F3EF';
const DARK_SURFACE = '#18181A';

function linearChannel(value: number): number {
  const channel = value / 255;
  return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

function parseHex(hex: string): [number, number, number] {
  const raw = hex.replace('#', '');
  const full =
    raw.length === 3
      ? raw
          .split('')
          .map((char) => char + char)
          .join('')
      : raw;
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
}

function relativeLuminance(hex: string): number {
  const [red, green, blue] = parseHex(hex);
  return 0.2126 * linearChannel(red) + 0.7152 * linearChannel(green) + 0.0722 * linearChannel(blue);
}

export function contrastRatio(a: string, b: string): number {
  const first = relativeLuminance(a);
  const second = relativeLuminance(b);
  const lighter = Math.max(first, second);
  const darker = Math.min(first, second);
  return (lighter + 0.05) / (darker + 0.05);
}

export function mixHex(from: string, to: string, amount: number): string {
  const start = parseHex(from);
  const end = parseHex(to);
  const blended = start.map((channel, index) =>
    Math.round(channel + (end[index] - channel) * amount),
  );
  return `#${blended
    .map((channel) => channel.toString(16).padStart(2, '0'))
    .join('')}`.toUpperCase();
}

export function inkOnFill(background: string): string {
  const white = contrastRatio(background, WHITE);
  const nearBlack = contrastRatio(background, NEAR_BLACK);
  return white >= nearBlack ? WHITE : NEAR_BLACK;
}

export function accentTextInk(accent: string, dark: boolean): string {
  const surface = dark ? DARK_SURFACE : LIGHT_SURFACE;
  const target = dark ? WHITE : NEAR_BLACK;
  let ink = accent;
  for (let step = 1; step <= 10; step += 1) {
    if (contrastRatio(ink, surface) >= 4.5) break;
    ink = mixHex(accent, target, step / 10);
  }
  return ink;
}
