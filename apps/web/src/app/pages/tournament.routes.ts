import { provideHttpClient, withFetch } from '@angular/common/http';
import type { Routes } from '@angular/router';
import { PublicTournamentStore } from '../core/tournament/public-tournament.store';
import {
  matchIdGuard,
  tableNumberGuard,
  tournamentIdGuard,
} from '../core/routing/route-param.guard';
import { notFoundRoute } from './not-found/not-found.route';

export const tournamentRoutes: Routes = [
  {
    path: '',
    canActivate: [tournamentIdGuard],
    providers: [provideHttpClient(withFetch()), PublicTournamentStore],
    children: [
      {
        path: 'admin',
        loadChildren: () => import('./admin/admin.routes').then((module) => module.adminRoutes),
      },
      {
        path: 'table/:tableNumber',
        title: 'Table – Tablo',
        canActivate: [tableNumberGuard],
        loadComponent: () => import('./table/table-page').then((module) => module.TablePage),
      },
      {
        path: 'match/:matchId',
        title: 'Match – Tablo',
        canActivate: [matchIdGuard],
        loadComponent: () => import('./match/match-page').then((module) => module.MatchPage),
      },
      {
        path: 'live',
        title: 'Direct – Tablo',
        loadComponent: () => import('./live/live-page').then((module) => module.LivePage),
      },
      notFoundRoute,
    ],
  },
];
