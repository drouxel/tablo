import type { Routes } from '@angular/router';
import { notFoundRoute } from './pages/not-found/not-found.route';

export const appRoutes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadChildren: () =>
      import('./pages/create-tournament/create-tournament.routes').then(
        (module) => module.createTournamentRoutes,
      ),
  },
  {
    path: 't/:tournamentId',
    loadChildren: () =>
      import('./pages/tournament.routes').then((module) => module.tournamentRoutes),
  },
  notFoundRoute,
];
