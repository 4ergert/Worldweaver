import { Routes } from '@angular/router';
import { authGuard } from './core/auth/auth.guard';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'start' },
  {
    path: 'start',
    canActivate: [authGuard],
    loadComponent: () => import('./features/hub/hub-view').then((m) => m.HubView),
    title: 'Start | Worldweaver',
  },
  {
    path: 'karte',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/world-display/world-display').then((m) => m.WorldDisplay),
    title: 'Weltkarte | Worldweaver',
  },
  {
    path: 'konto',
    loadComponent: () => import('./features/account/account-view').then((m) => m.AccountView),
    title: 'Konto | Worldweaver',
  },
  {
    path: 'spielleitung',
    canActivate: [authGuard],
    loadComponent: () => import('./features/dm/dm-view').then((m) => m.DmView),
    title: 'Spielleitung | Worldweaver',
  },
  {
    path: 'charakter',
    canActivate: [authGuard],
    loadComponent: () => import('./features/character/character-view').then((m) => m.CharacterView),
    title: 'Charakter | Worldweaver',
  },
  {
    path: 'tisch',
    loadComponent: () => import('./features/table/table-view').then((m) => m.TableView),
    title: 'Tisch | Worldweaver',
  },
  { path: '**', redirectTo: 'start' },
];
