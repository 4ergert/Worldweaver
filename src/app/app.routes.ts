import { Routes } from '@angular/router';
import { WorldDisplay } from './features/world-display/world-display';
import { CharacterView } from './features/character/character-view';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'karte' },
  { path: 'karte', component: WorldDisplay, title: 'Weltkarte | Worldweaver' },
  {
    path: 'spielleitung',
    loadComponent: () => import('./features/dm/dm-view').then((m) => m.DmView),
    title: 'Spielleitung | Worldweaver',
  },
  { path: 'charakter', component: CharacterView, title: 'Charakter | Worldweaver' },
  { path: '**', redirectTo: 'karte' },
];
