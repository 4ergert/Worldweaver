import { Component } from '@angular/core';

@Component({
  selector: 'app-character-view',
  template: `
    <section>
      <p class="eyebrow">Handy · Spieler</p>
      <h1>Dein Charakter</h1>
      <div class="card">
        <h2>Charakterbogen</h2>
        <p>Hier kannst du später deinen Charakter erstellen und bearbeiten.</p>
        <ul class="fields">
          <li>Name</li><li>Klasse</li><li>Volk</li><li>Stufe</li>
          <li>Lebenspunkte</li><li>Notizen</li><li>Inventar</li>
        </ul>
      </div>
    </section>
  `,
})
export class CharacterView {}
