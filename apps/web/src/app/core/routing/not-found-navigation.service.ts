import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';

@Injectable({ providedIn: 'root' })
export class NotFoundNavigationService {
  private readonly router = inject(Router);

  /** Affiche la page introuvable sans modifier l'adresse du navigateur. */
  showNotFound(): void {
    void this.router.navigateByUrl('/not-found', { skipLocationChange: true });
  }
}
