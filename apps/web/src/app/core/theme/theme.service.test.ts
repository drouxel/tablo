import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { THEME_STORAGE_KEY, ThemeService } from './theme.service';

function appliedTheme(): string | undefined {
  TestBed.tick();
  return document.documentElement.dataset['theme'];
}

describe('ThemeService', () => {
  beforeEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset['theme'];
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('applies the light theme by default', () => {
    TestBed.inject(ThemeService);

    expect(appliedTheme()).toBe('light');
  });

  it('applies the default theme requested by the route', () => {
    TestBed.inject(ThemeService).useRouteDefault('dark');

    expect(appliedTheme()).toBe('dark');
  });

  it('lets the stored choice win over the route default', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'light');
    const themeService = TestBed.inject(ThemeService);

    themeService.useRouteDefault('dark');

    expect(appliedTheme()).toBe('light');
    expect(themeService.theme()).toBe('light');
  });

  it('ignores an unknown stored value', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'sepia');
    const themeService = TestBed.inject(ThemeService);

    themeService.useRouteDefault('dark');

    expect(appliedTheme()).toBe('dark');
  });

  it('persists the chosen theme', () => {
    const themeService = TestBed.inject(ThemeService);

    themeService.chooseTheme('dark');

    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(appliedTheme()).toBe('dark');
  });

  it('toggles between both themes and keeps the choice across route changes', () => {
    const themeService = TestBed.inject(ThemeService);
    themeService.useRouteDefault('dark');

    themeService.toggleTheme();
    themeService.useRouteDefault('dark');
    expect(appliedTheme()).toBe('light');

    themeService.toggleTheme();
    expect(appliedTheme()).toBe('dark');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
  });

  it('works when the storage is unavailable', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied');
    });
    const themeService = TestBed.inject(ThemeService);

    themeService.chooseTheme('dark');

    expect(appliedTheme()).toBe('dark');
  });

  it('forces a theme over the stored choice and releases it afterwards', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    const themeService = TestBed.inject(ThemeService);

    themeService.forceTheme('light');
    expect(appliedTheme()).toBe('light');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    themeService.forceTheme(null);
    expect(appliedTheme()).toBe('dark');
  });
});
