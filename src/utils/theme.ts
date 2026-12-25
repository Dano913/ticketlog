export type AppTheme = 'dark' | 'light';

export const THEME_STORAGE_KEY = 'cesto_theme';

export function normalizeTheme(value: unknown): AppTheme {
  return value === 'light' ? 'light' : 'dark';
}

export function getThemeColor(theme: AppTheme): string {
  return theme === 'light' ? '#f5f0e6' : '#0a0a0a';
}

export function readStoredTheme(storage?: Pick<Storage, 'getItem'> | null): AppTheme {
  try {
    const target = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!target) return 'dark';
    return normalizeTheme(target.getItem(THEME_STORAGE_KEY));
  } catch {
    return 'dark';
  }
}

export function writeStoredTheme(
  theme: AppTheme,
  storage?: Pick<Storage, 'setItem'> | null
): void {
  try {
    const target = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!target) return;
    target.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // ignore storage quota/privacy errors
  }
}

export function applyThemeToDocument(theme: AppTheme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.classList.toggle('dark', theme === 'dark');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', getThemeColor(theme));
}
