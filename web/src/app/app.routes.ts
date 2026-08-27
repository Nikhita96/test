import type { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    title: 'Go Links — internal shortcuts',
    loadComponent: () => import('./features/link-list/link-list-page').then((m) => m.LinkListPage),
  },
  {
    path: 'new',
    title: 'Create a go link',
    loadComponent: () => import('./features/link-form/link-form-page').then((m) => m.LinkFormPage),
  },
  {
    path: 'links/:slug/edit',
    title: 'Edit a go link',
    loadComponent: () => import('./features/link-form/link-form-page').then((m) => m.LinkFormPage),
  },
  { path: '**', redirectTo: '' },
];
