import type { Route } from '@angular/router';

export const notFoundRoute: Route = {
  path: '**',
  title: 'Page introuvable – Tablo',
  loadComponent: () => import('./not-found-page').then((module) => module.NotFoundPage),
};
