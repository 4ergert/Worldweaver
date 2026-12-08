import { Component } from '@angular/core';

@Component({
  selector: 'app-dm-view',
  template: `
    <section>
      <p class="eyebrow">Handy · DM</p>
      <h1>Spielleitung</h1>
      <div class="card">
        <h2>Dein Spielraum</h2>
        <p>Hier wirst du später einen Raum erstellen und deine Gruppe verwalten können.</p>
      </div>
      <div class="card">
        <h2>KI-Co-Spielleitung</h2>
        <p>Später kannst du Vorschläge prüfen und entscheiden, was Teil deiner Welt wird.</p>
      </div>
    </section>
  `,
})
export class DmView {}
