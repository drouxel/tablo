import { provideHttpClient, withFetch } from '@angular/common/http';
import type { Routes } from '@angular/router';
import { TournamentCreationService } from '../../core/tournament/tournament-creation.service';

export const createTournamentRoutes: Routes = [
  {
    path: '',
    title: 'Créer un tournoi – Tablo',
    providers: [provideHttpClient(withFetch()), TournamentCreationService],
    loadComponent: () =>
      import('./create-tournament-page').then((module) => module.CreateTournamentPage),
  },
];
