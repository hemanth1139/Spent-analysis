export type ThemeId = 'aurora' | 'vault' | 'electric' | 'bento';
export type ThemeMode = 'dark' | 'light';

export interface ThemeMeta {
  id: ThemeId;
  mode: ThemeMode;
  label: string;
  tagline: string;
  swatches: [string, string, string];
}

export const THEME_LIST: ThemeMeta[] = [
  {
    id: 'aurora',
    mode: 'dark',
    label: 'Aurora Glass',
    tagline: 'Cosmic indigo frosted bento',
    swatches: ['bg-bg', 'bg-accent', 'bg-accent-2'],
  },
  {
    id: 'vault',
    mode: 'dark',
    label: 'Emerald Vault',
    tagline: 'Forest obsidian, mint & champagne',
    swatches: ['bg-bg', 'bg-accent', 'bg-cashback'],
  },
  {
    id: 'electric',
    mode: 'dark',
    label: 'Tactile Electric',
    tagline: 'NeoPOP plum, 3D bevels & lime',
    swatches: ['bg-bg', 'bg-accent', 'bg-accent-2'],
  },
  {
    id: 'bento',
    mode: 'light',
    label: 'Vibrant Bento Glow',
    tagline: 'Luminous daylight bento glass',
    swatches: ['bg-bg', 'bg-accent', 'bg-accent-2'],
  },
];

export const DEFAULT_THEME_ID: ThemeId = 'aurora';

export function getThemeMeta(id: ThemeId): ThemeMeta {
  return THEME_LIST.find((t) => t.id === id) ?? THEME_LIST[0];
}
