import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import type { Routes } from '@angular/router';
import { adminAuthInterceptor } from '../../core/auth/admin-auth.interceptor';
import { RefereeAuthService } from '../../core/auth/referee-auth.service';
import { refereeSessionGuard } from '../../core/auth/referee-session.guard';
import { bracketIdGuard } from '../../core/routing/route-param.guard';
import { AdminTournamentStore } from '../../core/tournament/admin-tournament.store';

const bracketRoutes: Routes = [
  {
    path: '',
    title: 'Tableaux – Tablo',
    loadComponent: () => import('./tableaux/tableaux-page').then((module) => module.TableauxPage),
  },
  {
    path: 'nouveau',
    title: 'Créer un tableau – Tablo',
    loadComponent: () =>
      import('./tableaux/bracket-form-page').then((module) => module.BracketFormPage),
  },
  {
    path: ':bracketId',
    canActivate: [bracketIdGuard],
    children: [
      {
        path: '',
        title: 'Tableau – Tablo',
        loadComponent: () =>
          import('./tableaux/bracket-detail-page').then((module) => module.BracketDetailPage),
      },
      {
        path: 'modifier',
        title: 'Modifier le tableau – Tablo',
        loadComponent: () =>
          import('./tableaux/bracket-form-page').then((module) => module.BracketFormPage),
      },
    ],
  },
];

export const adminRoutes: Routes = [
  {
    path: '',
    providers: [
      provideHttpClient(withFetch(), withInterceptors([adminAuthInterceptor])),
      RefereeAuthService,
      AdminTournamentStore,
    ],
    children: [
      {
        path: 'login',
        title: 'Connexion juge-arbitre – Tablo',
        loadComponent: () =>
          import('../referee-login/referee-login-page').then((module) => module.RefereeLoginPage),
      },
      {
        path: '',
        canActivateChild: [refereeSessionGuard],
        children: [
          {
            path: 'qr-codes',
            title: 'QR codes des tables – Tablo',
            loadComponent: () =>
              import('./qr-codes/qr-codes-page').then((module) => module.QrCodesPage),
          },
          {
            path: 'feuilles-de-match',
            title: 'Feuilles de match – Tablo',
            loadComponent: () =>
              import('./match-sheet/match-sheets-page').then((module) => module.MatchSheetsPage),
          },
          {
            path: '',
            loadComponent: () =>
              import('./admin-shell/admin-shell').then((module) => module.AdminShell),
            children: [
              {
                path: '',
                title: 'Salle – Tablo',
                loadComponent: () =>
                  import('./salle/salle-page').then((module) => module.SallePage),
              },
              {
                path: 'joueurs',
                title: 'Joueurs – Tablo',
                loadComponent: () =>
                  import('./joueurs/joueurs-page').then((module) => module.JoueursPage),
              },
              { path: 'tableaux', children: bracketRoutes },
              {
                path: 'classements',
                title: 'Classements – Tablo',
                loadComponent: () =>
                  import('./classements/classements-page').then((module) => module.ClassementsPage),
              },
              {
                path: 'reglages',
                title: 'Réglages – Tablo',
                loadComponent: () =>
                  import('./reglages/reglages-page').then((module) => module.ReglagesPage),
              },
            ],
          },
        ],
      },
    ],
  },
];
