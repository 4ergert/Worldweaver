import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'karte' },
  {
    path: 'karte',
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
    loadComponent: () => import('./features/dm/dm-view').then((m) => m.DmView),
    title: 'Spielleitung | Worldweaver',
  },
  {
    path: 'charakter',
    loadComponent: () => import('./features/character/character-view').then((m) => m.CharacterView),
    title: 'Charakter | Worldweaver',
  },
  { path: '**', redirectTo: 'karte' },
];
