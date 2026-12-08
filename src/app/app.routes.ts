import { Routes } from '@angular/router';
import { WorldDisplay } from './features/world-display/world-display';
import { DmView } from './features/dm/dm-view';
import { CharacterView } from './features/character/character-view';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'karte' },
  { path: 'karte', component: WorldDisplay, title: 'Weltkarte | Worldweaver' },
  { path: 'spielleitung', component: DmView, title: 'Spielleitung | Worldweaver' },
  { path: 'charakter', component: CharacterView, title: 'Charakter | Worldweaver' },
  { path: '**', redirectTo: 'karte' },
];
