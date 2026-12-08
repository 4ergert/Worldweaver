import { Component } from '@angular/core';

@Component({
  selector: 'app-world-display',
  template: `
    <section>
      <p class="eyebrow">Tablet · gemeinsame Ansicht</p>
      <h1>Die kleine Taverne</h1>
      <p>Eine erste Karte für eure Abenteuer. Die Karte ist noch nicht interaktiv.</p>
      <figure class="map">
        <img src="maps/taverne.svg" alt="Grundriss einer Taverne mit Tresen, Kamin und Tischen" />
        <figcaption>Tavernenkarte · Prototyp</figcaption>
      </figure>
    </section>
  `,
})
export class WorldDisplay {}
