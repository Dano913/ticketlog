import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getThemeColor,
  normalizeTheme,
  readStoredTheme,
  writeStoredTheme,
  THEME_STORAGE_KEY,
} from './theme.ts';

test('normalizeTheme devuelve dark por defecto y acepta light', () => {
  assert.equal(normalizeTheme('light'), 'light');
  assert.equal(normalizeTheme('dark'), 'dark');
  assert.equal(normalizeTheme(null), 'dark');
  assert.equal(normalizeTheme('other'), 'dark');
});

test('getThemeColor devuelve oscuro Personal OS en dark y claro en light', () => {
  assert.equal(getThemeColor('dark'), '#080604');
  assert.equal(getThemeColor('light'), '#f4f6f9');
});

test('readStoredTheme y writeStoredTheme persisten la preferencia sin fallar', () => {
  const mem = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
  };
  assert.equal(readStoredTheme(mockStorage), 'dark');
  writeStoredTheme('light', mockStorage);
  assert.equal(mem.get(THEME_STORAGE_KEY), 'light');
  assert.equal(readStoredTheme(mockStorage), 'light');
});
