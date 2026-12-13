import { TestBed } from '@angular/core/testing';
import { MapFrame, scrollTarget } from './map-frame';

describe('Kartenrahmen', () => {
  const layer = { width: 900, height: 600 };
  const view = { width: 300, height: 600 };

  it('zentriert den Fokuspunkt im Ausschnitt', () => {
    expect(scrollTarget(layer, view, { x: 50, y: 50 })).toEqual({ left: 300, top: 0 });
  });

  it('bleibt am Kartenrand, wenn der Fokus nahe am Rand liegt', () => {
    expect(scrollTarget(layer, view, { x: 2, y: 50 }).left).toBe(0);
    expect(scrollTarget(layer, view, { x: 99, y: 50 }).left).toBe(600);
  });

  it('scrollt nicht, wenn die Karte in den Ausschnitt passt', () => {
    expect(scrollTarget({ width: 300, height: 200 }, { width: 300, height: 200 }, { x: 80, y: 80 })).toEqual({
      left: 0,
      top: 0,
    });
  });

  it('legt den Rahmen über die Karte und zeigt den Ort als Plakette', () => {
    const fixture = TestBed.createComponent(MapFrame);
    fixture.componentRef.setInput('place', 'Weggabelung');
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('.frame')).not.toBeNull();
    expect(element.querySelector('.place')?.textContent).toContain('Weggabelung');
    expect(element.querySelector('.viewport')?.getAttribute('role')).toBe('region');
    fixture.componentRef.setInput('place', '');
    fixture.detectChanges();
    expect(element.querySelector('.place')).toBeNull();
  });
});
