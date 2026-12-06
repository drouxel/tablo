import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ThemeService } from '../../core/theme/theme.service';
import { Icon } from '../icon/icon';
import { MoonIcon, SunIcon } from '../icon/icons';

@Component({
  selector: 'app-theme-toggle',
  imports: [Icon],
  templateUrl: './theme-toggle.html',
  styleUrl: './theme-toggle.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ThemeToggle {
  protected readonly sunIcon = SunIcon;
  protected readonly moonIcon = MoonIcon;
  private readonly themeService = inject(ThemeService);

  protected readonly isDarkTheme = computed(() => this.themeService.theme() === 'dark');
  protected readonly label = computed(() =>
    this.isDarkTheme() ? 'Passer au thème clair' : 'Passer au thème sombre',
  );

  protected toggleTheme(): void {
    this.themeService.toggleTheme();
  }
}
