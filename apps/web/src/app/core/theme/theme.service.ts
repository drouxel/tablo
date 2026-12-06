import { DOCUMENT } from '@angular/common';
import { Injectable, computed, effect, inject, signal } from '@angular/core';

export type Theme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'tablo.theme';

function isTheme(value: unknown): value is Theme {
  return value === 'light' || value === 'dark';
}

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly storedTheme = signal<Theme | null>(this.readStoredTheme());
  private readonly routeDefaultTheme = signal<Theme>('light');
  private readonly forcedTheme = signal<Theme | null>(null);

  readonly theme = computed<Theme>(
    () => this.forcedTheme() ?? this.storedTheme() ?? this.routeDefaultTheme(),
  );

  constructor() {
    effect(() => {
      this.document.documentElement.dataset['theme'] = this.theme();
    });
  }

  /** Définit le thème appliqué tant que l'utilisateur n'en a pas choisi un. */
  useRouteDefault(theme: Theme): void {
    this.routeDefaultTheme.set(theme);
  }

  /** Impose un thème, même face au choix de l'utilisateur ; `null` lève l'imposition. */
  forceTheme(theme: Theme | null): void {
    this.forcedTheme.set(theme);
  }

  /** Choisit un thème et le mémorise ; il prime sur le thème par défaut de la route. */
  chooseTheme(theme: Theme): void {
    this.storedTheme.set(theme);
    this.writeStoredTheme(theme);
  }

  toggleTheme(): void {
    this.chooseTheme(this.theme() === 'dark' ? 'light' : 'dark');
  }

  private readStoredTheme(): Theme | null {
    try {
      const storedValue = this.document.defaultView?.localStorage.getItem(THEME_STORAGE_KEY);
      return isTheme(storedValue) ? storedValue : null;
    } catch {
      return null;
    }
  }

  private writeStoredTheme(theme: Theme): void {
    try {
      this.document.defaultView?.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      return;
    }
  }
}
