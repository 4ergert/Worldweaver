import { Routes } from '@angular/router';
import { WorldDisplay } from './features/world-display/world-display';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'karte' },
  { path: 'karte', component: WorldDisplay, title: 'Weltkarte | Worldweaver' },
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
